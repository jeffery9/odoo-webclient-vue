import { describe, test, expect } from 'vitest';
import { RecordProxy } from '@odoo/sdk';
import {
  FieldBooleanToggle,
  FieldRadio,
  FieldPassword,
  FieldCode,
  FieldColorPicker,
  FieldLabelSelection
} from '../../src/widgets/FieldCommon.js';
import { FieldCopyClipboardButton, FieldCopyClipboardField } from '../../src/widgets/FieldCopyClipboard.js';

describe('FieldBooleanToggle widget', () => {
  test('renders a toggle switch and flips the boolean value', () => {
    const record = new RecordProxy('res.config.settings', { active: false });
    const renderFn = FieldBooleanToggle.setup({ record, name: 'active', readonly: false }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_boolean_toggle');
    const label = vnode.children[0];
    const input = label.children[0];
    expect(input.props.type).toBe('checkbox');
    expect(input.props.checked).toBe(false);

    input.props.onChange();
    expect(record.get('active')).toBe(true);
    const refreshed = renderFn();
    expect(refreshed.children[0].children[0].props.checked).toBe(true);
    expect(refreshed.children[0].children[1].props.class).toContain('o_toggle_on');
  });

  test('readonly toggle is disabled', () => {
    const record = new RecordProxy('res.config.settings', { active: true });
    const renderFn = FieldBooleanToggle.setup({ record, name: 'active', readonly: true }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_readonly');
    expect(vnode.children[0].children[0].props.disabled).toBe(true);
  });
});

describe('FieldRadio widget', () => {
  test('renders radio inputs for every selection value and updates the record', () => {
    const record = new RecordProxy('res.users', { role: 'internal' });
    const renderFn = FieldRadio.setup({
      record,
      name: 'role',
      readonly: false,
      selection: [['internal', 'Internal User'], ['portal', 'Portal'], ['public', 'Public']],
      options: { horizontal: true }
    }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_field_radio');
    expect(vnode.props.class).toContain('o_horizontal');
    expect(vnode.children.length).toBe(3);
    const inputs = vnode.children.map((item: any) => item.children[0]);
    expect(inputs[0].props.checked).toBe(true);
    expect(inputs[1].props.checked).toBe(false);
    expect(inputs[1].props['data-value']).toBe('portal');

    inputs[1].props.onChange();
    expect(record.get('role')).toBe('portal');
    expect(renderFn().children[1].children[0].props.checked).toBe(true);
  });

  test('readonly radio inputs are disabled', () => {
    const record = new RecordProxy('x.model', { mode: 'a' });
    const renderFn = FieldRadio.setup({
      record,
      name: 'mode',
      readonly: true,
      selection: [['a', 'A'], ['b', 'B']],
      options: {}
    }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_vertical');
    expect(vnode.children[0].children[0].props.disabled).toBe(true);
  });
});

describe('FieldPassword widget', () => {
  test('masks input while editing and updates the record', () => {
    const record = new RecordProxy('res.users', { new_passwd: 'secret' });
    const renderFn = FieldPassword.setup({ record, name: 'new_passwd', readonly: false }, {});
    const vnode = renderFn();
    expect(vnode.type).toBe('input');
    expect(vnode.props.type).toBe('password');
    expect(vnode.props.value).toBe('secret');
    vnode.props.onInput({ target: { value: 'newpass' } });
    expect(record.get('new_passwd')).toBe('newpass');
  });

  test('readonly masks the value with dots', () => {
    const record = new RecordProxy('res.users', { new_passwd: 'secret' });
    const renderFn = FieldPassword.setup({ record, name: 'new_passwd', readonly: true }, {});
    const vnode = renderFn();
    expect(vnode.type).toBe('span');
    expect(vnode.children).toBe('••••••••');
  });
});

describe('FieldCode widget', () => {
  test('renders a monospace textarea and updates the record', () => {
    const record = new RecordProxy('ir.actions.server', { code: 'action = 1\nprint(action)' });
    const renderFn = FieldCode.setup({ record, name: 'code', readonly: false, options: {} }, {});
    const vnode = renderFn();
    expect(vnode.type).toBe('textarea');
    expect(vnode.props.class).toContain('o_field_code');
    expect(vnode.props.value).toBe('action = 1\nprint(action)');
    expect(vnode.props.rows).toBe(4);
    vnode.props.onInput({ target: { value: 'action = 2' } });
    expect(record.get('code')).toBe('action = 2');
  });

  test('readonly renders a pre block', () => {
    const record = new RecordProxy('ir.ui.view', { arch: '<form/>' });
    const renderFn = FieldCode.setup({ record, name: 'arch', readonly: true, options: {} }, {});
    const vnode = renderFn();
    expect(vnode.type).toBe('pre');
    expect(vnode.children).toBe('<form/>');
  });
});

describe('FieldColorPicker widget', () => {
  test('opens a palette dropdown and stores the picked integer color index', () => {
    const record = new RecordProxy('res.partner', { color: 1 });
    const renderFn = FieldColorPicker.setup({ record, name: 'color', readonly: false }, {});
    let vnode = renderFn();
    const toggler = vnode.children[0];
    expect(toggler.props.class).toContain('o_colorlist_toggler');
    expect(toggler.props['data-color']).toBe('1');
    expect(vnode.children.length).toBe(1);

    toggler.props.onClick({ stopPropagation: () => {} });
    vnode = renderFn();
    expect(vnode.children.length).toBe(2);
    const menu = vnode.children[1];
    expect(menu.props.class).toContain('o_colorlist');
    expect(menu.children.length).toBe(12);
    menu.children[3].props.onClick();
    expect(record.get('color')).toBe(3);
    vnode = renderFn();
    expect(vnode.children.length).toBe(1);
    expect(vnode.children[0].props['data-color']).toBe('3');
  });

  test('readonly disables the toggler', () => {
    const record = new RecordProxy('res.partner', { color: 2 });
    const renderFn = FieldColorPicker.setup({ record, name: 'color', readonly: true }, {});
    const vnode = renderFn();
    expect(vnode.children[0].props.disabled).toBe(true);
  });
});

describe('FieldLabelSelection widget', () => {
  test('renders the selection label as a colored pill', () => {
    const record = new RecordProxy('x.model', { state: 'done' });
    const renderFn = FieldLabelSelection.setup({
      record,
      name: 'state',
      readonly: true,
      selection: [['draft', 'Draft'], ['done', 'Done']],
      options: { classes: { done: 'success' } }
    }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_field_label_selection');
    expect(vnode.props.class).toContain('text-bg-success');
    expect(vnode.props['data-value']).toBe('done');
    expect(vnode.children).toBe('Done');
  });
});

describe('CopyClipboard widgets', () => {
  test('CopyClipboardButton renders only for non-empty values', () => {
    const emptyRecord = new RecordProxy('ir.config_parameter', { value: '' });
    const emptyRender = FieldCopyClipboardButton.setup({ record: emptyRecord, name: 'value', options: {} }, {});
    expect(emptyRender()).toBeNull();

    const record = new RecordProxy('ir.config_parameter', { value: 'abc123' });
    const renderFn = FieldCopyClipboardButton.setup({ record, name: 'value', options: {} }, {});
    const vnode = renderFn();
    expect(vnode.type).toBe('button');
    expect(vnode.props.class).toContain('o_clipboard_button');
    expect(vnode.props.title).toBe('Copy');
  });

  test('CopyClipboardField renders the value next to the copy button', () => {
    const record = new RecordProxy('ir.config_parameter', { value: 'abc123' });
    const renderFn = FieldCopyClipboardField.setup({ record, name: 'value', options: {} }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_field_copy_clipboard');
    expect(vnode.children.length).toBe(2);
    expect(vnode.children[0].children).toBe('abc123');
    expect(vnode.children[1].props.class).toContain('o_clipboard_button');
  });
});
