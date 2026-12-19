import { describe, test, expect, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { FormRenderer, resolveFieldWidget } from '../../src/renderers/index.js';
import { componentRegistry, viewWidgetRegistry } from '../../src/registry.js';
import { FieldChar, FieldPhone, FieldContactImage } from '../../src/widgets/index.js';
import { ArchCompiler } from '@odoo/sdk';
import { OdooChatter } from '../../src/components/OdooChatter.js';
import { RecordProxy } from '@odoo/sdk';

describe('FormRenderer', () => {
  // Register widget char for renderer resolving tests
  componentRegistry.add('char', FieldChar);
  componentRegistry.add('progressbar', FieldChar);

  test('should compile FormRenderer arch and single record into styled sheet layouts', () => {
    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            { tag: 'field', attrs: { name: 'name' } }
          ]
        }
      ]
    };

    const singleRecord = new RecordProxy('product.product', { id: 1, name: 'Screwdriver' });
    const formInstance = FormRenderer as any;

    const renderFn = formInstance.setup({ arch: formArch, record: singleRecord }, {});
    const vnode = renderFn();

    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toBe('o_form_view');

    // div -> sheet div -> field representation
    const sheetBg = vnode.children[0];
    expect(sheetBg.props.class).toBe('o_form_sheet_bg');
    const sheetDiv = sheetBg.children[0];
    expect(sheetDiv.props.class).toBe('o_form_sheet');
    
    const fieldRepresentation = sheetDiv.children[0];
    expect(fieldRepresentation.type).toBe(FieldChar);
    expect(fieldRepresentation.props.name).toBe('name');
    expect(fieldRepresentation.props.record).toBe(singleRecord);
  });

  test('should compile FormRenderer Odoo groups and nested grid layouts (Task 7.2)', () => {
    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            {
              tag: 'group', // Outer group (contains inner group)
              children: [
                {
                  tag: 'group', // Inner group 1 (contains fields)
                  children: [
                    { tag: 'field', attrs: { name: 'name', string: 'Main Title' } },
                    { tag: 'field', attrs: { name: 'rating', nolabel: '1' } }
                  ]
                }
              ]
            }
          ]
        }
      ]
    };

    const singleRecord = new RecordProxy('product.product', { id: 1, name: 'Screwdriver', rating: 5 });
    const formInstance = FormRenderer as any;

    const renderFn = formInstance.setup({ arch: formArch, record: singleRecord }, {});
    const vnode = renderFn();

    // div.o_form_view -> div.o_form_sheet_bg -> div.o_form_sheet -> div.o_group -> div.o_inner_group -> children
    const sheetBg = vnode.children[0];
    expect(sheetBg.props.class).toBe('o_form_sheet_bg');
    
    const sheet = sheetBg.children[0];
    expect(sheet.props.class).toBe('o_form_sheet');

    const outerGroup = sheet.children[0];
    expect(outerGroup.props.class).toBe('o_group');
    expect(outerGroup.props.style).toContain('display: flex');

    const innerGroup = outerGroup.children[0];
    expect(innerGroup.props.class).toBe('o_inner_group');
    expect(innerGroup.props.style).toContain('display: grid');

    // Inside inner group:
    // field 1 should return [labelVnode, fieldVnode] because it has no nolabel attribute
    const label1 = innerGroup.children[0];
    expect(label1.type).toBe('label');
    expect(label1.props.class).toBe('o_form_label');
    expect(label1.children).toBe('Main Title');

    const field1 = innerGroup.children[1];
    expect(field1.type).toBe(FieldChar);
    expect(field1.props.name).toBe('name');

    // field 2 has nolabel="1", so it should directly render the widget without a label
    const field2 = innerGroup.children[2];
    expect(field2.type).toBe(FieldChar); // Fallback resolved type for rating is char in test mocks
    expect(field2.props.name).toBe('rating');
  });

  test('should completely omit field node when invisible modifier evaluates to true', () => {
    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            { tag: 'field', attrs: { name: 'name', invisible: 'True' } } // statically invisible
          ]
        }
      ]
    };

    const singleRecord = new RecordProxy('product.product', { id: 1, name: 'Screwdriver' });
    const formInstance = FormRenderer as any;

    const renderFn = formInstance.setup({ arch: formArch, record: singleRecord }, {});
    const vnode = renderFn();

    const sheetBg = vnode.children[0];
    const sheetDiv = sheetBg.children[0];
    expect(sheetDiv.children.length).toBe(0); // field omitted!
  });

  test('should pass evaluated readonly and parsed options to the resolved widget', () => {
    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            { tag: 'field', attrs: { name: 'name', readonly: 'True', options: "{'no_open': true}" } }
          ]
        }
      ]
    };

    const singleRecord = new RecordProxy('product.product', { id: 1, name: 'Screwdriver' });
    const formInstance = FormRenderer as any;

    const renderFn = formInstance.setup({ arch: formArch, record: singleRecord }, {});
    const vnode = renderFn();

    const sheetBg = vnode.children[0];
    const sheetDiv = sheetBg.children[0];
    const fieldVnode = sheetDiv.children[0];

    expect(fieldVnode.props.readonly).toBe(true);
    expect(fieldVnode.props.options).toEqual({ no_open: true });
  });

  test('should keep an explicit widget on unsupported field types and only warn', () => {
    const record = new RecordProxy('res.partner', {
      name: 'John Doe', // char field
      rating: 3,        // integer field
    });

    expect(resolveFieldWidget('rating', record, { widget: 'progressbar' })).toBe('progressbar');

    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const resolved = resolveFieldWidget('name', record, { widget: 'progressbar' });
    expect(resolved).toBe('progressbar');
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("doesn't support the type"));

    expect(resolveFieldWidget('name', record, { widget: 'missing_widget' })).toBe('char');
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('Missing widget'));
    spy.mockRestore();
  });

  test('should call doActionButton with the current record when a form button is clicked', () => {
    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            {
              tag: 'header',
              children: [
                { tag: 'button', attrs: { name: 'action_confirm', string: 'Confirm', type: 'object' } }
              ]
            }
          ]
        }
      ]
    };
    const record = new RecordProxy('sale.order', { id: 17, name: 'S00017' });
    const doActionButton = vi.fn().mockResolvedValue(null);
    const formInstance = FormRenderer as any;
    const renderFn = formInstance.setup({
      arch: formArch,
      record,
      actionManager: { doActionButton }
    }, {});
    const vnode = renderFn();
    const sheet = vnode.children[0].children[0];
    const header = sheet.children[0];
    const button = header.children[0].children[0];
    expect(button.type).toBe('button');
    button.props.onClick();

    expect(doActionButton).toHaveBeenCalledWith({
      resModel: 'sale.order',
      resId: 17,
      name: 'action_confirm',
      type: 'object',
      args: undefined,
      context: {},
      special: false,
    });
  });

  test('should compile collapsible column-flex grids and notebook swipers under emulated mobile query', () => {
    // 1. Emulate Mobile Environment
    (global as any).window = {
      matchMedia: (query: string) => ({
        matches: true,
        addEventListener: () => {},
        removeEventListener: () => {}
      })
    } as any;

    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            {
              tag: 'group', // Inner group
              children: [
                { tag: 'field', attrs: { name: 'name' } }
              ]
            },
            {
              tag: 'notebook',
              children: [
                { tag: 'page', attrs: { string: 'Notes' }, children: [] }
              ]
            }
          ]
        }
      ]
    };

    const record = new RecordProxy('res.partner', { id: 1, name: 'John' });
    const formInstance = FormRenderer as any;

    const renderFn = formInstance.setup({ arch: formArch, record }, {});
    const vnode = renderFn();

    const sheetBg = vnode.children[0];
    const sheetDiv = sheetBg.children[0];

    // Inner group should render as a vertical flex column in mobile mode
    const groupDiv = sheetDiv.children[0];
    expect(groupDiv.props.class).toBe('o_inner_group');
    expect(groupDiv.props.style).toContain('display: flex; flex-direction: column; gap: 10px;');

    // Cleanup mock environment
    delete (global as any).window;
  });

  test('should compile responsive chatter drawers and transition layouts', () => {
    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            { tag: 'div', attrs: { class: 'oe_chatter' }, children: [] }
          ]
        }
      ]
    };

    const record = new RecordProxy('res.partner', { id: 1, name: 'John' });
    const formInstance = FormRenderer as any;

    const renderFn = formInstance.setup({ arch: formArch, record }, {});
    const vnode = renderFn();

    const sheetBg = vnode.children[0];
    const sheetDiv = sheetBg.children[0];

    // Chatter returns [triggerButton, drawerPanel] which gets flattened into sheetDiv children list
    const triggerNode = sheetDiv.children[0];
    const drawerNode = sheetDiv.children[1];
    expect(triggerNode.props.class).toContain('o_stat_button');
    expect(drawerNode.type).toBe(OdooChatter);
    expect(drawerNode.props.record).toBe(record);
  });

  test('should compile standalone separator and float oe_avatar fields successfully', () => {
    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            { tag: 'field', attrs: { name: 'name', class: 'oe_avatar' }, children: [] },
            { tag: 'separator', attrs: { string: 'Additional Settings' }, children: [] }
          ]
        }
      ]
    };

    const record = new RecordProxy('res.partner', { id: 1, name: 'John' });
    const formInstance = FormRenderer as any;

    const renderFn = formInstance.setup({ arch: formArch, record }, {});
    const vnode = renderFn();

    const sheetBg = vnode.children[0];
    const sheetDiv = sheetBg.children[0];

    // Check oe_avatar wrapper
    const avatarWrapper = sheetDiv.children[0];
    expect(avatarWrapper.type).toBe('div');
    expect(avatarWrapper.props.class).toBe('oe_avatar');
    expect(avatarWrapper.props.style).toContain('float: right');

    // Check separator element
    const separatorDiv = sheetDiv.children[1];
    expect(separatorDiv.type).toBe('div');
    expect(separatorDiv.props.class).toBe('o_horizontal_separator');
    expect(separatorDiv.children).toBe('Additional Settings');
  });

  test('should compile oe_title headings and semantic HTML tags in FormRenderer', () => {
    const formArch = {
      type: 'form',
      children: [
        {
          tag: 'sheet',
          children: [
            {
              tag: 'div',
              attrs: { class: 'oe_title' },
              children: [
                { tag: 'label', attrs: { string: 'Customer Name' }, children: [] },
                { tag: 'h1', children: [{ tag: 'field', attrs: { name: 'name' }, children: [] }] }
              ]
            }
          ]
        }
      ]
    };

    const record = new RecordProxy('res.partner', { id: 1, name: 'John Doe' });
    const formInstance = FormRenderer as any;

    const renderFn = formInstance.setup({ arch: formArch, record }, {});
    const vnode = renderFn();

    const sheetBg = vnode.children[0];
    const sheetDiv = sheetBg.children[0];

    const oeTitleDiv = sheetDiv.children[0];
    expect(oeTitleDiv.type).toBe('div');
    expect(oeTitleDiv.props.class).toBe('oe_title');
    expect(oeTitleDiv.props.style).toContain('display: flex');

    const labelNode = oeTitleDiv.children[0];
    expect(labelNode.type).toBe('label');
    expect(labelNode.props.style).toContain('text-transform: uppercase');

    const h1Node = oeTitleDiv.children[1];
    expect(h1Node.type).toBe('h1');
    expect(h1Node.props.style).toContain('font-size: 28px');
  });

  test('should render real Odoo 20 res.users form arch with contact_image, placeholder options, labels and invisible groups', () => {
    componentRegistry.add('contact_image', FieldContactImage);
    componentRegistry.add('phone', FieldPhone);
    const xml = `
      <form string="Users">
        <sheet>
          <div class="d-flex gap-3 flex-column flex-sm-row mb-3">
            <div class="text-center">
              <field name="image_1920" widget="contact_image" options="{'preview_image': 'avatar_128', 'zoom': true, 'size': [130,130], 'img_class': 'border rounded h-100 object-fit-contain'}" on_change="1"/>
              <field name="avatar_128" invisible="1" on_change="1"/>
            </div>
            <group class="d-flex flex-column gap-md-0 w-100">
              <label for="name" class="d-md-none"/>
              <h1 class="d-flex align-items-baseline w-100">
                <field name="name" class="w-100" placeholder="e.g. John Doe" required="1" on_change="1"/>
              </h1>
              <label for="login" class="d-md-none"/>
              <div class="d-flex align-items-baseline w-md-50 gap-2">
                <field name="email" invisible="1" on_change="1"/>
                <i class="oi oi-filled d-none d-md-inline-flex" data-icon="mail" title="Email"/>
                <field name="email_domain_placeholder" invisible="1"/>
                <field name="login" options="{'placeholder_field': 'email_domain_placeholder'}" on_change="1"/>
              </div>
              <label for="phone" class="d-md-none"/>
              <div class="d-flex align-items-baseline w-md-50 gap-2">
                <i class="oi oi-filled d-none d-md-inline-flex" data-icon="phone" title="Phone"/>
                <field name="phone" widget="phone" placeholder="Phone" on_change="1"/>
              </div>
            </group>
          </div>
          <group name="access_groups" invisible="id &gt; 0">
            <label for="group_ids" string="Access Rights" invisible="1" column_invisible="1"/>
            <div invisible="1" column_invisible="1">
              <field name="group_ids" readonly="1" widget="many2many_tags" style="display: inline;" on_change="1"/>
            </div>
          </group>
        </sheet>
      </form>
    `;
    const arch = ArchCompiler.compile(xml);
    const fields = {
      image_1920: { type: 'binary', string: 'Image' },
      avatar_128: { type: 'binary', string: 'Avatar' },
      name: { type: 'char', string: 'Name' },
      email: { type: 'char', string: 'Email' },
      email_domain_placeholder: { type: 'char', string: 'Email Domain Placeholder' },
      login: { type: 'char', string: 'Login' },
      phone: { type: 'char', string: 'Phone' },
      group_ids: { type: 'many2many', string: 'Groups', relation: 'res.groups' }
    };
    const record = new RecordProxy('res.users', {
      id: 2,
      name: 'Administrator',
      email: false,
      email_domain_placeholder: '@example.com',
      login: 'admin',
      phone: false,
      image_1920: false,
      avatar_128: false,
      group_ids: []
    });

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

    const formInstance = FormRenderer as any;
    const renderFn = formInstance.setup({ arch, record, fields, readonly: false }, {});
    const vnode = renderFn();
    const nodes = walk(vnode);
    const byName = (name: string, type?: any) => nodes.find((n) => n.props?.['data-fieldname'] === name && (!type || n.type === type));

    expect(byName('image_1920', FieldContactImage)).toBeTruthy();
    expect(byName('avatar_128')).toBeFalsy();
    expect(byName('email')).toBeFalsy();
    expect(byName('name', FieldChar).props.placeholder).toBe('e.g. John Doe');
    expect(byName('login', FieldChar).props.placeholder).toBe('@example.com');
    expect(byName('phone', FieldPhone).props.placeholder).toBe('Phone');
    expect(byName('group_ids')).toBeFalsy();

    const labelTexts = nodes.filter((n) => n.type === 'label' && n.props?.for).map((n) => `${n.props.for}:${n.children}`);
    expect(labelTexts).toContain('name:Name');
    expect(labelTexts).toContain('login:Login');
    expect(labelTexts).toContain('phone:Phone');
    const emailIcon = nodes.find((n) => n.type === 'i' && n.props?.['data-icon'] === 'mail');
    expect(emailIcon?.props.title).toBe('Email');

    // The inner access_groups div is itself invisible="1", so group_ids stays hidden
    const newRecord = new RecordProxy('res.users', {
      id: 0, name: '', email: false, email_domain_placeholder: '@example.com', login: '', phone: false, group_ids: []
    });
    const newVnode = formInstance.setup({ arch, record: newRecord, fields, readonly: false }, {})();
    expect(walk(newVnode).find((n) => n.props?.['data-fieldname'] === 'group_ids')).toBeFalsy();

    // Group-level python expression modifier: invisible="id > 0"
    const groupArch = ArchCompiler.compile(`
      <form><sheet>
        <group name="access_groups" invisible="id &gt; 0">
          <field name="name"/>
        </group>
      </sheet></form>
    `);
    const existingGroups = walk(formInstance.setup({ arch: groupArch, record, fields, readonly: false }, {})());
    expect(existingGroups.find((n) => n.props?.['data-fieldname'] === 'name' && n.props?.readonly !== undefined)).toBeFalsy();
    const freshGroups = walk(formInstance.setup({ arch: groupArch, record: newRecord, fields, readonly: false }, {})());
    expect(freshGroups.find((n) => n.props?.['data-fieldname'] === 'name')).toBeTruthy();
  });

  test('should evaluate QWeb directives (t-set/t-if/t-else/t-foreach/t-out/t-att) inside form arch', () => {
    const arch = ArchCompiler.compile(`
      <form>
        <sheet>
          <t t-set="is_two" t-value="id == 2"/>
          <div t-att-class="{'highlight': is_two}" class="box">
            <t t-if="is_two"><span>yes</span></t>
            <t t-elif="id == 1"><span>one</span></t>
            <t t-else=""><span>other</span></t>
          </div>
          <ul>
            <li t-foreach="[1, 2, 3]" t-as="n"><span t-out="n * 10"/></li>
          </ul>
        </sheet>
      </form>
    `);
    const record = new RecordProxy('res.partner', { id: 2, name: 'Two' });
    const formInstance = FormRenderer as any;
    const vnode = formInstance.setup({ arch, record, fields: {}, readonly: true }, {})();
    const walk = (node: any, out: any[] = []): any[] => {
      if (!node) return out;
      if (Array.isArray(node)) { node.forEach((c) => walk(c, out)); return out; }
      if (typeof node !== 'object') return out;
      out.push(node);
      if (node.children) {
        if (Array.isArray(node.children)) node.children.forEach((c: any) => walk(c, out));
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
    const nodes = walk(vnode);
    const box = nodes.find((n) => n.type === 'div' && String(n.props?.class || '').includes('box'));
    expect(box?.props.class).toContain('highlight');
    expect(textOf(box)).toContain('yes');
    expect(textOf(box)).not.toContain('other');
    const items = nodes.filter((n) => n.type === 'li');
    expect(items.map(textOf)).toEqual(['10', '20', '30']);
  });
});

