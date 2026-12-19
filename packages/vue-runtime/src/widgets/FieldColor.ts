import { defineComponent, h } from 'vue';

/**
 * Odoo `color` field widget (used on char fields holding a hex color such as
 * `#714B67`). Renders a swatch with an invisible native color input on top.
 */
export const FieldColor = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const normalizeHex = (raw: any): string => {
      if (raw === false || raw === null || raw === undefined) return '';
      const value = String(raw).trim().replace(/^#/, '');
      return /^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value) ? `#${value}` : '';
    };

    return () => {
      const raw = props.record?.get(props.name);
      const hex = normalizeHex(raw);
      const background = hex || 'repeating-conic-gradient(#cbd5e1 0% 25%, #f8fafc 0% 50%) 50% / 8px 8px';

      return h('div', {
        class: ['o_field_color o_field_widget', props.readonly ? 'o_field_cursor_disabled' : ''],
        style: `display: inline-flex; width: 34px; height: 30px; border-radius: 6px; border: 1px solid #cbd5e1; overflow: hidden; background: ${background}; position: relative; vertical-align: middle;`
      }, [
        h('input', {
          type: 'color',
          class: 'o_field_color_input',
          value: hex || '#000000',
          disabled: props.readonly,
          style: 'width: 100%; height: 100%; padding: 0; border: 0; opacity: 0; cursor: pointer;',
          onClick: (e: Event) => e.stopPropagation(),
          onInput: (e: Event) => {
            if (props.readonly) return;
            const target = e.target as HTMLInputElement;
            props.record?.set(props.name, target.value);
          },
          onChange: (e: Event) => {
            if (props.readonly) return;
            const target = e.target as HTMLInputElement;
            props.record?.set(props.name, target.value);
          }
        })
      ]);
    };
  }
});
