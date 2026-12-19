import { describe, test, expect, vi } from 'vitest';
import {
  SearchView,
  SearchPanelRenderer,
  buildSearchDomain,
  extractSearchDefaults,
  getPrimaryRange,
  getComparisonRange,
  getDateFilterPeriodRange,
  buildDateFilterDomain,
  parseDateFilterToken,
  formatDateFilterSelection,
  isSelectPopoverTarget
} from '../../src/renderers/SearchView.js';
import { ElSelectV2 } from 'element-plus';

const collect = (vnode: any, predicate: (n: any) => boolean, out: any[] = []): any[] => {
  if (!vnode || typeof vnode !== 'object') return out;
  if (Array.isArray(vnode)) {
    vnode.forEach((child) => collect(child, predicate, out));
    return out;
  }
  if (predicate(vnode)) out.push(vnode);
  const children = vnode.children;
  if (Array.isArray(children)) {
    children.forEach((child) => collect(child, predicate, out));
  } else if (children && typeof children === 'object') {
    Object.values(children).forEach((child) => collect(child, predicate, out));
  }
  return out;
};

const byClass = (vnode: any, cls: string) =>
  collect(vnode, (n: any) => {
    const c = n.props?.class;
    if (!c) return false;
    return typeof c === 'string' ? c.includes(cls) : Array.isArray(c) && c.join(' ').includes(cls);
  });

const baseArch = {
  attrs: { string: 'Search Sample' },
  tag: 'search',
  children: [
    {
      tag: 'field',
      attrs: {
        name: 'name',
        string: 'Name',
        filter_domain: "['|', ('name', 'ilike', self), ('code', 'ilike', self)]"
      }
    },
    { tag: 'field', attrs: { name: 'user_id', string: 'Responsible' } },
    { tag: 'filter', attrs: { string: 'Draft', name: 'draft', domain: "[('state', '=', 'draft')]" } },
    { tag: 'separator' },
    {
      tag: 'group',
      children: [
        { tag: 'filter', attrs: { string: 'Salesperson', name: 'groupby_user', context: "{'group_by': 'user_id'}" } }
      ]
    }
  ]
};

