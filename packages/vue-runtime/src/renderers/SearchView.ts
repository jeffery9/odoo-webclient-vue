import { h, defineComponent, ref, computed, watch, onMounted, getCurrentInstance } from 'vue';
import { Expression } from '@odoo/sdk';
import {
  ElInput,
  ElSelect,
  ElOption,
  ElCheckbox,
  ElCheckboxGroup,
  ElCheckboxButton,
  ElDatePicker,
  ElRadioGroup,
  ElRadioButton,
  ElTag,
  ElTree,
  ElTabs,
  ElTabPane
} from 'element-plus';

const FIELD_RELATIONS: Record<string, string> = {
  category_id: 'res.partner.category',
  user_id: 'res.users',
  company_id: 'res.company'
};

// Date range calculators
const formatDate = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const r = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${r}`;
};

const parseLocalDate = (val: any): Date => {
  if (val instanceof Date) return val;
  if (typeof val === 'string') {
    const parts = val.split('-').map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
  }
  return new Date(val);
};

export const getPrimaryRange = (type: string, customVal: any): [string, string] => {
  const today = new Date();
  let start = new Date();
  let end = new Date();

  if (type === 'this_month') {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
    end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  } else if (type === 'this_quarter') {
    const qStartMonth = Math.floor(today.getMonth() / 3) * 3;
    start = new Date(today.getFullYear(), qStartMonth, 1);
    end = new Date(today.getFullYear(), qStartMonth + 3, 0);
  } else if (type === 'this_year') {
    start = new Date(today.getFullYear(), 0, 1);
    end = new Date(today.getFullYear(), 11, 31);
  } else if (type === 'custom' && customVal && customVal[0] && customVal[1]) {
    return [formatDate(parseLocalDate(customVal[0])), formatDate(parseLocalDate(customVal[1]))];
  }
  return [formatDate(start), formatDate(end)];
};

export const getComparisonRange = (startStr: string, endStr: string, mode: string): [string, string] => {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr);

  if (mode === 'yoy') {
    const startYoY = new Date(start.getFullYear() - 1, start.getMonth(), start.getDate());
    const endYoY = new Date(end.getFullYear() - 1, end.getMonth(), end.getDate());
    return [formatDate(startYoY), formatDate(endYoY)];
  } else if (mode === 'mom') {
    const diffTime = Math.abs(end.getTime() - start.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    
    const startMoM = new Date(start.getTime());
    startMoM.setDate(startMoM.getDate() - diffDays);
    const endMoM = new Date(end.getTime());
    endMoM.setDate(endMoM.getDate() - diffDays);
    return [formatDate(startMoM), formatDate(endMoM)];
  }
  return [startStr, endStr];
};

// Reusable Multi-Criteria SearchView Component
export const SearchView = defineComponent({
  name: 'SearchView',
  props: {
    arch: { type: Object, required: true },
    fieldValues: { type: Object, required: true },
    activeFilters: { type: Array, required: true },
    activeGroupBys: { type: Array, required: true },
    activeClient: { type: Object, required: false },
    activeContext: { type: Object, required: false }
  },
  emits: ['update:fieldValues', 'update:activeFilters', 'update:activeGroupBys', 'searchChange'],
  setup(props, { emit }) {
    const relationChoices = ref<Record<string, { id: number; name: string }[]>>({});

    // Period Comparison State
    const compareDateField = ref<string>('create_date');
    const primaryPeriod = ref<string>('this_month');
    const customRange = ref<[Date, Date] | null>(null);
    const comparisonMode = ref<string>('none');
    const showAdvancedPanel = ref(false);
    const activeTab = ref('query_table');
    const queryRows = ref<Record<string, { isActive: boolean; operator: string; value: any }>>({});

    // Dynamic Custom Filters
    const customFilters = ref<{ id: string; field: string; label: string; operator: string; val: any; domain: any[] }[]>([]);
    const showCustomFilterForm = ref(false);
    const newFilterField = ref('amount_total');
    const newFilterOperator = ref('>');
    const newFilterValue = ref('');

    const customFieldLabels: Record<string, string> = {
      amount_total: '总金额',
      amount_untaxed: '不含税金额',
      state: '状态',
      client_order_ref: '客户参考',
      name: '名称'
    };

    const handleResetAll = () => {
      // 1. Reset explicit search values
      const emptyFieldValues = { ...props.fieldValues };
      Object.keys(emptyFieldValues).forEach((k) => {
        emptyFieldValues[k] = '';
      });
      emit('update:fieldValues', emptyFieldValues);

      // 2. Clear quick filters and groupbys
      emit('update:activeFilters', []);
      emit('update:activeGroupBys', []);

      // 3. Reset period and comparison stats
      primaryPeriod.value = 'this_month';
      customRange.value = null;
      comparisonMode.value = 'none';

      // 4. Clear dynamic custom filters
      customFilters.value = [];
      showCustomFilterForm.value = false;
    };

    const handleAddCustomFilter = () => {
      const field = newFilterField.value;
      const op = newFilterOperator.value;
      const valStr = newFilterValue.value.trim();
      if (!valStr) return;

      let val: any = valStr;
      if (!isNaN(Number(valStr))) {
        val = Number(valStr);
      }

      const label = `${customFieldLabels[field] || field} ${op} ${valStr}`;
      const domain = [field, op, val];

      customFilters.value.push({
        id: Math.random().toString(36).substr(2, 9),
        field,
        label,
        operator: op,
        val,
        domain
      });

      newFilterValue.value = '';
      showCustomFilterForm.value = false;
      emitSearchState();
    };

    const handleRemoveCustomFilter = (id: string) => {
      customFilters.value = customFilters.value.filter(cf => cf.id !== id);
      emitSearchState();
    };

    const extractNodesByTag = (node: any, tag: string): any[] => {
      if (!node) return [];
      const results: any[] = [];
      if (node.tag === tag) {
        results.push(node);
      }
      if (node.tag !== 'searchpanel' && node.children && Array.isArray(node.children)) {
        node.children.forEach((child: any) => {
          results.push(...extractNodesByTag(child, tag));
        });
      }
      return results;
    };

    const searchFields = computed(() => {
      if (!props.arch || props.arch.tag !== 'search') return [];
      return extractNodesByTag(props.arch, 'field');
    });

    const odooFilters = computed(() => {
      if (!props.arch || props.arch.tag !== 'search') return [];
      const allFilters = extractNodesByTag(props.arch, 'filter');
      return allFilters.filter((c: any) => !c.attrs.context?.includes('group_by'));
    });

    const odooGroupBys = computed(() => {
      if (!props.arch || props.arch.tag !== 'search') return [];
      const allFilters = extractNodesByTag(props.arch, 'filter');
      return allFilters.filter((c: any) => c.attrs.context?.includes('group_by'));
    });

    const dateFields = computed(() => {
      const list = searchFields.value.filter((f: any) => {
        const type = f.attrs.type;
        const name = f.attrs.name;
        return type === 'date' || type === 'datetime' || name?.includes('date') || name?.includes('time');
      });
      return list.length === 0 ? [{ attrs: { name: 'create_date', string: '创建日期' } }] : list;
    });

    const parseGroupByField = (contextStr: string): string => {
      if (!contextStr) return '';
      const match = /'group_by':\s*'([^']+)'/.exec(contextStr) || /"group_by":\s*"([^"]+)"/.exec(contextStr);
      return match ? match[1] : '';
    };

    const loadRelationalChoices = async () => {
      if (!props.activeClient) {
        searchFields.value.forEach((f: any) => {
          relationChoices.value[f.attrs.name] = [];
        });
        return;
      }

      for (const f of searchFields.value) {
        const name = f.attrs.name;
        const relationModel = FIELD_RELATIONS[name];
        if (relationModel) {
          try {
            const records = await props.activeClient.search_read(
              relationModel,
              [],
              ['name'],
              undefined,
              undefined,
              props.activeContext || {}
            );
            relationChoices.value[name] = records.map((r: any) => ({
              id: r.id,
              name: r.name || r.display_name
            }));
          } catch (e) {
            relationChoices.value[name] = [];
          }
        }
      }
    };

    const emitSearchState = () => {
      const domains: any[] = [];
      const groupByFields: string[] = [];

      // A. Explicit search criteria fields
      for (const f of searchFields.value) {
        const name = f.attrs.name;
        const val = props.fieldValues[name];
        if (val !== undefined && val !== null && val !== '') {
          const relationModel = FIELD_RELATIONS[name];
          if (relationModel || typeof val === 'number') {
            domains.push([name, '=', val]);
          } else {
            domains.push([name, 'like', val]);
          }
        }
      }

      // A.2. New Explicit Query Table criteria fields
      for (const [name, state] of Object.entries(queryRows.value)) {
        if (state.isActive && state.value !== undefined && state.value !== null && state.value !== '') {
          domains.push([name, state.operator, state.value]);
        }
      }

      // B. Predefined Filters
      props.activeFilters.forEach((filterName: any) => {
        const filterNode = odooFilters.value.find((f: any) => f.attrs.name === filterName);
        if (filterNode && filterNode.attrs.domain) {
          try {
            const cleanDomainStr = filterNode.attrs.domain.replace(/'/g, '"');
            const parsedDomain = JSON.parse(cleanDomainStr);
            if (Array.isArray(parsedDomain)) {
              domains.push(...parsedDomain);
            }
          } catch (e) {}
        }
      });

      // C. Predefined GroupBys
      props.activeGroupBys.forEach((filterName: any) => {
        const filterNode = odooGroupBys.value.find((f: any) => f.attrs.name === filterName);
        if (filterNode && filterNode.attrs.context) {
          const field = parseGroupByField(filterNode.attrs.context);
          if (field) {
            groupByFields.push(field);
          }
        }
      });

      // D. Dynamic Custom Filters
      customFilters.value.forEach((cf) => {
        domains.push(cf.domain);
      });

      // E. Multi-Period comparison payload
      let comparisonPayload = null;
      if (comparisonMode.value !== 'none') {
        const [pStart, pEnd] = getPrimaryRange(primaryPeriod.value, customRange.value);
        const [cStart, cEnd] = getComparisonRange(pStart, pEnd, comparisonMode.value);
        comparisonPayload = {
          field: compareDateField.value,
          mode: comparisonMode.value,
          primaryRange: [pStart, pEnd],
          comparisonRange: [cStart, cEnd]
        };
      }

      emit('searchChange', {
        domain: domains,
        groupBy: groupByFields,
        comparison: comparisonPayload
      });
    };

    let isInitializing = false;

    const initQueryRows = () => {
      isInitializing = true;
      const fields = extractNodesByTag(props.arch, 'field');
      const newRows: Record<string, any> = {};
      fields.forEach((f: any) => {
        const name = f.attrs.name;
        newRows[name] = {
          isActive: false,
          operator: FIELD_RELATIONS[name] ? '=' : 'like',
          value: ''
        };
      });
      queryRows.value = newRows;
      Promise.resolve().then(() => {
        isInitializing = false;
      });
    };

    if (getCurrentInstance()) {
      onMounted(() => {
        loadRelationalChoices();
        initQueryRows();
      });
    }
    watch(() => props.arch, () => {
      loadRelationalChoices();
      initQueryRows();
    }, { deep: true });

    // Watch any inner state and re-emit
    watch([
      () => props.fieldValues,
      () => props.activeFilters,
      () => props.activeGroupBys,
      compareDateField,
      primaryPeriod,
      customRange,
      comparisonMode,
      customFilters,
      queryRows
    ], () => {
      if (isInitializing) return;
      emitSearchState();
    }, { deep: true });

    return () => {
      const fields = searchFields.value;
      const filters = odooFilters.value;
      const groupBys = odooGroupBys.value;

      // Compile active facet badges
      const filterBadges = (props.activeFilters || []).map((filterName: any) => {
        const filterNode = odooFilters.value.find((f: any) => f.attrs.name === filterName);
        const label = filterNode ? (filterNode.attrs.string || filterNode.attrs.name) : filterName;
        return h(ElTag, {
          key: `filter-${filterName}`,
          closable: true,
          size: 'small',
          type: 'warning',
          class: 'o_facet_badge',
          onClose: () => {
            const next = props.activeFilters.filter((f: any) => f !== filterName);
            emit('update:activeFilters', next);
          }
        }, { default: () => label });
      });

      const groupByBadges = (props.activeGroupBys || []).map((gName: any) => {
        const gbNode = odooGroupBys.value.find((f: any) => f.attrs.name === gName);
        const label = gbNode ? (gbNode.attrs.string || gbNode.attrs.name) : gName;
        return h(ElTag, {
          key: `groupby-${gName}`,
          closable: true,
          size: 'small',
          type: 'success',
          class: 'o_facet_badge',
          onClose: () => {
            const next = props.activeGroupBys.filter((g: any) => g !== gName);
            emit('update:activeGroupBys', next);
          }
        }, { default: () => `分组: ${label}` });
      });

      const fieldBadges = fields.map((f: any) => {
        const name = f.attrs.name;
        const val = props.fieldValues[name];
        if (val === undefined || val === null || val === '') {
          return null;
        }
        const label = f.attrs.string || name.replace('_id', '').toUpperCase();
        let displayValue = val;
        if (relationChoices.value[name]) {
          const choice = relationChoices.value[name].find((c: any) => c.id === val);
          if (choice) {
            displayValue = choice.name;
          }
        }
        const badgeLabel = `${label}: ${displayValue}`;
        return h(ElTag, {
          key: `field-${name}`,
          closable: true,
          size: 'small',
          type: 'primary',
          class: 'o_facet_badge',
          onClose: () => {
            const next = { ...props.fieldValues, [name]: '' };
            emit('update:fieldValues', next);
          }
        }, { default: () => badgeLabel });
      }).filter(Boolean);

      const allBadges = [...filterBadges, ...groupByBadges, ...fieldBadges];

      const renderFilterButtons = (nodes: any[]): any[] => {
        const items: any[] = [];
        nodes.forEach((node, index) => {
          if (node.tag === 'filter' && !node.attrs.context?.includes('group_by')) {
            items.push(h(ElCheckboxButton, {
              key: node.attrs.name || index,
              label: node.attrs.name
            }, { default: () => node.attrs.string || node.attrs.name }));
          } else if (node.tag === 'separator') {
            items.push(h('div', {
              key: `sep-${index}`,
              class: 'inline-block w-[1px] h-4 bg-slate-300 mx-2 align-middle self-center'
            }));
          } else if (node.tag === 'group' || node.tag === 'newline' || node.tag === 'search') {
            if (node.children && Array.isArray(node.children)) {
              items.push(...renderFilterButtons(node.children));
            }
          }
        });
        return items;
      };

      const renderGroupByButtons = (nodes: any[]): any[] => {
        const items: any[] = [];
        nodes.forEach((node, index) => {
          if (node.tag === 'filter' && node.attrs.context?.includes('group_by')) {
            items.push(h(ElCheckboxButton, {
              key: node.attrs.name || index,
              label: node.attrs.name
            }, { default: () => node.attrs.string || node.attrs.name }));
          } else if (node.tag === 'separator') {
            items.push(h('div', {
              key: `sep-${index}`,
              class: 'inline-block w-[1px] h-4 bg-slate-300 mx-2 align-middle self-center'
            }));
          } else if (node.tag === 'group' || node.tag === 'newline' || node.tag === 'search') {
            if (node.children && Array.isArray(node.children)) {
              items.push(...renderGroupByButtons(node.children));
            }
          }
        });
        return items;
      };

      const renderPredefinedFiltersGroupRow = () => {
        if (filters.length === 0) return null;

        return h('div', {
          class: 'o_predefined_filters_row flex flex-wrap items-center gap-y-3 border-t border-slate-100 pt-3 pb-1 mb-1 text-xs'
        }, [
          h('div', { class: 'flex items-center gap-2' }, [
            h('span', { class: 'text-[11px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap' }, '快捷过滤 (Quick Filters):'),
            h(ElCheckboxGroup, {
              modelValue: props.activeFilters as any,
              'onUpdate:modelValue': (val: any) => { emit('update:activeFilters', val); },
              size: 'small',
              class: 'o_quick_filters_group'
            }, {
              default: () => renderFilterButtons(props.arch.children || [])
            })
          ])
        ]);
      };

      const renderQueryTable = () => {
        if (fields.length === 0) return h('div', { class: 'text-sm text-slate-400 p-4 text-center' }, '无可用的查询字段。');

        return h('div', { class: 'flex flex-col border border-slate-200 rounded-md overflow-hidden bg-white shadow-sm' }, [
          // Table Header Row
          h('div', { class: 'grid grid-cols-[60px_1fr_1fr_2fr] gap-4 bg-slate-100 p-2 text-xs font-semibold text-slate-500 border-b border-slate-200 uppercase tracking-wider' }, [
            h('span', { class: 'text-center' }, '启用'),
            h('span', null, '字段名称'),
            h('span', null, '比较条件'),
            h('span', null, '检索数值')
          ]),
          // Table Data Rows
          h('div', { class: 'flex flex-col max-h-[260px] overflow-y-auto divide-y divide-slate-100' }, fields.map((f: any, index: number) => {
            const name = f.attrs.name;
            const label = f.attrs.string || name.replace('_id', '').toUpperCase();
            const rowState = queryRows.value[name];
            if (!rowState) return null;

            const relationModel = FIELD_RELATIONS[name];

            // Render adaptive value input widget
            const valueInputWidget = relationModel 
              ? h(ElSelect, {
                  modelValue: rowState.value,
                  'onUpdate:modelValue': (val: any) => { rowState.value = val; },
                  placeholder: `选择${label}...`,
                  clearable: true,
                  size: 'small',
                  style: 'width: 100%'
                }, {
                  default: () => (relationChoices.value[name] || []).map((opt) => h(ElOption, {
                    key: opt.id,
                    value: opt.id,
                    label: opt.name
                  }))
                })
              : h(ElInput, {
                  modelValue: rowState.value,
                  'onUpdate:modelValue': (val: string) => { rowState.value = val; },
                  placeholder: `输入${label}检索值...`,
                  clearable: true,
                  size: 'small',
                  style: 'width: 100%'
                });

            return h('div', {
              key: name,
              class: `grid grid-cols-[60px_1fr_1fr_2fr] gap-4 p-2 items-center text-sm ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50/20'} hover:bg-slate-50 transition-colors`
            }, [
              // Checkbox Toggle
              h('div', { class: 'flex justify-center' }, [
                h(ElCheckbox, {
                  modelValue: rowState.isActive,
                  'onUpdate:modelValue': (val: any) => { rowState.isActive = !!val; }
                })
              ]),
              // Field Label
              h('span', { class: 'font-medium text-slate-700 truncate' }, label),
              // Operator Selector
              h(ElSelect, {
                modelValue: rowState.operator,
                'onUpdate:modelValue': (val: string) => { rowState.operator = val; },
                size: 'small',
                style: 'width: 100%'
              }, {
                default: () => [
                  h(ElOption, { value: '=', label: '等于 (=)' }),
                  h(ElOption, { value: '!=', label: '不等于 (!=)' }),
                  h(ElOption, { value: 'like', label: '包含 (like)' }),
                  h(ElOption, { value: '>', label: '大于 (>)' }),
                  h(ElOption, { value: '<', label: '小于 (<)' })
                ]
              }),
              // Adaptive input
              valueInputWidget
            ]);
          }))
        ]);
      };

      const children: any[] = [
        // 1. Title
        h('div', { class: 'text-sm font-semibold text-slate-800 border-b border-slate-100 pb-2 flex items-center justify-between' }, [
          h('span', { class: 'flex items-center gap-1.5' }, [
            h('span', null, '🔍 显式多条件快捷检索')
          ]),
          h('button', {
            class: 'text-xs text-slate-400 hover:text-[#714B67] hover:font-semibold font-normal transition-all cursor-pointer flex items-center gap-1 bg-white hover:bg-slate-50 border border-slate-200 hover:border-[#714B67] px-2 py-1 rounded-md shadow-sm',
            onClick: handleResetAll
          }, [
            h('i', { class: 'fa fa-refresh', style: 'font-size: 11px;' }),
            h('span', null, '重置条件')
          ])
        ])
      ];

      // Facets row (only if any badge exists)
      if (allBadges.length > 0) {
        children.push(h('div', {
          class: 'o_searchview_facets flex flex-wrap gap-2 items-center bg-slate-50 p-2 rounded-md border border-slate-200'
        }, allBadges));
      }

      // 2. Explicit Search Inputs Grid (Slice to max 2 prominent fields on the primary bar)
      children.push(fields.length > 0 ? h('div', { class: 'grid grid-cols-1 md:grid-cols-2 gap-4 mb-2 max-w-2xl' }, fields.slice(0, 2).map((f: any) => {
        const name = f.attrs.name;
        const label = f.attrs.string || name.replace('_id', '').toUpperCase();
        const relationModel = FIELD_RELATIONS[name];

        const inputWidget = relationModel 
          ? h(ElSelect, {
              modelValue: props.fieldValues[name],
              'onUpdate:modelValue': (val: any) => {
                const next = { ...props.fieldValues, [name]: val };
                emit('update:fieldValues', next);
              },
              placeholder: `选择${label}`,
              clearable: true,
              size: 'small',
              style: 'width: 100%'
            }, {
              default: () => (relationChoices.value[name] || []).map((opt) => h(ElOption, {
                key: opt.id,
                value: opt.id,
                label: opt.name
              }))
            })
          : h(ElInput, {
              modelValue: props.fieldValues[name],
              'onUpdate:modelValue': (val: string) => {
                const next = { ...props.fieldValues, [name]: val };
                emit('update:fieldValues', next);
              },
              placeholder: `搜索${label}...`,
              clearable: true,
              size: 'small',
              style: 'width: 100%'
            });

        return h('div', { key: name, class: 'flex flex-col gap-1' }, [
          h('label', { class: 'text-[11px] font-semibold text-slate-500 uppercase tracking-wider' }, label),
          inputWidget
        ]);
      })) : null);

      // 3. Combined Predefined Filters & GroupBys Row (Single horizontal line with divider)
      children.push(renderPredefinedFiltersGroupRow());

      // 4. Collapsible Toggler Bar (Centered button inside full-width dividing bar)
      children.push(h('div', {
        class: 'o_adv_toggle_bar flex items-center justify-center border-t border-b border-slate-100 py-2.5 my-1 bg-slate-50/50 hover:bg-slate-50 cursor-pointer transition-colors',
        onClick: () => { showAdvancedPanel.value = !showAdvancedPanel.value; }
      }, [
        h('button', {
          class: 'o_adv_toggle_btn text-xs text-slate-500 hover:text-[#714B67] hover:font-semibold transition-all cursor-pointer flex items-center gap-1.5 bg-transparent border-0 font-medium',
        }, [
          h('i', { class: showAdvancedPanel.value ? 'fa fa-chevron-up' : 'fa fa-chevron-down', style: 'font-size: 10px; color: #714B67;' }),
          h('span', null, showAdvancedPanel.value ? '收起高级分析与自定义筛选' : '展开高级分析与自定义筛选 (含 统计期间对比、同环比分析、自定义多字段过滤条件)')
        ])
      ]));

      // 5. Advanced Panel Card Container
      children.push(showAdvancedPanel.value ? h('div', {
        class: 'o_adv_panel_card bg-slate-50 border border-slate-150 rounded-xl p-4 flex flex-col mt-1 transition-all shadow-sm'
      }, [
        h(ElTabs, {
          modelValue: activeTab.value,
          'onUpdate:modelValue': (val: any) => { activeTab.value = val; },
          class: 'o_search_hub_tabs',
          style: '--el-color-primary: #714B67;'
        }, {
          default: () => [
            h(ElTabPane, { label: '🔍 显式多条件检索', name: 'query_table' }, {
              default: () => h('div', { class: 'p-2' }, [ renderQueryTable() ])
            }),
            h(ElTabPane, { label: '🗂️ 数据分组与排序', name: 'group_by' }, {
              default: () => h('div', { class: 'p-4 flex flex-col gap-4 bg-white border border-slate-200 rounded-md shadow-sm' }, [
                h('span', { class: 'text-xs text-slate-500 font-medium' }, '选择下方的分组维度进行数据聚合与汇总排序：'),
                h(ElCheckboxGroup, {
                  modelValue: props.activeGroupBys as any,
                  'onUpdate:modelValue': (val: any) => { emit('update:activeGroupBys', val); },
                  size: 'small',
                  class: 'o_groupbys_tab_group flex flex-wrap gap-2 pt-1'
                }, {
                  default: () => renderGroupByButtons(props.arch.children || [])
                })
              ])
            }),
            h(ElTabPane, { label: '📅 统计期间分析', name: 'period_analysis' }, {
              default: () => h('div', { class: 'p-4 bg-white border border-slate-200 rounded-md shadow-sm flex flex-col gap-4' }, [
                h('div', { class: 'text-sm font-semibold text-slate-700 flex items-center gap-1.5 border-b border-slate-100 pb-2 mb-2' }, [
                  h('span', null, '📅 统计期间与对比分析 (Period Analysis)')
                ]),
                h('div', { class: 'flex flex-wrap gap-6 items-center text-xs' }, [
                  // Date Field selection
                  h('div', { class: 'flex items-center gap-2' }, [
                    h('span', { class: 'font-medium text-slate-500' }, '日期字段:'),
                    h(ElSelect, {
                      modelValue: compareDateField.value,
                      'onUpdate:modelValue': (val: string) => { compareDateField.value = val; },
                      placeholder: '选择字段',
                      size: 'small',
                      style: 'width: 110px'
                    }, {
                      default: () => dateFields.value.map((f: any) => h(ElOption, {
                        key: f.attrs.name,
                        value: f.attrs.name,
                        label: f.attrs.string || f.attrs.name
                      }))
                    })
                  ]),
                  // Period Selection presets
                  h('div', { class: 'flex items-center gap-2' }, [
                    h('span', { class: 'font-medium text-slate-500' }, '分析期间:'),
                    h(ElSelect, {
                      modelValue: primaryPeriod.value,
                      'onUpdate:modelValue': (val: string) => { primaryPeriod.value = val; },
                      placeholder: '选择期间',
                      size: 'small',
                      style: 'width: 100px'
                    }, {
                      default: () => [
                        h(ElOption, { value: 'today', label: '今天' }),
                        h(ElOption, { value: 'this_week', label: '本周' }),
                        h(ElOption, { value: 'this_month', label: '本月' }),
                        h(ElOption, { value: 'this_quarter', label: '本季度' }),
                        h(ElOption, { value: 'this_year', label: '今年' }),
                        h(ElOption, { value: 'custom', label: '自定义' })
                      ]
                    })
                  ]),
                  // Custom range picker
                  primaryPeriod.value === 'custom' ? h('div', { class: 'flex items-center gap-2' }, [
                    h('span', { class: 'font-medium text-slate-500' }, '时间范围:'),
                    h(ElDatePicker, {
                      modelValue: customRange.value,
                      'onUpdate:modelValue': (val: any) => { customRange.value = val; },
                      type: 'daterange',
                      size: 'small',
                      'range-separator': '至',
                      'start-placeholder': '开始日期',
                      'end-placeholder': '结束日期',
                      'value-format': 'YYYY-MM-DD',
                      style: 'width: 240px'
                    })
                  ]) : null,
                  // Comparison mode
                  h('div', { class: 'flex items-center gap-2 border-l border-slate-200 pl-4' }, [
                    h('span', { class: 'font-medium text-slate-500' }, '期间对比:'),
                    h(ElRadioGroup, {
                      modelValue: comparisonMode.value,
                      'onUpdate:modelValue': (val: any) => { comparisonMode.value = val; },
                      size: 'small'
                    }, {
                      default: () => [
                        h(ElRadioButton, { label: 'none', value: 'none' }, { default: () => '不对比' }),
                        h(ElRadioButton, { label: 'yoy', value: 'yoy' }, { default: () => '同比 (YoY)' }),
                        h(ElRadioButton, { label: 'mom', value: 'mom' }, { default: () => '环比 (MoM)' })
                      ]
                    })
                  ])
                ])
              ])
            })
          ]
        })
      ]) : null);

      return h('div', {
        class: 'o_odoo_search_view flex flex-col gap-4'
      }, children);
    };
  }
});

