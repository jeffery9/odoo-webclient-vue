import { createApp, h, onMounted, ref, watch } from 'vue';
import { RecordProxy, HashRouter, RPCClient } from '@odoo/sdk';
import { isOdooAddonMode } from './config.js';

import {
  notifications,
  unreadCount,
  markAllAsRead,
  clearAll,
  addNotification,
} from './layout/notification.js';

import {
  availableCompanies,
  activeCompany,
  switchCompany,
} from './auth/company.js';

// Domain imports
import {
  isAuthenticated,
  isConnecting,
  isDevMode,
  persistSettings,
  handleConnect,
  handleAddonAutoLogin,
  handleDisconnectCleanup,
  activeClient,
} from './auth/state.js';
import { LoginPortal } from './auth/LoginPortal.js';

import {
  menus,
  activeMenu,
  activeMenuName,
  showAppSwitcher,
} from './layout/state.js';
import { AppSwitcher } from './layout/AppSwitcher.js';
import { ControlPanel } from './layout/ControlPanel.js';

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
  listArch,
  formArch,
  globalActivities,
  reloadGlobalActivities,
  isDockOpen,
  activeDockTab,
} from './workspace/state.js';
import {
  executeAction,
  handleCreate,
  saveChanges,
  discardChanges,
  resolveDefaultViewType,
  focusActivityRecord,
  duplicateRecord,
  archiveRecord,
  deleteRecord,
} from './workspace/actions.js';
import { MainWorkspace } from './workspace/MainWorkspace.js';
import { registerCoreComponents, componentRegistry, OdooDialogOutlet } from '@odoo/vue-runtime';
import { PremiumFieldDate } from './widgets/PremiumFieldDate.js';

// Setup Router
const router = new HashRouter();

// Register all core Odoo Vue field widgets
registerCoreComponents();

// Override default date widget with premium Vue community DatePicker
componentRegistry.add('date', PremiumFieldDate);