describe('SearchView and SearchPanelRenderer', () => {
  const searchArch = {
    tag: 'search',
    children: [
      { tag: 'field', attrs: { name: 'name', string: 'Name' } },
      { tag: 'field', attrs: { name: 'user_id', string: 'Responsible' } },
      { tag: 'filter', attrs: { string: 'Draft', name: 'draft', domain: "[('state', '=', 'draft')]" } },
      { tag: 'filter', attrs: { string: 'Salesperson', name: 'groupby_user', context: "{'group_by': 'user_id'}" } },
      {
        tag: 'searchpanel',
        children: [
          { tag: 'field', attrs: { name: 'category_id', string: 'Category', icon: 'fa-users' } }
        ]
      }
    ]
  };

  test('builds Odoo domains from filter_domain, predefined filters and group_bys', () => {
    const state = buildSearchDomain(
      baseArch,
      { name: 'sale', user_id: 7 },
      ['draft'],
      ['groupby_user'],
      { user_id: { type: 'many2one', relation: 'res.users' } }
    );
    expect(state.groupBy).toEqual(['user_id']);
    expect(state.domain).toEqual([
      '|', ['name', 'ilike', 'sale'], ['code', 'ilike', 'sale'],
      ['user_id', '=', 7],
      ['state', '=', 'draft']
    ]);
  });

  test('renders Odoo-style search bar with input, filters and group-by menus', () => {
    const cpInstance = SearchView as any;
    const renderFn = cpInstance.setup({
      arch: baseArch,
      fieldValues: { name: '', user_id: '' },
      activeFilters: [],
      activeGroupBys: [],
      fields: {}
    }, { emit: vi.fn() });
    const vnode = renderFn();

    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toContain('o_odoo_search_view');

    const inputs = byClass(vnode, 'o_search_input');
    expect(inputs.length).toBe(1);
    expect(inputs[0].props.placeholder).toBe('Search Sample');

    expect(byClass(vnode, 'o_search_filters_btn').length).toBe(1);
    expect(byClass(vnode, 'o_search_groupby_btn').length).toBe(1);
  });

  test('typing text and pressing Enter applies the first search field and emits update:fieldValues', () => {
    const cpInstance = SearchView as any;
    const emitMock = vi.fn();
    const renderFn = cpInstance.setup({
      arch: baseArch,
      fieldValues: { name: '', user_id: '' },
      activeFilters: [],
      activeGroupBys: [],
      fields: {}
    }, { emit: emitMock });

    let vnode = renderFn();
    let input = byClass(vnode, 'o_search_input')[0];
    input.props.onInput({ target: { value: 'sale' } });
    vnode = renderFn();
    input = byClass(vnode, 'o_search_input')[0];
    expect(input.props.value).toBe('sale');
    input.props.onKeydown({ key: 'Enter' });

    expect(emitMock).toHaveBeenCalledWith('update:fieldValues', { name: 'sale', user_id: '' });
  });

  test('field suggestions choose the field used for the search text', () => {
    const cpInstance = SearchView as any;
    const emitMock = vi.fn();
    const renderFn = cpInstance.setup({
      arch: baseArch,
      fieldValues: { name: '', user_id: '' },
      activeFilters: [],
      activeGroupBys: [],
      fields: {}
    }, { emit: emitMock });

    let vnode = renderFn();
    const input = byClass(vnode, 'o_search_input')[0];
    input.props.onInput({ target: { value: 'Admin' } });
    vnode = renderFn();
    const suggestions = byClass(vnode, 'o_search_field_suggestion');
    expect(suggestions.length).toBe(2);
    suggestions[1].props.onClick();
    expect(emitMock).toHaveBeenCalledWith('update:fieldValues', { name: '', user_id: 'Admin' });
  });

  test('filters dropdown lists predefined filters and toggles active filters', () => {
    const cpInstance = SearchView as any;
    const emitMock = vi.fn();
    const renderFn = cpInstance.setup({
      arch: baseArch,
      fieldValues: {},
      activeFilters: [],
      activeGroupBys: [],
      fields: {}
    }, { emit: emitMock });

    let vnode = renderFn();
    byClass(vnode, 'o_search_filters_btn')[0].props.onClick({ stopPropagation: () => {} });
    vnode = renderFn();

    const menu = byClass(vnode, 'o_search_filters_menu')[0];
    expect(menu).toBeDefined();
    const items = byClass(vnode, 'o_filter_item');
    expect(items.length).toBe(1);
    expect(items[0].children[1].children).toBe('Draft');
    items[0].props.onClick();
    expect(emitMock).toHaveBeenCalledWith('update:activeFilters', ['draft']);
  });

  test('group by dropdown toggles active group bys', () => {
    const cpInstance = SearchView as any;
    const emitMock = vi.fn();
    const renderFn = cpInstance.setup({
      arch: baseArch,
      fieldValues: {},
      activeFilters: [],
      activeGroupBys: [],
      fields: {}
    }, { emit: emitMock });

    let vnode = renderFn();
    byClass(vnode, 'o_search_groupby_btn')[0].props.onClick({ stopPropagation: () => {} });
    vnode = renderFn();
    const items = byClass(vnode, 'o_groupby_item');
    expect(items.length).toBe(1);
    items[0].props.onClick();
    expect(emitMock).toHaveBeenCalledWith('update:activeGroupBys', ['groupby_user']);
  });

  test('renders searchbar facets and supports click-to-cancel', () => {
    const searchArch = {
      tag: 'search',
      children: [
        { tag: 'filter', attrs: { name: 'draft', string: 'Draft Sales' } },
        { tag: 'field', attrs: { name: 'name', string: 'Name' } }
      ]
    };

    const fieldValues = { name: 'Screwdriver' };
    const activeFilters = ['draft'];
    const activeGroupBys: string[] = [];

    const searchInstance = SearchView as any;
    const emitMock = vi.fn();
    const renderFn = searchInstance.setup({
      arch: searchArch,
      fieldValues,
      activeFilters,
      activeGroupBys
    }, { emit: emitMock });

    const vnode = renderFn();
    const filters = byClass(vnode, 'o_search_facet_filter');
    const fields = byClass(vnode, 'o_search_facet_field');
    expect(filters.length).toBe(1);
    expect(fields.length).toBe(1);
    expect(fields[0].children[0].children).toBe('Name: Screwdriver');

    byClass(filters[0], 'o_search_facet_close')[0].props.onClick();
    expect(emitMock).toHaveBeenCalledWith('update:activeFilters', []);

    byClass(fields[0], 'o_search_facet_close')[0].props.onClick();
    expect(emitMock).toHaveBeenCalledWith('update:fieldValues', { name: '' });
  });

  test('should compute correct primary and comparison date ranges for YoY and MoM', () => {
    const [thisYearStart, thisYearEnd] = getPrimaryRange('this_year', null);
    const currentYear = new Date().getFullYear();
    expect(thisYearStart).toBe(`${currentYear}-01-01`);
    expect(thisYearEnd).toBe(`${currentYear}-12-31`);

    const [yoyStart, yoyEnd] = getComparisonRange('2026-08-01', '2026-08-31', 'yoy');
    expect(yoyStart).toBe('2025-08-01');
    expect(yoyEnd).toBe('2025-08-31');

    const [momStart, momEnd] = getComparisonRange('2026-08-01', '2026-08-31', 'mom');
    expect(momStart).toBe('2026-07-01');
    expect(momEnd).toBe('2026-07-31');
  });

  test('should render SearchPanelRenderer sidebar sections and emit in-domain filters', () => {
    const cpInstance = SearchPanelRenderer as any;
    const emitMock = vi.fn();
    const renderFn = cpInstance.setup({
      arch: searchArch,
      fields: { category_id: { type: 'many2one', relation: 'res.product.category', string: 'Category' } }
    }, { emit: emitMock });
    const vnode = renderFn();

    expect(vnode.type).toBe('aside');
    const asideClass = Array.isArray(vnode.props.class) ? vnode.props.class.join(' ') : String(vnode.props.class);
    expect(asideClass).toContain('o_search_panel_renderer');

    const section = vnode.children[0];
    expect(section.props.class).toContain('o_search_panel_section');
    expect(section.children[0].children).toBe('Category');

    const treeProps = section.children[1].props;
    expect(treeProps.renderContent).toBeDefined();

    const h_mock = (tag: string, props: any, children: any) => ({ tag, props, children });
    const renderedNode = treeProps.renderContent(h_mock, { node: { label: 'VIP' } });
    expect(renderedNode.tag).toBe('span');
    expect(renderedNode.children[0].props.class).toBe('fa fa-users');
    expect(renderedNode.children[1].children).toBe('VIP');

    treeProps.onCheck(null, { checkedKeys: ['a', 'b'] });
    expect(emitMock).toHaveBeenCalledWith('filterChange', [['category_id', 'in', ['a', 'b']]]);
  });

  test('extractSearchDefaults activates filters, group bys and search fields from search_default_* context keys', () => {
    const arch = {
      tag: 'search',
      attrs: {},
      children: [
        { tag: 'field', attrs: { name: 'name' } },
        { tag: 'filter', attrs: { name: 'app', domain: "[('application', '=', True)]" } },
        { tag: 'filter', attrs: { name: 'group_country', context: "{'group_by': 'country_id'}" } },
        { tag: 'filter', attrs: { name: 'disabled', domain: "[('active', '=', True)]" } }
      ]
    };
    const defaults = extractSearchDefaults(arch, {
      search_default_app: 1,
      search_default_group_country: 1,
      search_default_disabled: 0,
      search_default_name: 'sale'
    }, {});
    expect(defaults.activeFilters).toEqual(['app']);
    expect(defaults.activeGroupBys).toEqual(['group_country']);
    expect(defaults.fieldValues).toEqual({ name: 'sale' });
    expect(defaults.state.domain).toEqual([['name', 'like', 'sale'], ['application', '=', true]]);
    expect(defaults.state.groupBy).toEqual(['country_id']);
  });

  test('date filters build Odoo range domains from period ids', () => {
    const node = { tag: 'filter', attrs: { name: 'filter_date', string: 'Date', date: 'create_date', default_period: 'this_month' } };
    const reference = new Date(2026, 11, 19);

    expect(getDateFilterPeriodRange('month-1', reference)).toEqual({
      start: new Date(2026, 10, 1),
      end: new Date(2026, 10, 30),
      label: 'November 2026'
    });
    expect(buildDateFilterDomain(node, ['month-1'], { create_date: { type: 'date' } }, reference)).toEqual([
      ['create_date', '>=', '2026-11-01'],
      ['create_date', '<=', '2026-11-30']
    ]);
    expect(parseDateFilterToken('filter_date:month-1', [node])?.selections).toEqual(['month-1']);

    const customNode = {
      ...node,
      children: [{ tag: 'filter', attrs: { name: 'last_year', string: 'Last Year', domain: '[]' } }]
    };
    expect(formatDateFilterSelection(['last_year'], customNode)).toBe('Last Year');
  });

  test('search_default_* and default_period select date-filter periods', () => {
    const arch = {
      tag: 'search',
      attrs: {},
      children: [
        { tag: 'filter', attrs: { name: 'filter_date', date: 'create_date', default_period: 'this_month' } }
      ]
    };
    const defaults = extractSearchDefaults(arch, { search_default_filter_date: 1 }, {});
    expect(defaults.activeFilters).toEqual(['filter_date:this_month']);

    const explicit = extractSearchDefaults(arch, { search_default_filter_date: 'month-1,first_quarter' }, {});
    expect(explicit.activeFilters).toEqual(['filter_date:month-1,first_quarter']);
    expect(explicit.state.domain.length).toBeGreaterThan(0);
  });

  test('date filter menu exposes period selection and relative navigation', () => {
    const arch = {
      tag: 'search',
      attrs: {},
      children: [
        { tag: 'filter', attrs: { name: 'filter_date', string: 'Date', date: 'create_date', default_period: 'this_month' } }
      ]
    };
    const emitMock = vi.fn();
    const renderFn = (SearchView as any).setup({
      arch,
      fieldValues: {},
      activeFilters: [],
      activeGroupBys: [],
      fields: { create_date: { type: 'date' } }
    }, { emit: emitMock });

    byClass(renderFn(), 'o_search_filters_btn')[0].props.onClick({ stopPropagation() {} });
    const menu = renderFn();
    const select = byClass(menu, 'o_search_date_period')[0];
    expect(select).toBeTruthy();
    expect(select.type).toBe(ElSelectV2);
    const optionIds = select.props.options
      .map((option: any) => option.value)
      .filter(Boolean);
    expect(optionIds).toContain('month-1');
    expect(optionIds).toContain('this_month');
    expect(optionIds).toContain('today');

    select.props['onUpdate:modelValue']('month-1');
    expect(emitMock).toHaveBeenCalledWith('update:activeFilters', ['filter_date:month-1']);

    const relativeSetup = (SearchView as any).setup({
      arch,
      fieldValues: {},
      activeFilters: ['filter_date:this_month'],
      activeGroupBys: [],
      fields: { create_date: { type: 'date' } }
    }, { emit: emitMock });
    byClass(relativeSetup(), 'o_search_filters_btn')[0].props.onClick({ stopPropagation() {} });
    const next = byClass(relativeSetup(), 'o_search_date_next')[0];
    expect(next).toBeTruthy();
    next.props.onClick();
    expect(emitMock).toHaveBeenCalledWith('update:activeFilters', ['filter_date:this_month@1']);
  });

  test('teleported select options are not treated as outside clicks', () => {
    class FakeElement {
      constructor(private readonly insidePopover: boolean) {}
      closest(selector: string) {
        return this.insidePopover && selector.includes('.el-popper') ? this : null;
      }
    }
    vi.stubGlobal('Element', FakeElement);
    try {
      expect(isSelectPopoverTarget(new FakeElement(true))).toBe(true);
      expect(isSelectPopoverTarget(new FakeElement(false))).toBe(false);
      expect(isSelectPopoverTarget(null)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
