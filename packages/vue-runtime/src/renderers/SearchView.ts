import { h, defineComponent, ref, computed, watch, onMounted, onBeforeUnmount, getCurrentInstance } from 'vue';
import { Expression } from '@odoo/sdk';
import { ElSelectV2, ElTree } from 'element-plus';

export const isSelectPopoverTarget = (target: EventTarget | null): boolean =>
  typeof Element !== 'undefined'
  && target instanceof Element
  && Boolean(target.closest('.el-popper, .el-select-dropdown, .el-select-v2__popper, [role="listbox"]'));

const FIELD_RELATIONS: Record<string, string> = {
  category_id: 'res.partner.category',
  user_id: 'res.users',
  company_id: 'res.company'
};

// Date range calculators (kept as public utilities)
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

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const QUARTER_PERIODS: Record<string, number> = {
  first_quarter: 1,
  second_quarter: 2,
  third_quarter: 3,
  fourth_quarter: 4
};
const RELATIVE_PERIODS: Record<string, string> = {
  today: 'Today',
  this_week: 'This Week',
  this_month: 'This Month',
  this_quarter: 'This Quarter',
  this_year: 'This Year'
};

const formattedDateBound = (date: Date, fieldType: string, end: boolean): string => {
  const day = formatDate(date);
  if (fieldType !== 'datetime') return day;
  return end ? `${day} 23:59:59` : `${day} 00:00:00`;
};

export const getDateFilterPeriodRange = (
  id: string,
  referenceDate: Date = new Date()
): { start: Date; end: Date; label: string } | null => {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const makeMonthRange = (offset: number) => {
    const date = new Date(year, month + offset, 1);
    return {
      start: date,
      end: new Date(date.getFullYear(), date.getMonth() + 1, 0),
      label: `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`
    };
  };

  const monthMatch = /^month([+-]\d+)?$/.exec(id);
  if (monthMatch) return makeMonthRange(Number(monthMatch[1] || 0));

  const yearMatch = /^year([+-]\d+)?$/.exec(id);
  if (yearMatch) {
    const targetYear = year + Number(yearMatch[1] || 0);
    return {
      start: new Date(targetYear, 0, 1),
      end: new Date(targetYear, 11, 31),
      label: String(targetYear)
    };
  }

  if (QUARTER_PERIODS[id]) {
    const firstMonth = (QUARTER_PERIODS[id] - 1) * 3;
    return {
      start: new Date(year, firstMonth, 1),
      end: new Date(year, firstMonth + 3, 0),
      label: `Q${QUARTER_PERIODS[id]} ${year}`
    };
  }

  const relativeMatch = /^(today|this_week|this_month|this_quarter|this_year)(?:@(-?\d+))?$/.exec(id);
  if (relativeMatch) {
    const option = relativeMatch[1];
    const offset = Number(relativeMatch[2] || 0);
    if (option === 'today') {
      const date = new Date(year, month, referenceDate.getDate() + offset);
      return { start: date, end: date, label: offset ? `Today ${offset > 0 ? '+' : ''}${offset}` : 'Today' };
    }
    if (option === 'this_week') {
      const current = new Date(year, month, referenceDate.getDate());
      const weekday = (current.getDay() + 6) % 7;
      const start = new Date(year, month, current.getDate() - weekday + offset * 7);
      return {
        start,
        end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6),
        label: offset ? `This Week ${offset > 0 ? '+' : ''}${offset}` : 'This Week'
      };
    }
    if (option === 'this_month') {
      const range = makeMonthRange(offset);
      return { ...range, label: offset ? `This Month ${offset > 0 ? '+' : ''}${offset}` : 'This Month' };
    }
    if (option === 'this_quarter') {
      const currentQuarter = Math.floor(month / 3) + 1;
      const shifted = currentQuarter - 1 + offset;
      const targetYear = year + Math.floor(shifted / 4);
      const quarter = ((shifted % 4) + 4) % 4 + 1;
      const firstMonth = (quarter - 1) * 3;
      return {
        start: new Date(targetYear, firstMonth, 1),
        end: new Date(targetYear, firstMonth + 3, 0),
        label: offset ? `This Quarter ${offset > 0 ? '+' : ''}${offset}` : 'This Quarter'
      };
    }
    const targetYear = year + offset;
    return {
      start: new Date(targetYear, 0, 1),
      end: new Date(targetYear, 11, 31),
      label: offset ? `This Year ${offset > 0 ? '+' : ''}${offset}` : 'This Year'
    };
  }

  return null;
};

export const extractSearchFilters = (node: any): any[] => {
  const results: any[] = [];
  const walk = (parent: any) => {
    if (!parent || !Array.isArray(parent.children)) return;
    for (const child of parent.children) {
      if (!child) continue;
      if (child.tag === 'searchpanel') continue;
      if (child.tag === 'filter') {
        results.push(child);
        // Children of a date filter are custom period options, not separate filters.
        if (!child.attrs?.date) walk(child);
      } else {
        walk(child);
      }
    }
  };
  walk(node);
  return results;
};

export const getDateFilterCustomOptions = (node: any): any[] => {
  if (!node || !Array.isArray(node.children)) return [];
  return node.children.filter((child: any) => child && child.tag === 'filter');
};

export const getDateFilterDefaultSelections = (node: any): string[] => {
  const raw = String(node?.attrs?.default_period || 'month');
  const selections = raw.split(',').map((part) => part.trim()).filter(Boolean);
  return selections.length > 0 ? selections : ['month'];
};

