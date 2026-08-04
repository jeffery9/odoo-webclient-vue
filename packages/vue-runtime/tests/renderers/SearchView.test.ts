import { describe, test, expect, vi } from 'vitest';
import { ElCheckboxGroup } from 'element-plus';
import { SearchView, SearchPanelRenderer, getPrimaryRange, getComparisonRange } from '../../src/renderers/SearchView.js';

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

  test('should render SearchView multi-criteria input grid, filters, and groupbys successfully', () => {
    const fieldValues = { name: '', user_id: null };
    const activeFilters: string[] = [];
    const activeGroupBys: string[] = [];

    const cpInstance = SearchView as any;
    const renderFn = cpInstance.setup({
      arch: searchArch,
      fieldValues,
      activeFilters,
      activeGroupBys
    }, {});
    const vnode = renderFn();

    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toContain('o_odoo_search_view');

    const gridDiv = vnode.children[1];
    expect(gridDiv.props.class).toContain('grid');
    expect(gridDiv.children.length).toBe(2); // name, user_id inputs
    expect(gridDiv.children[0].children[0].children).toBe('Name');
    expect(gridDiv.children[1].children[0].children).toBe('Responsible');

    const combinedDiv = vnode.children[2];
    expect(combinedDiv.props.class).toContain('o_predefined_filters_row');

    // First child is the Filters group
    const filtersGroup = combinedDiv.children[0];
    expect(filtersGroup.children[0].children).toBe('快捷过滤 (Quick Filters):');
    expect(filtersGroup.children[1].type).toBe(ElCheckboxGroup);

    // Divider and GroupBys are removed from the predefined filters row!
    expect(combinedDiv.children[1]).toBeUndefined();
  });

  test('should render SearchPanelRenderer hierarchical sidebar successfully', () => {
    const cpInstance = SearchPanelRenderer as any;
    const renderFn = cpInstance.setup({
      arch: searchArch
    }, {});
    const vnode = renderFn();

    expect(vnode.type).toBe('aside');
    expect(vnode.props.class).toContain('o_search_panel_renderer');

    const treeContainer = vnode.children[1];
    expect(treeContainer.children[0].children).toBe('Category');
    
    const treeProps = treeContainer.children[1].props;
    expect(treeProps.renderContent).toBeDefined();

    // Verify dynamic Font Awesome node rendering
    const h_mock = (tag: string, props: any, children: any) => ({ tag, props, children });
    const renderedNode = treeProps.renderContent(h_mock, { node: { label: 'VIP' } });
    expect(renderedNode.tag).toBe('span');
    expect(renderedNode.children[0].props.class).toBe('fa fa-users');
    expect(renderedNode.children[1].children).toBe('VIP');
  });

  test('should compute correct primary and comparison date ranges for YoY and MoM', () => {
    const [thisYearStart, thisYearEnd] = getPrimaryRange('this_year', null);
    const currentYear = new Date().getFullYear();
    expect(thisYearStart).toBe(`${currentYear}-01-01`);
    expect(thisYearEnd).toBe(`${currentYear}-12-31`);

    // Test YoY (-1 year offset)
    const [yoyStart, yoyEnd] = getComparisonRange('2026-08-01', '2026-08-31', 'yoy');
    expect(yoyStart).toBe('2025-08-01');
    expect(yoyEnd).toBe('2025-08-31');

    // Test MoM (length of period offset, 31 days)
    const [momStart, momEnd] = getComparisonRange('2026-08-01', '2026-08-31', 'mom');
    expect(momStart).toBe('2026-07-01');
    expect(momEnd).toBe('2026-07-31');
  });

  test('should initialize with collapsed advanced panel and toggle visibility upon click', () => {
    const arch = {
      tag: 'search',
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Name' } }
      ]
    };
    const fieldValues = { name: '' };
    const cpInstance = SearchView as any;
    const renderFn = cpInstance.setup({
      arch,
      fieldValues,
      activeFilters: [],
      activeGroupBys: []
    }, {});

    // 1. Initial State: showAdvancedPanel is false.
    let vnode = renderFn();

    expect(vnode.children[3].props.class).toContain('o_adv_toggle_bar');
    const toggleBtn = vnode.children[3].children[0];
    expect(toggleBtn.props.class).toContain('o_adv_toggle_btn');
    expect(toggleBtn.children[1].children).toBe('展开高级分析与自定义筛选 (含 统计期间对比、同环比分析、自定义多字段过滤条件)');

    // Advanced panel card should be null initially
    expect(vnode.children[4]).toBeNull();

    // 2. Click the expand button to toggle it
    vnode.children[3].props.onClick();

    // 3. Expanded State: showAdvancedPanel is true.
    vnode = renderFn();
    const updatedToggleBtn = vnode.children[3].children[0];
    expect(updatedToggleBtn.children[1].children).toBe('收起高级分析与自定义筛选');

    const expandedPanel = vnode.children[4];
    expect(expandedPanel).not.toBeNull();
    expect(expandedPanel.props.class).toContain('o_adv_panel_card');
  });

  test('should render Tabbed Advanced Search Hub when expanded', () => {
    const arch = {
      tag: 'search',
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Name' } }
      ]
    };
    const cpInstance = SearchView as any;
    const renderFn = cpInstance.setup({
      arch,
      fieldValues: { name: '' },
      activeFilters: [],
      activeGroupBys: []
    }, {});

    let vnode = renderFn();
    // Expand the panel (at children index 3)
    vnode.children[3].props.onClick();

    vnode = renderFn();
    const expandedPanel = vnode.children[4];
    expect(expandedPanel).not.toBeNull();
    expect(expandedPanel.props.class).toContain('o_adv_panel_card');
    
    // The inner container should be an ElTabs component
    const elTabs = expandedPanel.children[0];
    expect(elTabs.props.modelValue).toBe('query_table');
    
    // It should contain 3 ElTabPane children
    const panes = elTabs.children.default();
    expect(panes.length).toBe(3);
    expect(panes[0].props.name).toBe('query_table');
    expect(panes[1].props.name).toBe('group_by');
    expect(panes[2].props.name).toBe('period_analysis');
  });

  test('should render searchbar badges and support click-to-cancel', () => {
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
    // Validate facet badges container
    const facetsNode = vnode.children.find((c: any) => c && c.props && c.props.class && c.props.class.includes('o_searchview_facets'));
    expect(facetsNode).toBeDefined();

    // The facets row should contain badges for active filters and explicit search values
    const badges = facetsNode.children.flat().filter(Boolean);
    expect(badges.length).toBe(2); // One for filter: draft, one for field: name

    // Trigger close on the draft filter badge
    const filterBadge = badges[0];
    filterBadge.props.onClose();
    expect(emitMock).toHaveBeenCalledWith('update:activeFilters', []);

    // Trigger close on the name field badge
    const fieldBadge = badges[1];
    fieldBadge.props.onClose();
    expect(emitMock).toHaveBeenCalledWith('update:fieldValues', { name: '' });
  });
});
