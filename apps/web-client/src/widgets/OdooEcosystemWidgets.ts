import { defineComponent, h, ref } from 'vue';
import { useOdooField } from '@odoo/vue-runtime';
import {
  OdooCheckboxWrapper,
  OdooImageWrapper,
  OdooInputWrapper,
  OdooNumberWrapper,
  OdooRadioWrapper,
  OdooStatusbarWrapper,
  OdooSwitchWrapper
} from './EcosystemAdapters.js';

const textValue = (value: any): string =>
  value === false || value === null || value === undefined ? '' : String(value);

/**
 * Odoo `char` field backed by Element Plus ElInput through OdooInputWrapper.
 * Props intentionally mirror the runtime FieldChar contract so FormRenderer's
 * declared-prop filtering keeps working unchanged.
 */
export const OdooElChar = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    required: { type: Boolean, default: false },
    placeholder: { type: String, default: '' }
  },
  setup(props) {
    const { value, isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const display = textValue(value.value);
      if (isReadonly.value) {
        return h('span', { class: 'o_field_char_readonly text-slate-700' }, display);
      }
      return h(OdooInputWrapper, {
        modelValue: display,
        placeholder: props.placeholder,
        required: props.required,
        fieldClass: 'o_field_char',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { value.value = next; }
      });
    };
  }
});

/** Odoo `text` field backed by Element Plus ElInput type="textarea". */
export const OdooElText = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    required: { type: Boolean, default: false },
    placeholder: { type: String, default: '' }
  },
  setup(props) {
    const { value, isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const display = textValue(value.value);
      if (isReadonly.value) {
        return h('span', { class: 'o_field_text o_readonly', style: 'white-space: pre-wrap' }, display);
      }
      return h(OdooInputWrapper, {
        modelValue: display,
        type: 'textarea',
        textareaRows: 3,
        placeholder: props.placeholder,
        required: props.required,
        fieldClass: 'o_field_text',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { value.value = next; }
      });
    };
  }
});

/** Odoo `boolean` field backed by Element Plus ElCheckbox. */
export const OdooElBoolean = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const { value, isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const checked = Boolean(value.value);
      if (isReadonly.value) {
        return h('span', { class: 'o_field_boolean o_readonly' }, checked ? 'Yes' : 'No');
      }
      return h(OdooCheckboxWrapper, {
        modelValue: checked,
        fieldClass: 'o_field_boolean o_field_widget',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { value.value = Boolean(next); }
      });
    };
  }
});

/** Odoo `boolean_toggle` field backed by Element Plus ElSwitch. */
export const OdooElBooleanToggle = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const { value, isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const checked = Boolean(value.value);
      if (isReadonly.value) {
        return h('span', { class: 'o_field_boolean o_readonly' }, checked ? 'Yes' : 'No');
      }
      return h(OdooSwitchWrapper, {
        modelValue: checked,
        fieldClass: 'o_field_boolean_toggle o_field_widget',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { value.value = Boolean(next); }
      });
    };
  }
});

/** Odoo `integer` field backed by Element Plus ElInputNumber. */
export const OdooElInteger = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const { value, isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const numeric = Number(value.value) || 0;
      if (isReadonly.value) {
        return h('span', { class: 'o_field_number o_readonly' }, String(numeric));
      }
      return h(OdooNumberWrapper, {
        modelValue: numeric,
        step: 1,
        precision: 0,
        fieldClass: 'o_field_number',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { value.value = Math.round(Number(next) || 0); }
      });
    };
  }
});

/** Odoo `float` field backed by Element Plus ElInputNumber. */
export const OdooElFloat = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const { value, isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const numeric = Number(value.value) || 0;
      if (isReadonly.value) {
        return h('span', { class: 'o_field_number o_readonly' }, String(numeric));
      }
      return h(OdooNumberWrapper, {
        modelValue: numeric,
        step: 0.01,
        precision: 2,
        fieldClass: 'o_field_number',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { value.value = Number(next) || 0; }
      });
    };
  }
});