export const encodeDateFilterSelection = (name: string, selections: string[]): string =>
  `${name}:${selections.join(',')}`;

export const parseDateFilterToken = (
  token: any,
  dateFilters: any[]
): { node: any; selections: string[] } | null => {
  if (typeof token !== 'string') return null;
  const separator = token.indexOf(':');
  if (separator < 0) {
    const exact = dateFilters.find((f: any) => f.attrs?.name === token);
    return exact ? { node: exact, selections: getDateFilterDefaultSelections(exact) } : null;
  }
  const name = token.slice(0, separator);
  const node = dateFilters.find((f: any) => f.attrs?.name === name);
  if (!node) return null;
  const selections = token.slice(separator + 1).split(',').filter(Boolean);
  return { node, selections: selections.length > 0 ? selections : getDateFilterDefaultSelections(node) };
};

export const getDateFilterPeriodOptions = (node: any): Array<{ id: string; label: string }> => {
  const options: Array<{ id: string; label: string }> = [];
  for (const offset of [-2, -1, 0]) {
    const range = getDateFilterPeriodRange(offset === 0 ? 'month' : `month${offset > 0 ? '+' : ''}${offset}`);
    if (range) options.push({ id: offset === 0 ? 'month' : `month${offset}`, label: range.label });
  }
  for (const [id, quarter] of Object.entries(QUARTER_PERIODS)) {
    options.push({ id, label: `Q${quarter} ${new Date().getFullYear()}` });
  }
  for (const offset of [-2, -1, 0]) {
    const id = offset === 0 ? 'year' : `year${offset}`;
    const range = getDateFilterPeriodRange(id);
    if (range) options.push({ id, label: range.label });
  }
  for (const [id, label] of Object.entries(RELATIVE_PERIODS)) {
    options.push({ id, label });
  }
  getDateFilterCustomOptions(node).forEach((custom, index) => {
    const id = custom.attrs?.name || `custom_${index}`;
    options.push({ id, label: custom.attrs?.string || id });
  });
  return options;
};

export const buildDateFilterDomain = (
  node: any,
  selections: string[],
  fields: Record<string, any> = {},
  referenceDate: Date = new Date()
): any[] => {
  const fieldName = String(node?.attrs?.date || '');
  if (!fieldName) return [];
  const fieldType = String(fields[fieldName]?.type || 'date');
  const customOptions = getDateFilterCustomOptions(node);
  const ranges: any[][] = [];

  for (const selection of selections || []) {
    const custom = customOptions.find((option: any) => (option.attrs?.name || `custom_${customOptions.indexOf(option)}`) === selection);
    if (custom?.attrs?.domain) {
      try {
        const evaluated = Expression.evaluate(Expression.parse(String(custom.attrs.domain)), {});
        if (Array.isArray(evaluated)) {
          ranges.push(evaluated);
          continue;
        }
      } catch (e) {
        // Fall through to the generated range below.
      }
    }
    const range = getDateFilterPeriodRange(selection, referenceDate);
    if (!range) continue;
    ranges.push([
      [fieldName, '>=', formattedDateBound(range.start, fieldType, false)],
      [fieldName, '<=', formattedDateBound(range.end, fieldType, true)]
    ]);
  }

  const merged: any[] = [];
  for (let index = 0; index < ranges.length - 1; index++) {
    merged.push('|');
    merged.push(...ranges[index]);
  }
  if (ranges.length > 0) merged.push(...ranges[ranges.length - 1]);

  if (node?.attrs?.domain) {
    try {
      const baseDomain = Expression.evaluate(Expression.parse(String(node.attrs.domain)), {});
      if (Array.isArray(baseDomain)) merged.push(...baseDomain);
    } catch (e) {
      // Ignore invalid base domains, matching the existing filter behaviour.
    }
  }
  return merged;
};

export const formatDateFilterSelection = (selections: string[], node?: any): string => {
  const customOptions = getDateFilterCustomOptions(node);
  return (selections || []).map((selection) => {
    const range = getDateFilterPeriodRange(selection);
    if (range) return range.label;
    const custom = customOptions.find((option: any, index: number) =>
      (option.attrs?.name || `custom_${index}`) === selection
    );
    return custom?.attrs?.string || selection;
  }).join('/');
};

export const extractSearchNodesByTag = (node: any, tag: string): any[] => {
  if (!node) return [];
  const results: any[] = [];
  if (node.tag === tag) {
    results.push(node);
  }
  if (node.tag !== 'searchpanel' && node.children && Array.isArray(node.children)) {
    node.children.forEach((child: any) => {
      results.push(...extractSearchNodesByTag(child, tag));
    });
  }
  return results;
};

export const isTruthyArchAttr = (value: any): boolean => {
  if (value === undefined || value === null || value === false) return false;
  const text = String(value).trim();
  return ['true', '1', '1.0'].includes(text.toLowerCase());
};

export const parseGroupByField = (contextStr: string): string => {
  if (!contextStr) return '';
  const match = /'group_by':\s*'([^']+)'/.exec(contextStr) || /"group_by":\s*"([^"]+)"/.exec(contextStr);
  return match ? match[1] : '';
};

export interface SearchDomainState {
  domain: any[];
  groupBy: string[];
}

