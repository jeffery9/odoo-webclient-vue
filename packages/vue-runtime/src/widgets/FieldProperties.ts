import { defineComponent, h, ref, watch, getCurrentInstance } from 'vue';
import { getRecordRpcClient } from '../composables/relationRpc.js';

function normalizePropertiesList(raw: any): any[] {
  if (Array.isArray(raw)) return raw.filter((item) => item && typeof item === 'object');
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([key, value]) => ({ name: key, value }));
  }
  return [];
}

function normalizeSelectionOptions(selection: any): Array<[any, string]> {
  if (!Array.isArray(selection)) return [];
  return selection.map((item: any) => {
    if (Array.isArray(item)) return [item[0], String(item[1] ?? item[0])];
    if (item && typeof item === 'object') {
      const value = item.value !== undefined ? item.value : item.id;
      const label = item.label !== undefined ? item.label : (item.name !== undefined ? item.name : value);
      return [value, String(label ?? value)];
    }
    return [item, String(item)];
  });
}

function propertyDisplayValue(prop: any): string {
  const value = prop?.value;
  if (value === false || value === null || value === undefined || value === '') return '';
  if (prop.type === 'boolean') return value ? 'Yes' : 'No';
  if (prop.type === 'selection') {
    const found = normalizeSelectionOptions(prop.selection).find(([optValue]) => String(optValue) === String(value));
    return found ? found[1] : String(value);
  }
  if (prop.type === 'many2one') {
    if (Array.isArray(value)) return String(value[1] ?? value[0] ?? '');
    if (value && typeof value === 'object') return String(value.display_name ?? value.name ?? value.id ?? '');
    return String(value);
  }
  if (prop.type === 'many2many' || prop.type === 'many2many_tags') {
    if (Array.isArray(value)) {
      return value.map((item: any) => {
        if (Array.isArray(item)) return String(item[1] ?? item[0] ?? '');
        if (item && typeof item === 'object') return String(item.display_name ?? item.name ?? item.id ?? '');
        return String(item);
      }).filter(Boolean).join(', ');
    }
    return String(value);
  }
  if (prop.type === 'html') return String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return String(value);
}

/**
 * Odoo `properties` widget: renders the list of property definitions merged
 * with their values on the record and allows editing simple scalar values.
 */
