import { defineComponent, h, onBeforeUnmount, onMounted, ref } from 'vue';
import { showWarningDialog } from '@odoo/vue-runtime';
import {
  activeClient,
  currentUserName,
  handleDisconnectCleanup,
  isAuthenticated
} from '../auth/state.js';
import { activeCompany, availableCompanies, switchCompany } from '../auth/company.js';
import { activeMenu, menus, showAppSwitcher } from '../layout/state.js';
import {
  addNotification,
  clearAll,
  markAllAsRead,
  notifications,
  unreadCount
} from '../layout/notification.js';
import {
  activeAction,
  activeContext,
  currentLimit,
  currentOffset,
  formArch,
  globalActivities,
  listArch,
  partnerRecords,
  reloadGlobalActivities
} from '../workspace/state.js';
import { executeAction, focusActivityRecord } from '../workspace/actions.js';

/**
 * Vue implementation of the `chrome.navbar` shell surface: waffle/app menu,
 * company switcher, developer menu, notifications, activity center and user
 * profile menu. Rendered through `ShellSurface`, so an addon can replace it via
 * `shellRegistry` or remove it to hand the page over to Odoo's native shell.
 */
export const NavbarSurface = defineComponent({
  name: 'NavbarSurface',
  props: {
    onSelectApp: { type: Function, default: null }
  },
  setup(props: { onSelectApp: ((app: any) => any) | null }) {
    const showNotifications = ref(false);
    const showActivities = ref(false);
    const showCompanyMenu = ref(false);
    const showProfileMenu = ref(false);
    const showDevMenu = ref(false);

    const closeMenus = () => {
      showNotifications.value = false;
      showActivities.value = false;
      showCompanyMenu.value = false;
      showProfileMenu.value = false;
      showDevMenu.value = false;
    };

    onMounted(() => {
      if (typeof window !== 'undefined') {
        window.addEventListener('click', closeMenus);
      }
    });

    onBeforeUnmount(() => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('click', closeMenus);
      }
    });

    const handleDisconnect = () => {
      handleDisconnectCleanup(() => {
        menus.value = [];
        activeMenu.value = null;
        activeAction.value = null;
        partnerRecords.splice(0, partnerRecords.length);
      });
    };

    return () => h('header', { class: 'o_main_navbar' }, [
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
              props.onSelectApp?.(menus.value[0]);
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
                showWarningDialog({
                  title: 'Active Views AST Info',
                  message: JSON.stringify({
                    listArch: listArch.value,
                    formArch: formArch.value,
                  }, null, 2),
                });
                showDevMenu.value = false;
              }
            }, '🖨️ View Fields AST Metadata'),
            h('a', {
              class: 'o_dev_item',
              onClick: () => {
                showWarningDialog({
                  title: 'Context State Dump',
                  message: JSON.stringify({
                    activeContext: activeContext.value,
                    company_id: activeCompany.value.id,
                    limit: currentLimit.value,
                    offset: currentOffset.value,
                  }, null, 2),
                });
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
          h('span', { style: 'font-weight: 500;' }, currentUserName.value),
          h('div', { class: 'o_user_avatar' }, (currentUserName.value || 'A').charAt(0).toUpperCase()),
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
    ]);
  }
});