export const buildSearchDomain = (
  arch: any,
  fieldValues: Record<string, any>,
  activeFilters: string[],
  activeGroupBys: string[],
  fields: Record<string, any> = {}
): SearchDomainState => {
  const domains: any[] = [];
  const groupByFields: string[] = [];
  const getFieldMeta = (name: string): Record<string, any> => (fields || {})[name] || {};

  const searchFields = arch && arch.tag === 'search'
    ? extractSearchNodesByTag(arch, 'field').filter((f: any) => !isTruthyArchAttr(f.attrs?.invisible))
    : [];
  const allFilters = arch && arch.tag === 'search' ? extractSearchFilters(arch) : [];
  const dateFilters = allFilters.filter((c: any) => Boolean(c.attrs?.date));
  const odooFilters = allFilters.filter((c: any) => !String(c.attrs?.context || '').includes('group_by') && !c.attrs?.date);
  const odooGroupBys = allFilters.filter((c: any) => String(c.attrs?.context || '').includes('group_by'));

  for (const f of searchFields) {
    const name = f.attrs?.name;
    if (!name) continue;
    const val = fieldValues?.[name];
    if (val === undefined || val === null || val === '') continue;

    const filterDomain = f.attrs?.filter_domain;
    if (filterDomain) {
      try {
        const evaluated = Expression.evaluate(Expression.parse(String(filterDomain)), { self: val });
        if (Array.isArray(evaluated)) {
          domains.push(...evaluated);
          continue;
        }
      } catch (e) {
        // Fall through to the default term below
      }
    }
    const meta = getFieldMeta(name);
    const relationModel = meta.relation || FIELD_RELATIONS[name] || '';
    const operator = f.attrs?.operator || ((relationModel || typeof val === 'number') ? '=' : 'like');
    domains.push([name, operator, val]);
  }

  for (const filterName of activeFilters || []) {
    const dateSelection = parseDateFilterToken(filterName, dateFilters);
    if (dateSelection) {
      domains.push(...buildDateFilterDomain(dateSelection.node, dateSelection.selections, fields));
      continue;
    }
    const filterNode = odooFilters.find((f: any) => f.attrs?.name === filterName);
    if (filterNode && filterNode.attrs?.domain) {
      try {
        const parsedDomain = Expression.evaluate(Expression.parse(String(filterNode.attrs.domain)), {});
        if (Array.isArray(parsedDomain) && parsedDomain.length > 0) {
          domains.push(...parsedDomain);
        }
      } catch (e) {
        try {
          const parsedDomain = JSON.parse(String(filterNode.attrs.domain).replace(/'/g, '"'));
          if (Array.isArray(parsedDomain) && parsedDomain.length > 0) domains.push(...parsedDomain);
        } catch (e2) {
          // Ignore invalid domains
        }
      }
    }
  }

  for (const filterName of activeGroupBys || []) {
    const filterNode = odooGroupBys.find((f: any) => f.attrs?.name === filterName);
    if (filterNode && filterNode.attrs?.context) {
      const field = parseGroupByField(filterNode.attrs.context);
      if (field) {
        groupByFields.push(field);
      }
    }
  }

  return { domain: domains, groupBy: groupByFields };
};

export const extractSearchDefaults = (
  arch: any,
  context: Record<string, any> = {},
  fields: Record<string, any> = {}
): { fieldValues: Record<string, any>; activeFilters: string[]; activeGroupBys: string[]; state: SearchDomainState } => {
  const searchFields = arch && arch.tag === 'search' ? extractSearchNodesByTag(arch, 'field') : [];
  const allFilters = arch && arch.tag === 'search' ? extractSearchFilters(arch) : [];
  const dateFilters = allFilters.filter((f: any) => Boolean(f.attrs?.date));
  const fieldValues: Record<string, any> = {};
  const activeFilters: string[] = [];
  const activeGroupBys: string[] = [];

  for (const [key, rawValue] of Object.entries(context || {})) {
    if (!key.startsWith('search_default_')) continue;
    const name = key.slice('search_default_'.length);
    const value = rawValue as any;
    if (value === false || value === null || value === undefined || value === 0 || value === '0') continue;
    const filterNode = allFilters.find((f: any) => f.attrs?.name === name);
    if (filterNode) {
      if (dateFilters.includes(filterNode)) {
        const valueText = String(value).trim();
        const selections = valueText && !/^(true|1)$/i.test(valueText)
          ? valueText.split(',').map((part) => part.trim()).filter(Boolean)
          : getDateFilterDefaultSelections(filterNode);
        const token = encodeDateFilterSelection(name, selections);
        if (!activeFilters.includes(token)) activeFilters.push(token);
      } else if (String(filterNode.attrs?.context || '').includes('group_by')) {
        if (!activeGroupBys.includes(name)) activeGroupBys.push(name);
      } else if (!activeFilters.includes(name)) {
        activeFilters.push(name);
      }
      continue;
    }
    const fieldNode = searchFields.find((f: any) => f.attrs?.name === name);
    if (fieldNode) {
      fieldValues[name] = value;
    }
  }

  const state = buildSearchDomain(arch, fieldValues, activeFilters, activeGroupBys, fields);
  return { fieldValues, activeFilters, activeGroupBys, state };
};

// Reusable Odoo-style SearchView Control Panel (search bar + facets + Filters/Group By menus)
export const SearchView = defineComponent({
  name: 'SearchView',
  props: {
    arch: { type: Object, required: true },
    fieldValues: { type: Object, required: true },
    activeFilters: { type: Array, required: true },
    activeGroupBys: { type: Array, required: true },
    activeClient: { type: Object, required: false },
    activeContext: { type: Object, required: false },
    fields: { type: Object, default: () => ({}) }
  },
  emits: ['update:fieldValues', 'update:activeFilters', 'update:activeGroupBys', 'searchChange'],
  setup(props, { emit }) {
    const relationChoices = ref<Record<string, { id: number; name: string }[]>>({});
    const searchText = ref('');
    const activeFieldName = ref('');
    const openMenu = ref<'filters' | 'groupby' | null>(null);
    const showSuggestions = ref(false);
    const rootRef = ref<HTMLElement | null>(null);

    const getFieldMeta = (name: string): Record<string, any> => {
      return (props.fields as Record<string, any>)?.[name] || {};
    };
    const getRelationModel = (name: string): string => {
      return getFieldMeta(name).relation || FIELD_RELATIONS[name] || '';
    };
    const getFieldLabel = (f: any): string => {
      const name = f?.attrs?.name || '';
      return f?.attrs?.string || getFieldMeta(name).string || name.replace('_id', '').toUpperCase();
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
      return extractNodesByTag(props.arch, 'field').filter((f: any) => !isTruthyArchAttr(f.attrs?.invisible));
    });

    const allFilters = computed(() => {
      if (!props.arch || props.arch.tag !== 'search') return [];
      return extractSearchFilters(props.arch);
    });

    const dateFilters = computed(() => allFilters.value.filter((c: any) => Boolean(c.attrs?.date)));

    const odooFilters = computed(() => {
      return allFilters.value.filter(
        (c: any) => !String(c.attrs?.context || '').includes('group_by') && !c.attrs?.date
      );
    });

    const odooGroupBys = computed(() => {
      return allFilters.value.filter(
        (c: any) => String(c.attrs?.context || '').includes('group_by')
      );
    });

    const activeField = computed(() => {
      const list = searchFields.value;
      return list.find((f: any) => f.attrs?.name === activeFieldName.value) || list[0] || null;
    });

    const filterMenuItems = computed(() => {
      const out: any[] = [];
      const walk = (nodes: any[]) => {
        (nodes || []).forEach((node: any, index: number) => {
          if (!node) return;
          if (node.tag === 'searchpanel') return;
          if (node.tag === 'filter') {
            if (!String(node.attrs?.context || '').includes('group_by')) {
              out.push({
                kind: node.attrs?.date ? 'date-filter' : 'filter',
                node,
                key: `f-${node.attrs?.name || index}`
              });
            }
          } else if (node.tag === 'separator') {
            out.push({ kind: 'separator', key: `sep-${index}` });
          } else if (node.tag === 'group' || node.tag === 'newline' || node.tag === 'search') {
            walk(node.children || []);
          }
        });
      };
      if (props.arch?.tag === 'search') walk(props.arch.children || []);
      return out;
    });

    const groupByMenuItems = computed(() => {
      const out: any[] = [];
      const walk = (nodes: any[]) => {
        (nodes || []).forEach((node: any, index: number) => {
          if (!node) return;
          if (node.tag === 'searchpanel') return;
          if (node.tag === 'filter') {
            if (String(node.attrs?.context || '').includes('group_by')) {
              out.push({ kind: 'filter', node, key: `g-${node.attrs?.name || index}` });
            }
          } else if (node.tag === 'separator') {
            out.push({ kind: 'separator', key: `gsep-${index}` });
          } else if (node.tag === 'group' || node.tag === 'newline' || node.tag === 'search') {
            walk(node.children || []);
          }
        });
      };
      if (props.arch?.tag === 'search') walk(props.arch.children || []);
      return out;
    });

    const quickSearchFields = computed(() => {
      return searchFields.value.filter((f: any) => {
        const name = f.attrs?.name;
        if (!name) return false;
        const meta = getFieldMeta(name);
        return !!getRelationModel(name) || Array.isArray(meta.selection);
      });
    });

    const getQuickFieldOptions = (f: any): { value: any; label: string }[] => {
      const name = f.attrs?.name;
      const meta = getFieldMeta(name);
      if (Array.isArray(meta.selection) && meta.selection.length > 0) {
        return meta.selection.map((opt: any) => ({ value: opt[0], label: opt[1] }));
      }
      return (relationChoices.value[name] || []).map((r) => ({ value: r.id, label: r.name }));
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
        const relationModel = getRelationModel(name);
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
      const state = buildSearchDomain(
        props.arch,
        props.fieldValues,
        props.activeFilters as string[],
        props.activeGroupBys as string[],
        props.fields as Record<string, any>
      );
      emit('searchChange', state);
    };

    const setFieldValue = (name: string, value: any) => {
      const next = { ...props.fieldValues, [name]: value };
      emit('update:fieldValues', next);
    };

    const applySearchForField = (fieldName: string) => {
      const text = searchText.value.trim();
      if (!fieldName) return;
      if (!text) {
        showSuggestions.value = false;
        return;
      }
      setFieldValue(fieldName, text);
      searchText.value = '';
      showSuggestions.value = false;
    };

    const applySearch = () => {
      const field = activeField.value;
      if (!field) return;
      activeFieldName.value = field.attrs?.name || '';
      applySearchForField(activeFieldName.value);
    };

    const selectSuggestion = (f: any) => {
      activeFieldName.value = f.attrs?.name || '';
      applySearchForField(activeFieldName.value);
    };

    const removeFieldFacet = (name: string) => {
      setFieldValue(name, '');
    };

    const activeDateSelection = (node: any): string[] => {
      const name = node?.attrs?.name;
      const token = (props.activeFilters as string[] || []).find((entry: any) => {
        const parsed = parseDateFilterToken(entry, dateFilters.value);
        return parsed && parsed.node.attrs.name === name;
      });
      if (token) {
        const parsed = parseDateFilterToken(token, dateFilters.value);
        if (parsed) return parsed.selections;
      }
      return getDateFilterDefaultSelections(node);
    };

    const setDateFilterSelection = (node: any, selections: string[]) => {
      const name = node?.attrs?.name;
      const list = (props.activeFilters as string[] || []).filter((entry: any) => {
        if (entry === name) return false;
        const parsed = parseDateFilterToken(entry, dateFilters.value);
        return !(parsed && parsed.node.attrs.name === name);
      });
      if (selections.length > 0) list.push(encodeDateFilterSelection(name, selections));
      emit('update:activeFilters', list);
    };

    const shiftRelativeDate = (node: any, delta: number) => {
      const current = activeDateSelection(node)[0] || '';
      const match = /^(today|this_week|this_month|this_quarter|this_year)(?:@(-?\d+))?$/.exec(current);
      if (!match) return;
      const offset = Number(match[2] || 0) + delta;
      setDateFilterSelection(node, [offset === 0 ? match[1] : `${match[1]}@${offset}`]);
    };

    const removeFilterFacet = (name: string) => {
      const parsed = parseDateFilterToken(name, dateFilters.value);
      if (parsed) {
        setDateFilterSelection(parsed.node, []);
        return;
      }
      emit('update:activeFilters', (props.activeFilters as string[]).filter((f: any) => f !== name));
    };

    const removeGroupByFacet = (name: string) => {
      emit('update:activeGroupBys', (props.activeGroupBys as string[]).filter((g: any) => g !== name));
    };

    const toggleFilter = (name: string) => {
      const list = props.activeFilters as string[];
      const dateNode = dateFilters.value.find((f: any) => f.attrs?.name === name);
      if (dateNode) {
        const active = list.some((entry: any) => {
          const parsed = parseDateFilterToken(entry, dateFilters.value);
          return entry === name || (parsed && parsed.node.attrs.name === name);
        });
        setDateFilterSelection(dateNode, active ? [] : getDateFilterDefaultSelections(dateNode));
        return;
      }
      const next = list.includes(name) ? list.filter((f) => f !== name) : [...list, name];
      emit('update:activeFilters', next);
    };

    const toggleGroupBy = (name: string) => {
      const list = props.activeGroupBys as string[];
      const next = list.includes(name) ? list.filter((g) => g !== name) : [...list, name];
      emit('update:activeGroupBys', next);
    };

    const handleInputKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        applySearch();
      } else if (event.key === 'Escape') {
        showSuggestions.value = false;
        searchText.value = '';
      }
    };

    const handleDocumentPointerDown = (event: Event) => {
      const root = rootRef.value;
      const target = event.target;
      if (isSelectPopoverTarget(target)) return;
      if (root && target instanceof Node && !root.contains(target)) {
        openMenu.value = null;
        showSuggestions.value = false;
      }
    };

    let isInitializing = false;

    const syncActiveField = () => {
      const list = searchFields.value;
      if (!list.some((f: any) => f.attrs?.name === activeFieldName.value)) {
        activeFieldName.value = list[0]?.attrs?.name || '';
      }
    };

    if (getCurrentInstance()) {
      onMounted(() => {
        isInitializing = true;
        syncActiveField();
        loadRelationalChoices();
        Promise.resolve().then(() => { isInitializing = false; });
        if (typeof document !== 'undefined') {
          document.addEventListener('pointerdown', handleDocumentPointerDown);
        }
      });
      onBeforeUnmount(() => {
        if (typeof document !== 'undefined') {
          document.removeEventListener('pointerdown', handleDocumentPointerDown);
        }
      });
    }

    watch(() => props.arch, () => {
      loadRelationalChoices();
      syncActiveField();
    }, { deep: true });

    watch([
      () => props.fieldValues,
      () => props.activeFilters,
      () => props.activeGroupBys
    ], () => {
      if (isInitializing) return;
      emitSearchState();
    }, { deep: true });

    const renderFacets = () => {
      const nodes: any[] = [];
      const filters = odooFilters.value;
      const groupBys = odooGroupBys.value;

      (props.activeFilters as string[] || []).forEach((filterName: any) => {
        const dateSelection = parseDateFilterToken(filterName, dateFilters.value);
        const filterNode = dateSelection
          ? dateSelection.node
          : filters.find((f: any) => f.attrs?.name === filterName);
        const baseLabel = filterNode ? (filterNode.attrs.string || filterNode.attrs.name) : filterName;
        const label = dateSelection
          ? `${baseLabel}: ${formatDateFilterSelection(dateSelection.selections, dateSelection.node)}`
          : baseLabel;
        nodes.push(h('span', {
          key: `filter-${filterName}`,
          class: 'o_search_facet o_search_facet_filter',
          'data-filter': filterName
        }, [
          h('span', { class: 'o_search_facet_label' }, label),
          h('button', {
            type: 'button',
            class: 'o_search_facet_close',
            'aria-label': 'Remove',
            onClick: () => removeFilterFacet(filterName)
          }, '×')
        ]));
      });

      (props.activeGroupBys as string[] || []).forEach((gName: any) => {
        const gbNode = groupBys.find((f: any) => f.attrs?.name === gName);
        const label = gbNode ? (gbNode.attrs.string || gbNode.attrs.name) : gName;
        nodes.push(h('span', {
          key: `groupby-${gName}`,
          class: 'o_search_facet o_search_facet_groupby',
          'data-groupby': gName
        }, [
          h('span', { class: 'o_search_facet_label' }, `Group By: ${label}`),
          h('button', {
            type: 'button',
            class: 'o_search_facet_close',
            'aria-label': 'Remove',
            onClick: () => removeGroupByFacet(gName)
          }, '×')
        ]));
      });

      searchFields.value.forEach((f: any) => {
        const name = f.attrs?.name;
        if (!name) return;
        const val = props.fieldValues[name];
        if (val === undefined || val === null || val === '') return;
        const label = getFieldLabel(f);
        let displayValue = val;
        const meta = getFieldMeta(name);
        if (Array.isArray(meta.selection)) {
          const found = meta.selection.find((opt: any) => opt[0] === val);
          if (found) displayValue = found[1];
        } else if (relationChoices.value[name]) {
          const choice = relationChoices.value[name].find((c) => c.id === val || String(c.id) === String(val));
          if (choice) displayValue = choice.name;
        }
        nodes.push(h('span', {
          key: `field-${name}`,
          class: 'o_search_facet o_search_facet_field',
          'data-field': name
        }, [
          h('span', { class: 'o_search_facet_label' }, `${label}: ${displayValue}`),
          h('button', {
            type: 'button',
            class: 'o_search_facet_close',
            'aria-label': 'Remove',
            onClick: () => removeFieldFacet(name)
          }, '×')
        ]));
      });

      return nodes;
    };

    const renderSuggestions = () => {
      const fields = searchFields.value;
      if (fields.length === 0) return null;
      const text = searchText.value.trim();
      return h('div', {
        class: 'o_search_autocomplete o_search_menu',
        onMousedown: (e: Event) => e.preventDefault()
      }, [
        ...fields.map((f: any) => {
          const label = getFieldLabel(f);
          const title = text ? `Search ${label} for: "${text}"` : `Search ${label}`;
          return h('button', {
            key: `sugg-${f.attrs?.name}`,
            type: 'button',
            class: ['o_search_menu_item', 'o_search_field_suggestion', activeField.value?.attrs?.name === f.attrs?.name ? 'active' : ''],
            onClick: () => selectSuggestion(f)
          }, [
            h('i', { class: 'fa fa-search o_search_field_icon' }),
            h('span', { class: 'o_search_field_label' }, label),
            text ? h('span', { class: 'o_search_field_text' }, `: "${text}"`) : null
          ]);
        })
      ]);
    };

    const renderFiltersMenu = () => {
      const items: any[] = [];
      const quickFields = quickSearchFields.value;
      if (quickFields.length > 0) {
        items.push(h('div', { key: 'quick-header', class: 'o_search_menu_header' }, 'Search by'));
        quickFields.forEach((f: any) => {
          const name = f.attrs.name;
          const label = getFieldLabel(f);
          const options = getQuickFieldOptions(f);
          items.push(h('div', { key: `quick-${name}`, class: 'o_search_menu_quick_field' }, [
            h('label', { class: 'o_search_menu_quick_label' }, label),
            h(ElSelectV2, {
              class: 'o_input o_search_quick_select o_ecosystem_select',
              name,
              modelValue: props.fieldValues[name] === undefined || props.fieldValues[name] === null ? '' : String(props.fieldValues[name]),
              options: [
                { value: '', label: '—' },
                ...options.map((opt) => ({ value: String(opt.value), label: opt.label }))
              ],
              'onUpdate:modelValue': (raw: any) => {
                const value = raw === undefined || raw === null ? '' : String(raw);
                const meta = getFieldMeta(name);
                if (value === '') {
                  setFieldValue(name, '');
                } else if (!Array.isArray(meta.selection)) {
                  setFieldValue(name, Number(value));
                } else {
                  const option = meta.selection.find((opt: any) => String(opt[0]) === value);
                  setFieldValue(name, option ? option[0] : value);
                }
              }
            })
          ]));
        });
        if (filterMenuItems.value.length > 0) {
          items.push(h('div', { key: 'quick-sep', class: 'dropdown-divider o_search_menu_separator' }));
        }
      }

      filterMenuItems.value.forEach((item: any) => {
        if (item.kind === 'separator') {
          items.push(h('div', { key: item.key, class: 'dropdown-divider o_search_menu_separator' }));
          return;
        }
        const node = item.node;
        const name = node.attrs?.name;
        const label = node.attrs?.string || name;
        if (item.kind === 'date-filter') {
          const selections = activeDateSelection(node);
          const current = selections[0] || '';
          const periodOptions = getDateFilterPeriodOptions(node);
          const options = periodOptions.some((option) => option.id === current)
            ? periodOptions
            : [{ id: current, label: formatDateFilterSelection([current], node) }, ...periodOptions];
          const isRelative = /^(today|this_week|this_month|this_quarter|this_year)/.test(current);
          items.push(h('div', {
            key: item.key,
            class: ['o_search_menu_item', 'o_search_date_filter', selections.length > 0 ? 'active' : ''],
            'data-filter': name
          }, [
            h('span', { class: 'o_search_date_label' }, label),
            isRelative ? h('button', {
              type: 'button',
              class: 'o_search_date_shift o_search_date_prev',
              'data-period-shift': '-1',
              onClick: () => shiftRelativeDate(node, -1)
            }, '‹') : null,
            h(ElSelectV2, {
              class: 'o_input o_search_date_period o_ecosystem_select',
              modelValue: current,
              clearable: true,
              options: [
                { value: '', label: '—' },
                ...options.map((option) => ({ value: option.id, label: option.label }))
              ],
              'onUpdate:modelValue': (raw: any) => {
                const value = raw === undefined || raw === null ? '' : String(raw);
                setDateFilterSelection(node, value ? [value] : []);
              }
            }),
            isRelative ? h('button', {
              type: 'button',
              class: 'o_search_date_shift o_search_date_next',
              'data-period-shift': '1',
              onClick: () => shiftRelativeDate(node, 1)
            }, '›') : null
          ]));
          return;
        }
        const active = (props.activeFilters as string[] || []).some((entry: any) => {
          if (entry === name) return true;
          const parsed = parseDateFilterToken(entry, dateFilters.value);
          return Boolean(parsed && parsed.node.attrs.name === name);
        });
        items.push(h('button', {
          key: item.key,
          type: 'button',
          class: ['dropdown-item', 'o_search_menu_item', 'o_filter_item', active ? 'active' : ''],
          'data-filter': name,
          onClick: () => toggleFilter(name)
        }, [
          h('i', { class: active ? 'fa fa-check o_search_item_check' : 'fa o_search_item_check' }),
          h('span', null, label)
        ]));
      });

      if (items.length === 0) {
        items.push(h('div', { key: 'empty', class: 'o_search_menu_empty' }, 'No filters'));
      }
      return h('div', { class: 'dropdown-menu o_search_menu o_search_filters_menu show' }, items);
    };

    const renderGroupByMenu = () => {
      const items: any[] = [];
      groupByMenuItems.value.forEach((item: any) => {
        if (item.kind === 'separator') {
          items.push(h('div', { key: item.key, class: 'dropdown-divider o_search_menu_separator' }));
          return;
        }
        const node = item.node;
        const name = node.attrs?.name;
        const label = node.attrs?.string || name;
        const active = (props.activeGroupBys as string[]).includes(name);
        items.push(h('button', {
          key: item.key,
          type: 'button',
          class: ['dropdown-item', 'o_search_menu_item', 'o_groupby_item', active ? 'active' : ''],
          'data-groupby': name,
          onClick: () => toggleGroupBy(name)
        }, [
          h('i', { class: active ? 'fa fa-check o_search_item_check' : 'fa o_search_item_check' }),
          h('span', null, label)
        ]));
      });
      if (items.length === 0) {
        items.push(h('div', { key: 'empty', class: 'o_search_menu_empty' }, 'No group bys'));
      }
      return h('div', { class: 'dropdown-menu o_search_menu o_search_groupby_menu show' }, items);
    };

    return () => {
      const archString = props.arch?.attrs?.string || '';
      const field = activeField.value;
      const placeholder = archString || (field ? `Search ${getFieldLabel(field)}...` : 'Search...');
      const facets = renderFacets();

      return h('div', {
        ref: rootRef,
        class: 'o_odoo_search_view o_search_view d-flex align-items-center gap-2'
      }, [
        h('div', { class: 'o_search_bar_wrap position-relative flex-grow-1' }, [
          h('div', {
            class: 'o_search_bar_inner d-flex flex-wrap align-items-center gap-1',
            onClick: () => {
              const input = rootRef.value?.querySelector('input.o_search_input') as HTMLInputElement | null;
              if (input && !showSuggestions.value) {
                showSuggestions.value = true;
                input.focus();
              }
            }
          }, [
            ...facets,
            h('input', {
              class: 'o_search_input',
              type: 'text',
              autocomplete: 'off',
              value: searchText.value,
              placeholder,
              'aria-label': placeholder,
              onInput: (event: Event) => {
                searchText.value = (event.target as HTMLInputElement).value;
                showSuggestions.value = true;
                openMenu.value = null;
              },
              onFocus: () => {
                showSuggestions.value = true;
                openMenu.value = null;
              },
              onKeydown: handleInputKeydown
            })
          ]),
          showSuggestions.value ? renderSuggestions() : null
        ]),
        h('div', { class: 'o_search_dropdown position-relative o_search_filters' }, [
          h('button', {
            type: 'button',
            class: ['btn', 'btn-secondary', 'o_search_filters_btn', 'o_dropdown_toggler_btn', openMenu.value === 'filters' ? 'show' : ''],
            onClick: (e: Event) => {
              e.stopPropagation();
              openMenu.value = openMenu.value === 'filters' ? null : 'filters';
              showSuggestions.value = false;
            }
          }, [
            h('i', { class: 'fa fa-sliders me-1' }),
            h('span', null, 'Filters')
          ]),
          openMenu.value === 'filters' ? renderFiltersMenu() : null
        ]),
        h('div', { class: 'o_search_dropdown position-relative o_search_groupby' }, [
          h('button', {
            type: 'button',
            class: ['btn', 'btn-secondary', 'o_search_groupby_btn', 'o_dropdown_toggler_btn', openMenu.value === 'groupby' ? 'show' : ''],
            onClick: (e: Event) => {
              e.stopPropagation();
              openMenu.value = openMenu.value === 'groupby' ? null : 'groupby';
              showSuggestions.value = false;
            }
          }, [
            h('i', { class: 'fa fa-bars me-1' }),
            h('span', null, 'Group By')
          ]),
          openMenu.value === 'groupby' ? renderGroupByMenu() : null
        ])
      ]);
    };
  }
});