export const FieldProperties = defineComponent({
  name: 'FieldProperties',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const commitValue = (propertyName: string, newValue: any) => {
      const current = normalizePropertiesList(props.record?.get(props.name));
      const updated = current.map((prop: any) => {
        if (prop && prop.name === propertyName) return { ...prop, value: newValue };
        return prop;
      });
      props.record?.set(props.name, updated);
    };

    const renderInput = (prop: any) => {
      const type = String(prop.type || 'char');
      const value = prop.value;
      if (type === 'boolean') {
        return h('input', {
          type: 'checkbox',
          class: 'o_property_boolean_input o_input',
          checked: Boolean(value),
          disabled: Boolean(props.readonly),
          onChange: (e: any) => {
            if (!props.readonly) commitValue(prop.name, Boolean(e.target.checked));
          }
        });
      }
      if (type === 'selection') {
        const options = normalizeSelectionOptions(prop.selection);
        const current = value === false || value === null || value === undefined ? '' : String(value);
        return h('select', {
          class: 'o_input o_property_selection_input',
          disabled: Boolean(props.readonly),
          style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; width: 100%; background: white; font-size: 13px;',
          onChange: (e: any) => {
            const raw = String(e.target.value ?? '');
            if (props.readonly) return;
            commitValue(prop.name, raw === '' ? false : raw);
          }
        }, [
          h('option', { value: '', selected: current === '' }, ''),
          ...options.map(([optValue, optLabel]) => h('option', {
            value: String(optValue),
            selected: String(optValue) === current
          }, optLabel))
        ]);
      }
      if (type === 'integer' || type === 'float') {
        const num = value === false || value === null || value === undefined ? '' : Number(value);
        return h('input', {
          type: 'number',
          step: type === 'integer' ? '1' : 'any',
          class: 'o_input o_property_number_input',
          value: Number.isNaN(num as number) ? '' : num,
          disabled: Boolean(props.readonly),
          style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; width: 100%; font-size: 13px;',
          onChange: (e: any) => {
            const raw = String(e.target.value ?? '').trim();
            if (props.readonly) return;
            if (raw === '') {
              commitValue(prop.name, false);
              return;
            }
            const parsed = type === 'integer' ? Math.round(Number(raw)) : Number(raw);
            commitValue(prop.name, Number.isFinite(parsed) ? parsed : false);
          }
        });
      }
      if (type === 'date') {
        const current = value ? String(value).split(' ')[0] : '';
        return h('input', {
          type: 'date',
          class: 'o_input o_property_date_input',
          value: current,
          disabled: Boolean(props.readonly),
          style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px;',
          onChange: (e: any) => {
            if (!props.readonly) commitValue(prop.name, e.target.value || false);
          }
        });
      }
      if (type === 'datetime') {
        const current = value ? String(value).replace(' ', 'T').slice(0, 16) : '';
        return h('input', {
          type: 'datetime-local',
          class: 'o_input o_property_datetime_input',
          value: current,
          disabled: Boolean(props.readonly),
          style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px;',
          onChange: (e: any) => {
            if (!props.readonly) commitValue(prop.name, e.target.value ? String(e.target.value).replace('T', ' ') : false);
          }
        });
      }
      if (type === 'text' || type === 'html') {
        return h('textarea', {
          class: 'o_input o_property_text_input',
          rows: 2,
          disabled: Boolean(props.readonly),
          style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; width: 100%; font-size: 13px;',
          onInput: (e: any) => {
            if (!props.readonly) commitValue(prop.name, String(e.target.value ?? ''));
          }
        }, value === false || value === null || value === undefined ? '' : String(value));
      }
      if (type === 'many2many' || type === 'many2many_tags') {
        return h('span', { class: 'o_property_value o_property_many2many', style: 'font-size: 13px; color: #1e293b;' }, propertyDisplayValue(prop));
      }
      // char / many2one / unknown types default to a text input
      const textValue = type === 'many2one' && value && typeof value === 'object'
        ? String((value as any).display_name ?? (value as any).id ?? '')
        : (value === false || value === null || value === undefined ? '' : String(value));
      return h('input', {
        type: 'text',
        class: 'o_input o_property_char_input',
        value: textValue,
        disabled: Boolean(props.readonly),
        style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; width: 100%; font-size: 13px;',
        onChange: (e: any) => {
          if (!props.readonly) commitValue(prop.name, String(e.target.value ?? ''));
        }
      });
    };

    return () => {
      const properties = normalizePropertiesList(props.record?.get(props.name));
      if (properties.length === 0) {
        return h('div', { class: 'o_field_properties o_field_widget' });
      }
      return h('div', {
        class: ['o_field_properties', 'o_field_widget', props.readonly ? 'o_readonly' : ''].filter(Boolean).join(' '),
        style: 'display: flex; flex-direction: column; gap: 6px; width: 100%;'
      }, properties.map((prop: any) => {
        if (!prop || prop.definition_deleted) return null;
        if (prop.type === 'separator') {
          return h('div', {
            key: `sep_${prop.name}`,
            class: 'o_field_property_group_label',
            'property-name': prop.name,
            style: 'font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #714B67; margin-top: 6px;'
          }, String(prop.string || prop.name || ''));
        }
        const label = prop.string || prop.name;
        return h('div', {
          key: prop.name,
          class: 'o_property_field',
          'property-name': prop.name,
          'data-property-type': prop.type || 'char',
          style: 'display: grid; grid-template-columns: minmax(130px, 35%) 1fr; gap: 12px; align-items: center; padding: 2px 0;'
        }, [
          h('label', {
            class: 'o_field_property_label o_form_label',
            title: prop.help || undefined,
            style: 'font-size: 12px; font-weight: 600; color: #475569; margin: 0;'
          }, String(label)),
          h('div', { class: 'o_property_field_value' }, [
            props.readonly
              ? h('span', { class: 'o_property_value', style: 'font-size: 13px; color: #1e293b;' }, propertyDisplayValue(prop))
              : renderInput(prop)
          ])
        ]);
      }));
    };
  }
});

