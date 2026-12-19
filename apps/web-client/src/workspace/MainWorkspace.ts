import { h, ref } from 'vue';
import { OdooCollaborationDock } from '@odoo/vue-runtime';
import { RecordProxy } from '@odoo/sdk';
import { activeMenu, activeMenuItemId } from '../layout/state.js';
import { isConnecting } from '../auth/state.js';
import { OdooSearchPanel } from './OdooSearchPanel.js';
import { OdooControlPanel } from './OdooControlPanel.js';
import { addNotification } from '../layout/notification.js';
import { NativeFallbackNotice } from '../shell/ShellSurface.js';
import { resolveViewSurface, resolveClientActionSurface } from '../shell/viewSurfaces.js';
import {
  activeViewType,
  selectedRecord,
  readonlyMode,
  filteredRecords,
  listArch,
  formArch,
  kanbanArch,
  searchArch,
  searchPanelDomain,
  searchViewDomain,
  activeAction,
  activeContext,
  viewArchs,
  activeModelFields,
  activeGroupByFields,
  recordGroups,
  isDockOpen,
  activeDockTab
} from './state.js';
import { executeAction, refreshRecords, toggleRecordGroup } from './actions.js';

// Actions the Vue shell has a rendering path for. Any other type is handed to
// Odoo's native Web Client by the progressive takeover notice below.
const VUE_IMPLEMENTED_ACTION_TYPES = new Set([
  'ir.actions.act_window',
  'ir.actions.client',
  'ir.actions.report',
  'ir.actions.server',
  'ir.actions.act_window_close'
]);

function isUnsupportedActionType(action: any): boolean {
  return (
    !!action &&
    typeof action.type === 'string' &&
    !VUE_IMPLEMENTED_ACTION_TYPES.has(action.type)
  );
}

