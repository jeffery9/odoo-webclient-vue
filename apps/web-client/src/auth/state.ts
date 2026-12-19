import { ref } from 'vue';
import { RPCClient, SessionManager, OdooBusClient, SessionState } from '@odoo/sdk';
import { showWarningDialog } from '@odoo/vue-runtime';
import { getSavedConfig, saveConfig, isOdooAddonMode } from '../config.js';
import { readNativeOdooSession } from '../odooRuntime.js';
import { addNotification } from '../layout/notification.js';
import { loadCompaniesFromSession } from './company.js';
import { actionManager } from '../actionManager.js';

const savedConfig = getSavedConfig();

export const isAuthenticated = ref(false);
export const isConnecting = ref(false);
export const isDevMode = ref(savedConfig.isDevMode);
export const hostUrl = ref(savedConfig.hostUrl);
export const dbName = ref(savedConfig.dbName);
export const username = ref(savedConfig.username);
export const password = ref(savedConfig.password);
export const activeClient = ref<RPCClient | null>(null);
export const activeBusClient = ref<OdooBusClient | null>(null);
export const currentUserName = ref('Administrator');
export const currentUserLogin = ref('');

export const persistSettings = () => {
  saveConfig({
    isDevMode: isDevMode.value,
    hostUrl: hostUrl.value,
    dbName: dbName.value,
    username: username.value,
    password: password.value,
  });
};

export const handleConnect = async (onSuccess: (client: RPCClient) => Promise<void>) => {
  if (isConnecting.value) return;
  isConnecting.value = true;
  try {
    const client = new RPCClient({ endpoint: hostUrl.value });
    client.onWarning = (warning) => {
      showWarningDialog(warning);
    };
    const session = new SessionManager(client);
    await session.login(dbName.value, username.value, password.value);

    // Dynamic multi-company load from session response metadata
    loadCompaniesFromSession(session);

    currentUserName.value = session.name || username.value || 'Administrator';
    currentUserLogin.value = username.value;

    activeClient.value = client;
    actionManager.setClient(client);
    isAuthenticated.value = true;
    persistSettings();

    // Boot real-time WebSocket messaging bus
    try {
      const bus = new OdooBusClient(hostUrl.value);
      bus.connect();
      bus.subscribe(['res.partner', 'mail.channel'], (events) => {
        events.forEach(e => {
          addNotification(`[Live WS] ${e.message}`, 'info');
        });
      });
      activeBusClient.value = bus;
    } catch (err) {
      console.warn('Failed to connect to real-time Odoo websocket bus:', err);
    }

    addNotification(`Successfully authenticated session with Odoo database: ${dbName.value}`, 'success');

    await onSuccess(client);
  } catch (err: any) {
    addNotification(`Failed to connect to Odoo backend: ${err.message}`, 'error');
    showWarningDialog({ title: '⚠️ 连接失败', message: err.message });
  } finally {
    isConnecting.value = false;
  }
};

export const extractAddonSessionState = (
  sessionInfo: Record<string, any> | null | undefined,
  csrfToken?: string | null
): Partial<SessionState> & { username?: string; homeActionId?: number | null } => {
  if (!sessionInfo || typeof sessionInfo !== 'object') {
    return {};
  }
  const rawCompanies = sessionInfo.user_companies;
  const currentCompanyRaw = rawCompanies?.current_company;
  let companyId: number | null = null;
  if (typeof currentCompanyRaw === 'number') {
    companyId = currentCompanyRaw;
  } else if (Array.isArray(currentCompanyRaw) && typeof currentCompanyRaw[0] === 'number') {
    companyId = currentCompanyRaw[0];
  } else if (typeof sessionInfo.company_id === 'number') {
    companyId = sessionInfo.company_id;
  }

  const uid = typeof sessionInfo.uid === 'number' ? sessionInfo.uid : null;
  const homeActionRaw = sessionInfo.home_action_id;
  let homeActionId: number | null = null;
  if (typeof homeActionRaw === 'number' && homeActionRaw > 0) {
    homeActionId = homeActionRaw;
  } else if (Array.isArray(homeActionRaw) && typeof homeActionRaw[0] === 'number') {
    homeActionId = homeActionRaw[0];
  }

  return {
    uid,
    name: typeof sessionInfo.name === 'string' ? sessionInfo.name : null,
    db: typeof sessionInfo.db === 'string' ? sessionInfo.db : null,
    companyId,
    userCompanies: rawCompanies?.allowed_companies || {},
    currencies: sessionInfo.currencies || {},
    userContext: sessionInfo.user_context || {},
    csrfToken: csrfToken || sessionInfo.csrf_token || null,
    username: typeof sessionInfo.username === 'string' ? sessionInfo.username : undefined,
    homeActionId,
  };
};

