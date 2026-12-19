import { createApp, h, onMounted, provide, watch } from 'vue';
import { RecordProxy, HashRouter, RPCClient, parseOdooLocation, buildOdooPath } from '@odoo/sdk';
import { isOdooAddonMode } from './config.js';

// Domain imports
import {
  isAuthenticated,
  isConnecting,
  isDevMode,
  persistSettings,
  handleConnect,
  handleAddonAutoLogin,
  activeClient,
  readOdooSessionInfo,
  extractAddonSessionState,
} from './auth/state.js';

import {
  menus,
  activeMenu,
  activeMenuName,
  activeMenuItemId,
  showAppSwitcher,
} from './layout/state.js';

import {
  partnerRecords,
  activeAction,
  activeContext,
  activeViewType,
  selectedRecord,
  readonlyMode,
  currentOffset,
  currentLimit,
  totalRecordsCount,
  searchQuery,
  isDockOpen,
  activeDockTab,
} from './workspace/state.js';
import {
  executeAction,
  executeActionDescriptor,
  handleCreate,
  saveChanges,
  discardChanges,
  resolveDefaultViewType,
  duplicateRecord,
  archiveRecord,
  deleteRecord,
  loadRecordForForm,
  refreshRecords,
} from './workspace/actions.js';
import { MainWorkspace } from './workspace/MainWorkspace.js';
import { registerCoreComponents, componentRegistry, ACTION_MANAGER_KEY, showWarningDialog, SHELL_SURFACES, missingCoreShellSurfaces } from '@odoo/vue-runtime';
import { PremiumFieldDate } from './widgets/PremiumFieldDate.js';
import { PremiumNotebook } from './widgets/PremiumNotebook.js';
import {
  OdooElBoolean,
  OdooElBooleanToggle,
  OdooElChar,
  OdooElFloat,
  OdooElImage,
  OdooElInteger,
  OdooElMonetary,
  OdooElPercentage,
  OdooElRadio,
  OdooElStatusbar,
  OdooElText
} from './widgets/OdooEcosystemWidgets.js';
import { actionManager } from './actionManager.js';
import { installAddonBridge } from './addonBridge.js';
import { registerVueShellSurfaces } from './shell/surfaces.js';
import { ShellSurface } from './shell/ShellSurface.js';
import { handoffToNativeOdoo } from './shell/nativeFallback.js';
import { emitBusEvent } from '@odoo/vue-runtime';

// Setup Router
const router = new HashRouter();

// Register all core Odoo Vue field widgets
registerCoreComponents();

// Override hand-written primitives with Vue-ecosystem adapters that keep the
// same Odoo field contract (record/name/readonly/required/options, record.set).
componentRegistry.add('char', OdooElChar);
componentRegistry.add('text', OdooElText);
componentRegistry.add('boolean', OdooElBoolean);
componentRegistry.add('boolean_toggle', OdooElBooleanToggle);
componentRegistry.add('integer', OdooElInteger);
componentRegistry.add('float', OdooElFloat);
componentRegistry.add('monetary', OdooElMonetary);
componentRegistry.add('percentage', OdooElPercentage);
componentRegistry.add('notebook', PremiumNotebook);
componentRegistry.add('statusbar', OdooElStatusbar);
componentRegistry.add('radio', OdooElRadio);
componentRegistry.add('image', OdooElImage);

// Override default date widget with premium Vue community DatePicker
componentRegistry.add('date', PremiumFieldDate);

// Register the shell surfaces Vue implements before the addon bridge flushes
// queued addon registrations, so addons can progressively override a surface.
registerVueShellSurfaces();

// Expose registries and the action service to addons loaded from the
// `webclient_vue.assets_custom` asset bundle.
installAddonBridge();

