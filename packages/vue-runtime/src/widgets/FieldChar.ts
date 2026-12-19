import { defineComponent, h } from 'vue';
import { useOdooField } from '../composables/useOdooField.js';

export const FieldChar = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    required: { type: Boolean, default: false },
    placeholder: { type: String, default: '' }
  },
  setup(props) {
    const { value, isReadonly, isInvisible, errors } = useOdooField(props);

    return () => {
      if (isInvisible.value) {
        return null;
      }

      if (isReadonly.value) {
        return h('span', { class: 'o_field_char_readonly text-slate-700' }, value.value === false || value.value === null || value.value === undefined ? '' : (value.value || ''));
      }

      return h('input', {
        class: 'o_field_char',
        value: value.value === false || value.value === null || value.value === undefined ? '' : value.value,
        placeholder: props.placeholder || undefined,
        required: props.required || undefined,
        onInput: (e: any) => {
          value.value = e.target.value;
        }
      });
    };
  }
});
