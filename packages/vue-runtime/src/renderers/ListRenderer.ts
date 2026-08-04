import { defineComponent, h, inject, ref, computed, watch, onUnmounted } from 'vue';
import { componentRegistry } from '../registry.js';
import { ACTION_MANAGER_KEY } from '../di.js';
import { resolveFieldWidget } from './index.js';
import { Expression, RecordProxy } from '@odoo/sdk';
import { OdooActivityBeacon } from '../components/OdooActivityBeacon.js';

const parseContext = (contextStr: string): Record<string, any> => {
  if (!contextStr) return {};
  try {
    const cleanStr = contextStr.trim();
    if (cleanStr.startsWith('{') && cleanStr.endsWith('}')) {
      const content = cleanStr.slice(1, -1);
      const parts = content.split(',');
      const result: Record<string, any> = {};
      parts.forEach(part => {
        const kv = part.split(':');
        if (kv.length === 2) {
          const key = kv[0].trim().replace(/['"]/g, '');
          const val = kv[1].trim().replace(/['"]/g, '');
          result[key] = val;
        }
      });
      return result;
    }
  } catch (e) {
    // ignore
  }
  const match = contextStr.match(/['"]default_display_type['"]\s*:\s*['"]([^'"]+)['"]/);
  if (match) {
    return { default_display_type: match[1] };
  }
  return {};
};

export const ListRenderer = defineComponent({
  props: {
    arch: { type: Object, required: true },
    records: { type: Array, required: true },
    model: { type: String, required: false }
  },
  setup(props) {
    const actionManager = inject(ACTION_MANAGER_KEY, null) as any;
    const activeRowId = ref<number | null>(null);

    const selectedIds = ref<Set<number | string>>(new Set());
    const columnVisibility = ref<Record<string, boolean>>({});
    const showCogPopover = ref(false);

    // Watch arch to populate columnVisibility
    watch(() => props.arch, (newArch) => {
      if (!newArch) return;
      const newVisibility: Record<string, boolean> = {};
      (newArch.children || []).forEach((child: any) => {
        if (child.tag === 'field') {
          const name = child.attrs?.name;
          if (name) {
            if (child.attrs?.optional === 'hide') {
              newVisibility[name] = false;
            } else {
              newVisibility[name] = true;
            }
          }
        }
      });
      columnVisibility.value = newVisibility;
    }, { immediate: true });

    // Handle close cog on external click
    if (typeof window !== 'undefined') {
      const closePopover = () => {
        showCogPopover.value = false;
      };
      window.addEventListener('click', closePopover);
      onUnmounted(() => {
        window.removeEventListener('click', closePopover);
      });
    }

    const isAllSelected = computed(() => {
      if (!props.records || props.records.length === 0) return false;
      return props.records.every((rec: any) => selectedIds.value.has(rec.id));
    });

    const toggleSelectAll = () => {
      const newSet = new Set(selectedIds.value);
      if (isAllSelected.value) {
        newSet.clear();
      } else {
        props.records.forEach((rec: any) => {
          newSet.add(rec.id);
        });
      }
      selectedIds.value = newSet;
    };

    const toggleSelectRecord = (id: number | string) => {
      const newSet = new Set(selectedIds.value);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      selectedIds.value = newSet;
    };

    // Find the optional <header> elements
    const archHeader = computed(() => {
      return (props.arch?.children || []).find((child: any) => child.tag === 'header');
    });

    // Parse and compile decoration expressions in advance
    const decorations = computed(() => {
      const attrs = props.arch?.attrs || {};
      const list: { class: string; ast: any }[] = [];

      for (const [key, value] of Object.entries(attrs)) {
        if (key.startsWith('decoration-') && typeof value === 'string') {
          const dec = key.slice('decoration-'.length);
          let className = '';
          switch (dec) {
            case 'danger': className = 'text-red-600 font-medium'; break;
            case 'success': className = 'text-green-600 font-medium'; break;
            case 'warning': className = 'text-amber-600 font-medium'; break;
            case 'info': className = 'text-blue-600 font-medium'; break;
            case 'muted': className = 'text-slate-400 italic'; break;
            case 'bf': className = 'font-bold'; break;
            case 'it': className = 'italic'; break;
            default: className = `o_decoration_${dec}`;
          }

          try {
            const ast = Expression.parse(value);
            list.push({ class: className, ast });
          } catch (e) {
            console.warn(`Failed to parse list decoration: ${key}="${value}"`, e);
          }
        }
      }
      return list;
    });

    const getRecordEnv = (rec: any) => {
      return new Proxy({}, {
        get: (_, prop: string) => {
          if (typeof prop === 'string') {
            return rec?.get ? rec.get(prop) : rec?.[prop];
          }
          return undefined;
        }
      });
    };

    const getRowClasses = (rec: any) => {
      const classes: string[] = [];
      const env = getRecordEnv(rec);

      for (const item of decorations.value) {
        try {
          const matched = Expression.evaluate(item.ast, env);
          if (matched) {
            classes.push(item.class);
          }
        } catch (e) {
          // ignore
        }
      }
      return classes.join(' ');
    };

    return () => {
      const archFields = (props.arch?.children || []).filter((child: any) => {
        if (child.tag !== 'field') return false;
        const name = child.attrs?.name;
        return columnVisibility.value[name] !== false;
      });

      const getRecordValues = (rec: any): Record<string, any> => {
        if (!rec) return {};
        if (typeof rec.toRawJSON === 'function') {
          return rec.toRawJSON();
        }
        return rec._data || rec.data || rec;
      };

      const firstRec = props.records && (props.records[0] as any);
      const firstValues = getRecordValues(firstRec);
      const hasActivityField = !!(firstValues && ('activity_ids' in firstValues || 'activity_state' in firstValues));

      const editable = props.arch?.attrs?.editable;

      // Selection Header (checkbox cell at the start of header)
      const selectAllTh = h('th', { class: 'p-3 text-left w-10 border-b border-slate-200 o_list_select_all_cell' }, h('input', {
        type: 'checkbox',
        checked: isAllSelected.value,
        onChange: toggleSelectAll,
        class: 'o_list_select_all cursor-pointer rounded border-slate-300 text-purple-600 focus:ring-purple-500'
      }));

      // Cog / Settings cell at the top right of header
      const cogTh = h('th', { class: 'p-3 text-right w-10 border-b border-slate-200 relative o_list_cog_cell' }, [
        h('span', {
          class: 'cursor-pointer select-none text-slate-500 hover:text-slate-700 o_list_cog_trigger',
          onClick: (e: MouseEvent) => {
            e.stopPropagation();
            showCogPopover.value = !showCogPopover.value;
          }
        }, '⚙️'),
        showCogPopover.value && h('div', {
          class: 'absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded shadow-lg p-3 z-50 text-left min-w-[150px] o_list_cog_popover',
          onClick: (e: MouseEvent) => e.stopPropagation()
        }, [
          h('div', { class: 'text-xs font-semibold text-slate-500 mb-2' }, 'Columns'),
          ...(props.arch?.children || [])
            .filter((child: any) => child.tag === 'field' && (child.attrs?.optional === 'show' || child.attrs?.optional === 'hide'))
            .map((child: any) => {
              const name = child.attrs.name;
              const label = child.attrs.string || name;
              return h('label', { class: 'flex items-center space-x-2 text-sm text-slate-700 cursor-pointer mb-1' }, [
                h('input', {
                  type: 'checkbox',
                  checked: columnVisibility.value[name] !== false,
                  onChange: () => {
                    columnVisibility.value = {
                      ...columnVisibility.value,
                      [name]: !columnVisibility.value[name]
                    };
                  },
                  class: 'rounded border-slate-300 text-purple-600 focus:ring-purple-500'
                }),
                h('span', null, label)
              ]);
            })
        ])
      ]);

      const thVNodes = [
        selectAllTh,
        ...archFields.map((f: any, colIndex: number) => {
          const isSticky = colIndex === 0;
          return h('th', { class: `p-3 text-left font-semibold text-slate-700 border-b border-slate-200 ${isSticky ? 'o_sticky_first_col' : ''}` }, f.attrs?.string || f.attrs?.name || '');
        }),
        hasActivityField ? h('th', { class: 'p-3 text-left font-semibold text-slate-700 border-b border-slate-200 w-12 o_list_activity_header' }, '待办') : null,
        cogTh
      ].filter(Boolean);

      const trHeader = h('tr', { class: 'bg-slate-50' }, thVNodes);
      const thead = h('thead', null, [trHeader]);

      const rowVNodes = (props.records || []).map((rec: any) => {
        const isRowActive = editable && activeRowId.value === rec.id;

        const displayType = rec.get ? rec.get('display_type') : rec.display_type;
        const isSection = displayType === 'line_section';
        const isNote = displayType === 'line_note';

        if (isSection || isNote) {
          const inlineInput = h('input', {
            type: 'text',
            value: rec.get ? rec.get('name') : (rec.name || ''),
            onInput: (e: Event) => {
              const target = e.target as HTMLInputElement;
              if (rec.set) {
                rec.set('name', target.value);
              } else {
                rec.name = target.value;
              }
            },
            class: `w-full bg-transparent focus:outline-none border-b border-transparent focus:border-purple-300 px-2 py-1 ${
              isSection ? 'font-bold text-[#714B67]' : 'italic text-slate-500'
            }`,
            style: isSection ? 'color: #714B67; font-weight: bold;' : 'color: #64748b; font-style: italic;'
          });

          const specialClass = isSection ? 'o_is_line_section bg-[#f8fafc]' : 'o_is_line_note bg-white text-slate-500 italic';
          const specialTd = h('td', {
            colspan: 100,
            class: 'p-3 border-b border-slate-100',
            style: isSection ? 'background-color: #f8fafc; color: #714B67;' : ''
          }, [inlineInput]);

          return h('tr', {
            class: `o_hover_lift ${specialClass}`,
            style: 'cursor: pointer; transition: background-color 0.15s;',
            onClick: () => {
              if (editable) {
                activeRowId.value = rec.id;
              }
            }
          }, [specialTd]);
        }

        const tdVNodes = archFields.map((f: any, colIndex: number) => {
          const fieldName = f.attrs.name;
          const isSticky = colIndex === 0;
          const cellClass = `p-3 border-b border-slate-100 ${isSticky ? 'o_sticky_first_col' : ''}`;

          if (editable) {
            const widgetName = resolveFieldWidget(fieldName, rec, f.attrs, 'list');
            const widgetComp = componentRegistry.has(widgetName) ? componentRegistry.get(widgetName) : componentRegistry.get('char');
            return h('td', { class: cellClass }, h(widgetComp, {
              record: rec,
              name: fieldName,
              readonly: !isRowActive
            }));
          } else {
            const cellVal = rec?.get ? rec.get(fieldName) : (rec[fieldName] || '');
            return h('td', { class: cellClass }, h('span', { class: 'o_cell_value' }, String(cellVal)));
          }
        });

        const recordCheckboxTd = h('td', { class: 'p-3 border-b border-slate-100 w-10 o_list_record_selector_cell' }, h('input', {
          type: 'checkbox',
          checked: selectedIds.value.has(rec.id),
          onChange: (e: Event) => {
            e.stopPropagation();
            toggleSelectRecord(rec.id);
          },
          onClick: (e: Event) => e.stopPropagation(),
          class: 'o_list_record_selector cursor-pointer rounded border-slate-300 text-purple-600 focus:ring-purple-500'
        }));

        const emptyEndTd = h('td', { class: 'p-3 border-b border-slate-100 w-10' }, '');

        const recValues = getRecordValues(rec);
        const recActivities = rec.get ? rec.get('activity_ids') : (recValues ? recValues.activity_ids : null);
        const recActivityState = rec.get ? rec.get('activity_state') : (recValues ? recValues.activity_state : null);

        const activityTd = hasActivityField ? h('td', { class: 'p-3 border-b border-slate-100 w-12 o_list_activity_cell' }, [
          h(OdooActivityBeacon, {
            record: rec,
            activity: recActivities && recActivities.length > 0 ? {
              id: recActivities[0],
              summary: '待办事项',
              date_deadline: '今天',
              status: recActivityState || 'today'
            } : null,
            onActionCompleted: () => { console.log('List Activity Completed'); }
          })
        ]) : null;

        const rowTdVNodes = [
          recordCheckboxTd,
          ...tdVNodes,
          activityTd,
          emptyEndTd
        ].filter(Boolean);

        const decorationClasses = getRowClasses(rec);
        const rowClass = [
          decorationClasses,
          'o_hover_lift',
          isRowActive ? 'o_selected_row bg-purple-50/50' : 'hover:bg-slate-50/50'
        ].filter(Boolean).join(' ');

        const hasUncompletedActivity = hasActivityField && recActivities && recActivities.length > 0;
        const rowStyle = isRowActive
          ? 'cursor: pointer; transition: background-color 0.15s;'
          : (hasUncompletedActivity ? 'cursor: pointer; transition: background-color 0.15s; background-color: #fffbeb;' : 'cursor: pointer; transition: background-color 0.15s;');

        return h('tr', {
          class: rowClass,
          style: rowStyle,
          onClick: () => {
            if (editable) {
              activeRowId.value = rec.id;
            } else if (actionManager) {
              actionManager.doAction({
                name: 'Edit Relation Record',
                res_model: 'sub.model',
                type: 'ir.actions.act_window',
                views: [[false, 'form']],
                target: 'new',
                res_id: rec.id
              });
            }
          }
        }, rowTdVNodes);
      });

      const tbody = h('tbody', null, rowVNodes);

      // Helper to compute aggregates
      const computeAggregate = (f: any) => {
        const name = f.attrs?.name;
        if (!name) return null;

        const sumAttr = f.attrs?.sum;
        const avgAttr = f.attrs?.avg;
        const maxAttr = f.attrs?.max;
        const minAttr = f.attrs?.min;

        if (!sumAttr && !avgAttr && !maxAttr && !minAttr) {
          return null;
        }

        const normalRecords = (props.records || []).filter((rec: any) => {
          const displayType = rec.get ? rec.get('display_type') : rec.display_type;
          return displayType !== 'line_section' && displayType !== 'line_note';
        });

        if (normalRecords.length === 0) {
          return { label: sumAttr || avgAttr || maxAttr || minAttr || '', value: 0 };
        }

        if (sumAttr) {
          const total = normalRecords.reduce((acc: number, rec: any) => {
            const val = rec.get ? rec.get(name) : rec[name];
            const num = Number(val);
            return acc + (isNaN(num) ? 0 : num);
          }, 0);
          return {
            label: typeof sumAttr === 'string' && sumAttr !== 'true' && sumAttr !== '' ? sumAttr : 'Sum',
            value: total
          };
        }

        if (avgAttr) {
          const total = normalRecords.reduce((acc: number, rec: any) => {
            const val = rec.get ? rec.get(name) : rec[name];
            const num = Number(val);
            return acc + (isNaN(num) ? 0 : num);
          }, 0);
          const avg = total / normalRecords.length;
          return {
            label: typeof avgAttr === 'string' && avgAttr !== 'true' && avgAttr !== '' ? avgAttr : 'Avg',
            value: avg
          };
        }

        if (maxAttr) {
          const values = normalRecords.map((rec: any) => {
            const val = rec.get ? rec.get(name) : rec[name];
            return Number(val);
          }).filter(v => !isNaN(v));
          const max = values.length > 0 ? Math.max(...values) : 0;
          return {
            label: typeof maxAttr === 'string' && maxAttr !== 'true' && maxAttr !== '' ? maxAttr : 'Max',
            value: max
          };
        }

        if (minAttr) {
          const values = normalRecords.map((rec: any) => {
            const val = rec.get ? rec.get(name) : rec[name];
            return Number(val);
          }).filter(v => !isNaN(v));
          const min = values.length > 0 ? Math.min(...values) : 0;
          return {
            label: typeof minAttr === 'string' && minAttr !== 'true' && minAttr !== '' ? minAttr : 'Min',
            value: min
          };
        }

        return null;
      };

      const hasAnyAggregate = archFields.some((f: any) => {
        return f.attrs?.sum || f.attrs?.avg || f.attrs?.max || f.attrs?.min;
      });

      let tfoot = null;
      if (hasAnyAggregate) {
        const footerCells = [];

        // Cell 0 spans checkbox column and the first field (colspan=2)
        const firstField = archFields[0];
        const firstAgg = firstField ? computeAggregate(firstField) : null;
        const firstCellContent = firstAgg ? `${firstAgg.label}: ${firstAgg.value}` : '';

        footerCells.push(h('td', {
          colspan: 2,
          class: 'p-3 text-right o_list_footer_cell',
          style: 'border-top: 1px solid #e2e8f0; border-bottom: 3px double #cbd5e1; font-weight: 600; text-align: right;'
        }, firstCellContent));

        // For subsequent columns, render individual cells
        for (let i = 1; i < archFields.length; i++) {
          const f = archFields[i];
          const agg = computeAggregate(f);
          const content = agg ? `${agg.label}: ${agg.value}` : '';
          footerCells.push(h('td', {
            class: 'p-3 text-right o_list_footer_cell',
            style: 'border-top: 1px solid #e2e8f0; border-bottom: 3px double #cbd5e1; font-weight: 600; text-align: right;'
          }, content));
        }

        // Activity column (empty footer cell)
        if (hasActivityField) {
          footerCells.push(h('td', {
            class: 'p-3 text-right o_list_footer_cell w-12',
            style: 'border-top: 1px solid #e2e8f0; border-bottom: 3px double #cbd5e1; font-weight: 600;'
          }, ''));
        }

        // Cog column (last cell)
        footerCells.push(h('td', {
          class: 'p-3 text-right o_list_footer_cell w-10',
          style: 'border-top: 1px solid #e2e8f0; border-bottom: 3px double #cbd5e1; font-weight: 600; text-align: right;'
        }, ''));

        tfoot = h('tfoot', { class: 'o_list_footer' }, [
          h('tr', null, footerCells)
        ]);
      }

      const tableChildren = [thead, tbody];
      if (tfoot) {
        tableChildren.push(tfoot);
      }

      const tableVNode = h('table', { class: 'o_list_view o_subview_list w-full border-collapse' }, tableChildren);

      // Sub-list Controls (from <control> children tag inside arch.children)
      const controlNode = (props.arch?.children || []).find((child: any) => child.tag === 'control');
      const controlPanelVNode = controlNode
        ? h('div', { class: 'o_list_buttons p-3 border-t border-slate-200 flex items-center space-x-2 bg-slate-50/50 o_list_controls' }, 
            (controlNode.children || [])
              .filter((child: any) => child.tag === 'create')
              .map((btn: any) => {
                return h('button', {
                  type: 'button',
                  class: 'o_list_control_button px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded shadow-sm focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors',
                  onClick: () => {
                    const modelName = props.model || (props.records as any[])[0]?.modelName;
                    if (!modelName) {
                      throw new Error("Odoo Semantic Compatibility SDK Error: Missing active model context. Records array is empty and no model prop was supplied to ListRenderer.");
                    }
                    const ctx = parseContext(btn.attrs?.context);
                    const defaultDisplayType = ctx.default_display_type;
                    const newRec = new RecordProxy(modelName, {
                      id: -Date.now(),
                      display_type: defaultDisplayType,
                      name: ''
                    });
                    props.records.push(newRec);
                  }
                }, btn.attrs?.string || 'Add Line');
              })
          )
        : null;

      // Batch Action bar / Selection header VNode
      const selectionHeaderVNode = selectedIds.value.size > 0 && archHeader.value
        ? h('header', { class: 'o_list_selection_header sticky top-0 left-0 right-0 bg-purple-50 border-b border-purple-200 p-3 flex items-center space-x-2 z-40 transition-all duration-300 shadow-sm' }, [
            h('span', { class: 'text-sm font-medium text-purple-700 mr-4' }, `${selectedIds.value.size} selected`),
            ...archHeader.value.children.map((btn: any) => {
              if (btn.tag === 'button') {
                return h('button', {
                  class: 'o_list_header_button px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-sm font-medium rounded shadow-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 transition-colors',
                  onClick: () => {
                    if (actionManager) {
                      actionManager.doAction({
                        type: 'ir.actions.act_window_close',
                        name: btn.attrs?.string || btn.attrs?.name
                      });
                    }
                  }
                }, btn.attrs?.string || btn.attrs?.name || '');
              }
              return null;
            }).filter(Boolean)
          ])
        : null;

      const children = [];
      if (selectionHeaderVNode) {
        children.push(selectionHeaderVNode);
      }
      children.push(tableVNode);
      if (controlPanelVNode) {
        children.push(controlPanelVNode);
      }

      return h('div', { class: 'o_list_renderer_container relative' }, children);
    };
  }
});
