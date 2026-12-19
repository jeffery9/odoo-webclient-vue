import { defineComponent, h, ref } from 'vue';
import { FieldMany2one } from './FieldMany2one.js';
import { FieldTag } from './FieldTag.js';
import { relationValueId, relationValueName } from './relationValue.js';

function buildAvatarUrl(relation: string, id: number, imageField = 'avatar_128'): string {
  return `/web/image/${encodeURIComponent(relation)}/${id}/${encodeURIComponent(imageField)}`;
}

/**
 * Odoo `many2one_avatar_user` / `many2one_avatar_employee` / `many2one_avatar`
 * / `res_partner_many2one` widgets: a many2one with a round avatar image.
 */
export const FieldMany2OneAvatar = defineComponent({
  name: 'FieldMany2OneAvatar',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    relation: { type: String, default: '' },
    placeholder: { type: String, default: '' },
    required: { type: Boolean, default: false }
  },
  setup(props) {
    const failedKey = ref<string>('');

    const avatarNode = (relation: string, id: number | null, displayName: string) => {
      if (!relation || id === null) return null;
      const imageField = (props.options && (props.options as any).image_field) || 'avatar_128';
      const key = `${relation}/${id}`;
      if (failedKey.value === key) {
        const initial = (displayName || '?').trim().charAt(0).toUpperCase() || '?';
        return h('span', {
          class: 'o_avatar_placeholder o_m2o_avatar',
          style: 'display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: #ede9f0; color: #714B67; font-size: 11px; font-weight: 700; flex-shrink: 0;'
        }, initial);
      }
      return h('img', {
        class: 'o_avatar o_m2o_avatar',
        src: buildAvatarUrl(relation, id, imageField),
        alt: displayName || '',
        loading: 'lazy',
        style: 'width: 24px; height: 24px; border-radius: 50%; object-fit: cover; flex-shrink: 0; background: #f1f5f9;',
        onError: () => { failedKey.value = key; }
      });
    };

    return () => {
      const id = relationValueId(props.record?.get(props.name));
      const displayName = relationValueName(props.record?.get(props.name));
      return h('div', {
        class: 'o_field_many2one_avatar o_field_widget',
        style: 'display: flex; align-items: center; gap: 6px; width: 100%;'
      }, [
        avatarNode(props.relation, id, displayName),
        h(FieldMany2one, {
          record: props.record,
          name: props.name,
          readonly: props.readonly,
          options: props.options,
          relation: props.relation,
          placeholder: props.placeholder,
          required: props.required
        })
      ]);
    };
  }
});

/**
 * Odoo `many2many_avatar_user` widget: renders many2many values as avatar
 * bullets/links in read-only mode and as tag selection when editable.
 */
export const FieldMany2ManyAvatar = defineComponent({
  name: 'FieldMany2ManyAvatar',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    relation: { type: String, default: '' },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const failedIds = ref<Record<string, boolean>>({});

    const readChildren = () => {
      const raw = props.record?.get(props.name);
      if (!Array.isArray(raw)) return [];
      return raw.map((item: any) => {
        const id = typeof item === 'number' ? item : (Array.isArray(item) ? item[0] : (item?.id ?? item?.get?.('id') ?? null));
        let name = '';
        if (Array.isArray(item)) name = item[1] || '';
        else if (item && typeof item.get === 'function') name = String(item.get('display_name') ?? item.get('name') ?? '');
        else if (item && typeof item === 'object') name = String(item.display_name ?? item.name ?? '');
        return { id: typeof id === 'number' ? id : null, name };
      }).filter((entry: any) => entry.id !== null || entry.name !== '');
    };

    return () => {
      if (!props.readonly) {
        return h(FieldTag, {
          record: props.record,
          name: props.name,
          readonly: false,
          relation: props.relation
        });
      }
      const entries = readChildren();
      return h('div', {
        class: 'o_field_many2many_tags_avatar o_field_widget o_readonly',
        style: 'display: inline-flex; flex-wrap: wrap; gap: 4px; align-items: center;'
      }, entries.map((entry: any, index: number) => {
        const key = `${props.relation}/${entry.id}`;
        const canImage = Boolean(props.relation) && entry.id !== null && !failedIds.value[key];
        return h('span', {
          key: `${entry.id}_${index}`,
          class: 'o_tag o_m2m_avatar_tag',
          title: entry.name || undefined,
          style: 'display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px 1px 2px; border-radius: 9999px; background: #f3eff2; color: #4c1d95; font-size: 12px; border: 1px solid #e2d6e6;'
        }, [
          canImage
            ? h('img', {
                class: 'o_avatar o_m2m_avatar',
                src: buildAvatarUrl(props.relation, entry.id),
                alt: entry.name || '',
                loading: 'lazy',
                style: 'width: 20px; height: 20px; border-radius: 50%; object-fit: cover;',
                onError: () => { failedIds.value = { ...failedIds.value, [key]: true }; }
              })
            : h('span', {
                class: 'o_avatar_placeholder',
                style: 'display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; background: #e2e8f0; color: #64748b; font-size: 10px; font-weight: 700;'
              }, (entry.name || '?').charAt(0).toUpperCase()),
          h('span', { class: 'o_m2m_avatar_name' }, entry.name || String(entry.id))
        ]);
      }));
    };
  }
});
