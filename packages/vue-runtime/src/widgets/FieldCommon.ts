import { defineComponent, h, ref } from 'vue';

/**
 * Odoo `boolean_toggle` widget: a switch bound to a boolean field.
 */
export const FieldBooleanToggle = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    return () => {
      const val = Boolean(props.record?.get(props.name));
      const toggle = () => {
        if (props.readonly) return;
        props.record?.set(props.name, !props.record?.get(props.name));
      };
      return h('div', {
        class: ['o_field_boolean', 'o_field_widget', 'o_boolean_toggle', props.readonly ? 'o_readonly' : 'o_boolean_interactive'],
        style: 'display: inline-flex; align-items: center;'
      }, [
        h('label', {
          class: 'o_toggle_switch',
          style: 'position: relative; display: inline-flex; align-items: center; cursor: pointer;'
        }, [
          h('input', {
            type: 'checkbox',
            class: 'o_field_boolean_toggle_input',
            checked: val,
            disabled: props.readonly,
            style: 'position: absolute; opacity: 0; width: 0; height: 0;',
            onChange: toggle
          }),
          h('span', {
            class: ['o_toggle_slider', val ? 'o_toggle_on' : 'o_toggle_off'],
            style: `display: inline-block; width: 34px; height: 18px; border-radius: 9999px; background: ${val ? '#714B67' : '#cbd5e1'}; position: relative; transition: background-color 0.15s; cursor: ${props.readonly ? 'default' : 'pointer'};`
          }, [
            h('span', {
              class: 'o_toggle_knob',
              style: `position: absolute; top: 2px; left: ${val ? '18px' : '2px'}; width: 14px; height: 14px; border-radius: 50%; background: white; transition: left 0.15s; box-shadow: 0 1px 2px rgba(0,0,0,0.2);`
            })
          ])
        ])
      ]);
    };
  }
});

/**
 * Odoo `radio` widget: renders a selection field as radio buttons.
 */
export const FieldRadio = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    selection: { type: Array, default: () => [] },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const list = (Array.isArray(props.selection) ? props.selection : []) as any[];
      const raw = props.record?.get(props.name);
      const current = raw === false || raw === null || raw === undefined ? '' : String(raw);
      const horizontal = Boolean(props.options && (props.options as any).horizontal);
      const inputName = `o_radio_${props.name}`;
      return h('div', {
        role: 'radiogroup',
        class: ['o_field_radio', 'o_field_widget', horizontal ? 'o_horizontal' : 'o_vertical'],
        style: horizontal
          ? 'display: flex; flex-wrap: wrap; gap: 16px; align-items: center;'
          : 'display: flex; flex-direction: column; gap: 6px;'
      }, list.map((item: any) => {
        const value = item && item[0] !== undefined ? item[0] : '';
        const label = item && item[1] !== undefined ? item[1] : String(value);
        const checked = current === String(value);
        return h('div', { class: 'form-check o_radio_item', style: 'display: inline-flex; align-items: center; gap: 6px;' }, [
          h('input', {
            type: 'radio',
            class: 'form-check-input o_radio_input',
            name: inputName,
            checked,
            disabled: props.readonly,
            'data-value': String(value),
            onChange: () => {
              if (!props.readonly) props.record?.set(props.name, value);
            }
          }),
          h('label', {
            class: 'form-check-label o_form_label',
            style: 'font-weight: 400; font-size: 13px; color: #334155; margin: 0;',
            onClick: () => { if (!props.readonly) props.record?.set(props.name, value); }
          }, label)
        ]);
      }));
    };
  }
});

/**
 * Odoo `password` widget: masks the char value while editing.
 */
export const FieldPassword = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    placeholder: { type: String, default: '' },
    required: { type: Boolean, default: false }
  },
  setup(props) {
    return () => {
      const raw = props.record?.get(props.name);
      const value = raw === false || raw === null || raw === undefined ? '' : String(raw);
      if (props.readonly) {
        return h('span', { class: 'o_field_password o_readonly', style: 'font-weight: 500; letter-spacing: 1px;' }, value ? '••••••••' : '');
      }
      return h('input', {
        type: 'password',
        class: 'o_field_password o_input',
        value,
        placeholder: props.placeholder || undefined,
        required: props.required || undefined,
        autocomplete: 'new-password',
        style: 'width: 100%; padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px;',
        onInput: (e: any) => {
          props.record?.set(props.name, e.target.value);
        }
      });
    };
  }
});

/**
 * Odoo `code` widget: monospace textarea for char/text expressions.
 */
export const FieldCode = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    placeholder: { type: String, default: '' },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const raw = props.record?.get(props.name);
      const value = raw === false || raw === null || raw === undefined ? '' : String(raw);
      const monoStyle = 'font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.5;';
      if (props.readonly) {
        return h('pre', {
          class: 'o_field_code o_readonly',
          style: `${monoStyle} margin: 0; padding: 8px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; overflow-x: auto; white-space: pre-wrap;`
        }, value);
      }
      const lineCount = Math.max(4, Math.min(30, value.split('\n').length + 1));
      return h('textarea', {
        class: 'o_field_code o_input',
        value,
        rows: lineCount,
        spellcheck: false,
        placeholder: props.placeholder || undefined,
        style: `${monoStyle} width: 100%; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px; box-sizing: border-box;`,
        onInput: (e: any) => {
          props.record?.set(props.name, e.target.value);
        }
      });
    };
  }
});

