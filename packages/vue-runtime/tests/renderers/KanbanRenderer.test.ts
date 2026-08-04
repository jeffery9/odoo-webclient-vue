import { describe, test, expect, vi } from 'vitest';
import { h, reactive } from 'vue';
import { KanbanRenderer } from '../../src/renderers/KanbanRenderer.js';
import { OdooCard } from '../../src/components/OdooCard.js';
import { componentRegistry } from '../../src/registry.js';
import { FieldChar } from '../../src/widgets/index.js';

// Setup Mock Records
class MockRecord {
  public id: number;
  public data: Record<string, any>;
  constructor(id: number, data: Record<string, any>) {
    this.id = id;
    this.data = reactive(data);
  }
  get(key: string) {
    return this.data[key];
  }
  set(key: string, val: any) {
    this.data[key] = val;
  }
}

describe('KanbanRenderer Semantics Alignment Suite', () => {
  componentRegistry.add('char', FieldChar);

  const mockArchFlat = {
    tag: 'kanban',
    attrs: {},
    children: [
      { tag: 'field', attrs: { name: 'name', string: 'Opportunity' } },
      { tag: 'field', attrs: { name: 'planned_revenue', string: 'Expected Revenue' } }
    ]
  };

  const mockArchGrouped = {
    tag: 'kanban',
    attrs: { default_group_by: 'stage_id' },
    children: [
      { tag: 'field', attrs: { name: 'name', string: 'Opportunity' } },
      { tag: 'field', attrs: { name: 'stage_id', string: 'Stage' } },
      { tag: 'field', attrs: { name: 'user_id', string: 'Salesperson' } }
    ]
  };

  test('should render fallback card grid layout when no grouping field is specified', () => {
    const records = [
      new MockRecord(1, { name: 'Odoo 19 Rollout', planned_revenue: 50000 }),
      new MockRecord(2, { name: 'Shopify Sync Fix', planned_revenue: 15000 })
    ];

    const cpInstance = KanbanRenderer as any;
    const renderFn = cpInstance.setup({ arch: mockArchFlat, records }, { emit: vi.fn() });
    const vnode = renderFn();

    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toContain('o_kanban_view');
    expect(vnode.children.length).toBe(2);

    // Assert first card content delegates to OdooCard
    const card1 = vnode.children[0];
    expect(card1.type).toBe(OdooCard);
    expect(card1.props.draggable).toBe(true);
    expect(card1.props.record).toBe(records[0]);

    // Render OdooCard directly for details check
    const cardVnode = (OdooCard as any).setup(card1.props, {})();
    expect(cardVnode.children[0].children).toBe('Odoo 19 Rollout');
    expect(cardVnode.children[1].children[0].children[0].children).toBe('Expected Revenue:');
  });

  test('should group records into pipeline board columns when default_group_by is provided', () => {
    const records = [
      new MockRecord(1, { name: 'Lead A', stage_id: [1, 'New'], user_id: [10, 'Admin'] }),
      new MockRecord(2, { name: 'Lead B', stage_id: [2, 'Qualified'], user_id: [11, 'Jeff'] }),
      new MockRecord(3, { name: 'Lead C', stage_id: [1, 'New'], user_id: [10, 'Admin'] })
    ];

    const cpInstance = KanbanRenderer as any;
    const renderFn = cpInstance.setup({ arch: mockArchGrouped, records }, { emit: vi.fn() });
    const vnode = renderFn();

    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toContain('o_kanban_board');
    
    // There should be 2 lanes (New and Qualified)
    const lanes = vnode.children;
    expect(lanes.length).toBe(2);

    // Inspect first lane (New)
    const lane1 = lanes[0];
    expect(lane1.props.key).toBe(1);
    expect(lane1.children[0].children[0].children).toBe('New');
    expect(lane1.children[0].children[1].children).toBe('2'); // count indicator

    // Cards inside lane 1 are OdooCard elements
    const cardsLane1 = lane1.children[1].children;
    expect(cardsLane1.length).toBe(2);
    expect(cardsLane1[0].type).toBe(OdooCard);
    expect(cardsLane1[1].type).toBe(OdooCard);

    // Setup first card
    const cardVnode = (OdooCard as any).setup(cardsLane1[0].props, {})();
    expect(cardVnode.children[0].children).toBe('Lead A');

    // Avatar bubble initials check
    expect(cardVnode.children[2].children).toBe('AD'); // Admin -> AD
  });

  test('should dynamically change record group via drop events', () => {
    const records = [
      new MockRecord(1, { name: 'Lead A', stage_id: [1, 'New'] }),
      new MockRecord(2, { name: 'Lead B', stage_id: [2, 'Qualified'] })
    ];

    const cpInstance = KanbanRenderer as any;
    const renderFn = cpInstance.setup({ arch: mockArchGrouped, records }, { emit: vi.fn() });
    const vnode = renderFn();

    // Trigger fake Drop event on lane 2 (Qualified, ID: 2)
    const mockDragEvent = {
      preventDefault: vi.fn(),
      dataTransfer: {
        getData: () => '1' // Dropping Lead A (ID: 1)
      }
    } as any;

    const lanes = vnode.children;
    const lane2DropHandler = lanes[1].props.onDrop;

    // Execute drop!
    lane2DropHandler(mockDragEvent);

    // Verify record 1's stage_id updated to Qualified stage [2, 'Qualified']!
    expect(records[0].get('stage_id')).toEqual([2, 'Qualified']);
  });

  test('should render dynamic OdooActivityBeacon if activity fields exist in record schema', () => {
    const records = [
      new MockRecord(1, { name: 'Lead A', activity_ids: [101], _values: { activity_ids: [101] } })
    ];

    const cpInstance = KanbanRenderer as any;
    const renderFn = cpInstance.setup({ arch: mockArchFlat, records }, { emit: vi.fn() });
    const vnode = renderFn();

    // With activity_ids present, it should wrap cards in an absolute-positioned container containing the beacon
    const wrapper = vnode.children[0];
    expect(wrapper.type).toBe('div');
    expect(wrapper.props.class).toContain('relative');
    expect(wrapper.children[0].type).toBe(OdooCard);
    expect(wrapper.children[1].props.class).toContain('absolute');
  });
});