// Reusable Hierarchical Sidebar SearchPanel Component
export const SearchPanelRenderer = defineComponent({
  name: 'SearchPanelRenderer',
  props: {
    arch: { type: Object, required: true },
    activeClient: { type: Object, required: false },
    activeContext: { type: Object, required: false }
  },
  emits: ['filterChange'],
  setup(props, { emit }) {
    const selections = ref<Record<string, any[]>>({});
    const fieldTrees = ref<Record<string, any[]>>({});

    const getSearchFields = () => {
      if (!props.arch || props.arch.tag !== 'search') return [];
      const panel = props.arch.children?.find((c: any) => c.tag === 'searchpanel');
      if (!panel) return [];
      return panel.children?.filter((c: any) => c.tag === 'field') || [];
    };

    const buildHierarchy = (records: any[]): any[] => {
      const recordMap: Record<number, any> = {};
      const roots: any[] = [];

      records.forEach((r) => {
        recordMap[r.id] = {
          id: r.id,
          label: r.name || r.display_name || `ID ${r.id}`,
          children: []
        };
      });

      records.forEach((r) => {
        const mapped = recordMap[r.id];
        const parentId = Array.isArray(r.parent_id) ? r.parent_id[0] : r.parent_id;

        if (parentId && recordMap[parentId]) {
          recordMap[parentId].children.push(mapped);
        } else {
          roots.push(mapped);
        }
      });

      return roots;
    };

    const loadFieldTrees = async () => {
      const fields = getSearchFields();
      if (!props.activeClient) {
        fields.forEach((f: any) => {
          fieldTrees.value[f.attrs.name] = [];
        });
        return;
      }

      for (const f of fields) {
        const name = f.attrs.name;
        const relationModel = FIELD_RELATIONS[name];
        if (relationModel) {
          try {
            const records = await props.activeClient.search_read(
              relationModel,
              [],
              ['name', 'parent_id'],
              undefined,
              undefined,
              props.activeContext || {}
            );
            fieldTrees.value[name] = buildHierarchy(records);
          } catch (e) {
            fieldTrees.value[name] = [];
          }
        }
      }
    };

    const handleNodeCheck = (fieldName: string, checkedKeys: any[]) => {
      selections.value[fieldName] = checkedKeys;

      const domains: any[] = [];
      for (const [key, selectedIds] of Object.entries(selections.value)) {
        if (selectedIds && selectedIds.length > 0) {
          if (selectedIds.length === 1) {
            domains.push([key, '=', selectedIds[0]]);
          } else {
            const orList: any[] = [];
            for (let i = 0; i < selectedIds.length - 1; i++) {
              orList.push('|');
            }
            selectedIds.forEach((id) => orList.push([key, '=', id]));
            domains.push(...orList);
          }
        }
      }

      emit('filterChange', domains);
    };

    if (getCurrentInstance()) {
      onMounted(loadFieldTrees);
    }
    watch(() => props.arch, loadFieldTrees, { deep: true });

    return () => {
      const fields = getSearchFields();
      if (fields.length === 0) return null;

      return h('aside', {
        class: 'o_search_panel_renderer',
        style: 'width: 260px; background: white; border-right: 1px solid #e2e8f0; padding: 20px; box-sizing: border-box; display: flex; flex-direction: column; gap: 20px;'
      }, [
        h('div', {
          style: 'font-size: 14px; font-weight: 600; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; display: flex; align-items: center; gap: 8px;'
        }, [
          h('span', null, '📂 层级过滤面板')
        ]),

        ...fields.map((f: any) => {
          const name = f.attrs.name;
          const label = f.attrs.string || name.replace('_id', '').toUpperCase();
          const treeData = fieldTrees.value[name] || [];

          return h('div', { key: name, style: 'display: flex; flex-direction: column; gap: 10px;' }, [
            h('div', {
              style: 'font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em;'
            }, label),

            h(ElTree, {
              data: treeData,
              showCheckbox: true,
              nodeKey: 'id',
              defaultExpandAll: true,
              props: {
                label: 'label',
                children: 'children'
              },
              renderContent: (h_render: any, { node }: any) => {
                const iconClass = f.attrs.icon || 'fa-folder';
                return h_render('span', { style: 'display: flex; align-items: center; gap: 6px;' }, [
                  h_render('i', { class: `fa ${iconClass}`, style: 'color: #94a3b8; font-size: 12px;' }),
                  h_render('span', null, node.label)
                ]);
              },
              onCheck: (node: any, checkState: any) => {
                handleNodeCheck(name, checkState.checkedKeys);
              },
              style: 'font-size: 13px; color: #334155; --el-tree-node-hover-bg-color: #f1f5f9; --el-color-primary: #714B67;'
            })
          ]);
        })
      ]);
    };
  }
});
