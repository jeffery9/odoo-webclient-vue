import { defineComponent, h, ref } from 'vue';

const METADATA_FIELD = 'available_additional_identifiers_metadata';

function parseJsonObject(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? { ...parsed } : {};
    } catch (_error) {
      return {};
    }
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) return { ...raw };
  return {};
}

const isReadonly = (props: any) => Boolean(props.readonly);

/**
 * Odoo `additional_identifiers_button` widget: a dropdown to add new identifier
 * types defined in `available_additional_identifiers_metadata`.
 */
export const FieldAdditionalIdentifiersButton = defineComponent({
  name: 'FieldAdditionalIdentifiersButton',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const open = ref(false);
    return () => {
      if (isReadonly(props)) return null;
      const identifiers = parseJsonObject(props.record?.get(props.name));
      const metadata = parseJsonObject(props.record?.get(METADATA_FIELD));
      const available = Object.entries(metadata)
        .filter(([key, meta]: [string, any]) => !(key in identifiers) && !(meta && meta.display_optional))
        .map(([key, meta]: [string, any]) => ({
          key,
          label: (meta && meta.label) || key,
          help: (meta && meta.help) || '',
          sequence: Number(meta && meta.sequence) || 100
        }))
        .sort((a, b) => a.sequence - b.sequence);
      if (available.length === 0) return null;
      const children: any[] = [
        h('button', {
          type: 'button',
          class: 'btn btn-link p-0 o_additional_identifiers_toggler',
          title: 'Add an identifier',
          'aria-label': 'Add an identifier',
          'aria-expanded': open.value ? 'true' : 'false',
          style: 'border: none; background: none; color: #714B67; cursor: pointer; padding: 0 4px; font-size: 15px; line-height: 1;',
          onClick: (e: MouseEvent) => {
            e.stopPropagation();
            open.value = !open.value;
          }
        }, '+')
      ];
      if (open.value) {
        children.push(h('div', {
          class: 'o_additional_identifiers_menu',
          style: 'position: absolute; top: 24px; left: 0; z-index: 60; min-width: 190px; background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px; box-shadow: 0 8px 20px rgba(15,23,42,0.14);',
          onClick: (e: MouseEvent) => e.stopPropagation()
        }, available.map((entry) => h('button', {
          key: entry.key,
          type: 'button',
          class: 'o_additional_identifiers_menu_item dropdown-item',
          'data-identifier': entry.key,
          title: entry.help || undefined,
          style: 'display: block; width: 100%; text-align: left; border: none; background: none; padding: 6px 10px; border-radius: 6px; cursor: pointer; font-size: 13px; color: #1e293b;',
          onClick: () => {
            const current = parseJsonObject(props.record?.get(props.name));
            props.record?.set(props.name, { ...current, [entry.key]: '' });
            open.value = false;
          }
        }, entry.label))));
      }
      return h('div', {
        class: 'o_field_additional_identifiers_button ms-2 d-inline-block',
        style: 'display: inline-block; position: relative; vertical-align: middle;'
      }, children);
    };
  }
});

/**
 * Odoo `additional_identifiers_list` widget: renders every identifier with a
 * label and an editable input bound to the JSON field dictionary.
 */
export const FieldAdditionalIdentifiersList = defineComponent({
  name: 'FieldAdditionalIdentifiersList',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const identifiers = parseJsonObject(props.record?.get(props.name));
      const metadata = parseJsonObject(props.record?.get(METADATA_FIELD));
      const merged: Record<string, any> = { ...identifiers };
      for (const [key, meta] of Object.entries(metadata)) {
        if (meta && (meta as any).display_optional === 'show' && !(key in merged)) {
          merged[key] = '';
        }
      }
      const entries = Object.entries(merged).sort((a, b) => {
        const seqA = Number(metadata[a[0]] && metadata[a[0]].sequence) || 100;
        const seqB = Number(metadata[b[0]] && metadata[b[0]].sequence) || 100;
        return seqA - seqB;
      });
      if (entries.length === 0) return null;
      return h('div', { class: 'o_additional_identifiers_list o_field_widget' }, entries.map(([key, value]) => {
        const meta: any = metadata[key] || {};
        const label = meta.label || key;
        const commit = (rawValue: string) => {
          const next = parseJsonObject(props.record?.get(props.name));
          const trimmed = rawValue.trim();
          if (trimmed === '') {
            delete next[key];
          } else {
            next[key] = trimmed;
          }
          props.record?.set(props.name, next);
        };
        const valueText = value === false || value === null || value === undefined ? '' : String(value);
        return h('div', {
          key,
          class: 'o_additional_identifier_row',
          'data-identifier': key,
          style: 'display: flex; align-items: center; gap: 10px; padding: 3px 0;'
        }, [
          h('label', {
            class: 'o_form_label o_additional_identifier_label',
            for: `o_additional_identifier_${key}`,
            title: meta.help || undefined,
            style: 'min-width: 120px; font-size: 12px; font-weight: 600; color: #475569; margin: 0;'
          }, label),
          isReadonly(props)
            ? h('span', { class: 'o_additional_identifier_value', style: 'font-size: 13px; color: #1e293b;' }, valueText)
            : h('input', {
                id: `o_additional_identifier_${key}`,
                type: 'text',
                class: 'o_input o_additional_identifier_input',
                value: valueText,
                placeholder: meta.placeholder || '',
                style: 'width: 50%; padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px;',
                onChange: (e: any) => commit(String(e.target.value ?? ''))
              })
        ]);
      }));
    };
  }
});
