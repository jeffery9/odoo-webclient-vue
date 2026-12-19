export interface ClientConfig {
  isDevMode: boolean;
  hostUrl: string;
  dbName: string;
  username: string;
  password: string;
}

const ADDON_ASSET_PREFIX = '/webclient_vue/static/webclient/';

// Detect if we are currently running as a compiled asset inside a real Odoo Addon Module.
// The addon serves the Vue shell at Odoo's own routes (/web, /odoo, /scoped_app/...)
// and marks the document with a meta tag and a data attribute on the mount node.
export const detectOdooAddonMode = (
  pathname: string,
  doc?: { querySelector?: (selector: string) => unknown } | null
): boolean => {
  if (pathname.includes(ADDON_ASSET_PREFIX)) {
    return true;
  }
  if (doc && typeof doc.querySelector === 'function') {
    if (doc.querySelector('meta[name="webclient-vue-addon"]')) {
      return true;
    }
    if (doc.querySelector('#app[data-odoo-webclient-vue]')) {
      return true;
    }
  }
  return (
    pathname.includes('/static/') ||
    pathname === '/web' ||
    pathname.startsWith('/web/') ||
    pathname === '/odoo' ||
    pathname.startsWith('/odoo/') ||
    pathname.startsWith('/scoped_app/')
  );
};

export const isOdooAddonMode = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }
  const doc = typeof document !== 'undefined' ? document : null;
  return detectOdooAddonMode(window.location.pathname || '', doc as any);
};

const STORAGE_KEY = 'odoo_client_config';

export const getSavedConfig = (): ClientConfig => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    // Ignore storage issues
  }

  // Smart defaults
  const addonMode = isOdooAddonMode();
  return {
    isDevMode: !addonMode,
    // Both addon mode (same Odoo origin) and standalone Vite dev (same-origin
    // proxy to VITE_ODOO_TARGET) should call the current origin by default.
    hostUrl: typeof window !== 'undefined' ? window.location.origin : '',
    dbName: 'atmik_playwright_db',
    username: 'admin',
    password: 'admin'
  };
};

export const saveConfig = (config: Partial<ClientConfig>) => {
  const current = getSavedConfig();
  const updated = { ...current, ...config };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
};
