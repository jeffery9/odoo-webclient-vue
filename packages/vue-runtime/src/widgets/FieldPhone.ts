import { defineComponent, h } from 'vue';

export const FieldPhone = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    placeholder: { type: String, default: '' }
  },
  setup(props) {
    return () => {
      const val = props.record?.get(props.name);
      const strVal = val !== null && val !== undefined && val !== false ? String(val) : '';

      if (props.readonly) {
        return h('a', { class: 'o_field_phone o_readonly', href: 'tel:' + strVal, style: 'color: #00878a; text-decoration: underline;' }, strVal);
      }

      return h('input', {
        type: 'tel',
        class: 'o_field_phone',
        value: strVal,
        placeholder: props.placeholder || undefined,
        onInput: (e: any) => props.record?.set(props.name, e.target.value)
      });
    };
  }
});