describe('FormRenderer view widgets', () => {
  test('notification_alert renders an alert when browser notifications are denied', () => {
    const originalWindow = (globalThis as any).window;
    const makeWindow = (permission: string) => ({
      Notification: { permission },
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
    });
    try {
      const arch = { tag: 'form', children: [{ tag: 'sheet', children: [{ tag: 'widget', attrs: { name: 'notification_alert' } }] }] };
      const record = new RecordProxy('res.users', { id: 2, name: 'Admin' });
      (globalThis as any).window = makeWindow('denied');
      const setup = (FormRenderer as any).setup({ arch, record, fields: {}, readonly: true }, {});
      const vnode = setup();
      const gate = collectAlertNodes(vnode);
      const alert = gate.find((node: any) => String(node.props?.class || '').includes('o_notification_alert'));
      expect(alert).toBeTruthy();
      const button = gate.find((node: any) => String(node.props?.class || '').includes('o_notification_alert_help'));
      expect(button).toBeTruthy();

      (globalThis as any).window = makeWindow('granted');
      const grantedSetup = (FormRenderer as any).setup({ arch, record, fields: {}, readonly: true }, {});
      const grantedNodes = collectAlertNodes(grantedSetup());
      expect(grantedNodes.find((node: any) => String(node.props?.class || '').includes('o_notification_alert'))).toBeFalsy();
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as any).window;
      } else {
        (globalThis as any).window = originalWindow;
      }
    }
  });

  test('renders registry-backed view widgets and keeps special names privileged', () => {
    const StubWidget = defineComponent({
      name: 'StubViewWidget',
      props: {
        name: String,
        title: String,
        readonly: Boolean,
        options: Object
      },
      setup(props) {
        return () => h('div', {
          class: 'o_custom_view_widget',
          'data-name': props.name,
          'data-title': props.title,
          'data-readonly': String(props.readonly)
        }, String((props.options as any)?.value || ''));
      }
    });
    viewWidgetRegistry.add('custom_view_widget', StubWidget);
    viewWidgetRegistry.add('web_ribbon', StubWidget);
    try {
      const arch = {
        tag: 'form',
        children: [{
          tag: 'sheet',
          children: [
            { tag: 'widget', attrs: { name: 'custom_view_widget', title: 'Hello', options: "{'value': 'ok'}" } },
            { tag: 'widget', attrs: { name: 'custom_view_widget', invisible: '1' } },
            { tag: 'widget', attrs: { name: 'web_ribbon', title: 'Native ribbon' } }
          ]
        }]
      };
      const record = new RecordProxy('res.partner', { id: 1, name: 'Partner' });
      const setup = (FormRenderer as any).setup({ arch, record, fields: {}, readonly: true }, {});
      const nodes = collectAlertNodes(setup());

      const custom = nodes.filter((node: any) => node.type === StubWidget);
      expect(custom.length).toBe(1);
      expect(custom[0].props.name).toBe('custom_view_widget');
      expect(custom[0].props.title).toBe('Hello');
      expect(custom[0].props.readonly).toBe(true);
      expect(custom[0].props.options).toEqual({ value: 'ok' });

      const ribbon = nodes.find((node: any) => String(node.props?.class || '').includes('o_web_ribbon'));
      expect(ribbon).toBeTruthy();
      expect(ribbon.children).toBe('Native ribbon');
    } finally {
      viewWidgetRegistry.remove('custom_view_widget');
      viewWidgetRegistry.remove('web_ribbon');
    }
  });
});

function collectAlertNodes(node: any, out: any[] = []): any[] {
  if (!node) return out;
  if (Array.isArray(node)) { node.forEach((child: any) => collectAlertNodes(child, out)); return out; }
  if (typeof node !== 'object') return out;
  out.push(node);
  if (node.children) {
    if (Array.isArray(node.children)) node.children.forEach((child: any) => collectAlertNodes(child, out));
    else collectAlertNodes(node.children, out);
  }
  return out;
}