interface PropertyDefinitionCacheEntry {
  selection: Array<[any, string]>;
}

const propertySelectionCache = new Map<string, PropertyDefinitionCacheEntry>();

export async function fetchPropertySelectionOptions(
  client: any,
  modelName: string,
  fieldName: string,
  propertyName: string
): Promise<Array<[any, string]>> {
  if (!client || typeof client.call !== 'function' || !modelName || !fieldName || !propertyName) return [];
  const result = await client.call('properties.base.definition', 'get_properties_base_definition', [modelName, fieldName]);
  const records = result && Array.isArray(result.records) ? result.records : [];
  for (const record of records) {
    const definitions = Array.isArray(record.properties_definition) ? record.properties_definition : [];
    const match = definitions.find((definition: any) => definition && definition.name === propertyName);
    if (match) {
      return match.selection ? normalizeSelectionOptions(match.selection) : [];
    }
  }
  return [];
}

/**
 * Odoo `property_selection` widget: a selection whose choices come from the
 * definition of a property on another model field.
 */
export const FieldPropertySelection = defineComponent({
  name: 'FieldPropertySelection',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    placeholder: { type: String, default: '' },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const selection = ref<Array<[any, string]>>([]);
    const loadedKey = ref('');
    const loading = ref(false);

    const loadSelection = async () => {
      const options = (props.options || {}) as any;
      const modelFieldName = options.property_model_name || 'model_name';
      const fieldFieldName = options.property_field_name || 'update_field_name';
      const nameFieldName = options.property_name || 'update_property';
      const modelName = String(props.record?.get(modelFieldName) || '');
      const fieldName = String(props.record?.get(fieldFieldName) || '');
      const propertyName = String(props.record?.get(nameFieldName) || '');
      const key = `${modelName}:${fieldName}:${propertyName}`;
      if (!modelName || !fieldName || !propertyName) {
        selection.value = [];
        loadedKey.value = key;
        return;
      }
      if (loadedKey.value === key && selection.value.length > 0) return;
      const cached = propertySelectionCache.get(key);
      if (cached) {
        selection.value = cached.selection;
        loadedKey.value = key;
        return;
      }
      if (loadedKey.value !== key) {
        selection.value = [];
        loadedKey.value = key;
      }
      const client = getRecordRpcClient(props.record);
      if (!client || typeof client.call !== 'function') {
        return;
      }
      loading.value = true;
      try {
        const optionsList = await fetchPropertySelectionOptions(client, modelName, fieldName, propertyName);
        propertySelectionCache.set(key, { selection: optionsList });
        selection.value = optionsList;
      } finally {
        loading.value = false;
      }
    };

    if (getCurrentInstance()) {
      watch(
        () => {
          const options = (props.options || {}) as any;
          return [
            props.record?.get(options.property_model_name || 'model_name'),
            props.record?.get(options.property_field_name || 'update_field_name'),
            props.record?.get(options.property_name || 'update_property')
          ].join('|');
        },
        () => { void loadSelection(); },
        { immediate: true }
      );
    }

    return () => {
      const raw = props.record?.get(props.name);
      const current = raw === false || raw === null || raw === undefined ? '' : String(raw);
      const options = selection.value;
      if (props.readonly) {
        const found = options.find(([value]) => String(value) === current);
        return h('span', { class: 'o_field_property_selection o_readonly', style: 'font-size: 13px;' }, found ? found[1] : current);
      }
      const allOptions = [...options];
      if (current && !allOptions.some(([value]) => String(value) === current)) {
        allOptions.unshift([current, current]);
      }
      return h('select', {
        class: 'o_input o_field_property_selection o_property_selection_select',
        'data-loading': loading.value ? '1' : '0',
        style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; background: white;',
        onChange: (e: any) => {
          const rawValue = String(e.target.value ?? '');
          props.record?.set(props.name, rawValue === '' ? false : rawValue);
        }
      }, [
        h('option', { value: '', selected: current === '' }, props.placeholder || ''),
        ...allOptions.map(([value, label], index) => h('option', {
          key: `${String(value)}_${index}`,
          value: String(value),
          selected: String(value) === current
        }, label))
      ]);
    };
  }
});