const App = {
  name: 'App',
  setup() {
    provide(ACTION_MANAGER_KEY, actionManager);
    actionManager.setDispatcher(async (action) => {
      try {
        const result = await executeActionDescriptor(action);
        if (action?.type === 'ir.actions.act_window' && action.target !== 'new') {
          const entry = typeof action.id === 'number' ? findMenuEntryByActionId(action.id) : null;
          if (entry) {
            activeMenu.value = entry.app;
            activeMenuName.value = entry.item.name;
            activeMenuItemId.value = entry.item.id;
          } else if (action.name) {
            activeMenuName.value = action.name;
          }
          syncStateToHash('push');
        }
        return result;
      } catch (err: any) {
        showWarningDialog({ title: '⚠️ Action Error', message: err?.message || String(err) });
      }
    });

    const parseMenuActionId = (node: any): number | null => {
      let act = node?.actionID ?? node?.action_id ?? node?.action;
      if (typeof act === 'string') {
        const matched = act.match(/\d+/);
        act = matched ? Number(matched[0]) : null;
      }
      return typeof act === 'number' && !Number.isNaN(act) ? act : null;
    };

    const parseMenuTree = (odooMenus: Record<string, any>): any[] => {
      const getNode = (id: number | string) => odooMenus[String(id)];
      const collectItems = (nodeIds: (number | string)[], seen: Set<number>): any[] => {
        const items: any[] = [];
        for (const id of nodeIds || []) {
          const node = getNode(id);
          if (!node) continue;
          const actionID = parseMenuActionId(node);
          if (actionID !== null && !seen.has(actionID)) {
            seen.add(actionID);
            items.push({ id: node.id ?? Number(id), name: node.name, actionID });
          }
          items.push(...collectItems(node.children || [], seen));
        }
        return items;
      };
      const parsedApps: any[] = [];
      for (const mid of odooMenus?.root?.children || []) {
        const app = getNode(mid);
        if (!app) continue;
        const seen = new Set<number>();
        const subsections = (app.children || []).map((cid: number | string) => {
          const sub = getNode(cid);
          if (!sub) return null;
          const items = collectItems(sub.children || [], seen);
          const sectionActionId = parseMenuActionId(sub);
          if (items.length === 0 && sectionActionId === null) return null;
          if (items.length === 0 && sectionActionId !== null) seen.add(sectionActionId);
          return {
            id: sub.id ?? Number(cid),
            title: sub.name,
            actionID: sectionActionId,
            items,
          };
        }).filter(Boolean);
        let appActionId = parseMenuActionId(app);
        if (appActionId === null) {
          const firstItem = subsections.find((s: any) => s.items.length > 0)?.items[0];
          const firstSection = subsections.find((s: any) => s.actionID !== null);
          appActionId = firstItem?.actionID ?? firstSection?.actionID ?? null;
        }
        parsedApps.push({
          id: app.id ?? Number(mid),
          name: app.name,
          actionID: appActionId,
          subsections,
        });
      }
      return parsedApps;
    };

    const firstActionableItem = (app: any): { id: number; name: string; actionID: number } | null => {
      for (const section of app?.subsections || []) {
        for (const item of section.items || []) {
          if (item.actionID !== null && item.actionID !== undefined) return item;
        }
        if (section.items?.length === 0 && section.actionID !== null && section.actionID !== undefined) {
          return { id: section.id, name: section.title, actionID: section.actionID };
        }
      }
      if (app?.actionID !== null && app?.actionID !== undefined) {
        return { id: app.id, name: app.name, actionID: app.actionID };
      }
      return null;
    };

    const findMenuItemById = (menuId: number): { app: any; item: { id: number; name: string; actionID: number } } | null => {
      for (const app of menus.value) {
        if (app.id === menuId) {
          const item = firstActionableItem(app) || { id: app.id, name: app.name, actionID: app.actionID };
          return { app, item };
        }
        for (const section of app.subsections || []) {
          if (section.id === menuId && section.actionID !== null && section.actionID !== undefined) {
            return { app, item: { id: section.id, name: section.title, actionID: section.actionID } };
          }
          for (const item of section.items || []) {
            if (item.id === menuId) return { app, item };
          }
        }
      }
      return null;
    };

    const findMenuEntryByActionId = (actionId: number): { app: any; item: { id: number; name: string; actionID: number } } | null => {
      for (const app of menus.value) {
        for (const section of app.subsections || []) {
          if (section.actionID === actionId) {
            return { app, item: { id: section.id, name: section.title, actionID: actionId } };
          }
          for (const item of section.items || []) {
            if (item.actionID === actionId) return { app, item };
          }
        }
      }
      return null;
    };

    // Dynamic menu bootstrapping
    const bootstrapMenus = async (client: RPCClient) => {
      const [odooMenus] = await Promise.all([
        client.loadMenus(),
        client.loadTranslations('en_US'),
      ]);

      const parsedApps = parseMenuTree(odooMenus || {});

      menus.value = parsedApps;
      emitBusEvent('WEB_CLIENT_READY', { menus: parsedApps.length, addonMode: isOdooAddonMode() });
      const initialParams = router.getParams();
      if (Object.keys(initialParams).length === 0) {
        // No explicit initial action requested via hash navigation, show the beautiful App Switcher home menu!
        showAppSwitcher.value = true;
        activeMenu.value = null;
        activeMenuName.value = '';
        activeMenuItemId.value = null;
        activeAction.value = null;
      }
    };

    const handleConnectTrigger = async () => {
      await handleConnect(bootstrapMenus);
    };

    const selectApp = async (app: any) => {
      showAppSwitcher.value = false;
      activeMenu.value = app;
      currentOffset.value = 0;

      const target = firstActionableItem(app);
      activeMenuName.value = target ? target.name : app.name;
      activeMenuItemId.value = target ? target.id : app.id;

      if (target?.actionID) {
        selectedRecord.value = null;
        await executeAction(target.actionID, { resetOffset: true });
        syncStateToHash('push');
      }
    };

    const selectSubmenu = async (item: { id?: number; name: string; actionID: number }) => {
      activeMenuName.value = item.name;
      activeMenuItemId.value = item.id ?? null;
      selectedRecord.value = null;
      await executeAction(item.actionID, { resetOffset: true });
      syncStateToHash('push');
    };

    const selectPartner = (rec: RecordProxy) => {
      selectedRecord.value = rec;
      activeViewType.value = 'form';
      readonlyMode.value = true;
      syncStateToHash('push');
    };

    const setViewType = (mode: 'list' | 'kanban' | 'form') => {
      activeViewType.value = mode;
      if (mode === 'list') {
        readonlyMode.value = true;
      }
      syncStateToHash('replace');
    };

    const readCurrentOdooRoute = () => {
      if (typeof window === 'undefined') return parseOdooLocation('/web');
      return parseOdooLocation(
        window.location.pathname || '/',
        window.location.search || '',
        window.location.hash || ''
      );
    };

    const updateBrowserUrl = (mode: 'push' | 'replace' = 'replace') => {
      if (typeof window === 'undefined' || !window.history) return;
      const action: any = activeAction.value;
      if (!action) return;
      const actionPart =
        action.type === 'ir.actions.act_window'
          ? (typeof action.id === 'number' || typeof action.id === 'string'
              ? action.id
              : (action.path || action.xml_id || action.name))
          : (typeof action.id === 'number' || typeof action.id === 'string' ? action.id : undefined);
      const resId =
        activeViewType.value === 'form' && selectedRecord.value
          ? (selectedRecord.value.id === null || selectedRecord.value.id === undefined
              ? 'new'
              : Number(selectedRecord.value.id))
          : undefined;
      const prefix = (window.location.pathname || '').startsWith('/scoped_app') ? 'scoped_app' : 'odoo';
      const path = buildOdooPath({
        action: actionPart,
        model: actionPart === undefined ? action.res_model : undefined,
        resId,
        prefix,
      });
      const query = new URLSearchParams();
      const menuId = activeMenuItemId.value ?? activeMenu.value?.id;
      if (menuId) query.set('menu_id', String(menuId));
      query.set('view_type', activeViewType.value);
      const qs = query.toString();
      const url = qs ? `${path}?${qs}` : path;
      try {
        const state = { odooVue: true };
        if (mode === 'push') window.history.pushState(state, '', url);
        else window.history.replaceState(state, '', url);
      } catch (_error) {
        // History updates are best-effort; navigation itself already happened.
      }
    };

    const syncStateToHash = (mode: 'push' | 'replace' = 'replace') => {
      if (isOdooAddonMode()) {
        updateBrowserUrl(mode);
        return;
      }
      const params: Record<string, string> = {
        menu_id: activeMenu.value?.id || '',
        action: activeAction.value?.id || '',
        view_type: activeViewType.value,
        offset: String(currentOffset.value),
        limit: String(currentLimit.value),
      };
      if (activeViewType.value === 'form' && selectedRecord.value) {
        params.id = String(selectedRecord.value.id || '');
      }
      router.setParams(params);
    };

    const applyOdooRoute = async (
      route: ReturnType<typeof parseOdooLocation>,
      options?: { updateUrl?: boolean }
    ) => {
      const hasAction = route.action !== undefined && route.action !== null && route.action !== '';
      let menuEntry: ReturnType<typeof findMenuItemById> = null;
      if (route.menuId) {
        menuEntry = findMenuItemById(Number(route.menuId));
        if (menuEntry) {
          activeMenu.value = menuEntry.app;
          activeMenuName.value = menuEntry.item.name;
          activeMenuItemId.value = menuEntry.item.id;
        }
      }
      if (!hasAction && !route.model) {
        if (menuEntry?.item?.actionID !== null && menuEntry?.item?.actionID !== undefined) {
          showAppSwitcher.value = false;
          selectedRecord.value = null;
          await executeAction(menuEntry.item.actionID, { resetOffset: true });
          syncStateToHash('replace');
        } else if (route.menuId && activeMenu.value) {
          await selectApp(activeMenu.value);
        }
        return;
      }
      showAppSwitcher.value = false;
      if (hasAction) {
        await executeAction(route.action as number | string, { resetOffset: true });
      } else if (route.model) {
        await executeAction({
          type: 'ir.actions.act_window',
          res_model: route.model,
          view_mode: 'list,form',
          views: [[false, 'list'], [false, 'form']],
          target: 'current',
        }, { resetOffset: true });
      }
      const hasResId = route.resId === 'new' || typeof route.resId === 'number';
      if (route.resId === 'new') {
        handleCreate();
      } else if (typeof route.resId === 'number' && activeClient.value) {
        const model = activeAction.value?.res_model;
        let found = partnerRecords.find((rec: any) => rec.id === route.resId);
        if (!found && model) {
          found = (await loadRecordForForm(model, route.resId)) || undefined;
          if (!found) {
            found = new RecordProxy(model, { id: route.resId }, activeClient.value);
            try {
              await found.read(activeContext.value);
            } catch (_error) {
              // Keep the record selected; the form renderer shows its own error state.
            }
          }
        }
        if (found) {
          selectedRecord.value = found;
          activeViewType.value = 'form';
          readonlyMode.value = true;
        }
      } else if (route.viewType && route.viewType !== 'search' && route.viewType !== 'form') {
        activeViewType.value = route.viewType as any;
      }
      if (options?.updateUrl !== false) {
        updateBrowserUrl('replace');
      }
    };

    let searchTimeout: any = null;
    watch(searchQuery, () => {
      if (searchTimeout) clearTimeout(searchTimeout);
      searchTimeout = setTimeout(async () => {
        if (activeAction.value) {
          currentOffset.value = 0;
          await executeAction(activeAction.value.id, { resetOffset: true });
        } else if (activeMenu.value?.actionID) {
          currentOffset.value = 0;
          await executeAction(activeMenu.value.actionID, { resetOffset: true });
        }
      }, 300);
    });

    const handleHashNavigation = async (params: Record<string, string>) => {
      if (Object.keys(params).length > 0) {
        showAppSwitcher.value = false;
      }
      if (params.menu_id) {
        const menuId = Number(params.menu_id);
        const found = menus.value.find(m => m.id === menuId);
        if (found && found !== activeMenu.value) {
          activeMenu.value = found;
        }
      }
      if (params.offset) {
        currentOffset.value = Number(params.offset);
      }
      if (params.view_type) {
        activeViewType.value = params.view_type as any;
      }
      if (params.id && partnerRecords.length > 0) {
        const recordId = Number(params.id);
        const found = partnerRecords.find(r => r.id === recordId);
        if (found) {
          selectedRecord.value = found;
        }
      }
    };

    const handlePageNext = async () => {
      if (currentOffset.value + currentLimit.value < totalRecordsCount.value) {
        currentOffset.value += currentLimit.value;
        await refreshRecords();
      }
    };

    const handlePagePrev = async () => {
      if (currentOffset.value - currentLimit.value >= 0) {
        currentOffset.value -= currentLimit.value;
        await refreshRecords();
      }
    };

    onMounted(async () => {
      const initialParams = router.getParams();
      if (Object.keys(initialParams).length > 0) {
        await handleHashNavigation(initialParams);
      }
      router.onNavigate(handleHashNavigation);

      if (isOdooAddonMode()) {
        isDevMode.value = false;
        await handleAddonAutoLogin(bootstrapMenus);

        const initialRoute = readCurrentOdooRoute();
        if (initialRoute.action !== undefined || initialRoute.model) {
          await applyOdooRoute(initialRoute, { updateUrl: true });
        } else {
          const { homeActionId } = extractAddonSessionState(readOdooSessionInfo().sessionInfo, null);
          if (homeActionId) {
            showAppSwitcher.value = false;
            await executeAction(homeActionId, { resetOffset: true });
            updateBrowserUrl('replace');
          }
        }

        const handlePopState = async () => {
          const route = readCurrentOdooRoute();
          if (route.action !== undefined || route.model || route.menuId) {
            await applyOdooRoute(route, { updateUrl: false });
          } else {
            showAppSwitcher.value = true;
            activeMenu.value = null;
            activeAction.value = null;
          }
        };
        window.addEventListener('popstate', handlePopState);
      }
    });

    return () => h('div', { style: 'height: 100%; display: flex; flex-direction: column;' }, [
      // Navbar surface (progressive outlet; falls back to Odoo if absent)
      h(ShellSurface, {
        surface: SHELL_SURFACES.NAVBAR,
        componentProps: { onSelectApp: selectApp }
      }),


      // Login Portal (Odoo owns authentication in addon mode)
      !isAuthenticated.value && !isOdooAddonMode() ? h(ShellSurface, {
        surface: SHELL_SURFACES.LOGIN_PORTAL,
        componentProps: { onConnect: handleConnectTrigger }
      }) : null,
      !isAuthenticated.value && isOdooAddonMode()
        ? h('div', { class: 'o_webclient_vue_redirecting', style: 'padding: 24px; text-align: center; color: #475569;' }, 'Redirecting to Odoo login...')
        : null,

      // Main Content Area
      isAuthenticated.value ? h('div', { style: 'flex-grow: 1; display: flex; flex-direction: column; overflow: hidden;' }, [
        showAppSwitcher.value ? h(ShellSurface, {
          surface: SHELL_SURFACES.APP_SWITCHER,
          componentProps: {
            menus: menus.value,
            onSelect: selectApp
          }
        }) : h('div', { style: 'flex-grow: 1; display: flex; flex-direction: column; overflow: hidden;' }, [
          // Control Panel
          h(ShellSurface, {
            surface: SHELL_SURFACES.CONTROL_PANEL,
            componentProps: {
              activeViewType: activeViewType.value,
              selectedRecord: selectedRecord.value,
              readonlyMode: readonlyMode.value,
              searchQuery: searchQuery.value,
              currentOffset: currentOffset.value,
              currentLimit: currentLimit.value,
              totalRecordsCount: totalRecordsCount.value,
              onPageNext: handlePageNext,
              onPagePrev: handlePagePrev,
              onSearchInput: (val: string) => { searchQuery.value = val; },
              onCreate: () => { handleCreate(); syncStateToHash('push'); },
              onToggleEdit: () => { readonlyMode.value = !readonlyMode.value; },
              onSaveChanges: async () => { await saveChanges(); syncStateToHash('replace'); },
              onDiscardChanges: discardChanges,
              onBackToList: () => { activeViewType.value = resolveDefaultViewType(activeAction.value); readonlyMode.value = true; },
              onSetViewType: setViewType,
              onDuplicateRecord: duplicateRecord,
              onArchiveRecord: archiveRecord,
              onDeleteRecord: deleteRecord,
            }
          }),

          // Workspace Render Grid
          h(ShellSurface, {
            surface: SHELL_SURFACES.WORKSPACE,
            componentProps: {
              onSelectRecord: (rec: any) => {
                if (rec.actionID) {
                  selectSubmenu(rec);
                } else {
                  selectPartner(rec);
                }
              }
            }
          })
        ])
      ]) : null,

      // Global portal outlet for stacked dialog pop-ups/wizards
      h(ShellSurface, { surface: SHELL_SURFACES.DIALOGS })
    ]);
  }
};

