import { defineComponent, h } from 'vue';
import {
  ElButton,
  ElCheckbox,
  ElInput,
  ElInputNumber,
  ElRadio,
  ElRadioGroup,
  ElStep,
  ElSteps,
  ElSwitch,
  ElUpload
} from 'element-plus';

/**
 * Vue-ecosystem adapters used by Odoo field widgets.
 *
 * These components deliberately speak Vue's `modelValue` protocol. The Odoo
 * contract (`record`, `name`, `readonly`, `required`, `options`) stays in the
 * field widgets, so every ecosystem control is reached through a bounded
 * adapter instead of leaking Element Plus props into view arch semantics.
 */

const ODOO_THEME_STYLE = {
  '--el-color-primary': '#714B67',
  '--el-color-primary-light-9': '#f3eff2',
  '--el-border-radius-base': '6px',
  width: '100%'
};

export const OdooInputWrapper = defineComponent({
  name: 'OdooInputWrapper',
  props: {
    modelValue: { type: [String, Number], default: '' },
    type: { type: String, default: 'text' },
    placeholder: { type: String, default: '' },
    disabled: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    fieldClass: { type: String, default: '' },
    textareaRows: { type: Number, default: 3 },
    name: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('div', {
      class: ['o_odoo_ecosystem_wrapper', 'o_odoo_input_wrapper'],
      style: ODOO_THEME_STYLE
    }, [
      h(ElInput, {
        modelValue: props.modelValue,
        type: props.type,
        placeholder: props.placeholder || undefined,
        disabled: props.disabled,
        rows: props.type === 'textarea' ? props.textareaRows : undefined,
        class: ['o_field_widget', props.fieldClass].filter(Boolean),
        name: props.name || undefined,
        'aria-required': props.required ? 'true' : undefined,
        'onUpdate:modelValue': (value: any) => emit('update:modelValue', value)
      })
    ]);
  }
});

export const OdooNumberWrapper = defineComponent({
  name: 'OdooNumberWrapper',
  props: {
    modelValue: { type: Number, default: 0 },
    step: { type: Number, default: 1 },
    precision: { type: Number, default: 0 },
    disabled: { type: Boolean, default: false },
    fieldClass: { type: String, default: '' },
    controls: { type: Boolean, default: false },
    name: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('div', {
      class: ['o_odoo_ecosystem_wrapper', 'o_odoo_number_wrapper'],
      style: ODOO_THEME_STYLE
    }, [
      h(ElInputNumber, {
        modelValue: props.modelValue,
        step: props.step,
        precision: props.precision,
        controls: props.controls,
        disabled: props.disabled,
        class: ['o_field_widget', props.fieldClass].filter(Boolean),
        name: props.name || undefined,
        'onUpdate:modelValue': (value: any) => emit('update:modelValue', value)
      })
    ]);
  }
});

export const OdooSwitchWrapper = defineComponent({
  name: 'OdooSwitchWrapper',
  props: {
    modelValue: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    fieldClass: { type: String, default: '' },
    name: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('div', {
      class: ['o_odoo_ecosystem_wrapper', 'o_odoo_switch_wrapper'],
      style: ODOO_THEME_STYLE
    }, [
      h(ElSwitch, {
        modelValue: props.modelValue,
        disabled: props.disabled,
        class: ['o_field_widget', props.fieldClass].filter(Boolean),
        name: props.name || undefined,
        'onUpdate:modelValue': (value: any) => emit('update:modelValue', Boolean(value))
      })
    ]);
  }
});

export const OdooCheckboxWrapper = defineComponent({
  name: 'OdooCheckboxWrapper',
  props: {
    modelValue: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    label: { type: String, default: '' },
    fieldClass: { type: String, default: '' },
    name: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('div', {
      class: ['o_odoo_ecosystem_wrapper', 'o_odoo_checkbox_wrapper'],
      style: ODOO_THEME_STYLE
    }, [
      h(ElCheckbox, {
        modelValue: props.modelValue,
        disabled: props.disabled,
        label: props.label || undefined,
        class: ['o_field_widget', props.fieldClass].filter(Boolean),
        name: props.name || undefined,
        'onUpdate:modelValue': (value: any) => emit('update:modelValue', Boolean(value))
      })
    ]);
  }
});