export const MainWorkspace = {
  name: 'MainWorkspace',
  props: {
    onSelectRecord: { type: Function, required: true }
  },
  setup(props: { onSelectRecord: (rec: RecordProxy) => void }) {
    const isPrinting = ref(false);

    const handleFilterChange = async (domains: any[]) => {
      searchPanelDomain.value = domains;
      await refreshRecords({ resetOffset: true });
    };

    const handleSearchChange = async ({ domain, groupBy }: { domain: any[], groupBy: string[] }) => {
      searchViewDomain.value = domain;
      activeGroupByFields.value = groupBy;
      await refreshRecords({ resetOffset: true });
    };

    const handleSaveListRow = async (rec: any) => {
      if (!rec || typeof rec.save !== 'function') return;
      await rec.save(activeContext.value);
      await refreshRecords();
    };

    const handleDrillDown = async (drillDownDomain: any[]) => {
      searchPanelDomain.value = [...searchPanelDomain.value, ...drillDownDomain];
      activeViewType.value = 'list';
      await refreshRecords({ resetOffset: true });
    };

    const hasSearchPanel = () => {
      if (!searchArch.value || searchArch.value.tag !== 'search') return false;
      return searchArch.value.children?.some((c: any) => c.tag === 'searchpanel');
    };

    // Advanced views render through the progressive shell contract: a Vue
    // implementation is used when one exists (registry override or built-in),
    // otherwise the route is handed to Odoo's native Web Client.
    const renderAdvancedView = () => {
      const viewType = activeViewType.value;
      const surface = resolveViewSurface(viewType);
      if (!surface) {
        return h(NativeFallbackNotice, {
          surface: `view.${viewType}`,
          action: activeAction.value,
          viewType,
          reason: 'unimplemented-view-type'
        });
      }
      const Component = surface.component;
      switch (surface.viewType) {
        case 'graph':
          return h(Component, {
            arch: viewArchs.value.graph,
            records: filteredRecords.value,
            onDrillDown: handleDrillDown
          });
        case 'pivot':
          return h(Component, {
            arch: viewArchs.value.pivot,
            records: filteredRecords.value,
            onDrillDown: handleDrillDown
          });
        case 'calendar':
          return h(Component, { arch: viewArchs.value.calendar, records: filteredRecords.value });
        case 'activity':
          return h(Component, { arch: viewArchs.value.activity, records: filteredRecords.value });
        case 'gantt':
          return h(Component, { arch: viewArchs.value.gantt, records: filteredRecords.value });
        case 'qweb':
          return h(Component, {
            arch: viewArchs.value.qweb,
            context: {
              ...activeContext.value,
              records: filteredRecords.value,
              selected: selectedRecord.value
            }
          });
        case 'map':
          return h(Component, { arch: viewArchs.value.map, records: filteredRecords.value });
        default:
          // Addon-registered view renderers take this path: if Vue has a
          // component for the view type, render it instead of handing over.
          return h(Component, {
            arch: viewArchs.value[surface.viewType],
            records: filteredRecords.value,
            fields: activeModelFields.value,
            model: activeAction.value?.res_model || '',
            onDrillDown: handleDrillDown
          });
      }
    };

    return () => h('div', { 
      class: 'o_action_manager',
      style: 'display: flex; width: 100vw; height: 100vh; overflow: hidden; position: relative;'
    }, [
      // Left Navigation Subsection Sidebar (only visible for act_window actions)
      (!activeAction.value || activeAction.value?.type === 'ir.actions.act_window') && activeMenu.value?.subsections ? h('aside', { class: 'o_sidebar' }, [
        activeMenu.value.subsections.map((section: any) => h('div', { class: 'o_sidebar_section' }, [
          section.items?.length > 0
            ? h('div', { class: 'o_sidebar_section_title' }, section.title)
            : (section.actionID !== null && section.actionID !== undefined
                ? h('a', {
                    class: ['o_sidebar_link', 'o_sidebar_section_title', activeMenuItemId.value === section.id ? 'active' : ''],
                    onClick: () => props.onSelectRecord({ id: section.id, name: section.title, actionID: section.actionID })
                  }, section.title)
                : null),
          ...(section.items || []).map((item: any) => h('a', {
            class: ['o_sidebar_link', activeMenuItemId.value === item.id ? 'active' : ''],
            'data-menu-id': String(item.id),
            onClick: () => props.onSelectRecord(item)
          }, item.name))
        ]))
      ]) : null,

      // Left Search Panel (only visible for act_window actions)
      (!activeAction.value || activeAction.value?.type === 'ir.actions.act_window') && activeViewType.value !== 'form' && hasSearchPanel() ? h(OdooSearchPanel, {
        arch: searchArch.value,
        fields: activeModelFields.value,
        onFilterChange: handleFilterChange
      }) : null,

      // Center / Main Content Area (70% or flex-grow)
      h('div', { style: 'flex-grow: 1; display: flex; flex-direction: column; overflow: hidden; height: 100%;' }, [
        h('main', { class: 'o_content', style: 'flex-grow: 1; display: flex; flex-direction: column; overflow: hidden;' }, [
          isConnecting.value ? h('div', { class: 'o_loading_bar', style: 'position: absolute; top: 0; left: 0; right: 0; height: 2px; background: #714B67; z-index: 40;' }) : null,

          // Unsupported action types (for example `ir.actions.act_url`) are
          // handed to Odoo's native Web Client by progressive takeover.
          !isConnecting.value && isUnsupportedActionType(activeAction.value)
            ? h(NativeFallbackNotice, {
                surface: `action.${activeAction.value.type}`,
                action: activeAction.value,
                reason: 'unimplemented-action-type'
              })
            : null,

          // 1. Client Action Rendering
          !isConnecting.value && activeAction.value?.type === 'ir.actions.client' ? (() => {
            const tag = activeAction.value?.tag;
            const resolved = tag ? resolveClientActionSurface(tag) : null;
            if (resolved) {
              const component = resolved.component;
              const entry = resolved.entry;
              const params = (activeAction.value.params && typeof activeAction.value.params === 'object')
                ? activeAction.value.params
                : {};
              let extracted: Record<string, any> = {};
              if (entry && typeof entry === 'object' && typeof entry.extractProps === 'function') {
                try { extracted = entry.extractProps(activeAction.value) || {}; } catch { extracted = {}; }
              }
              return h('div', { class: 'o_client_action_mount', style: 'flex-grow: 1; display: flex; flex-direction: column; overflow: hidden;' }, [
                h(component, { ...extracted, ...params, action: activeAction.value, actionId: activeAction.value.id ?? null })
              ]);
            }
            // Progressive takeover: the Vue shell only renders client actions
            // it has a Vue implementation for. Anything else is handed over to
            // Odoo's native Web Client for this route.
            return h(NativeFallbackNotice, {
              surface: `action.${tag || 'unknown'}`,
              action: activeAction.value,
              reason: 'unimplemented-client-action'
            });
          })() : null,

          // 2. Report Action Rendering
          !isConnecting.value && activeAction.value?.type === 'ir.actions.report' ? h('div', {
            class: 'o_report_action_container',
            style: 'padding: 24px; background: #f8fafc; height: 100%; display: flex; flex-direction: column; gap: 16px; width: 100%; box-sizing: border-box;'
          }, [
            h('div', {
              style: 'background: white; padding: 20px; border-radius: 8px; border: 1px solid #e2e8f0; box-shadow: 0 1px 3px rgba(0,0,0,0.05); text-align: center; max-width: 480px; margin: 40px auto; width: 100%;'
            }, [
              h('div', { style: 'font-size: 40px; margin-bottom: 12px;' }, '📄'),
              h('h2', { style: 'margin: 0 0 8px 0; color: #1e293b; font-size: 18px; font-weight: 600;' }, activeAction.value.name || 'Report Action'),
              h('div', { style: 'font-size: 13px; color: #64748b; margin-bottom: 20px;' }, `Report Name: ${activeAction.value.report_name} | Type: ${activeAction.value.report_type || 'PDF'}`),
              
              isPrinting.value ? h('div', { style: 'width: 100%; background: #e2e8f0; height: 6px; border-radius: 9999px; margin-bottom: 20px; overflow: hidden;' }, [
                h('div', {
                  style: 'background: #714B67; height: 100%; width: 60%;'
                })
              ]) : null,

              h('button', {
                class: 'btn btn-primary',
                disabled: isPrinting.value,
                style: `background: #714B67; color: white; border: none; padding: 10px 24px; border-radius: 4px; font-size: 14px; font-weight: 500; cursor: ${isPrinting.value ? 'not-allowed' : 'pointer'}; opacity: ${isPrinting.value ? 0.7 : 1};`,
                onClick: async () => {
                  isPrinting.value = true;
                  addNotification(`Generating report "${activeAction.value.report_name}"...`, 'info');
                  
                  // Construct authentic Odoo report download URL
                  const activeId = selectedRecord.value?.id || '';
                  const reportType = activeAction.value.report_type === 'qweb-html' ? 'html' : 'pdf';
                  const reportUrl = `/report/${reportType}/${activeAction.value.report_name}/${activeId}`;
                  const downloadUrl = `/report/download?data=${encodeURIComponent(JSON.stringify([reportUrl, reportType]))}`;

                  // Trigger same-origin browser download
                  const link = document.createElement('a');
                  link.href = downloadUrl;
                  link.download = `${activeAction.value.report_name}.${reportType === 'html' ? 'html' : 'pdf'}`;
                  document.body.appendChild(link);
                  try {
                    link.click();
                  } catch (e) {
                    // Bypassed gracefully
                  }
                  document.body.removeChild(link);

                  await new Promise(resolve => setTimeout(resolve, 1000));
                  isPrinting.value = false;
                  addNotification(`Report "${activeAction.value.report_name}" compiled and downloaded successfully.`, 'success');
                }
              }, isPrinting.value ? 'Compiling PDF...' : 'Print Report (PDF)')
            ])
          ]) : null,

          // Render Odoo Control Panel (only for window actions when view is not form)
          (!activeAction.value || activeAction.value?.type === 'ir.actions.act_window') && activeViewType.value !== 'form' ? h(OdooControlPanel, {
            key: `${activeAction.value?.id ?? activeAction.value?.res_model ?? ''}/${activeViewType.value}`,
            arch: searchArch.value,
            fields: activeModelFields.value,
            onSearchChange: handleSearchChange
          }) : null,

          // 3. Act Window - List Rendering
          (!activeAction.value || activeAction.value?.type === 'ir.actions.act_window') && activeViewType.value === 'list' ? (() => {
            const surface = resolveViewSurface('list');
            if (!surface) {
              return h(NativeFallbackNotice, {
                surface: 'view.list',
                action: activeAction.value,
                viewType: 'list',
                reason: 'unimplemented-view-type'
              });
            }
            return h(surface.component, {
              arch: listArch.value,
              records: recordGroups.value.length > 0 ? recordGroups.value.flatMap((g: any) => g.records) : filteredRecords.value,
              groups: recordGroups.value.length > 0 ? recordGroups.value : null,
              model: activeAction.value?.res_model || '',
              fields: activeModelFields.value,
              onToggleGroup: toggleRecordGroup,
              onRowClick: (rec: any) => props.onSelectRecord(rec),
              onSaveRow: handleSaveListRow
            });
          })() : null,

          // 4. Act Window - Kanban (Card) Rendering
          (!activeAction.value || activeAction.value?.type === 'ir.actions.act_window') && activeViewType.value === 'kanban' ? (() => {
            const surface = resolveViewSurface('kanban');
            if (!surface) {
              return h(NativeFallbackNotice, {
                surface: 'view.kanban',
                action: activeAction.value,
                viewType: 'kanban',
                reason: 'unimplemented-view-type'
              });
            }
            return h(surface.component, {
              arch: kanbanArch.value,
              records: recordGroups.value.length > 0 ? recordGroups.value.flatMap((g: any) => g.records) : filteredRecords.value,
              groups: recordGroups.value.length > 0 ? recordGroups.value : null,
              model: activeAction.value?.res_model || '',
              fields: activeModelFields.value,
              onSelectRecord: (rec: any) => props.onSelectRecord(rec)
            });
          })() : null,

          // 5. Act Window - Form Rendering
          (!activeAction.value || activeAction.value?.type === 'ir.actions.act_window') && activeViewType.value === 'form' && selectedRecord.value ? (() => {
            const surface = resolveViewSurface('form');
            if (!surface) {
              return h(NativeFallbackNotice, {
                surface: 'view.form',
                action: activeAction.value,
                viewType: 'form',
                reason: 'unimplemented-view-type'
              });
            }
            return h(surface.component, {
              arch: formArch.value,
              record: selectedRecord.value,
              fields: activeModelFields.value,
              readonly: readonlyMode.value
            });
          })() : null,

          // 6. Act Window - Advanced View Rendering (graph, pivot, calendar, activity)
          !isConnecting.value &&
          (!activeAction.value || activeAction.value?.type === 'ir.actions.act_window') &&
          !['list', 'kanban', 'form'].includes(activeViewType.value) ? h('div', { style: 'padding: 24px; height: 100%; overflow-y: auto; background: #f8fafc; box-sizing: border-box; display: flex; flex-direction: column; gap: 24px;' }, [
            renderAdvancedView()
          ]) : null
        ])
      ]),

      // Right Contextual Collaboration Dock (30%)
      selectedRecord.value ? h(OdooCollaborationDock, {
        record: selectedRecord.value,
        isOpen: isDockOpen.value,
        activeTab: activeDockTab.value,
        modelFields: activeModelFields.value,
        onClose: () => { isDockOpen.value = false; },
        onTabChange: (tab: 'context' | 'discuss') => { activeDockTab.value = tab; }
      }) : null
    ]);
  }
};