export const readOdooSessionInfo = (): { sessionInfo: Record<string, any> | null; csrfToken: string | null } => {
  if (typeof window === 'undefined') {
    return { sessionInfo: null, csrfToken: null };
  }
  const odoo = window.odoo || {};
  const inlineInfo = odoo.__session_info__ && typeof odoo.__session_info__ === 'object'
    ? odoo.__session_info__
    : null;
  // Odoo's native `@web/session` module consumes `odoo.__session_info__` at
  // runtime load time; reuse that native module when the inline global is gone.
  const nativeInfo = inlineInfo ? null : readNativeOdooSession();
  const info = inlineInfo || (nativeInfo && Object.keys(nativeInfo).length > 0 ? nativeInfo : null);
  const csrfToken = typeof odoo.csrf_token === 'string' && odoo.csrf_token !== ''
    ? odoo.csrf_token
    : (typeof info?.csrf_token === 'string' ? info.csrf_token : null);
  return { sessionInfo: info, csrfToken };
};

export const handleAddonAutoLogin = async (onSuccess: (client: RPCClient) => Promise<void>) => {
  isConnecting.value = true;
  try {
    isDevMode.value = false;

    const { sessionInfo, csrfToken } = readOdooSessionInfo();
    const state = extractAddonSessionState(sessionInfo, csrfToken);
    if (!state.uid) {
      throw new Error('No active Odoo session for the WebClient Vue shell.');
    }

    const origin = window.location.origin;
    hostUrl.value = origin;
    const relativeClient = new RPCClient({ endpoint: origin });
    relativeClient.onWarning = (warning) => {
      showWarningDialog(warning);
    };

    const session = new SessionManager(relativeClient);
    session.setSessionState(state);
    if (state.username) {
      username.value = state.username;
      currentUserLogin.value = state.username;
    }
    if (state.db) {
      dbName.value = state.db;
    }
    if (state.name) {
      currentUserName.value = state.name;
    }

    // Hydrate the company switcher from Odoo's session metadata.
    loadCompaniesFromSession(session);

    await onSuccess(relativeClient);

    activeClient.value = relativeClient;
    actionManager.setClient(relativeClient);
    isAuthenticated.value = true;

    // Boot real-time WebSocket messaging bus for same-origin session
    try {
      const bus = new OdooBusClient(origin);
      bus.connect();
      bus.subscribe(['res.partner', 'mail.channel'], (events) => {
        events.forEach(e => {
          addNotification(`[Live WS] ${e.message}`, 'info');
        });
      });
      activeBusClient.value = bus;
    } catch (err) {
      console.warn('Failed to connect relative session WS:', err);
    }

    addNotification('Successfully logged in using SSO session credentials.', 'success');
  } catch (err: any) {
    console.error('[WebClient Vue] Failed to restore the Odoo addon session:', err);
    isAuthenticated.value = false;
    if (isOdooAddonMode() && typeof window !== 'undefined') {
      // Odoo owns authentication: without a session, go to Odoo's login page.
      window.location.assign('/web/login');
    } else {
      throw err;
    }
  } finally {
    isConnecting.value = false;
  }
};

export const handleDisconnectCleanup = (onCleanup: () => void) => {
  if (activeBusClient.value) {
    activeBusClient.value.close();
    activeBusClient.value = null;
  }

  const addonMode = isOdooAddonMode();
  const client = activeClient.value;

  isAuthenticated.value = false;
  activeClient.value = null;
  actionManager.setClient(null);

  if (addonMode) {
    // End the Odoo session and let Odoo's own login redirect take over.
    if (client) {
      client.request('/web/session/destroy', {}).catch(() => {}).finally(() => {
        window.location.assign('/web/login');
      });
    } else if (typeof window !== 'undefined') {
      window.location.assign('/web/login');
    }
  } else {
    addNotification('User Administrator logged out of Odoo session.', 'info');
  }
  onCleanup();
};