type OdooSelectionEntry = [string | number | boolean, string];

const displayText = (value: any): string =>
  value === null || value === undefined ? '' : String(value);

const normalizeSelection = (raw: any, fallback: OdooSelectionEntry[] = []): OdooSelectionEntry[] => {
  const source = Array.isArray(raw) ? raw : [];
  if (source.length === 0) return fallback.slice();
  const seen = new Set<string>();
  const entries: OdooSelectionEntry[] = [];
  for (const item of source) {
    if (!Array.isArray(item) || item.length < 2) continue;
    const value = item[0];
    if (value === null || value === undefined || value === '') continue;
    const key = String(value);
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push([value, displayText(item[1])]);
  }
  return entries;
};

const DEFAULT_STATUSBAR_SELECTION: OdooSelectionEntry[] = [
  ['draft', 'Draft'],
  ['sent', 'Sent'],
  ['purchase', 'Purchase Order'],
  ['done', 'Locked / Done'],
  ['cancel', 'Cancelled']
];

/** Element Plus Steps wrapper for Odoo's interactive statusbar field. */
export const OdooStatusbarWrapper = defineComponent({
  name: 'OdooStatusbarWrapper',
  props: {
    modelValue: { type: [String, Number], default: '' },
    selection: { type: Array, default: () => [] },
    statusbarVisible: { type: String, default: '' },
    disabled: { type: Boolean, default: false },
    fieldClass: { type: String, default: '' },
    name: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => {
      const current = displayText(props.modelValue);
      const visibleKeys = props.statusbarVisible
        ? props.statusbarVisible.split(',').map((key) => key.trim()).filter(Boolean)
        : [];
      const stages = normalizeSelection(props.selection, DEFAULT_STATUSBAR_SELECTION).filter(([value]) => {
        const key = String(value);
        return key === current || visibleKeys.length === 0 || visibleKeys.includes(key);
      });
      const active = stages.findIndex(([value]) => String(value) === current);

      return h('div', {
        class: ['o_odoo_ecosystem_wrapper', 'o_odoo_statusbar_wrapper'],
        style: ODOO_THEME_STYLE
      }, [
        h(ElSteps, {
          active,
          alignCenter: false,
          finishStatus: 'success',
          processStatus: 'process',
          class: ['o_field_widget', 'o_statusbar_status', props.fieldClass].filter(Boolean)
        }, {
          default: () => stages.map(([value, label]) => {
            const selected = String(value) === current;
            return h(ElStep, { key: String(value) }, {
              title: () => h('button', {
                type: 'button',
                class: ['o_statusbar_stage', selected ? 'is-current' : ''].filter(Boolean),
                'data-value': String(value),
                'data-name': props.name || undefined,
                'aria-current': selected ? 'step' : undefined,
                disabled: props.disabled,
                onClick: () => emit('update:modelValue', value)
              }, label)
            });
          })
        })
      ]);
    };
  }
});

/** Element Plus RadioGroup wrapper for Odoo selection fields. */
export const OdooRadioWrapper = defineComponent({
  name: 'OdooRadioWrapper',
  props: {
    modelValue: { type: [String, Number, Boolean], default: '' },
    selection: { type: Array, default: () => [] },
    disabled: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    horizontal: { type: Boolean, default: false },
    fieldClass: { type: String, default: '' },
    name: { type: String, default: '' }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('div', {
      class: ['o_odoo_ecosystem_wrapper', 'o_odoo_radio_wrapper', props.horizontal ? 'o_horizontal' : 'o_vertical'],
      style: ODOO_THEME_STYLE
    }, [
      h(ElRadioGroup, {
        modelValue: props.modelValue,
        disabled: props.disabled,
        name: props.name || undefined,
        class: ['o_field_widget', 'o_field_radio', props.fieldClass].filter(Boolean),
        'aria-required': props.required ? 'true' : undefined,
        'onUpdate:modelValue': (value: any) => emit('update:modelValue', value)
      }, {
        default: () => normalizeSelection(props.selection).map(([value, label]) => h(ElRadio, {
          key: String(value),
          value,
          disabled: props.disabled,
          class: 'o_radio_item',
          'data-value': String(value)
        }, { default: () => label }))
      })
    ]);
  }
});