// Reusable Hierarchical Sidebar SearchPanel Component
export const SearchPanelRenderer = defineComponent({
  name: 'SearchPanelRenderer',
  props: {
    arch: { type: Object, required: true },
    activeClient: { type: Object, required: false },
    activeContext: { type: Object, required: false },
    fields: { type: Object, default: () => ({}) }
  },
  emits: ['filterChange'],
  setup(props, { emit }) {
    const initialSelections: Record<string, any[]> = {};
    for (const [key, value] of Object.entries(props.activeContext || {})) {
      if (!key.startsWith('searchpanel_default_')) continue;
      const name = key.slice('searchpanel_default_'.length);
      if (value === false || value === null || value === undefined || value === '') continue;
      initialSelections[name] = Array.isArray(value) ? value : [value];
    }
    const selections = ref<Record<string, any[]>>(initialSelections);
    const fieldTrees = ref<Record<string, any[]>>({});

    const getSearchPanelNode = () => {
      if (!props.arch || props.arch.tag !== 'search') return null;
      return props.arch.children?.find((c: any) => c.tag === 'searchpanel') || null;
    };

    const getSearchFields = () => {
      const panel = getSearchPanelNode();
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
        const meta = (props.fields as Record<string, any>)?.[name] || {};
        const relationModel = meta.relation || FIELD_RELATIONS[name] || '';
        if (Array.isArray(meta.selection) && meta.selection.length > 0) {
          fieldTrees.value[name] = meta.selection.map((option: any) => ({
            id: option[0],
            label: option[1],
            children: []
          }));
          continue;
        }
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
            try {
              const records = await props.activeClient.search_read(
                relationModel,
                [],
                ['name'],
                undefined,
                undefined,
                props.activeContext || {}
              );
              fieldTrees.value[name] = buildHierarchy(records);
            } catch (e2) {
              fieldTrees.value[name] = [];
            }
          }
        } else {
          fieldTrees.value[name] = [];
        }
      }
    };

    const buildPanelDomain = (selectionMap: Record<string, any[]>): any[] => {
      const domains: any[] = [];
      for (const [key, selectedIds] of Object.entries(selectionMap)) {
        if (selectedIds && selectedIds.length > 0) {
          if (selectedIds.length === 1) {
            domains.push([key, '=', selectedIds[0]]);
          } else {
            domains.push([key, 'in', selectedIds]);
          }
        }
      }
      return domains;
    };

    const handleNodeCheck = (fieldName: string, checkedKeys: any[]) => {
      selections.value = { ...selections.value, [fieldName]: checkedKeys };
      emit('filterChange', buildPanelDomain(selections.value));
    };

    if (getCurrentInstance()) {
      onMounted(() => {
        loadFieldTrees();
        if (Object.keys(initialSelections).length > 0) {
          emit('filterChange', buildPanelDomain(selections.value));
        }
      });
    }
    watch(() => [props.arch, props.fields, props.activeContext], loadFieldTrees, { deep: true });

    return () => {
      const fields = getSearchFields();
      if (fields.length === 0) return null;
      const panelNode = getSearchPanelNode();
      const panelClass = panelNode?.attrs?.class || '';

      return h('aside', {
        class: ['o_search_panel_renderer', panelClass]
      }, [
        ...fields.map((f: any) => {
          const name = f.attrs.name;
          const meta = (props.fields as Record<string, any>)?.[name] || {};
          const label = f.attrs.string || meta.string || name.replace('_id', '').toUpperCase();
          const treeData = fieldTrees.value[name] || [];
          const expand = f.attrs.expand === '1' || f.attrs.expand === 'true' || f.attrs.expand === 'True';
          const enableCounters = f.attrs.enable_counters === '1' || f.attrs.enable_counters === 'true' || f.attrs.enable_counters === 'True';

          return h('div', {
            key: name,
            class: 'o_search_panel_section',
            'data-field': name,
            'data-expand': expand ? '1' : '0',
            'data-enable-counters': enableCounters ? '1' : '0'
          }, [
            h('div', { class: 'o_search_panel_section_header o_search_panel_label' }, label),
            h(ElTree, {
              data: treeData,
              showCheckbox: true,
              nodeKey: 'id',
              defaultCheckedKeys: selections.value[name] || [],
              defaultExpandAll: true,
              props: {
                label: 'label',
                children: 'children'
              },
              renderContent: (h_render: any, { node }: any) => {
                const iconClass = f.attrs.icon || 'fa-folder';
                return h_render('span', { class: 'o_search_panel_tree_label', style: 'display: flex; align-items: center; gap: 6px;' }, [
                  f.attrs.icon ? h_render('i', { class: `fa ${iconClass}`, style: 'color: #94a3b8; font-size: 12px;' }) : null,
                  h_render('span', { class: 'o_search_panel_node_name' }, node.label)
                ]);
              },
              onCheck: (node: any, checkState: any) => {
                handleNodeCheck(name, checkState.checkedKeys);
              }
            })
          ]);
        })
      ]);
    };
  }
});