const App = {
  name: 'App',
  setup() {
    const showNotifications = ref(false);
    const showActivities = ref(false);
    const showCompanyMenu = ref(false);
    const showProfileMenu = ref(false);
    const showDevMenu = ref(false);

    // Dynamic menu bootstrapping
    const bootstrapMenus = async (client: RPCClient) => {
      const [odooMenus] = await Promise.all([
        client.loadMenus(),
        client.loadTranslations('en_US'),
      ]);

      const rootMenu = odooMenus?.root || {};
      const parsedApps: any[] = [];

      if (rootMenu.children) {
        for (const mid of rootMenu.children) {
          const m = odooMenus[mid];
          if (m) {
            let actId = m.actionID || m.action_id || m.action;
            if (typeof actId === 'string') {
              const matched = actId.match(/\d+/);
              if (matched) actId = Number(matched[0]);
            }
            const subsections = m.children?.map((smid: number) => {
              const sub = odooMenus[smid];
              return {
                title: sub.name,
                items: sub.children?.map((subsubid: number) => {
                  const subsub = odooMenus[subsubid];
                  let subActId = subsub.actionID || subsub.action_id || subsub.action;
                  if (typeof subActId === 'string') {
                    const matched = subActId.match(/\d+/);
                    if (matched) subActId = Number(matched[0]);
                  }
                  return {
                    name: subsub.name,
                    actionID: subActId,
                  };
                }) || [],
              };
            }) || [];

            parsedApps.push({
              id: mid,
              name: m.name,
              actionID: actId,
              subsections,
            });
          }
        }
      }

      menus.value = parsedApps;
      const initialParams = router.getParams();
      if (Object.keys(initialParams).length === 0) {
        // No explicit initial action requested via hash navigation, show the beautiful App Switcher home menu!
        showAppSwitcher.value = true;
        activeMenu.value = null;
        activeAction.value = null;
      }
    };

    const handleConnectTrigger = async () => {
      await handleConnect(bootstrapMenus);
    };

    const handleDisconnect = () => {
      handleDisconnectCleanup(() => {
        menus.value = [];
        activeMenu.value = null;
        activeAction.value = null;
        partnerRecords.splice(0, partnerRecords.length);
      });
    };

    const selectApp = async (app: any) => {
      showAppSwitcher.value = false;
      activeMenu.value = app;
      currentOffset.value = 0;

      const firstSectionItem = app.subsections?.[0]?.items?.[0];
      const actionToLoad = firstSectionItem ? firstSectionItem.actionID : app.actionID;
      activeMenuName.value = firstSectionItem ? firstSectionItem.name : app.name;

      if (actionToLoad) {
        await executeAction(actionToLoad, { resetOffset: true });
      }
    };

    const selectSubmenu = async (item: { name: string; actionID: number }) => {
      activeMenuName.value = item.name;
      await executeAction(item.actionID, { resetOffset: true });
    };

    const selectPartner = (rec: RecordProxy) => {
      selectedRecord.value = rec;
      activeViewType.value = 'form';
      readonlyMode.value = true;
      syncStateToHash();
    };

    const setViewType = (mode: 'list' | 'kanban' | 'form') => {
      activeViewType.value = mode;
      if (mode === 'list') {
        readonlyMode.value = true;
      }
      syncStateToHash();
    };

    const syncStateToHash = () => {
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
        await executeAction(activeAction.value?.id || activeMenu.value.actionID);
      }
    };

    const handlePagePrev = async () => {
      if (currentOffset.value - currentLimit.value >= 0) {
        currentOffset.value -= currentLimit.value;
        await executeAction(activeAction.value?.id || activeMenu.value.actionID);
      }
    };

    onMounted(async () => {
      window.addEventListener('click', () => {
        showNotifications.value = false;
        showActivities.value = false;
        showCompanyMenu.value = false;
        showProfileMenu.value = false;
        showDevMenu.value = false;
      });

      const initialParams = router.getParams();
      if (Object.keys(initialParams).length > 0) {
        await handleHashNavigation(initialParams);
      }
      router.onNavigate(handleHashNavigation);

      if (isOdooAddonMode()) {
        isDevMode.value = false;
        await handleAddonAutoLogin(bootstrapMenus);
      }
    });

    return () => h('div', { style: 'height: 100%; display: flex; flex-direction: column;' }, [
      // Navbar Component
      h('header', { class: 'o_main_navbar' }, [
        h('div', { class: 'o_navbar_left' }, [
          // Odoo Enterprise Waffle Toggle button (⚏)
          isAuthenticated.value ? h('button', {
            class: ['o_navbar_waffle', showAppSwitcher.value ? 'active' : ''],
            style: 'background: transparent; border: none; color: white; font-size: 20px; padding: 0 16px; height: 100%; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: background 0.2s;',
            onClick: () => {
              showAppSwitcher.value = !showAppSwitcher.value;
              if (showAppSwitcher.value) {
                activeMenu.value = null;
                activeAction.value = null;
              } else if (menus.value.length > 0) {
                // Default to first app on close if none selected
                selectApp(menus.value[0]);
              }
            }
          }, '⚏') : h('div', { class: 'o_menu_brand' }, '☰ Apps'),

          // Show active app name next to waffle or "Home Menu" if switcher is open
          isAuthenticated.value ? h('div', {
            style: 'font-weight: 500; font-size: 14px; margin-left: 8px;'
          }, showAppSwitcher.value ? 'Home Menu' : (activeMenu.value?.name || '')) : null
        ]),
        h('div', { class: 'o_navbar_right' }, [
          isAuthenticated.value
            ? h('button', { class: 'o_connect_btn connected', onClick: handleDisconnect }, '🟢 Connected')
            : null,
          
          // Company Switcher (Multi-Company Selector)
          isAuthenticated.value ? h('div', {
            class: 'o_company_switcher',
            onClick: (e: any) => {
              e.stopPropagation();
              showCompanyMenu.value = !showCompanyMenu.value;
              showNotifications.value = false;
              showProfileMenu.value = false;
              showDevMenu.value = false;
            }
          }, [
            h('span', null, `🏢 ${activeCompany.value.name}`),
            showCompanyMenu.value ? h('ul', { class: 'o_company_dropdown', onClick: (e: any) => e.stopPropagation() },
              availableCompanies.value.map(c => h('li', {
                class: ['o_company_item', activeCompany.value.id === c.id ? 'active' : ''],
                onClick: async () => {
                  switchCompany(c.id);
                  showCompanyMenu.value = false;
                  if (activeAction.value) {
                    await executeAction(activeAction.value.id, { resetOffset: true });
                  }
                }
              }, [
                h('span', null, c.name),
                activeCompany.value.id === c.id ? h('span', { style: 'color: #714B67;' }, '✓') : null
              ]))
            ) : null
          ]) : null,

          // Developer Debug Menu (Beetle Icon Dropdown)
          isAuthenticated.value ? h('div', {
            class: 'o_developer_menu_container',
            onClick: (e: any) => {
              e.stopPropagation();
              showDevMenu.value = !showDevMenu.value;
              showNotifications.value = false;
              showCompanyMenu.value = false;
              showProfileMenu.value = false;
            }
          }, [
            h('span', { style: 'font-size: 16px;' }, '🪲'),
            showDevMenu.value ? h('div', { class: 'o_dev_dropdown', onClick: (e: any) => e.stopPropagation() }, [
              h('div', { class: 'o_dev_header' }, 'Odoo Developer Debug Tools'),
              h('a', {
                class: 'o_dev_item',
                onClick: () => {
                  alert(`Active Views AST Info:\n${JSON.stringify({
                    listArch: listArch.value,
                    formArch: formArch.value,
                  }, null, 2)}`);
                  showDevMenu.value = false;
                }
              }, '🖨️ View Fields AST Metadata'),
              h('a', {
                class: 'o_dev_item',
                onClick: () => {
                  alert(`Context Context State Dump:\n${JSON.stringify({
                    activeContext: activeContext.value,
                    company_id: activeCompany.value.id,
                    limit: currentLimit.value,
                    offset: currentOffset.value,
                  }, null, 2)}`);
                  showDevMenu.value = false;
                }
              }, '📋 Dump Active Context State'),
              h('a', {
                class: 'o_dev_item',
                onClick: () => {
                  addNotification('Developer Cache Cleared Successfully.', 'warning');
                  showDevMenu.value = false;
                }
              }, '⚡ Clear Developer Cache')
            ]) : null
          ]) : null,

          // Notifications Bell Widget
          isAuthenticated.value ? h('div', {
            class: 'o_navbar_notifications',
            onClick: (e: any) => {
              e.stopPropagation();
              showNotifications.value = !showNotifications.value;
              showCompanyMenu.value = false;
              showProfileMenu.value = false;
              showDevMenu.value = false;
              if (showNotifications.value) markAllAsRead();
            }
          }, [
            h('span', { style: 'font-size: 18px;' }, '🔔'),
            unreadCount.value > 0 ? h('span', { class: 'o_notification_badge' }, unreadCount.value) : null,
            showNotifications.value ? h('div', { class: 'o_notification_dropdown', onClick: (e: any) => e.stopPropagation() }, [
              h('div', { class: 'o_notification_header' }, [
                h('span', null, `Notifications (${notifications.value.length})`),
                h('button', { class: 'o_notification_clear_btn', onClick: () => { clearAll(); showNotifications.value = false; } }, 'Clear All')
              ]),
              h('ul', { class: 'o_notification_list' }, 
                notifications.value.length === 0 
                  ? [h('div', { class: 'o_notification_empty' }, 'No new activities.')]
                  : notifications.value.map(n => h('li', { class: ['o_notification_item', n.read ? '' : 'unread'] }, [
                      h('div', { class: 'o_notification_item_top' }, [
                        h('span', { style: n.type === 'success' ? 'color: #22c55e; font-weight: bold;' : n.type === 'error' ? 'color: #ef4444; font-weight: bold;' : 'color: #0284c7; font-weight: bold;' }, n.type.toUpperCase()),
                        h('span', { class: 'o_notification_time' }, n.date)
                      ]),
                      h('div', { style: 'margin-top: 4px; line-height: 1.4;' }, n.message)
                    ]))
              )
            ]) : null
          ]) : null,

          // ⚡ Systray Action Center dropdown
          isAuthenticated.value ? h('div', {
            class: 'o_navbar_activities',
            style: 'cursor: pointer; position: relative; margin-right: 12px; display: flex; align-items: center;',
            onClick: (e: any) => {
              e.stopPropagation();
              showActivities.value = !showActivities.value;
              showNotifications.value = false;
              showCompanyMenu.value = false;
              showProfileMenu.value = false;
              showDevMenu.value = false;
              if (showActivities.value && activeClient.value) reloadGlobalActivities(activeClient.value);
            }
          }, [
            h('span', { style: 'font-size: 18px;' }, '⚡'),
            globalActivities.value.length > 0 ? h('span', { class: 'o_notification_badge', style: 'background: #01A299; position: absolute; top: -6px; right: -6px; color: white; border-radius: 9999px; padding: 2px 5px; font-size: 9px; font-weight: bold;' }, globalActivities.value.length) : null,
            showActivities.value ? h('div', {
              class: 'o_notification_dropdown',
              style: 'width: 320px; right: 0; z-index: 999; background: rgba(255, 255, 255, 0.95); backdrop-filter: blur(12px); border: 1px solid #e2e8f0; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);',
              onClick: (e: any) => e.stopPropagation()
            }, [
              h('div', { class: 'o_notification_header', style: 'padding: 12px; border-bottom: 1px solid #f1f5f9; font-weight: 600; color: #1e293b; font-size: 13px;' }, '今日任务与协同清单'),
              h('ul', { class: 'o_notification_list', style: 'max-height: 300px; overflow-y: auto; padding: 0; margin: 0; list-style: none;' },
                globalActivities.value.length === 0
                  ? [h('div', { class: 'o_notification_empty', style: 'padding: 24px; text-align: center; color: #94a3b8; font-size: 12px;' }, '今天没有待跟进的活动')]
                  : globalActivities.value.map(a => h('li', {
                      class: 'o_notification_item',
                      style: 'cursor: pointer; padding: 12px; border-bottom: 1px solid #f1f5f9; text-align: left; display: flex; flex-direction: column; gap: 4px;',
                      onClick: () => {
                        focusActivityRecord(a, activeClient.value!);
                        showActivities.value = false;
                      }
                    }, [
                      h('div', { style: 'display: flex; justify-content: space-between; align-items: center;' }, [
                        h('span', { style: `font-size: 10px; padding: 2px 6px; border-radius: 4px; color: white; font-weight: bold; background: ${a.status === 'overdue' ? '#ef4444' : (a.status === 'today' ? '#E9A12E' : '#01A299')};` }, a.activity_type_id[1]),
                        h('span', { style: 'font-size: 10px; color: #94a3b8;' }, a.date_deadline)
                      ]),
                      h('div', { style: 'margin-top: 4px; font-weight: 600; font-size: 12px; color: #1e293b;' }, a.summary)
                    ]))
              )
            ]) : null
          ]) : null,

          // User Profile Menu Selector
          isAuthenticated.value ? h('div', {
            class: 'o_user_profile_container',
            onClick: (e: any) => {
              e.stopPropagation();
              showProfileMenu.value = !showProfileMenu.value;
              showNotifications.value = false;
              showCompanyMenu.value = false;
              showDevMenu.value = false;
            }
          }, [
            h('span', { style: 'font-weight: 500;' }, 'Administrator'),
            h('div', { class: 'o_user_avatar' }, 'A'),
            showProfileMenu.value ? h('div', { class: 'o_profile_dropdown', onClick: (e: any) => e.stopPropagation() }, [
              h('a', {
                class: 'o_profile_item',
                onClick: () => {
                  addNotification('User Administrator Profile opened.', 'info');
                  showProfileMenu.value = false;
                }
              }, '👤 My Profile'),
              h('a', {
                class: 'o_profile_item',
                onClick: () => {
                  addNotification('Preferences settings opened.', 'info');
                  showProfileMenu.value = false;
                }
              }, '⚙️ Preferences'),
              h('a', {
                class: 'o_profile_item logout',
                onClick: () => {
                  handleDisconnect();
                  showProfileMenu.value = false;
                }
              }, '🚪 Log Out')
            ]) : null
          ]) : null
        ])
      ]),

      // Login Portal
      !isAuthenticated.value ? h(LoginPortal, { onConnect: handleConnectTrigger }) : null,

      // Main Content Area
      isAuthenticated.value ? h('div', { style: 'flex-grow: 1; display: flex; flex-direction: column; overflow: hidden;' }, [
        showAppSwitcher.value ? h(AppSwitcher, {
          menus: menus.value,
          onSelect: selectApp
        }) : h('div', { style: 'flex-grow: 1; display: flex; flex-direction: column; overflow: hidden;' }, [
          // Control Panel
          h(ControlPanel, {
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
            onCreate: handleCreate,
            onToggleEdit: () => { readonlyMode.value = !readonlyMode.value; },
            onSaveChanges: saveChanges,
            onDiscardChanges: discardChanges,
            onBackToList: () => { activeViewType.value = resolveDefaultViewType(activeAction.value); readonlyMode.value = true; },
            onSetViewType: setViewType,
            onDuplicateRecord: duplicateRecord,
            onArchiveRecord: archiveRecord,
            onDeleteRecord: deleteRecord,
          }),

          // Workspace Render Grid
          h(MainWorkspace, {
            onSelectRecord: (rec: any) => {
              if (rec.actionID) {
                selectSubmenu(rec);
              } else {
                selectPartner(rec);
              }
            }
          })
        ])
      ]) : null,

      // Global portal outlet for stacked dialog pop-ups/wizards
      h(OdooDialogOutlet)
    ]);
  }
};

import { rendererRegistry } from '@odoo/vue-runtime';
import { PremiumGraphRenderer } from './widgets/PremiumGraphRenderer.js';
import { PremiumGanttRenderer } from './widgets/PremiumGanttRenderer.js';
import { PremiumPivotRenderer } from './widgets/PremiumPivotRenderer.js';
import { PremiumMapRenderer } from './widgets/PremiumMapRenderer.js';

rendererRegistry.add('graph', PremiumGraphRenderer);
rendererRegistry.add('gantt', PremiumGanttRenderer);
rendererRegistry.add('pivot', PremiumPivotRenderer);
rendererRegistry.add('map', PremiumMapRenderer);

import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';

createApp(App).use(ElementPlus).mount('#app');
