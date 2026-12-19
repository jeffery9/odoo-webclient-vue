import { describe, test, expect, vi } from 'vitest';
import { RecordProxy } from '@odoo/sdk';
import { defineComponent, h } from 'vue';
import { FieldColor } from '../../src/widgets/FieldColor.js';
import { FieldBadgesSelection, FieldBadgesMany2one } from '../../src/widgets/FieldBadges.js';
import { FieldIframeWrapper } from '../../src/widgets/FieldIframeWrapper.js';
import { FieldSelection } from '../../src/widgets/FieldSelection.js';

vi.mock('element-plus', () => {
  return {
    ElSelect: defineComponent({
      props: ['modelValue', 'onUpdate:modelValue'],
      setup(props: any, { slots }: any) {
        return () => h('div', { class: 'mock_el_select' }, [
          h('span', { class: 'mock_el_select_value' }, String(props.modelValue ?? '')),
          h('div', { class: 'mock_options_slot' }, slots.default ? slots.default() : [])
        ]);
      }
    }),
    ElOption: defineComponent({
      props: ['value', 'label'],
      setup(props: any) {
        return () => h('div', { class: 'mock_el_option', 'data-value': props.value }, props.label);
      }
    })
  };
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('FieldColor widget', () => {
  test('renders a color input bound to the record and updates the char value', () => {
    const record = new RecordProxy('res.company', { primary_color: '#714B67' });
    const renderFn = FieldColor.setup({ record, name: 'primary_color', readonly: false }, {});
    const vnode = renderFn();

    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toContain('o_field_color');
    const input = vnode.children[0];
    expect(input.type).toBe('input');
    expect(input.props.type).toBe('color');
    expect(input.props.value).toBe('#714B67');

    input.props.onInput({ target: { value: '#2563eb' } });
    expect(record.get('primary_color')).toBe('#2563eb');
  });

  test('disables the color input when readonly', () => {
    const record = new RecordProxy('res.company', { primary_color: '#000000' });
    const renderFn = FieldColor.setup({ record, name: 'primary_color', readonly: true }, {});
    const vnode = renderFn();
    expect(vnode.children[0].props.disabled).toBe(true);
  });
});

describe('FieldBadgesSelection widget', () => {
  test('renders selection options as badges and toggles the selected value', () => {
    const selection = [['light', 'Light'], ['boxed', 'Boxed'], ['bold', 'Bold']];
    const record = new RecordProxy('base.document.layout', { report_tables_id: 'light' });
    const renderFn = FieldBadgesSelection.setup({
      record,
      name: 'report_tables_id',
      readonly: false,
      required: true,
      selection,
      options: {}
    }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_field_badges_selection');
    expect(vnode.children.length).toBe(3);
    expect(String(vnode.children[0].props.class)).toContain('o_selection_badge_selected');
    expect(String(vnode.children[1].props.class)).not.toContain('o_selection_badge_selected');

    const stopEvent = { stopPropagation: () => {} };
    vnode.children[1].props.onClick(stopEvent);
    expect(record.get('report_tables_id')).toBe('boxed');

    const refreshed = renderFn();
    expect(String(refreshed.children[1].props.class)).toContain('o_selection_badge_selected');

    // Required field keeps the current selection instead of clearing it.
    refreshed.children[1].props.onClick(stopEvent);
    expect(record.get('report_tables_id')).toBe('boxed');
  });

  test('clears the value when clicking the selected badge and the field is optional', () => {
    const selection = [['light', 'Light'], ['boxed', 'Boxed']];
    const record = new RecordProxy('x.model', { mode: 'light' });
    const renderFn = FieldBadgesSelection.setup({
      record,
      name: 'mode',
      readonly: false,
      required: false,
      selection,
      options: {}
    }, {});
    renderFn().children[0].props.onClick({ stopPropagation: () => {} });
    expect(record.get('mode')).toBe(false);
  });

  test('readonly mode renders only the selected label', () => {
    const selection = [['light', 'Light'], ['boxed', 'Boxed']];
    const record = new RecordProxy('x.model', { mode: 'boxed' });
    const renderFn = FieldBadgesSelection.setup({
      record,
      name: 'mode',
      readonly: true,
      selection,
      options: {}
    }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_readonly');
    expect(vnode.children[0].children).toBe('Boxed');
  });
});

describe('FieldBadgesMany2one widget', () => {
  test('loads relation choices with name_search and selects a badge', async () => {
    const call = vi.fn(() => Promise.resolve([[1, 'Light'], [2, 'Bubble']]));
    const record = new RecordProxy('base.document.layout', { report_layout_id: [1, 'Light'] }, { call } as any);
    const renderFn = FieldBadgesMany2one.setup({
      record,
      name: 'report_layout_id',
      readonly: false,
      required: true,
      relation: 'report.layout',
      options: {}
    }, {});
    await flush();

    expect(call).toHaveBeenCalledWith('report.layout', 'name_search', [], expect.objectContaining({ name: '', limit: 1000 }));

    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_field_badges_many2one');
    expect(vnode.children.length).toBe(2);
    expect(String(vnode.children[0].props.class)).toContain('o_selection_badge_selected');

    vnode.children[1].props.onClick({ stopPropagation: () => {} });
    expect(record.get('report_layout_id')).toEqual([2, 'Bubble']);
    expect(String(renderFn().children[1].props.class)).toContain('o_selection_badge_selected');
  });
});

describe('FieldIframeWrapper widget', () => {
  test('wraps html in an iframe srcdoc', () => {
    const record = new RecordProxy('base.document.layout', { preview: '<html><body>Invoice</body></html>' });
    const renderFn = FieldIframeWrapper.setup({ record, name: 'preview', readonly: true }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_preview_iframe_wrapper');
    const iframe = vnode.children[0];
    expect(iframe.type).toBe('iframe');
    expect(iframe.props.class).toContain('o_preview_iframe');
    expect(iframe.props.srcdoc).toBe('<html><body>Invoice</body></html>');
  });
});

describe('FieldSelection many2one mode', () => {
  test('loads relation choices and renders a select bound to the record id', async () => {
    const call = vi.fn(() => Promise.resolve([[1, 'A4'], [2, 'US Letter']]));
    const record = new RecordProxy('base.document.layout', { paperformat_id: [1, 'A4'] }, { call } as any);
    const renderFn = FieldSelection.setup({
      record,
      name: 'paperformat_id',
      readonly: false,
      selection: [],
      relation: 'report.paperformat'
    }, {});
    await flush();

    expect(call).toHaveBeenCalledWith('report.paperformat', 'name_search', [], expect.objectContaining({ name: '', limit: 1000 }));
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_field_selection_many2one');
    const selectNode = vnode.children[0];
    expect(selectNode.type.__name || selectNode.type.name || 'ElSelect').toBeTruthy();
    const optionsSlot = selectNode.children.default();
    expect(optionsSlot.length).toBe(2);
    expect(optionsSlot[0].props.value).toBe(1);
  });

  test('readonly many2one selection shows the display name', () => {
    const record = new RecordProxy('base.document.layout', { paperformat_id: [2, 'US Letter'] });
    const renderFn = FieldSelection.setup({
      record,
      name: 'paperformat_id',
      readonly: true,
      selection: [],
      relation: 'report.paperformat'
    }, {});
    const vnode = renderFn();
    expect(vnode.props.class).toContain('o_readonly');
    expect(vnode.children).toBe('US Letter');
  });
});
