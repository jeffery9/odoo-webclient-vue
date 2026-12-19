import { computed, defineComponent, getCurrentInstance, h, ref, watch } from 'vue';
import { ElButton, ElCheckbox, ElPopover, ElTable, ElTableColumn } from 'element-plus';
import {
  ACTION_MANAGER_KEY,
  OdooActivityBeacon,
  collaborationRegistry,
  componentRegistry,
  formatFieldValue,
  modelFieldRegistry,
  parseFieldOptions,
  resolveFieldWidget,
  showWarningDialog
} from '@odoo/vue-runtime';
import { Expression, Modifier, RecordProxy } from '@odoo/sdk';

const AGGREGATE_LABELS: Record<string, string> = {
  sum: 'Sum',
  avg: 'Avg',
  max: 'Max',
  min: 'Min',
  count: 'Count'
};

const declaredOrDefault = (key: string, declared: Set<string>): boolean => {
  if (declared.size === 0) return true;
  return key === 'record' || key === 'name' || key === 'readonly' || declared.has(key);
};

const parseContext = (contextStr: string): Record<string, any> => {
  if (!contextStr) return {};
  try {
    const clean = contextStr.trim();
    if (!clean.startsWith('{') || !clean.endsWith('}')) return {};
    const result: Record<string, any> = {};
    for (const part of clean.slice(1, -1).split(',')) {
      const pair = part.split(':');
      if (pair.length !== 2) continue;
      result[pair[0].trim().replace(/['"]/g, '')] = pair[1].trim().replace(/['"]/g, '');
    }
    return result;
  } catch (_error) {
    return {};
  }
};

/**
 * Element Plus-backed Odoo list renderer.
 *
 * ElTable owns the composite table structure (header, rows, selection, footer
 * and column layout). Odoo semantics stay in the wrapper: arch fields, field
 * widgets, decorations, grouping, aggregates, editable rows and batch actions
 * are all resolved exactly as in the runtime renderer.
 */
export const PremiumListRenderer = defineComponent({
  name: 'PremiumListRenderer',
  props: {
    arch: { type: Object, required: true },
    records: { type: Array, required: true },
    model: { type: String, required: false },
    fields: { type: Object, default: () => ({}) },
    groups: { type: Array, default: null },
    onToggleGroup: { type: Function, default: null },
    onSaveRow: { type: Function, default: null },
    onDiscardRow: { type: Function, default: null }
  },
  emits: ['rowClick'],
  setup(props: any, { emit }) {
    const instance = getCurrentInstance() as any;
    const actionManager = (instance?.provides?.[ACTION_MANAGER_KEY as any] ||
      instance?.appContext?.provides?.[ACTION_MANAGER_KEY as any] || null) as any;
    const activeRowId = ref<number | string | null>(null);
    const selectedIds = ref<Set<number | string>>(new Set());
    const columnVisibility = ref<Record<string, boolean>>({});

    watch(() => props.arch, (arch: any) => {
      const visibility: Record<string, boolean> = {};
      for (const child of arch?.children || []) {
        if (child?.tag !== 'field' || !child.attrs?.name) continue;
        visibility[child.attrs.name] = child.attrs.optional !== 'hide';
      }
      columnVisibility.value = visibility;
    }, { immediate: true });

    const getRecordValues = (rec: any): Record<string, any> => {
      if (!rec) return {};
      if (typeof rec.toRawJSON === 'function') return rec.toRawJSON();
      return rec._data || rec.data || rec;
    };

    const isColumnInvisible = (fieldNode: any): boolean => {
      const expr = fieldNode?.attrs?.column_invisible;
      if (expr === undefined || expr === null) return false;
      const source = String(expr).trim();
      if (!source || source === '0' || source === 'false' || source === 'False') return false;
      if (source === '1' || source === 'true' || source === 'True') return true;
      try {
        const compiled = Modifier.compile({ invisible: source });
        return Boolean(Modifier.evaluate(compiled, props.records?.[0] as any, {}).invisible);
      } catch (_error) {
        return false;
      }
    };

    const archFields = computed(() => (props.arch?.children || []).filter((child: any) => {
      if (child?.tag !== 'field' || !child.attrs?.name) return false;
      return !isColumnInvisible(child) && columnVisibility.value[child.attrs.name] !== false;
    }));

    const hasActivityField = computed(() => {
      const values = getRecordValues(props.records?.[0]);
      return Boolean(values && ('activity_ids' in values || 'activity_state' in values));
    });

    const editable = computed(() => Boolean(props.arch?.attrs?.editable));
    const columnCount = computed(() => archFields.value.length + 2 + (hasActivityField.value ? 1 : 0));

    const isAllSelected = computed(() =>
      Boolean(props.records?.length) && props.records.every((rec: any) => selectedIds.value.has(rec.id))
    );

    const toggleSelectAll = () => {
      const next = new Set(selectedIds.value);
      if (isAllSelected.value) next.clear();
      else props.records.forEach((rec: any) => next.add(rec.id));
      selectedIds.value = next;
    };

    const toggleSelectRecord = (id: number | string) => {
      const next = new Set(selectedIds.value);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      selectedIds.value = next;
    };

    const getFieldMeta = (name: string): Record<string, any> => {
      const provided = props.fields?.[name];
      if (provided) return provided;
      const key = props.model ? `${props.model}/${name}` : '';
      return (key && modelFieldRegistry.has(key) ? modelFieldRegistry.get(key) : {}) as Record<string, any>;
    };

    const decorations = computed(() => {
      const list: Array<{ className: string; ast: any }> = [];
      for (const [key, value] of Object.entries(props.arch?.attrs || {})) {
        if (!key.startsWith('decoration-') || typeof value !== 'string') continue;
        const dec = key.slice('decoration-'.length);
        const className = ({
          danger: 'text-red-600 font-medium',
          success: 'text-green-600 font-medium',
          warning: 'text-amber-600 font-medium',
          info: 'text-blue-600 font-medium',
          muted: 'text-slate-400 italic',
          bf: 'font-bold',
          it: 'italic'
        } as Record<string, string>)[dec] || `o_decoration_${dec}`;
        try {
          list.push({ className, ast: Expression.parse(value) });
        } catch (_error) {
          // Malformed decorations are ignored, matching the runtime renderer.
        }
      }
      return list;
    });

    const getRowClasses = (rec: any): string => {
      const env = new Proxy({}, {
        get: (_target, prop: string) => rec?.get ? rec.get(prop) : rec?.[prop]
      });
      return decorations.value.filter((item) => {
        try {
          return Boolean(Expression.evaluate(item.ast, env));
        } catch (_error) {
          return false;
        }
      }).map((item) => item.className).join(' ');
    };

    const getServerAggregate = (field: any, aggregates?: Record<string, any>) => {
      const name = field?.attrs?.name;
      if (!name || !aggregates) return null;
      const operations = Object.keys(AGGREGATE_LABELS).filter((operation) =>
        field.attrs?.[operation] !== undefined && field.attrs?.[operation] !== ''
      );
      if (operations.length === 0) {
        const fallback = props.fields?.[name]?.group_operator;
        if (fallback && AGGREGATE_LABELS[fallback]) operations.push(fallback);
      }
      for (const operation of operations) {
        const key = `${name}:${operation}`;
        if (!Object.prototype.hasOwnProperty.call(aggregates, key)) continue;
        const attr = field.attrs?.[operation];
        const label = typeof attr === 'string' && attr !== 'true' && attr !== '1' && attr !== ''
          ? attr
          : AGGREGATE_LABELS[operation];
        return { label, value: aggregates[key], meta: props.fields?.[name] || {} };
      }
      return null;
    };

    const formatAggregate = (aggregate: { label: string; value: any; meta: any }): string =>
      `${aggregate.label}: ${formatFieldValue(aggregate.value, aggregate.meta)}`;

    const groupHasAggregate = (group: any): boolean =>
      archFields.value.some((field: any) => Boolean(getServerAggregate(field, group?.aggregates)));

    const tableRows = computed(() => {
      const groups = Array.isArray(props.groups) ? props.groups : null;
      if (!groups) return props.records || [];
      const rows: any[] = [];
      const appendGroupRows = (list: any[], depth: number) => {
        for (const group of list) {
          rows.push({ __group: group, __depth: depth });
          if (group.unfolded) {
            if (Array.isArray(group.children) && group.children.length) appendGroupRows(group.children, depth + 1);
            for (const rec of group.records || []) rows.push(rec);
          }
          if (groupHasAggregate(group)) rows.push({ __groupFooter: group, __depth: depth });
        }
      };
      appendGroupRows(groups, 0);
      return rows;
    });

    const hasAnyAggregate = computed(() => archFields.value.some((field: any) =>
      Boolean(field.attrs?.sum || field.attrs?.avg || field.attrs?.max || field.attrs?.min)
    ));

    const computeAggregate = (field: any) => {
      const name = field?.attrs?.name;
      if (!name) return null;
      const records = (props.records || []).filter((rec: any) => {
        const displayType = rec?.get ? rec.get('display_type') : rec?.display_type;
        return displayType !== 'line_section' && displayType !== 'line_note';
      });
      const values = () => records.map((rec: any) => Number(rec?.get ? rec.get(name) : rec?.[name]))
        .filter((value: number) => !Number.isNaN(value));
      const labelFor = (raw: any, fallback: string) =>
        typeof raw === 'string' && raw !== 'true' && raw !== '' ? raw : fallback;
      if (field.attrs?.sum) {
        return { label: labelFor(field.attrs.sum, 'Sum'), value: values().reduce((a: number, b: number) => a + b, 0) };
      }
      if (field.attrs?.avg) {
        const all = values();
        return { label: labelFor(field.attrs.avg, 'Avg'), value: all.length ? all.reduce((a: number, b: number) => a + b, 0) / all.length : 0 };
      }
      if (field.attrs?.max) {
        const all = values();
        return { label: labelFor(field.attrs.max, 'Max'), value: all.length ? Math.max(...all) : 0 };
      }
      if (field.attrs?.min) {
        const all = values();
        return { label: labelFor(field.attrs.min, 'Min'), value: all.length ? Math.min(...all) : 0 };
      }
      return null;
    };

    const summaryMethod = ({ columns }: any) => columns.map((_column: any, index: number) => {
      if (index === 0) {
        const field = archFields.value[0];
        const aggregate = field ? computeAggregate(field) : null;
        return aggregate ? `${aggregate.label}: ${aggregate.value}` : '';
      }
      const field = archFields.value[index - 1];
      const aggregate = field ? computeAggregate(field) : null;
      return aggregate ? `${aggregate.label}: ${aggregate.value}` : '';
    });

    const spanMethod = ({ row, columnIndex }: any) => {
      if (row?.__group || row?.__groupFooter) {
        return columnIndex === 0
          ? { colspan: columnCount.value, rowspan: 1 }
          : { colspan: 0, rowspan: 0 };
      }
      return { colspan: 1, rowspan: 1 };
    };

    const rowClassName = ({ row }: any) => {
      if (row?.__group) return 'o_group_header cursor-pointer bg-slate-100';
      if (row?.__groupFooter) return 'o_group_footer bg-slate-50';
      const collab = collaborationRegistry.evaluateRowDecorators(row, hasActivityField.value);
      return [
        getRowClasses(row),
        collab.class,
        'o_hover_lift',
        activeRowId.value === row.id ? 'o_selected_row bg-purple-50/50' : ''
      ].filter(Boolean).join(' ');
    };

    const handleRowClick = (row: any, _column: any, event?: MouseEvent) => {
      if (row?.__group) {
        if (typeof props.onToggleGroup === 'function') props.onToggleGroup(row.__group);
        return;
      }
      if (row?.__groupFooter) return;
      if (editable.value) {
        activeRowId.value = row.id;
        return;
      }
      const target = event?.target as HTMLElement | null | undefined;
      if (target?.closest('button, a, input, label, .o_field_many2one, .o_list_record_selector_cell')) return;
      emit('rowClick', row);
    };

    const handleDiscardRow = (rec: any) => {
      if (typeof props.onDiscardRow === 'function') props.onDiscardRow(rec);
      else if (typeof rec?.discard === 'function') rec.discard();
      activeRowId.value = null;
    };

    const handleSaveRow = async (rec: any) => {
      try {
        if (typeof props.onSaveRow === 'function') await props.onSaveRow(rec);
        else if (typeof rec?.save === 'function' && rec.isDirty) await rec.save();
        activeRowId.value = null;
      } catch (error: any) {
        showWarningDialog({ title: '⚠️ Save Error', message: error?.message || String(error) });
      }
    };

    const renderWidget = (widgetName: string, rec: any, fieldNode: any, readonly: boolean) => {
      const widgetComp = componentRegistry.has(widgetName)
        ? componentRegistry.get(widgetName)
        : componentRegistry.get('char');
      const fieldName = fieldNode.attrs?.name || '';
      const fieldMeta = getFieldMeta(fieldName);
      const candidates: Record<string, any> = {
        record: rec,
        name: fieldName,
        readonly,
        selection: fieldMeta.selection || [],
        options: parseFieldOptions(fieldNode.attrs?.options),
        relation: fieldNode.attrs?.relation || fieldMeta.relation || ''
      };
      const declared = new Set(Object.keys((widgetComp as any)?.props || {}));
      const widgetProps: Record<string, any> = {};
      for (const [key, value] of Object.entries(candidates)) {
        if (declaredOrDefault(key, declared)) widgetProps[key] = value;
      }
      return h(widgetComp, widgetProps);
    };

    const renderFieldCell = (rec: any, fieldNode: any) => {
      const fieldName = fieldNode.attrs?.name || '';
      const fieldMeta = getFieldMeta(fieldName);
      if (editable.value && activeRowId.value === rec.id) {
        const widgetName = resolveFieldWidget(fieldName, rec, fieldNode.attrs, 'list', '', fieldMeta.type);
        return renderWidget(widgetName, rec, fieldNode, false);
      }
      const explicitWidget = fieldNode.attrs?.widget || '';
      const typeWidget = fieldMeta.type || '';
      const shouldRenderWidget = explicitWidget
        ? componentRegistry.has(explicitWidget)
        : ['boolean', 'selection', 'many2one'].includes(typeWidget) && componentRegistry.has(typeWidget);
      if (shouldRenderWidget) {
        return renderWidget(explicitWidget || typeWidget, rec, fieldNode, true);
      }
      const formatted = formatFieldValue(rec?.get ? rec.get(fieldName) : rec?.[fieldName], fieldMeta);
      return h('span', { class: 'o_cell_value' }, formatted === '' ? '' : formatted);
    };

    const renderGroupHeader = (group: any, depth: number) => {
      const summary = archFields.value
        .map((field: any) => getServerAggregate(field, group.aggregates))
        .filter(Boolean)
        .map(formatAggregate)
        .join(' · ');
      return h('div', {
        class: 'o_group_header_content font-semibold text-slate-700 select-none',
        style: depth > 0 ? `padding-left: ${depth * 20}px;` : undefined
      }, [
        h('span', { class: 'o_group_arrow inline-block w-5 text-slate-500' }, group.unfolded ? '▾' : '▸'),
        h('span', { class: 'o_group_label' }, group.label),
        h('span', { class: 'o_group_count text-slate-500 font-normal ml-2' }, `(${group.count})`),
        summary ? h('span', { class: 'o_group_aggregate_summary text-slate-500 font-normal ml-2' }, summary) : null
      ].filter(Boolean));
    };

    const renderSelectorCell = (row: any) => {
      if (row?.__group) return renderGroupHeader(row.__group, row.__depth || 0);
      if (row?.__groupFooter) {
        const field = archFields.value[0];
        const aggregate = field ? getServerAggregate(field, row.__group?.aggregates) : null;
        return aggregate ? h('span', { class: 'o_group_footer_cell' }, formatAggregate(aggregate)) : null;
      }
      return h(ElCheckbox, {
        modelValue: selectedIds.value.has(row.id),
        class: 'o_list_record_selector',
        'aria-label': 'Select record',
        onClick: (event: MouseEvent) => event.stopPropagation(),
        'onUpdate:modelValue': () => toggleSelectRecord(row.id)
      });
    };

    const renderColumnCell = (row: any, fieldNode: any, index: number) => {
      if (row?.__group || row?.__groupFooter) {
        if (!row?.__groupFooter) return null;
        const aggregate = getServerAggregate(fieldNode, row.__group?.aggregates);
        return aggregate ? h('span', { class: 'o_group_footer_cell' }, formatAggregate(aggregate)) : null;
      }
      return renderFieldCell(row, fieldNode);
    };

    const renderActivityCell = (row: any) => {
      if (row?.__group || row?.__groupFooter) return null;
      const values = getRecordValues(row);
      const activities = row?.get ? row.get('activity_ids') : values.activity_ids;
      const state = row?.get ? row.get('activity_state') : values.activity_state;
      return h(OdooActivityBeacon, {
        record: row,
        activity: activities && activities.length > 0
          ? { id: activities[0], summary: '待办事项', date_deadline: '今天', status: state || 'today' }
          : null,
        onActionCompleted: () => { /* activity completion is handled by the beacon */ }
      });
    };

    const renderActionsCell = (row: any) => {
      if (row?.__group || row?.__groupFooter) return null;
      if (!editable.value || activeRowId.value !== row.id) return null;
      return h('div', { class: 'o_list_row_actions flex gap-1' }, [
        h(ElButton, {
          size: 'small',
          type: 'primary',
          class: 'o_list_row_save',
          onClick: (event: MouseEvent) => { event.stopPropagation(); handleSaveRow(row); }
        }, () => '✓'),
        h(ElButton, {
          size: 'small',
          class: 'o_list_row_discard',
          onClick: (event: MouseEvent) => { event.stopPropagation(); handleDiscardRow(row); }
        }, () => '✕')
      ]);
    };

    const optionalFields = () => (props.arch?.children || []).filter((child: any) =>
      child?.tag === 'field' && (child.attrs?.optional === 'show' || child.attrs?.optional === 'hide')
    );

    const buildColumns = () => {
      const columns: any[] = [
        h(ElTableColumn, {
          width: 52,
          align: 'center',
          class: 'o_list_record_selector_cell'
        }, {
          header: () => h(ElCheckbox, {
            modelValue: isAllSelected.value,
            'aria-label': 'Select all records',
            'onUpdate:modelValue': toggleSelectAll
          }),
          default: ({ row }: any) => renderSelectorCell(row)
        })
      ];

      archFields.value.forEach((field: any, index: number) => {
        const fieldName = field.attrs?.name || '';
        columns.push(h(ElTableColumn, {
          key: fieldName,
          label: field.attrs?.string || getFieldMeta(fieldName).string || fieldName,
          minWidth: 140,
          fixed: index === 0 ? 'left' : undefined,
          class: index === 0 ? 'o_sticky_first_col' : ''
        }, {
          default: ({ row }: any) => renderColumnCell(row, field, index)
        }));
      });

      if (hasActivityField.value) {
        columns.push(h(ElTableColumn, {
          label: '待办',
          width: 56,
          class: 'o_list_activity_header'
        }, { default: ({ row }: any) => renderActivityCell(row) }));
      }

      columns.push(h(ElTableColumn, {
        label: '',
        width: 64,
        align: 'center',
        class: 'o_list_cog_cell'
      }, {
        header: () => h(ElPopover, {
          trigger: 'click',
          placement: 'bottom-end',
          width: 190,
          title: 'Columns'
        }, {
          reference: () => h('button', {
            type: 'button',
            class: 'o_list_cog_trigger',
            style: 'border: none; background: transparent; cursor: pointer;'
          }, '⚙️'),
          default: () => h('div', { class: 'o_list_cog_popover' }, optionalFields().map((field: any) => {
            const name = field.attrs.name;
            return h(ElCheckbox, {
              modelValue: columnVisibility.value[name] !== false,
              label: field.attrs.string || name,
              'onUpdate:modelValue': () => {
                columnVisibility.value = { ...columnVisibility.value, [name]: columnVisibility.value[name] === false };
              }
            });
          }))
        }),
        default: ({ row }: any) => renderActionsCell(row)
      }));

      return columns;
    };

    const selectionHeader = computed(() => {
      if (selectedIds.value.size === 0 || !archHeader()) return null;
      function archHeader() { return (props.arch?.children || []).find((child: any) => child?.tag === 'header'); }
      return h('div', { class: 'o_list_selection_header flex items-center gap-2 bg-purple-50 p-3' }, [
        h('span', { class: 'text-sm font-medium text-purple-700 mr-4' }, `${selectedIds.value.size} selected`),
        ...(archHeader()?.children || []).filter((btn: any) => btn?.tag === 'button').map((btn: any) =>
          h(ElButton, {
            size: 'small',
            type: 'primary',
            class: 'o_list_header_button',
            onClick: () => {
              if (actionManager) {
                actionManager.doAction({
                  type: 'ir.actions.act_window_close',
                  name: btn.attrs?.string || btn.attrs?.name
                });
              }
            }
          }, () => btn.attrs?.string || btn.attrs?.name || '')
        )
      ]);
    });

    const controlButtons = computed(() => {
      const controlNode = (props.arch?.children || []).find((child: any) => child?.tag === 'control');
      if (!controlNode) return null;
      return h('div', { class: 'o_list_controls p-3 border-t border-slate-200 flex gap-2 bg-slate-50/50' },
        (controlNode.children || []).filter((child: any) => child?.tag === 'create').map((btn: any) =>
          h(ElButton, {
            size: 'small',
            class: 'o_list_control_button',
            onClick: () => {
              const modelName = props.model || props.records?.[0]?.modelName;
              if (!modelName) {
                showWarningDialog({ title: '⚠️ Missing Model', message: 'No active model context for this list.' });
                return;
              }
              const defaults = parseContext(btn.attrs?.context);
              props.records.push(new RecordProxy(modelName, {
                id: -Date.now(),
                display_type: defaults.default_display_type,
                name: ''
              }));
            }
          }, () => btn.attrs?.string || 'Add Line')
        )
      );
    });

    return () => h('div', { class: 'o_list_renderer_container relative o_ecosystem_list' }, [
      selectionHeader.value,
      h(ElTable, {
        data: tableRows.value,
        border: false,
        stripe: false,
        size: 'small',
        class: 'o_list_view o_subview_list o_ecosystem_table',
        style: 'width: 100%;',
        emptyText: 'No records',
        rowClassName,
        spanMethod,
        showSummary: hasAnyAggregate.value,
        summaryMethod,
        onRowClick: handleRowClick
      }, { default: () => buildColumns() }),
      controlButtons.value
    ].filter(Boolean));
  }
});