const COLOR_PALETTE: Array<{ name: string; color: string }> = [
  { name: 'No color', color: 'transparent' },
  { name: 'Red', color: '#ee2d2d' },
  { name: 'Orange', color: '#dc8534' },
  { name: 'Yellow', color: '#e8bb1d' },
  { name: 'Cyan', color: '#5794dd' },
  { name: 'Purple', color: '#9f628f' },
  { name: 'Almond', color: '#db8865' },
  { name: 'Teal', color: '#41a9a2' },
  { name: 'Blue', color: '#304be0' },
  { name: 'Raspberry', color: '#ee2f8a' },
  { name: 'Green', color: '#61c36e' },
  { name: 'Violet', color: '#9872e6' }
];

const clampColorIndex = (raw: any): number => {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(COLOR_PALETTE.length - 1, Math.floor(n));
};

/**
 * Odoo `color_picker` widget: renders an integer color index as a colored dot
 * with a palette dropdown.
 */
export const FieldColorPicker = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const open = ref(false);
    const dotStyle = (color: string) => {
      const border = color === 'transparent' ? 'border: 1px solid #94a3b8;' : 'border: 1px solid rgba(0,0,0,0.08);';
      return `display: inline-block; width: 20px; height: 20px; border-radius: 50%; background: ${color}; ${border}`;
    };
    return () => {
      const selected = clampColorIndex(props.record?.get(props.name));
      const toggler = h('button', {
        type: 'button',
        class: `o_colorlist_toggler o_colorlist_item_color_${selected}`,
        title: COLOR_PALETTE[selected].name,
        'aria-label': COLOR_PALETTE[selected].name,
        'data-color': String(selected),
        disabled: props.readonly,
        style: 'border: none; background: none; padding: 0; cursor: pointer; line-height: 0;',
        onClick: (e: MouseEvent) => {
          e.stopPropagation();
          if (!props.readonly) open.value = !open.value;
        }
      }, [h('span', { class: `o_color_swatch o_colorlist_item_color_${selected}`, style: dotStyle(COLOR_PALETTE[selected].color) })]);
      const children: any[] = [toggler];
      if (open.value) {
        children.push(h('div', {
          class: 'o_colorlist o_field_color_picker_menu',
          style: 'position: absolute; top: 26px; left: 0; z-index: 60; background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; display: grid; grid-template-columns: repeat(6, 22px); gap: 6px; box-shadow: 0 6px 18px rgba(15,23,42,0.12);',
          onClick: (e: MouseEvent) => e.stopPropagation()
        }, COLOR_PALETTE.map((entry, index) => h('button', {
          key: entry.name,
          type: 'button',
          class: `o_colorlist_item o_colorlist_item_color_${index}`,
          title: entry.name,
          'data-color': String(index),
          style: `border: none; background: none; padding: 0; cursor: pointer; line-height: 0; opacity: ${index === selected ? 1 : 0.9};`,
          onClick: () => {
            props.record?.set(props.name, index);
            open.value = false;
          }
        }, [h('span', { style: dotStyle(entry.color) })]))));
      }
      return h('div', {
        class: 'o_field_color_picker o_field_widget position-relative',
        style: 'display: inline-flex; align-items: center; position: relative;'
      }, children);
    };
  }
});

const LABEL_COLORS: Record<string, { bg: string; color: string }> = {
  primary: { bg: '#714B67', color: '#ffffff' },
  secondary: { bg: '#64748b', color: '#ffffff' },
  success: { bg: '#16a34a', color: '#ffffff' },
  danger: { bg: '#dc2626', color: '#ffffff' },
  warning: { bg: '#d97706', color: '#ffffff' },
  info: { bg: '#0284c7', color: '#ffffff' },
  light: { bg: '#e2e8f0', color: '#1e293b' },
  dark: { bg: '#1e293b', color: '#ffffff' }
};

/**
 * Odoo `label_selection` widget: renders the selection label as a colored pill.
 */
export const FieldLabelSelection = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    selection: { type: Array, default: () => [] },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const raw = props.record?.get(props.name);
      const strVal = raw === false || raw === null || raw === undefined ? '' : String(raw);
      const selectionList = (Array.isArray(props.selection) ? props.selection : []) as any[];
      const found = selectionList.find((item: any) => item && String(item[0]) === strVal);
      const label = found ? found[1] : strVal;
      const classes = (props.options && (props.options as any).classes) || {};
      const className = (strVal && classes[strVal]) || 'primary';
      const palette = LABEL_COLORS[className] || LABEL_COLORS.primary;
      return h('span', {
        class: ['badge', 'rounded-pill', 'o_field_label_selection', `text-bg-${className}`],
        'data-value': strVal,
        style: `display: inline-block; padding: 2px 10px; border-radius: 9999px; font-size: 11px; font-weight: 600; background-color: ${palette.bg}; color: ${palette.color};`
      }, label || '');
    };
  }
});