import { rendererRegistry } from '@odoo/vue-runtime';
import { PremiumGraphRenderer } from './widgets/PremiumGraphRenderer.js';
import { PremiumGanttRenderer } from './widgets/PremiumGanttRenderer.js';
import { PremiumPivotRenderer } from './widgets/PremiumPivotRenderer.js';
import { PremiumMapRenderer } from './widgets/PremiumMapRenderer.js';
import { PremiumListRenderer } from './widgets/PremiumListRenderer.js';

rendererRegistry.add('graph', PremiumGraphRenderer);
rendererRegistry.add('gantt', PremiumGanttRenderer);
rendererRegistry.add('pivot', PremiumPivotRenderer);
rendererRegistry.add('map', PremiumMapRenderer);
rendererRegistry.add('list', PremiumListRenderer);

import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import 'font-awesome/css/font-awesome.css';
import './styles.css';

// Progressive takeover gate: the Vue shell only boots when every core shell
// surface has a Vue implementation. Otherwise Odoo's native Web Client serves
// the same route instead of showing an incomplete shell.
const missingShellSurfaces = missingCoreShellSurfaces();
if (missingShellSurfaces.length > 0) {
  handoffToNativeOdoo({
    surface: missingShellSurfaces.join(','),
    reason: 'missing-core-shell-surfaces'
  });
} else {
  createApp(App).use(ElementPlus).mount('#app');
}
