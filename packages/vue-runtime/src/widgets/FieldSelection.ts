import { defineComponent, h, ref, getCurrentInstance, watch } from 'vue';
import { ElSelect, ElOption } from 'element-plus';
import { relationNameSearch } from '../composables/relationRpc.js';

export const FieldSelection = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    selection: { type: Array, default: () => [] }, // array of [value, label]
    relation: { type: String, default: '' },
    placeholder: { type: String, default: '' }
  },
  setup(props) {
    const relationOptions = ref<Array<[number, string]>>([]);

    const isMany2one = () => Boolean(props.relation);

    const loadRelationOptions = async () => {
      if (!isMany2one()) return;
      try {
        const choices = await relationNameSearch(props.record, props.relation, '', [], {}, 1000);
        relationOptions.value = Array.isArray(choices) ? choices : [];
      } catch (_error) {
        relationOptions.value = [];
      }
    };

    loadRelationOptions();
    if (getCurrentInstance()) {
      watch(() => props.relation, () => { loadRelationOptions(); });
    }

    const many2oneId = (): number | string => {
      const val = props.record?.get(props.name);
      if (Array.isArray(val)) return val[0] ?? '';
      if (typeof val === 'number') return val;
      if (val && typeof val === 'object' && 'id' in (val as any)) return (val as any).id ?? '';
      return '';
    };

    const many2oneLabel = (): string => {
      const val = props.record?.get(props.name);
      if (Array.isArray(val)) return val[1] || '';
      if (val && typeof val === 'object' && 'display_name' in (val as any)) return (val as any).display_name || '';
      if (typeof val === 'number') {
        const found = relationOptions.value.find((option) => option[0] === val);
        return found ? found[1] : '';
      }
      return '';
    };

    return () => {
      if (isMany2one()) {
        if (props.readonly) {
          const label = many2oneLabel();
          return h('span', {
            class: 'o_field_selection o_field_selection_many2one o_readonly',
            style: { fontWeight: '500' }
          }, label || '—');
        }
        const currentId = many2oneId();
        const options = [...relationOptions.value];
        const currentLabel = many2oneLabel();
        if (currentId !== '' && currentLabel && !options.some((option) => option[0] === currentId)) {
          options.unshift([currentId as number, currentLabel]);
        }
        return h('div', {
          class: 'o_field_selection o_field_selection_many2one o_field_widget',
          style: {
            '--el-color-primary': '#714B67',
            '--el-color-primary-light-9': '#f3eff2',
            '--el-border-radius-base': '6px',
            width: '100%',
            display: 'inline-block'
          }
        }, [
          h(ElSelect, {
            modelValue: currentId,
            placeholder: props.placeholder || 'Select...',
            style: { width: '100%' },
            class: 'o_field_selection_select o_field_many2one_selection_select',
            'onUpdate:modelValue': (newId: any) => {
              if (newId === '' || newId === null || newId === undefined) {
                props.record?.set(props.name, false);
                return;
              }
              const found = relationOptions.value.find((option) => String(option[0]) === String(newId));
              props.record?.set(props.name, [found ? found[0] : newId, found ? found[1] : String(newId)]);
            }
          }, () => options.map((option) => h(ElOption, {
            key: String(option[0]),
            label: option[1],
            value: option[0]
          })))
        ]);
      }

      const val = props.record?.get(props.name);
      const strVal = val !== null && val !== undefined && val !== false ? String(val) : '';

      const selectionList = (props.selection || []) as any[];

      if (props.readonly) {
        const found = selectionList.find((item: any) => item[0] === strVal);
        return h('span', { class: 'o_field_selection o_readonly', style: { fontWeight: '500' } }, found ? found[1] : strVal);
      }

      return h('div', {
        class: 'o_field_selection o_field_widget',
        style: {
          '--el-color-primary': '#714B67',
          '--el-color-primary-light-9': '#f3eff2',
          '--el-border-radius-base': '6px',
          width: '100%',
          display: 'inline-block'
        }
      }, [
        h(ElSelect, {
          modelValue: strVal,
          placeholder: 'Select...',
          style: { width: '100%' },
          class: 'o_field_selection_select',
          'onUpdate:modelValue': (newVal: any) => {
            props.record?.set(props.name, newVal);
          }
        }, () => [
          ...selectionList.map((item: any) => h(ElOption, {
            key: item[0],
            label: item[1],
            value: item[0]
          }))
        ])
      ]);
    };
  }
});
