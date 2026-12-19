import { defineComponent, h, ref, watch, getCurrentInstance } from 'vue';
import { getRecordRpcClient } from '../composables/relationRpc.js';

interface FieldInfoEntry {
  name: string;
  string: string;
  type: string;
}

const fieldInfoCache = new Map<string, FieldInfoEntry[]>();

const expandFieldPath = (base: string, path: string): string[] => {
  if (!base) return [path];
  if (!path) return [base];
  return [`${base}.${path}`, base];
};

export async function fetchModelFieldOptions(client: any, modelName: string): Promise<FieldInfoEntry[]> {
  if (!client || typeof client.call !== 'function' || !modelName) return [];
  const fieldsDef = await client.call(modelName, 'fields_get', [], { attributes: ['string', 'type'] });
  return Object.entries(fieldsDef || {})
    .filter(([, meta]: [string, any]) => meta && typeof meta === 'object')
    .map(([name, meta]: [string, any]) => ({
      name,
      string: String(meta.string ?? name),
      type: String(meta.type ?? '')
    }))
    .sort((a, b) => a.string.localeCompare(b.string));
}

/**
 * Odoo `field_selector` widget (e.g. `update_path` on Server Actions): an input
 * with the list of fields of the selected model as suggestions.
 */
export const FieldFieldSelector = defineComponent({
  name: 'FieldFieldSelector',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    placeholder: { type: String, default: '' },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const fieldList = ref<FieldInfoEntry[]>([]);
    const loading = ref(false);
    const loadedModel = ref('');

    const loadFields = async (modelName: string) => {
      if (!modelName) {
        fieldList.value = [];
        loadedModel.value = '';
        return;
      }
      if (loadedModel.value === modelName && fieldList.value.length > 0) return;
      const cached = fieldInfoCache.get(modelName);
      if (cached) {
        fieldList.value = cached;
        loadedModel.value = modelName;
        return;
      }
      const client = getRecordRpcClient(props.record);
      if (!client || typeof client.call !== 'function') {
        fieldList.value = [];
        loadedModel.value = modelName;
        return;
      }
      loading.value = true;
      try {
        const entries = await fetchModelFieldOptions(client, modelName);
        fieldInfoCache.set(modelName, entries);
        fieldList.value = entries;
        loadedModel.value = modelName;
      } finally {
        loading.value = false;
      }
    };

    const resolveModelName = () => {
      const options = (props.options || {}) as any;
      const modelField = options.model || 'model_name';
      const fromRecord = props.record?.get(modelField);
      if (typeof fromRecord === 'string') return fromRecord;
      if (Array.isArray(fromRecord)) return String(fromRecord[1] ?? '');
      return String(props.record?.modelName || '');
    };

    if (getCurrentInstance()) {
      watch(
        () => resolveModelName() + '|' + JSON.stringify((props.options || {})),
        (nextModel) => {
          const modelName = nextModel.split('|')[0];
          void loadFields(modelName);
        },
        { immediate: true }
      );
    }

    return () => {
      const raw = props.record?.get(props.name);
      const current = raw === false || raw === null || raw === undefined ? '' : String(raw);
      const listId = `o_field_selector_list_${props.name}`;
      if (props.readonly) {
        return h('span', { class: 'o_field_field_selector o_readonly', style: 'font-size: 13px; color: #1e293b;' }, current);
      }
      const options = (props.options || {}) as any;
      const modelName = resolveModelName();
      const datalistOptions: Array<{ value: string; label: string }> = [];
      for (const entry of fieldList.value) {
        datalistOptions.push({ value: entry.name, label: `${entry.name} (${entry.string})` });
      }
      const currentBase = current.split('.')[0];
      for (const entry of fieldList.value) {
        if (entry.name === currentBase && current.includes('.')) {
          const rest = current.slice(currentBase.length + 1);
          for (const expanded of expandFieldPath(entry.name, rest)) {
            if (!datalistOptions.some((item) => item.value === expanded)) {
              datalistOptions.push({ value: expanded, label: expanded });
            }
          }
        }
      }
      return h('div', {
        class: 'o_field_field_selector o_field_widget',
        'data-model': modelName,
        'data-loading': loading.value ? '1' : '0',
        style: 'display: inline-flex; align-items: center; gap: 6px;'
      }, [
        h('input', {
          type: 'text',
          class: 'o_input o_field_char o_field_selector_input',
          value: current,
          list: listId,
          placeholder: props.placeholder || 'Field...',
          autocomplete: 'off',
          style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; min-width: 200px;',
          onInput: (e: any) => props.record?.set(props.name, String(e.target.value ?? '')),
          onChange: (e: any) => props.record?.set(props.name, String(e.target.value ?? ''))
        }),
        h('datalist', { id: listId }, datalistOptions.map((item) => h('option', {
          key: item.value,
          value: item.value,
          label: item.label
        })))
      ]);
    };
  }
});