const IMAGE_UPLOAD_LIMIT_BYTES = 20 * 1024 * 1024;
const IMAGE_ATTR_LIMIT = 2_000_000;
const IMAGE_DATA_URL_PATTERN = /^data:(image\/(?:png|jpe?g|gif|webp|bmp|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i;
const IMAGE_PLACEHOLDER =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="100%" height="100%" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="10" fill="%2394a3b8">Image</text></svg>';

function base64ImageMime(base64: string): string {
  if (base64.startsWith('iVBORw0KGgo') || base64.startsWith('iVBOR')) return 'image/png';
  if (base64.startsWith('/9j/')) return 'image/jpeg';
  if (base64.startsWith('R0lGOD')) return 'image/gif';
  if (base64.startsWith('UklGR')) return 'image/webp';
  if (base64.startsWith('Qk')) return 'image/bmp';
  if (base64.startsWith('PHN2Zy') || base64.startsWith('PD94bW')) return 'image/svg+xml';
  return '';
}

export interface OdooImageResource {
  model: string;
  field: string;
  id: number;
}

/** Admit only image data URLs, absolute URLs, same-origin paths and bounded base64. */
export function imageFieldSource(value: any, resource?: OdooImageResource | null): string {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if (typeof value.content === 'string' && value.content) return imageFieldSource(value.content, resource);
    if (!resource) return '';
    const model = String(resource.model || '');
    const field = String(resource.field || '');
    const checksum = (value as any).checksum;
    if (!/^[a-zA-Z_][a-zA-Z0-9_.]{0,127}$/.test(model)) return '';
    if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,127}$/.test(field)) return '';
    if (!Number.isSafeInteger(resource.id) || resource.id <= 0) return '';
    if (typeof checksum !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(checksum)) return '';
    return `/web/image/${model}/${resource.id}/${field}?unique=${checksum}`;
  }
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const data = IMAGE_DATA_URL_PATTERN.exec(trimmed);
  if (data) {
    const payload = data[2].replace(/\s+/g, '');
    if (!payload || payload.length > IMAGE_ATTR_LIMIT) return '';
    return `data:${data[1].toLowerCase()};base64,${payload}`;
  }
  if (/^https?:\/\/[^\s"'<>\\\u0000-\u001f]{1,2047}$/i.test(trimmed)) return trimmed;
  const clean = trimmed.replace(/\s+/g, '');
  const base64Ok = Boolean(clean) && clean.length <= IMAGE_ATTR_LIMIT && clean.length % 4 !== 1 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(clean);
  const magic = base64Ok ? base64ImageMime(clean) : '';
  if (magic) return `data:${magic};base64,${clean}`;
  if (/^\/(?!\/)[^\s"'<>\\\u0000-\u001f]{0,2047}$/.test(trimmed)) return trimmed;
  if (base64Ok && clean.length >= 8) return `data:image/png;base64,${clean}`;
  return '';
}

export function parseImageDataUrl(
  dataUrl: string,
  maxBytes: number = IMAGE_UPLOAD_LIMIT_BYTES
): { mime: string; base64: string; bytes: number } | null {
  if (typeof dataUrl !== 'string' || !Number.isSafeInteger(maxBytes) || maxBytes < 1) return null;
  if (dataUrl.length > Math.ceil((maxBytes * 4) / 3) + 128) return null;
  const match = IMAGE_DATA_URL_PATTERN.exec(dataUrl);
  if (!match) return null;
  const base64 = match[2].replace(/\s+/g, '');
  if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const bytes = Math.floor((base64.length * 3) / 4) - padding;
  if (bytes < 1 || bytes > maxBytes) return null;
  return { mime: match[1].toLowerCase(), base64, bytes };
}

const boundedDimension = (raw: any, fallback: number): number => {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(800, Math.max(16, Math.round(value)));
};

/** Element Plus Upload wrapper for Odoo binary/image fields. */
export const OdooImageWrapper = defineComponent({
  name: 'OdooImageWrapper',
  props: {
    modelValue: { type: [String, Object], default: '' },
    resource: { type: Object, default: () => null },
    disabled: { type: Boolean, default: false },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    fieldClass: { type: String, default: '' },
    name: { type: String, default: '' },
    error: { type: String, default: '' }
  },
  emits: ['update:modelValue', 'update:error'],
  setup(props, { emit }) {
    const fail = () => emit('update:error', 'Choose a valid image up to 20 MB.');
    const beforeUpload = (file: any) => {
      const mime = String(file?.type || '');
      if (!file || !/^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)$/i.test(mime) ||
          typeof file.size !== 'number' || file.size > IMAGE_UPLOAD_LIMIT_BYTES) {
        fail();
        return false;
      }
      try {
        const reader = new FileReader();
        reader.onload = (event: any) => {
          const parsed = parseImageDataUrl(String(event?.target?.result || ''));
          if (!parsed) {
            fail();
            return;
          }
          emit('update:modelValue', parsed.base64);
          emit('update:error', '');
        };
        reader.onerror = fail;
        reader.readAsDataURL(file as File);
        return false;
      } catch (_error) {
        fail();
        return false;
      }
    };

    return () => {
      const options = props.options || {};
      const size = Array.isArray(options.size) ? options.size : null;
      const width = boundedDimension(size ? size[0] : options.width, 64);
      const height = boundedDimension(size ? size[1] : (options.height ?? width), width);
      const src = imageFieldSource(props.modelValue, props.resource as OdooImageResource | null) || IMAGE_PLACEHOLDER;
      const imgClass = typeof options.img_class === 'string' && options.img_class
        ? options.img_class
        : 'o_field_image';
      const image = h('img', {
        class: ['o_field_image', imgClass].filter(Boolean),
        src,
        style: {
          maxWidth: `${width}px`,
          maxHeight: `${height}px`,
          borderRadius: '4px',
          objectFit: 'contain',
          border: '1px solid #e2e8f0'
        }
      });

      if (props.readonly) {
        return h('div', {
          class: ['o_odoo_ecosystem_wrapper', 'o_odoo_image_wrapper', 'o_readonly'],
          style: ODOO_THEME_STYLE
        }, [image]);
      }

      const upload = h(ElUpload, {
        action: '#',
        autoUpload: true,
        showFileList: false,
        limit: 1,
        accept: 'image/png,image/jpeg,image/gif,image/webp,image/bmp,image/svg+xml',
        disabled: props.disabled,
        beforeUpload,
        httpRequest: () => Promise.resolve(),
        class: 'o_image_upload'
      }, {
        default: () => h(ElButton, {
          size: 'small',
          disabled: props.disabled,
          class: 'o_image_upload_button'
        }, () => (props.modelValue ? 'Replace' : 'Upload'))
      });
      const clear = props.modelValue
        ? h(ElButton, {
            size: 'small',
            disabled: props.disabled,
            class: 'o_image_clear_button',
            onClick: () => {
              emit('update:modelValue', '');
              emit('update:error', '');
            }
          }, () => 'Clear')
        : null;

      return h('div', {
        class: ['o_odoo_ecosystem_wrapper', 'o_odoo_image_wrapper', props.fieldClass].filter(Boolean),
        style: ODOO_THEME_STYLE
      }, [
        image,
        h('div', { class: 'o_image_actions', style: 'display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px;' },
          [upload, clear].filter(Boolean)),
        props.error ? h('div', { class: 'o_field_image_error', role: 'alert', style: 'color: #dc2626; font-size: 11px;' }, props.error) : null
      ]);
    };
  }
});
