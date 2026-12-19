import { defineComponent, h, ref, watch, inject, getCurrentInstance } from 'vue';
import { ACTION_MANAGER_KEY } from '../di.js';
import { relationSearchRead } from '../composables/relationRpc.js';

/** Odoo `many2one_reference_integer` widget: displays the numeric `resId`. */
export const FieldMany2OneReferenceInteger = defineComponent({
  name: 'FieldMany2OneReferenceInteger',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const numericValue = (): number | null => {
      const raw = props.record?.get(props.name);
      if (raw === null || raw === undefined || raw === false) return null;
      if (typeof raw === 'number') return raw;
      if (typeof raw === 'object') {
        const candidate = raw.resId ?? raw.id ?? raw.value;
        if (typeof candidate === 'number') return candidate;
        if (typeof candidate === 'string' && candidate !== '' && !Number.isNaN(Number(candidate))) return Number(candidate);
      }
      if (typeof raw === 'string') {
        const parsed = Number(raw);
        if (raw !== '' && !Number.isNaN(parsed)) return parsed;
      }
      return null;
    };
    return () => {
      const value = numericValue();
      if (props.readonly) {
        return h('span', { class: 'o_field_integer o_readonly' }, value === null ? '' : String(value));
      }
      return h('input', {
        type: 'number',
        step: '1',
        class: 'o_field_number o_input o_field_many2one_reference_integer',
        value: value === null ? '' : value,
        onInput: (e: any) => {
          const raw = String(e.target.value ?? '').trim();
          props.record?.set(props.name, raw === '' ? 0 : Math.round(Number(raw)));
        }
      });
    };
  }
});

/** Odoo `reference` widget: renders the target record of a `model,id` char field. */
export const FieldReference = defineComponent({
  name: 'FieldReference',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    relation: { type: String, default: '' }
  },
  setup(props) {
    const displayName = ref<string>('');
    const resolvedKey = ref<string>('');
    const instance = getCurrentInstance();
    const actionManager = (instance ? inject(ACTION_MANAGER_KEY, null) : null) as any;

    const parseValue = (): { resModel: string; resId: number } | null => {
      const raw = props.record?.get(props.name);
      if (!raw || typeof raw !== 'string') return null;
      const parts = raw.split(',');
      if (parts.length < 2) return null;
      const resModel = parts[0].trim();
      const resId = parseInt(parts[1].trim(), 10);
      if (!resModel || Number.isNaN(resId)) return null;
      return { resModel, resId };
    };

    const resolve = async () => {
      const parsed = parseValue();
      if (!parsed) {
        displayName.value = '';
        resolvedKey.value = '';
        return;
      }
      const key = `${parsed.resModel},${parsed.resId}`;
      if (resolvedKey.value === key && displayName.value) return;
      resolvedKey.value = key;
      displayName.value = key;
      try {
        const rows = await relationSearchRead(
          props.record,
          parsed.resModel,
          [['id', '=', parsed.resId]],
          ['display_name'],
          1
        );
        if (rows && rows[0]) {
          displayName.value = String(rows[0].display_name ?? rows[0].name ?? key);
        }
      } catch (_error) {
        displayName.value = key;
      }
    };

    if (getCurrentInstance()) {
      watch(() => props.record?.get(props.name), () => { void resolve(); }, { immediate: true });
    } else {
      void resolve();
    }

    const openRecord = () => {
      const parsed = parseValue();
      if (!parsed || !actionManager || typeof actionManager.doAction !== 'function') return;
      actionManager.doAction({
        name: parsed.resModel,
        type: 'ir.actions.act_window',
        res_model: parsed.resModel,
        res_id: parsed.resId,
        views: [[false, 'form']],
        target: 'new'
      });
    };

    return () => {
      const raw = props.record?.get(props.name);
      const text = raw === false || raw === null || raw === undefined ? '' : String(raw);
      if (props.readonly) {
        if (!text) {
          return h('span', { class: 'o_field_reference o_readonly' }, '');
        }
        return h('a', {
          class: 'o_field_reference o_readonly o_form_uri o_field_widget',
          href: '#',
          style: 'color: #714B67; font-weight: 600; text-decoration: underline; cursor: pointer;',
          onClick: (e: MouseEvent) => {
            e.preventDefault();
            openRecord();
          }
        }, displayName.value || text);
      }
      return h('input', {
        type: 'text',
        class: 'o_field_reference o_input o_field_char',
        value: text,
        placeholder: 'model,id',
        onInput: (e: any) => props.record?.set(props.name, String(e.target.value ?? ''))
      });
    };
  }
});