/** Odoo `monetary` field with Odoo currency display and ElInputNumber editing. */
export const OdooElMonetary = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const { value, isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const numeric = Number(value.value) || 0;
      const currencyField = props.options?.currency_field || 'currency_id';
      const currencyVal = props.record?.get(currencyField);
      const currencyId = Array.isArray(currencyVal) ? currencyVal[0] : (typeof currencyVal === 'number' ? currencyVal : null);
      const session = props.record?.model?.session;
      const currency = session?.currencies?.[currencyId || ''] || session?.currencies?.[session?.companyId || ''] || { symbol: '$', position: 'before' };

      if (isReadonly.value) {
        const lang = (session?.userContext?.lang || 'en-US').replace('_', '-');
        const formatted = new Intl.NumberFormat(lang, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(numeric);
        const display = currency.position === 'before' ? `${currency.symbol}${formatted}` : `${formatted} ${currency.symbol}`;
        return h('span', { class: 'o_field_monetary o_readonly font-semibold', style: { color: '#714B67', fontSize: '13px' } }, display);
      }

      const symbol = h('span', {
        class: 'o_monetary_symbol text-slate-400 font-medium px-2 py-1 bg-slate-50 border border-slate-200 rounded',
        style: 'display: inline-flex; align-items: center; justify-content: center; font-size: 13px;'
      }, currency.symbol);
      const input = h(OdooNumberWrapper, {
        modelValue: numeric,
        step: 0.01,
        precision: 2,
        fieldClass: 'o_field_number',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { value.value = Number(next) || 0; }
      });
      return h('div', { class: 'o_field_monetary o_field_widget flex items-center gap-1 w-full' },
        currency.position === 'before' ? [symbol, input] : [input, symbol]);
    };
  }
});

/** Odoo `percentage` field backed by Element Plus ElInputNumber. */
export const OdooElPercentage = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const { value, isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const percentValue = Math.round((Number(value.value) || 0) * 100);
      if (isReadonly.value) {
        return h('span', { class: 'o_field_percentage o_readonly' }, `${percentValue}%`);
      }
      return h('div', {
        class: 'o_field_percentage_input',
        style: 'display: flex; align-items: center; gap: 4px;'
      }, [
        h(OdooNumberWrapper, {
          modelValue: percentValue,
          step: 1,
          precision: 2,
          fieldClass: 'o_field_percentage',
          name: props.name,
          'onUpdate:modelValue': (next: any) => { value.value = Number(next) / 100; }
        }),
        h('span', null, '%')
      ]);
    };
  }
});

/** Odoo `statusbar` field backed by Element Plus ElSteps through OdooStatusbarWrapper. */
export const OdooElStatusbar = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    selection: { type: Array, default: () => [] },
    statusbar_visible: { type: String, default: '' }
  },
  setup(props) {
    const { isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const raw = props.record?.get(props.name);
      return h(OdooStatusbarWrapper, {
        modelValue: raw === null || raw === undefined ? '' : String(raw),
        selection: props.selection || [],
        statusbarVisible: props.statusbar_visible || '',
        disabled: isReadonly.value,
        fieldClass: 'o_field_statusbar',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { props.record?.set(props.name, next); }
      });
    };
  }
});

/** Odoo `radio` field backed by Element Plus ElRadioGroup through OdooRadioWrapper. */
export const OdooElRadio = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    selection: { type: Array, default: () => [] },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const { isReadonly, isInvisible } = useOdooField(props);
    return () => {
      if (isInvisible.value) return null;
      const raw = props.record?.get(props.name);
      const value = raw === false || raw === null || raw === undefined ? '' : raw;
      return h(OdooRadioWrapper, {
        modelValue: value,
        selection: props.selection || [],
        disabled: isReadonly.value,
        required: props.required,
        horizontal: Boolean(props.options?.horizontal),
        fieldClass: 'o_field_radio',
        name: props.name,
        'onUpdate:modelValue': (next: any) => { props.record?.set(props.name, next); }
      });
    };
  }
});

/** Odoo `image` field backed by Element Plus ElUpload through OdooImageWrapper. */
export const OdooElImage = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const { isReadonly, isInvisible } = useOdooField(props);
    const error = ref('');
    return () => {
      if (isInvisible.value) return null;
      const model = typeof props.record?.model === 'string'
        ? props.record.model
        : (props.record?.modelName || '');
      const recordId = Number(props.record?.id);
      const resource = model && Number.isSafeInteger(recordId) && recordId > 0
        ? { model, field: props.name, id: recordId }
        : null;
      return h(OdooImageWrapper, {
        modelValue: props.record?.get(props.name),
        resource,
        disabled: isReadonly.value,
        readonly: isReadonly.value,
        options: props.options || {},
        fieldClass: 'o_field_image',
        name: props.name,
        error: error.value,
        'onUpdate:modelValue': (next: any) => {
          error.value = '';
          props.record?.set(props.name, next);
        },
        'onUpdate:error': (next: any) => { error.value = String(next || ''); }
      });
    };
  }
});
