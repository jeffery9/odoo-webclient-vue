import { describe, test, expect, vi } from 'vitest';
import { h, reactive } from 'vue';
import { KanbanRenderer } from '../../src/renderers/KanbanRenderer.js';
import { OdooCard } from '../../src/components/OdooCard.js';
import { componentRegistry } from '../../src/registry.js';
import { FieldChar, FieldImageUrl } from '../../src/widgets/index.js';
import { collectTemplates } from '../../src/qweb/engine.js';
import { ArchCompiler, RecordProxy } from '@odoo/sdk';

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

  test('should render real Odoo 20 kanban <templates><t t-name="card"> arch with QWeb directives', async () => {
    componentRegistry.add('image_url', FieldImageUrl);
    const xml = `
      <kanban create="false" can_open="0" class="o_modules_kanban">
        <field name="to_buy"/>
        <field name="name"/>
        <field name="state"/>
        <field name="summary"/>
        <field name="website"/>
        <field name="application"/>
        <field name="module_type"/>
        <templates>
          <t t-name="menu">
            <t t-set="installed" t-value="record.state.raw_value == 'installed'"/>
            <a type="object" class="dropdown-item" context="{'module_type': module_type, 'module_name':name}" name="more_info">Module Info</a>
            <a t-if="record.website.raw_value" role="menuitem" class="dropdown-item o-hidden-ios" t-att-href="record.website.raw_value" target="_blank">Learn More</a>
            <a t-if="installed" name="button_immediate_upgrade" type="object" role="menuitem" class="dropdown-item" invisible="state != 'installed' or imported">Upgrade</a>
          </t>
          <t t-name="card" class="flex-row">
            <aside>
              <field name="icon" widget="image_url" options="{'size': [50, 50]}" alt="Icon" on_change="1"/>
              <field t-if="record.icon_flag" name="icon_flag" class="oe_module_flag"/>
            </aside>
            <main class="me-4" t-att-title="record.shortdesc.value">
              <h2 class="h5 mb-0"><field name="shortdesc"/></h2>
              <small class="text-muted lh-sm">
                <field name="summary"/>
                <code invisible="1" column_invisible="1"><field name="name"/></code>
              </small>
              <footer>
                <button type="object" class="btn btn-primary btn-sm" name="button_immediate_install" invisible="state != 'uninstalled' or (module_type and module_type != 'official')" t-if="! record.to_buy.raw_value">Activate</button>
                <button type="object" class="btn btn-primary btn-sm" name="button_immediate_install_app" invisible="state != 'uninstalled' or module_type in ('official', False)" context="{'module_name':name}">Activate</button>
                <button t-if="installed" class="d-flex align-items-center text-muted float-start">Installed</button>
                <a t-att-href="record.website.raw_value" target="_blank" invisible="website in (False, '')" class="btn btn-sm btn-secondary float-end o-hidden-ios" role="button">Learn More</a>
                <a type="object" class="btn btn-secondary btn-sm float-end" id="module_info" role="button" invisible="website != ''" context="{'module_type': module_type, 'module_name':name}" name="more_info">Module Info</a>
              </footer>
            </main>
          </t>
        </templates>
        <field name="imported" invisible="True" readonly="True"/>
      </kanban>
    `;
    const arch = ArchCompiler.compile(xml);
    const templates = collectTemplates(arch);
    expect(templates.card).toBeTruthy();
    expect(templates.menu).toBeTruthy();

    const fields = {
      name: { type: 'char', string: 'Technical Name' },
      shortdesc: { type: 'char', string: 'Module Name' },
      summary: { type: 'char', string: 'Summary' },
      state: { type: 'selection', string: 'Status', selection: [['uninstalled', 'Not Installed'], ['installed', 'Installed']] },
      module_type: { type: 'selection', string: 'Module Type', selection: [['official', 'Official Apps'], ['industries', 'Industries']] },
      website: { type: 'char', string: 'Website' },
      application: { type: 'boolean', string: 'Application' },
      to_buy: { type: 'boolean', string: 'Odoo Enterprise Module' },
      imported: { type: 'boolean', string: 'Imported Module' },
      icon: { type: 'char', string: 'Icon URL' },
      icon_flag: { type: 'char', string: 'Flag' }
    };

    const walk = (node: any, out: any[] = []): any[] => {
      if (!node) return out;
      if (Array.isArray(node)) {
        node.forEach((child) => walk(child, out));
        return out;
      }
      if (typeof node !== 'object') return out;
      out.push(node);
      if (node.children) {
        if (Array.isArray(node.children)) node.children.forEach((child: any) => walk(child, out));
        else walk(node.children, out);
      }
      return out;
    };
    const textOf = (node: any): string => {
      if (node === null || node === undefined) return '';
      if (typeof node === 'string' || typeof node === 'number') return String(node);
      if (Array.isArray(node)) return node.map(textOf).join('');
      if (typeof node === 'object') return textOf(node.children);
      return '';
    };

    const record = new RecordProxy('ir.module.module', {
      id: 10,
      name: 'sale_management',
      shortdesc: 'Sales',
      summary: 'From quotations to invoices',
      state: 'uninstalled',
      module_type: 'official',
      website: 'https://www.odoo.com/app/sales',
      application: true,
      to_buy: false,
      imported: false,
      icon: '/sale_management/static/description/icon.png',
      icon_flag: false
    });

    const doActionButton = vi.fn().mockResolvedValue(null);
    const cardProps = { arch, record, fields, templates, cardTemplate: templates.card, actionManager: { doActionButton } };
    const vnode: any = (OdooCard as any).setup(cardProps, { emit: vi.fn() })();
    const nodes = walk(vnode);
    const iconField = nodes.find((n) => n.type === FieldImageUrl);
    expect(iconField?.props.name).toBe('icon');
    expect(iconField?.props.alt).toBe('Icon');
    expect(iconField?.props.options).toEqual({ size: [50, 50] });
    const iconVNode: any = (FieldImageUrl as any).setup({
      record, name: 'icon', readonly: true, options: { size: [50, 50] }, alt: 'Icon', class: ''
    }, {})();
    expect(iconVNode.type).toBe('img');
    expect(iconVNode.props.src).toBe('/sale_management/static/description/icon.png');
    expect(textOf(vnode)).toContain('Sales');
    expect(textOf(vnode)).toContain('From quotations to invoices');
    expect(textOf(vnode)).toContain('Activate');
    expect(textOf(vnode)).toContain('Learn More');
    expect(textOf(vnode)).not.toContain('Module Info');
    expect(textOf(vnode)).not.toContain('Installed');

    const main = nodes.find((n) => n.type === 'div' && String(n.props?.class || '').includes('o_record_main'));
    expect(main?.props.title).toBe('Sales');
    const learnMore = nodes.find((n) => n.type === 'a' && textOf(n) === 'Learn More');
    expect(learnMore?.props.href).toBe('https://www.odoo.com/app/sales');

    const activateButton = nodes.find((n) => n.type === 'button' && textOf(n) === 'Activate');
    expect(activateButton).toBeTruthy();
    activateButton.props.onClick({ stopPropagation: vi.fn(), preventDefault: vi.fn() });
    expect(doActionButton).toHaveBeenCalledWith(expect.objectContaining({
      resModel: 'ir.module.module',
      resId: 10,
      name: 'button_immediate_install',
      type: 'object',
      context: {}
    }));

    // Installed state: hides Activate and Module Info (website set)
    record.set('state', 'installed');
    const installedVnode: any = (OdooCard as any).setup(cardProps, { emit: vi.fn() })();
    const installedText = textOf(installedVnode);
    expect(installedText).not.toContain('Activate');
    expect(installedText).not.toContain('Module Info');
    expect(installedText).toContain('Learn More');

    // Menu template evaluated with its own t-set (installed)
    const { createFormattedRecord, createRecordEnv, renderQWebTemplate } = await import('../../src/qweb/engine.js');
    const formatInstalled = createFormattedRecord(record, Object.keys(fields), fields);
    const envInstalled = createRecordEnv(record, formatInstalled, fields);
    const menuInstalledText = textOf(renderQWebTemplate(templates.menu, envInstalled, {
      templates, fields, record, viewType: 'card', actionManager: { doActionButton }
    }));
    expect(menuInstalledText).toContain('Upgrade');
    expect(menuInstalledText).toContain('Learn More');
    record.set('state', 'uninstalled');
    const menuUninstalled = renderQWebTemplate(templates.menu, createRecordEnv(record, createFormattedRecord(record, Object.keys(fields), fields), fields), {
      templates, fields, record, viewType: 'card', actionManager: { doActionButton }
    });
    expect(textOf(menuUninstalled)).not.toContain('Upgrade');
    expect(textOf(menuUninstalled)).toContain('Learn More');
    record.set('state', 'installed');

    // Non-official uninstalled app: uses button_immediate_install_app with evaluated context
    record.set('state', 'uninstalled');
    record.set('module_type', 'industries');
    record.set('website', '');
    doActionButton.mockClear();
    const industriesVnode: any = (OdooCard as any).setup(cardProps, { emit: vi.fn() })();
    const industriesNodes = walk(industriesVnode);
    const appButtons = industriesNodes.filter((n) => n.type === 'button' && textOf(n) === 'Activate');
    expect(appButtons.length).toBe(1);
    appButtons[0].props.onClick({ stopPropagation: vi.fn(), preventDefault: vi.fn() });
    expect(doActionButton).toHaveBeenCalledWith(expect.objectContaining({
      name: 'button_immediate_install_app',
      context: { module_name: 'sale_management' }
    }));
    expect(textOf(industriesVnode)).toContain('Module Info');
  });

  test('should pass card templates through KanbanRenderer', () => {
    componentRegistry.add('image_url', FieldImageUrl);
    const arch = ArchCompiler.compile(`
      <kanban>
        <templates>
          <t t-name="card" class="flex-row">
            <h2><field name="shortdesc"/></h2>
          </t>
        </templates>
      </kanban>
    `);
    const rec = new RecordProxy('ir.module.module', { id: 7, shortdesc: 'CRM' });
    const cpInstance = KanbanRenderer as any;
    const renderFn = cpInstance.setup({ arch, records: [rec], fields: { shortdesc: { type: 'char', string: 'Module Name' } } }, { emit: vi.fn() });
    const vnode = renderFn();
    const card = vnode.children[0];
    expect(card.type).toBe(OdooCard);
    expect(card.props.cardTemplate).toBeTruthy();
    expect(card.props.templates.card).toBeTruthy();
  });

  test('should render server-side groups as kanban columns when groups prop is provided', () => {
    const records = [
      new MockRecord(1, { name: 'Lead A', stage_id: [1, 'New'] }),
      new MockRecord(2, { name: 'Lead B', stage_id: [2, 'Qualified'] })
    ];
    const groups = [
      { key: 'stage_id:0:1', label: 'New', count: 1, records: [records[0]] },
      { key: 'stage_id:1:2', label: 'Qualified', count: 5, records: [records[1]] }
    ];
    const cpInstance = KanbanRenderer as any;
    const renderFn = cpInstance.setup({ arch: mockArchFlat, records, groups }, { emit: vi.fn() });
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_kanban_grouped');
    expect(vnode.children.length).toBe(2);
    expect(vnode.children[0].children[0].children[0].children).toBe('New');
    expect(vnode.children[0].children[0].children[1].children).toBe('1');
    expect(vnode.children[1].children[0].children[0].children).toBe('Qualified');
    expect(vnode.children[1].children[0].children[1].children).toBe('5');
  });
});
