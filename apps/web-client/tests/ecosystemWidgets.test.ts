import { describe, expect, test } from 'vitest';
import { ElRadioGroup, ElSteps, ElUpload } from 'element-plus';
import { RecordProxy } from '@odoo/sdk';
import {
  OdooElBoolean,
  OdooElBooleanToggle,
  OdooElChar,
  OdooElImage,
  OdooElInteger,
  OdooElRadio,
  OdooElStatusbar,
  OdooElText
} from '../src/widgets/OdooEcosystemWidgets.js';
import {
  OdooCheckboxWrapper,
  OdooImageWrapper,
  OdooInputWrapper,
  OdooNumberWrapper,
  OdooRadioWrapper,
  OdooStatusbarWrapper,
  OdooSwitchWrapper,
  imageFieldSource,
  parseImageDataUrl
} from '../src/widgets/EcosystemAdapters.js';

describe('Odoo ecosystem field adapters', () => {
  test('char and text fields render through the Element Plus input wrapper', () => {
    const record = new RecordProxy('res.partner', { name: 'Admin', comment: 'Note' });

    const char = (OdooElChar as any).setup({
      record, name: 'name', readonly: false, options: {}, required: false, placeholder: 'Name'
    }, {})();
    expect(char.type).toBe(OdooInputWrapper);
    expect(char.props.modelValue).toBe('Admin');
    expect(char.props.fieldClass).toBe('o_field_char');
    char.props['onUpdate:modelValue']('Changed');
    expect(record.get('name')).toBe('Changed');

    const text = (OdooElText as any).setup({
      record, name: 'comment', readonly: false, options: {}, required: false, placeholder: ''
    }, {})();
    expect(text.type).toBe(OdooInputWrapper);
    expect(text.props.type).toBe('textarea');
    expect(text.props.fieldClass).toBe('o_field_text');
  });

  test('boolean widgets render through Element Plus checkbox and switch wrappers', () => {
    const record = new RecordProxy('res.partner', { active: true });

    const checkbox = (OdooElBoolean as any).setup({ record, name: 'active', readonly: false }, {})();
    expect(checkbox.type).toBe(OdooCheckboxWrapper);
    expect(checkbox.props.modelValue).toBe(true);
    checkbox.props['onUpdate:modelValue'](false);
    expect(record.get('active')).toBe(false);

    const toggle = (OdooElBooleanToggle as any).setup({ record, name: 'active', readonly: false }, {})();
    expect(toggle.type).toBe(OdooSwitchWrapper);
    expect(toggle.props.modelValue).toBe(false);
  });

  test('numeric fields render through the Element Plus number wrapper', () => {
    const record = new RecordProxy('res.partner', { sequence: 10 });
    const integer = (OdooElInteger as any).setup({ record, name: 'sequence', readonly: false }, {})();

    expect(integer.type).toBe(OdooNumberWrapper);
    expect(integer.props.modelValue).toBe(10);
    expect(integer.props.precision).toBe(0);
    integer.props['onUpdate:modelValue'](4.8);
    expect(record.get('sequence')).toBe(5);
  });

  test('ecosystem adapters preserve Odoo readonly display', () => {
    const record = new RecordProxy('res.partner', { name: 'Admin', sequence: 10 });
    const char = (OdooElChar as any).setup({
      record, name: 'name', readonly: true, options: {}
    }, {})();
    expect(char.type).toBe('span');
    expect(char.props.class).toBe('o_field_char_readonly text-slate-700');

    const integer = (OdooElInteger as any).setup({ record, name: 'sequence', readonly: true }, {})();
    expect(integer.type).toBe('span');
    expect(integer.children).toBe('10');
  });

  test('statusbar and radio fields render through Element Plus selection wrappers', () => {
    const selection = [
      ['draft', 'Draft'],
      ['sent', 'Sent'],
      ['done', 'Done'],
      ['cancel', 'Cancelled']
    ];
    const record = new RecordProxy('sale.order', { state: 'sent', priority: '1' });

    const statusbar = (OdooElStatusbar as any).setup({
      record,
      name: 'state',
      readonly: false,
      selection,
      statusbar_visible: 'draft,sent,done'
    }, {})();
    expect(statusbar.type).toBe(OdooStatusbarWrapper);
    expect(statusbar.props.modelValue).toBe('sent');
    expect(statusbar.props.statusbarVisible).toBe('draft,sent,done');
    statusbar.props['onUpdate:modelValue']('done');
    expect(record.get('state')).toBe('done');

    const steps = (OdooStatusbarWrapper as any).setup({
      modelValue: 'sent',
      selection,
      statusbarVisible: 'draft,sent,done',
      disabled: false,
      fieldClass: 'o_field_statusbar',
      name: 'state'
    }, { emit: () => {} })();
    expect(steps.children[0].type).toBe(ElSteps);
    expect(steps.children[0].props.active).toBe(1);
    expect(steps.children[0].children.default()).toHaveLength(3);

    const radio = (OdooElRadio as any).setup({
      record,
      name: 'priority',
      readonly: false,
      required: true,
      selection: [['1', 'Low'], ['2', 'High']],
      options: { horizontal: true }
    }, {})();
    expect(radio.type).toBe(OdooRadioWrapper);
    expect(radio.props.modelValue).toBe('1');
    expect(radio.props.horizontal).toBe(true);
    radio.props['onUpdate:modelValue']('2');
    expect(record.get('priority')).toBe('2');

    const group = (OdooRadioWrapper as any).setup({
      modelValue: '1',
      selection: [['1', 'Low'], ['2', 'High']],
      disabled: false,
      required: true,
      horizontal: true,
      fieldClass: 'o_field_radio',
      name: 'priority'
    }, { emit: () => {} })();
    expect(group.children[0].type).toBe(ElRadioGroup);
    expect(group.children[0].children.default()).toHaveLength(2);
  });

  test('image fields render through Element Plus upload wrapper and keep Odoo binary semantics', () => {
    const metadata = { size: 1, checksum: 'abc123' };
    const record = new RecordProxy('product.template', { id: 7, image_1920: metadata });

    const image = (OdooElImage as any).setup({
      record,
      name: 'image_1920',
      readonly: false,
      options: { size: [96, 96] }
    }, {})();
    expect(image.type).toBe(OdooImageWrapper);
    expect(image.props.modelValue).toEqual(metadata);
    expect(image.props.resource).toEqual({ model: 'product.template', field: 'image_1920', id: 7 });
    image.props['onUpdate:modelValue']('iVBORw0KGgo');
    expect(record.get('image_1920')).toBe('iVBORw0KGgo');

    const rendered = (OdooImageWrapper as any).setup({
      modelValue: metadata,
      resource: { model: 'product.template', field: 'image_1920', id: 7 },
      disabled: false,
      readonly: false,
      options: { size: [96, 96] },
      fieldClass: 'o_field_image',
      name: 'image_1920',
      error: ''
    }, { emit: () => {} })();
    expect(rendered.children[0].props.src).toBe('/web/image/product.template/7/image_1920?unique=abc123');
    expect(rendered.children[0].props.style.maxWidth).toBe('96px');
    expect(rendered.children[1].children[0].type).toBe(ElUpload);
    expect(rendered.children[1].children[0].props.autoUpload).toBe(true);
    expect(rendered.children[1].children[0].props.accept).toContain('image/png');

    const readonly = (OdooElImage as any).setup({
      record,
      name: 'image_1920',
      readonly: true,
      options: {}
    }, {})();
    expect(readonly.props.readonly).toBe(true);

    expect(imageFieldSource('javascript:alert(1)')).toBe('');
    expect(imageFieldSource('data:image/png;base64,iVBORw0KGgo')).toBe('data:image/png;base64,iVBORw0KGgo');
    expect(parseImageDataUrl('data:text/plain;base64,aGVsbG8=')).toBeNull();
  });
});
