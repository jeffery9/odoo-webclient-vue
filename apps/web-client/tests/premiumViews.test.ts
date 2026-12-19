import { describe, expect, test, vi } from 'vitest';
import { ElPagination, ElTable, ElTableColumn, ElTabs } from 'element-plus';
import { OdooPage } from '@odoo/vue-runtime';
import { RecordProxy } from '@odoo/sdk';
import { PremiumListRenderer } from '../src/widgets/PremiumListRenderer.js';
import { PremiumNotebook } from '../src/widgets/PremiumNotebook.js';
import { ControlPanel } from '../src/layout/ControlPanel.js';

describe('Vue ecosystem view wrappers', () => {
  const arch = {
    tag: 'tree',
    attrs: {},
    children: [
      { tag: 'field', attrs: { name: 'name' } },
      { tag: 'field', attrs: { name: 'active', widget: 'boolean' } }
    ]
  };

  test('list renderer uses ElTable while preserving Odoo list semantics', () => {
    const records = [
      new RecordProxy('res.partner', { id: 1, name: 'Admin', active: true }),
      new RecordProxy('res.partner', { id: 2, name: 'Partner', active: false })
    ];
    const emitted: any[] = [];
    const vnode = (PremiumListRenderer as any).setup({
      arch,
      records,
      model: 'res.partner',
      fields: {
        name: { type: 'char', string: 'Name' },
        active: { type: 'boolean', string: 'Active' }
      },
      groups: null
    }, { emit: (event: string, value: any) => emitted.push([event, value]) })();

    expect(vnode.props.class).toContain('o_list_renderer_container');
    const table = vnode.children[0];
    expect(table.type).toBe(ElTable);
    expect(table.props.data).toEqual(records);
    expect(table.props.class).toContain('o_list_view');

    const columns = table.children.default();
    expect(columns[0].type).toBe(ElTableColumn);
    expect(columns).toHaveLength(4);

    table.props.onRowClick(records[1], null, { target: { closest: () => null } });
    expect(emitted).toEqual([['rowClick', records[1]]]);
  });

  test('list renderer spans grouped header and footer rows across all columns', () => {
    const group = {
      key: 'active',
      label: 'Active',
      count: 1,
      unfolded: true,
      aggregates: { 'name:count': 1 },
      records: [new RecordProxy('res.partner', { id: 1, name: 'Admin', active: true })]
    };
    const vnode = (PremiumListRenderer as any).setup({
      arch,
      records: group.records,
      model: 'res.partner',
      fields: { name: { type: 'char' }, active: { type: 'boolean' } },
      groups: [group]
    }, { emit: () => {} })();

    const table = vnode.children[0];
    expect(table.props.data[0].__group).toBe(group);
    expect(table.props.spanMethod({ row: table.props.data[0], columnIndex: 0 }).colspan).toBe(4);
    expect(table.props.spanMethod({ row: table.props.data[0], columnIndex: 1 }).colspan).toBe(0);
    expect(table.props.rowClassName({ row: table.props.data[0] })).toContain('o_group_header');
  });

  test('control panel uses ElPagination for previous and next page actions', () => {
    const onPageNext = vi.fn();
    const vnode = (ControlPanel as any).setup({
      activeViewType: 'list',
      selectedRecord: null,
      readonlyMode: true,
      searchQuery: '',
      currentOffset: 80,
      currentLimit: 20,
      totalRecordsCount: 100,
      onPageNext,
      onPagePrev: vi.fn(),
      onSearchInput: vi.fn(),
      onCreate: vi.fn(),
      onToggleEdit: vi.fn(),
      onSaveChanges: vi.fn(),
      onDiscardChanges: vi.fn(),
      onBackToList: vi.fn(),
      onSetViewType: vi.fn()
    })();

    const right = vnode.children[1];
    const pager = right.children[0].children[0];
    expect(pager.props.class).toContain('o_ecosystem_pager');
    const pagination = pager.children[0];
    expect(pagination.type).toBe(ElPagination);
    expect(pagination.props.currentPage).toBe(5);
    expect(pagination.props.total).toBe(100);
    expect(pagination.props.layout).toBe('prev, next');
    pagination.props.onNextClick();
    expect(onPageNext).toHaveBeenCalledOnce();
  });

  test('notebook uses ElTabs while keeping Odoo page visibility and lazy rendering', () => {
    const node = {
      tag: 'notebook',
      children: [
        { tag: 'page', attrs: { string: 'First' }, children: [] },
        { tag: 'page', attrs: { string: 'Second', invisible: '1' }, children: [] },
        { tag: 'page', attrs: { string: 'Third' }, children: [] }
      ]
    };
    const renderFn = (PremiumNotebook as any).setup({
      node,
      renderNode: () => null,
      record: new RecordProxy('res.partner', { id: 1 })
    }, {});

    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_notebook');
    const tabs = vnode.children[0];
    expect(tabs.type).toBe(ElTabs);
    const panes = tabs.children.default();
    expect(panes).toHaveLength(2);
    expect(panes[0].props.label).toBe('First');
    expect(panes[1].props.label).toBe('Third');
    expect(panes[1].children.default()).toBeNull();

    tabs.props['onUpdate:modelValue']('1');
    const switched = renderFn().children[0].children.default();
    expect(switched[0].props.label).toBe('First');
    expect(switched[1].children.default().children[0].type).toBe(OdooPage);
  });
});
