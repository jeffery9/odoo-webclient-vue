import { defineComponent, h } from 'vue';

/**
 * Odoo `contact_statistics` widget: renders the JSON list of statistics
 * entries (`{ label, icon, iconClass, value }`) shown on partner cards/lists.
 */
export const FieldContactStatistics = defineComponent({
  name: 'FieldContactStatistics',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const raw = props.record?.get(props.name);
      let items: any[] = [];
      if (Array.isArray(raw)) {
        items = raw;
      } else if (raw && typeof raw === 'object') {
        items = Object.values(raw);
      }
      return h('div', {
        class: 'o_field_contact_statistics o_field_widget',
        style: 'display: inline-flex; flex-wrap: wrap; gap: 12px; align-items: center;'
      }, items.map((item: any, index: number) => {
        const label = item && item.label !== undefined ? String(item.label) : '';
        const value = item && item.value !== undefined && item.value !== null ? String(item.value) : '';
        const icon = item && item.icon ? String(item.icon) : '';
        const iconClass = item && item.iconClass ? String(item.iconClass) : '';
        return h('span', {
          key: `${label}_${index}`,
          class: 'o_contact_statistic',
          'aria-label': label,
          title: label || undefined,
          'data-tooltip': label || undefined,
          style: 'display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: #334155;'
        }, [
          icon
            ? h('i', {
                class: `oi oi-fw ${iconClass}`.trim(),
                'data-icon': icon,
                role: 'img',
                'aria-hidden': 'true'
              })
            : null,
          h('span', { class: 'o_contact_statistic_value' }, value)
        ]);
      }));
    };
  }
});
