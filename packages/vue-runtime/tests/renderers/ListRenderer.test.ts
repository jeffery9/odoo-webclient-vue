import { describe, test, expect } from 'vitest';
import { ListRenderer } from '../../src/renderers/index.js';
import { componentRegistry } from '../../src/registry.js';
import { FieldChar } from '../../src/widgets/index.js';
import { RecordProxy } from '@odoo/sdk';

describe('ListRenderer', () => {
  // Register widget char for renderer resolving tests
  componentRegistry.add('char', FieldChar);

  const listArch = {
    type: 'list',
    children: [
      { tag: 'field', attrs: { name: 'name', string: 'Product Name' } },
      { tag: 'field', attrs: { name: 'price', string: 'Unit Price' } }
    ]
  };

  const records = [
    new RecordProxy('product.product', { id: 1, name: 'Screwdriver', price: 15.0 }),
    new RecordProxy('product.product', { id: 2, name: 'Hammer', price: 25.0 })
  ];

  test('should compile ListRenderer arch and records into dynamic VNode table trees', () => {
    // Instantiate component and capture render output
    const listInstance = ListRenderer as any;
    
    // Call the setup/render manually to inspect returned VNode structures
    const renderFn = listInstance.setup({ arch: listArch, records }, {});
    const vnode = renderFn();

    expect(vnode.type).toBe('div');
    const table = vnode.children[0];
    expect(table.type).toBe('table');
    
    // table -> thead -> tr -> th list
    const thead = table.children[0];
    expect(thead.type).toBe('thead');
    const headerCols = thead.children[0].children; // array of th
    // headerCols[0] is checkbox th, headerCols[1] is Product Name, headerCols[2] is Unit Price, headerCols[3] is Cog th
    expect(headerCols[1].children).toBe('Product Name');
    expect(headerCols[2].children).toBe('Unit Price');

    // table -> tbody -> tr list
    const tbody = table.children[1];
    expect(tbody.type).toBe('tbody');
    expect(tbody.children.length).toBe(2); // 2 records
    
    const firstRowFirstCellSpan = tbody.children[0].children[1].children[0] || tbody.children[0].children[1].children;
    expect(firstRowFirstCellSpan.children).toBe('Screwdriver');

    const secondRowFirstCellSpan = tbody.children[1].children[1].children[0] || tbody.children[1].children[1].children;
    expect(secondRowFirstCellSpan.children).toBe('Hammer');
  });

  test('should support row click to toggle inline active edits', () => {
    const listInstance = ListRenderer as any;
    const editableArch = {
      type: 'list',
      attrs: { editable: 'top' },
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Product Name' } }
      ]
    };

    const renderFn = listInstance.setup({ arch: editableArch, records }, {});
    
    // Initial Render - all rows are read-only since activeRowId is null by default
    let vnode = renderFn();
    let tbody = vnode.children[0].children[1];

    const getWidget = (tdVNode: any) => {
      return Array.isArray(tdVNode.children) ? tdVNode.children[0] : tdVNode.children;
    };
    
    // First row cell widget prop is readonly: true (tds[0] is checkbox td, tds[1] is name td)
    let firstRowCellWidget = getWidget(tbody.children[0].children[1]);
    expect(firstRowCellWidget.props.readonly).toBe(true);

    // Click on row 1 to toggle edit state
    tbody.children[0].props.onClick();
    
    // Re-render and assert first row fields are edit mode (readonly: false)
    vnode = renderFn();
    tbody = vnode.children[0].children[1];
    
    firstRowCellWidget = getWidget(tbody.children[0].children[1]);
    expect(firstRowCellWidget.props.readonly).toBe(false); // Editable!

    // Second row cell widget prop remains readonly: true
    let secondRowCellWidget = getWidget(tbody.children[1].children[1]);
    expect(secondRowCellWidget.props.readonly).toBe(true);
  });

  test('should compile and evaluate dynamic row decorations via Odoo Python expressions', () => {
    const listInstance = ListRenderer as any;
    const decoratedArch = {
      type: 'list',
      attrs: {
        'decoration-danger': "price >= 20.0",
        'decoration-bf': "id == 1"
      },
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Product Name' } }
      ]
    };

    const renderFn = listInstance.setup({ arch: decoratedArch, records }, {});
    const vnode = renderFn();
    const tbody = vnode.children[0].children[1];

    // Record 1 (Screwdriver, price: 15, id: 1)
    // Matches: id == 1 -> decoration-bf -> font-bold
    // Fails: price >= 20.0
    const firstRow = tbody.children[0];
    expect(firstRow.props.class).toContain('font-bold');
    expect(firstRow.props.class).not.toContain('text-red-600');

    // Record 2 (Hammer, price: 25, id: 2)
    // Matches: price >= 20.0 -> decoration-danger -> text-red-600 font-medium
    // Fails: id == 1
    const secondRow = tbody.children[1];
    expect(secondRow.props.class).toContain('text-red-600');
    expect(secondRow.props.class).toContain('font-medium');
    expect(secondRow.props.class).not.toContain('font-bold');
  });

  test('should assign sticky classes to the first column cells and hover lift styles to table rows', () => {
    const listInstance = ListRenderer as any;
    const multiColArch = {
      type: 'list',
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Name' } },
        { tag: 'field', attrs: { name: 'price', string: 'Price' } }
      ]
    };

    const renderFn = listInstance.setup({ arch: multiColArch, records }, {});
    const vnode = renderFn();

    const thead = vnode.children[0].children[0];
    const tbody = vnode.children[0].children[1];

    // Verify headers: first th has sticky class, second does not
    const ths = thead.children[0].children;
    // ths[0] is checkbox th, ths[1] is Name, ths[2] is Price
    expect(ths[1].props.class).toContain('o_sticky_first_col');
    expect(ths[2].props.class).not.toContain('o_sticky_first_col');

    // Verify row and cells
    const firstRow = tbody.children[0];
    expect(firstRow.props.class).toContain('o_hover_lift');

    const tds = firstRow.children;
    // tds[0] is checkbox td, tds[1] is Name, tds[2] is Price
    expect(tds[1].props.class).toContain('o_sticky_first_col');
    expect(tds[2].props.class).not.toContain('o_sticky_first_col');
  });

  test('should support multiselect selection header and dynamic column toggles', () => {
    const listArchWithHeader = {
      type: 'list',
      children: [
        { tag: 'header', children: [{ tag: 'button', attrs: { name: 'approve', string: 'Approve' } }] },
        { tag: 'field', attrs: { name: 'name', string: 'Name', optional: 'show' } },
        { tag: 'field', attrs: { name: 'price', string: 'Price', optional: 'hide' } }
      ]
    };

    const listInstance = ListRenderer as any;
    const renderFn = listInstance.setup({ arch: listArchWithHeader, records }, {});
    
    // Initial Render
    let vnode = renderFn();
    // Validate visibility initial states: name visible (optional="show" default true), price hidden (optional="hide" default false)
    const headersTr = vnode.children[0].children[0].children[0]; // table -> thead -> tr
    const visibleHeaders = headersTr.children.map((c: any) => c.children).flat().filter(Boolean);
    expect(visibleHeaders).toContain('Name');
    expect(visibleHeaders).not.toContain('Price');
  });

  test('should render One2many sub-list controls and spanned section and note rows', () => {
    const subListArch = {
      type: 'list',
      children: [
        { tag: 'control', children: [{ tag: 'create', attrs: { string: 'Add Section', context: "{'default_display_type': 'line_section'}" } }] },
        { tag: 'field', attrs: { name: 'name', string: 'Description' } }
      ]
    };

    const mixedRecords = [
      new RecordProxy('sale.order.line', { id: 1, name: 'Main Section', display_type: 'line_section' }),
      new RecordProxy('sale.order.line', { id: 2, name: 'Normal Line' })
    ];

    const listInstance = ListRenderer as any;
    const renderFn = listInstance.setup({ arch: subListArch, records: mixedRecords }, {});
    const vnode = renderFn();

    // Check tbody rows
    const tbody = vnode.children[0].children[1]; // table -> tbody
    const sectionTr = tbody.children[0];
    const normalTr = tbody.children[1];

    // Section row cell should span 100% (colspan)
    expect(sectionTr.props.class).toContain('o_is_line_section');
    const cell = sectionTr.children[0];
    expect(cell.props.colspan).toBe(100);
  });

  test('should compute and render column aggregates inside tfoot', () => {
    const listArchWithSum = {
      type: 'list',
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Product' } },
        { tag: 'field', attrs: { name: 'price', string: 'Price', sum: 'Total Price' } }
      ]
    };

    const listInstance = ListRenderer as any;
    const renderFn = listInstance.setup({ arch: listArchWithSum, records }, {});
    const vnode = renderFn();

    const tfoot = vnode.children[0].children[2]; // table -> tfoot
    expect(tfoot.type).toBe('tfoot');
    const totalCell = tfoot.children[0].children[1]; // second column total
    expect(totalCell.children).toContain('40'); // 15 + 25 = 40
  });

  test('should render dynamic Activity column header and background row style tints if activity fields are present', () => {
    const listInstance = ListRenderer as any;
    const recordsWithActivities = [
      new RecordProxy('res.partner', { id: 1, name: 'Screwdriver', activity_ids: [101], _values: { activity_ids: [101] } })
    ];

    const renderFn = listInstance.setup({ arch: listArch, records: recordsWithActivities }, {});
    const vnode = renderFn();

    const table = vnode.children[0];
    
    // table -> thead -> tr
    const headersTr = table.children[0].children[0];
    const ths = headersTr.children;
    // Expected ths: selectAllTh, Product Name, Unit Price, o_list_activity_header, cogTh
    const activityHeader = ths.find((th: any) => th && th.props && th.props.class && th.props.class.includes('o_list_activity_header'));
    expect(activityHeader).toBeDefined();
    expect(activityHeader.children).toBe('待办');

    // table -> tbody -> tr -> tds
    const firstRow = table.children[1].children[0];
    expect(firstRow.props.style).toContain('background-color: #fffbeb;'); // soft amber-yellow background row tint

    const tds = firstRow.children;
    const activityTd = tds.find((td: any) => td && td.props && td.props.class && td.props.class.includes('o_list_activity_cell'));
    expect(activityTd).toBeDefined();
  });

  test('should render server groups with collapsible header rows and toggle callback', () => {
    const listInstance = ListRenderer as any;
    const onToggleGroup = async () => {};
    const groups = [
      { key: 'country_id:0:false', field: 'country_id', label: 'None', count: 2, unfolded: true, records },
      { key: 'country_id:1:1', field: 'country_id', label: 'Belgium', count: 1, unfolded: false, records: [records[0]] }
    ];
    const renderFn = listInstance.setup({ arch: listArch, records, groups, onToggleGroup }, { emit: () => {} });
    const vnode = renderFn();
    const table = vnode.children[0];
    const bodyRows = table.children[1].children;
    expect(bodyRows.length).toBe(4); // 2 group headers + 2 records of unfolded group
    expect(bodyRows[0].props.class).toContain('o_group_header');
    expect(bodyRows[0].children[0].children[0].children).toBe('▾');
    expect(bodyRows[0].children[0].children[1].children).toBe('None');
    expect(bodyRows[0].children[0].children[2].children).toBe('(2)');
    expect(bodyRows[3].props.class).toContain('o_group_header');
    expect(bodyRows[3].children[0].children[0].children).toBe('▸');
    expect(bodyRows[3].children[0].children[1].children).toBe('Belgium');
    // Clicking a group header invokes onToggleGroup with that group
    let toggled: any = null;
    const renderFn2 = listInstance.setup({ arch: listArch, records, groups, onToggleGroup: (g: any) => { toggled = g; } }, { emit: () => {} });
    const vnode2 = renderFn2();
    vnode2.children[0].children[1].children[0].props.onClick();
    expect(toggled?.key).toBe('country_id:0:false');
  });

  test('should render server aggregate footers for groups and folded summaries', () => {
    const aggregateArch = {
      type: 'list',
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Product Name' } },
        { tag: 'field', attrs: { name: 'price', string: 'Unit Price', sum: 'Total' } }
      ]
    };
    const unfoldedGroups = [{
      key: 'country_id:1:1',
      field: 'country_id',
      label: 'Belgium',
      count: 2,
      unfolded: true,
      records,
      aggregates: { __count: 2, 'price:sum': 40 }
    }];
    const renderFn = (ListRenderer as any).setup({
      arch: aggregateArch,
      records,
      groups: unfoldedGroups,
      fields: { price: { type: 'float', string: 'Unit Price' } }
    }, { emit: () => {} });
    const bodyRows = renderFn().children[0].children[1].children;
    const footer = bodyRows[bodyRows.length - 1];
    expect(footer.props.class).toContain('o_group_footer');
    expect(footer.children[0].children).toBe('');
    expect(footer.children[1].children).toBe('Total: 40');

    const foldedRenderFn = (ListRenderer as any).setup({
      arch: aggregateArch,
      records,
      groups: [{ ...unfoldedGroups[0], unfolded: false, records: [] }],
      fields: { price: { type: 'float', string: 'Unit Price' } }
    }, { emit: () => {} });
    const foldedHeader = foldedRenderFn().children[0].children[1].children[0].children[0].children;
    const summary = foldedHeader.find((node: any) => String(node.props?.class || '').includes('o_group_aggregate_summary'));
    expect(summary?.children).toBe('Total: 40');
  });

  test('should render nested multi-level group headers and child records', () => {
    const listInstance = ListRenderer as any;
    const childGroups = [
      { key: 'country_id:1:false', field: 'country_id', label: 'None', count: 2, unfolded: true, loaded: true, records, children: null },
    ];
    const nestedGroups = [
      {
        key: 'parent_id:0:false',
        field: 'parent_id',
        label: 'None',
        count: 2,
        unfolded: true,
        loaded: false,
        records: [],
        children: childGroups,
      },
    ];
    const toggled: string[] = [];
    const renderFn = listInstance.setup({
      arch: listArch,
      records,
      groups: nestedGroups,
      onToggleGroup: (g: any) => { toggled.push(g.key); }
    }, { emit: () => {} });
    const vnode = renderFn();
    const bodyRows = vnode.children[0].children[1].children;
    // 1 root group header + 1 child group header + 2 records
    expect(bodyRows.length).toBe(4);
    expect(bodyRows[0].props.class).toContain('o_group_header');
    expect(bodyRows[0].props['data-group-level']).toBe('0');
    expect(bodyRows[0].children[0].children[1].children).toBe('None');
    expect(bodyRows[1].props.class).toContain('o_group_header');
    expect(bodyRows[1].props['data-group-level']).toBe('1');
    expect(bodyRows[1].props['data-group-field']).toBe('country_id');
    expect(bodyRows[1].children[0].children[0].children).toBe('▾');
    toggled.length = 0;
    bodyRows[1].props.onClick();
    expect(toggled).toEqual(['country_id:1:false']);
  });

  test('should expose inline save and discard actions for the active editable row', async () => {
    const listInstance = ListRenderer as any;
    const editableArch = {
      type: 'list',
      attrs: { editable: 'bottom' },
      children: [{ tag: 'field', attrs: { name: 'name', string: 'Name' } }]
    };
    const editableRecords = [new RecordProxy('x.model', { id: 10, name: 'Alpha' })];
    const saved: any[] = [];
    const discarded: any[] = [];
    const renderFn = listInstance.setup({
      arch: editableArch,
      records: editableRecords,
      onSaveRow: async (rec: any) => { saved.push(rec); },
      onDiscardRow: (rec: any) => { discarded.push(rec); }
    }, { emit: () => {} });

    let vnode = renderFn();
    let tbody = vnode.children[0].children[1];
    // Inactive rows do not show row action buttons.
    expect(tbody.children[0].children.some((td: any) => String(td?.props?.class || '').includes('o_list_row_actions'))).toBe(false);

    // Activate the row.
    tbody.children[0].props.onClick();
    vnode = renderFn();
    tbody = vnode.children[0].children[1];
    const actionsTd = tbody.children[0].children.find((td: any) => String(td?.props?.class || '').includes('o_list_row_actions'));
    expect(actionsTd).toBeTruthy();
    const saveBtn = actionsTd.children.find((el: any) => String(el?.props?.class || '').includes('o_list_row_save'));
    const discardBtn = actionsTd.children.find((el: any) => String(el?.props?.class || '').includes('o_list_row_discard'));
    expect(saveBtn).toBeTruthy();
    expect(discardBtn).toBeTruthy();

    saveBtn.props.onClick({ stopPropagation: () => {} });
    await Promise.resolve();
    expect(saved.length).toBe(1);
    expect(saved[0].id).toBe(10);
    // After save completes the row exits edit mode.
    await new Promise((resolve) => setTimeout(resolve, 0));
    vnode = renderFn();
    expect(vnode.children[0].children[1].children[0].children.some((td: any) => String(td?.props?.class || '').includes('o_list_row_actions'))).toBe(false);

    // Activate again and discard.
    vnode.children[0].children[1].children[0].props.onClick();
    vnode = renderFn();
    const actionsTd2 = vnode.children[0].children[1].children[0].children.find((td: any) => String(td?.props?.class || '').includes('o_list_row_actions'));
    const discardBtn2 = actionsTd2.children.find((el: any) => String(el?.props?.class || '').includes('o_list_row_discard'));
    editableRecords[0].set('name', 'Beta');
    discardBtn2.props.onClick({ stopPropagation: () => {} });
    await Promise.resolve();
    expect(discarded.length).toBe(1);
    expect(discarded[0].id).toBe(10);
  });
});
