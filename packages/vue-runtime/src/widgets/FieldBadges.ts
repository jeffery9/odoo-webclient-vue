import { defineComponent, h, ref, getCurrentInstance, watch } from 'vue';
import { getRecordRpcClient, relationNameSearch } from '../composables/relationRpc.js';

const SELECTED_STYLE = 'background-color: #714B67; border-color: #714B67; color: white;';
const UNSELECTED_STYLE = 'background-color: #f1f5f9; border-color: #e2e8f0; color: #334155;';

const badgeBaseStyle = 'display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 14px; border: 1px solid #e2e8f0; font-size: 12px; font-weight: 500; line-height: 1.4; cursor: pointer; user-select: none;';

/**
 * Odoo `badges_selection` field widget: renders every selection value as a
 * selectable badge/chip. The selected badge is highlighted in the primary
 * color; clicking an already selected badge clears it when the field is not
 * required.
 */
export const FieldBadgesSelection = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    selection: { type: Array, default: () => [] },
    options: { type: Object, default: () => ({}) },
    placeholder: { type: String, default: '' }
  },
  setup(props) {
    const optionsList = () => {
      const list = Array.isArray(props.selection) ? props.selection : [];
      const iconMapping = (props.options && props.options.icon_mapping) || {};
      const defaultIcon = (props.options && props.options.default_icon) || '';
      return list
        .filter((item: any) => Array.isArray(item) && item[1] !== '')
        .map((item: any) => [item[0], item[1], iconMapping[item[0]] || defaultIcon]);
    };

    const computeCurrent = () => {
      const raw = props.record?.get(props.name);
      return raw === false || raw === null || raw === undefined ? '' : String(raw);
    };

    const current = ref(computeCurrent());
    if (getCurrentInstance()) {
      watch(() => props.record, () => { current.value = computeCurrent(); }, { immediate: true });
    }

    const selectValue = (value: any) => {
      if (props.readonly) return;
      const strVal = value === false || value === null || value === undefined ? '' : String(value);
      if (!props.required && current.value === strVal) {
        props.record?.set(props.name, false);
        current.value = '';
      } else {
        props.record?.set(props.name, value);
        current.value = strVal;
      }
    };

    return () => {
      const list = optionsList();
      const selected = Array.isArray(props.selection)
        ? (props.selection as any[]).find((item: any) => item && item[0] === computeCurrent())
        : null;
      const selectedLabel = selected ? selected[1] : computeCurrent();

      if (props.readonly) {
        return h('div', { class: 'o_field_badges o_field_widget o_readonly', style: 'display: flex; flex-wrap: wrap; gap: 4px;' }, [
          h('span', {
            class: 'o_selection_badge o_selection_badge_readonly',
            'data-value': computeCurrent(),
            style: badgeBaseStyle + (SELECTED_STYLE + 'cursor: default;')
          }, selectedLabel || props.placeholder || '')
        ]);
      }

      return h('div', { class: 'o_field_badges o_field_widget o_field_badges_selection', style: 'display: flex; flex-wrap: wrap; gap: 4px;' }, [
        ...list.map((option: any[]) => {
          const [value, label, icon] = option;
          const isSelected = computeCurrent() === String(value);
          return h('span', {
            key: String(value),
            class: ['o_selection_badge', isSelected ? 'o_selection_badge_selected' : ''],
            'data-value': String(value),
            role: 'button',
            tabindex: 0,
            style: badgeBaseStyle + (isSelected ? SELECTED_STYLE : UNSELECTED_STYLE),
            onClick: (e: MouseEvent) => {
              e.stopPropagation();
              selectValue(value);
            }
          }, [
            icon ? h('span', { class: 'oi', 'data-icon': icon }) : null,
            h('span', null, label)
          ].filter(Boolean));
        })
      ]);
    };
  }
});

/**
 * Odoo `badges_many2one` field widget: renders relation records as selectable
 * badges. Options are loaded with `name_search` on the relation, mirroring
 * Odoo's field widget.
 */
export const FieldBadgesMany2one = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    relation: { type: String, default: '' },
    selection: { type: Array, default: () => [] },
    options: { type: Object, default: () => ({}) },
    placeholder: { type: String, default: '' }
  },
  setup(props) {
    const choices = ref<Array<[number, string]>>([]);

    const rawValue = () => {
      const val = props.record?.get(props.name);
      if (Array.isArray(val)) return val[0] ?? false;
      if (typeof val === 'number') return val;
      if (val && typeof val === 'object' && 'id' in (val as any)) return (val as any).id;
      return false;
    };

    const rawLabel = () => {
      const val = props.record?.get(props.name);
      if (Array.isArray(val)) return val[1] || '';
      if (val && typeof val === 'object' && 'display_name' in (val as any)) return (val as any).display_name || '';
      return '';
    };

    const relationModel = () => props.relation || (props.record?.fields?.[props.name]?.relation) || '';

    const loadChoices = async () => {
      const relation = relationModel();
      if (!relation) return;
      const relatedIconField = (props.options && props.options.related_icon_field) || '';
      try {
        if (relatedIconField) {
          const client = getRecordRpcClient(props.record);
          if (client && typeof client.search_read === 'function') {
            const rows = await client.search_read(relation, [], ['display_name', relatedIconField], 0, 0, {});
            choices.value = (Array.isArray(rows) ? rows : []).map((r: any) => [r.id, r.display_name ?? r.name ?? String(r.id)]);
            return;
          }
        }
        choices.value = await relationNameSearch(props.record, relation, '', [], {}, 1000);
      } catch (_error) {
        choices.value = [];
      }
    };

    loadChoices();
    if (getCurrentInstance()) {
      watch(() => props.relation, () => { loadChoices(); });
    }

    const currentId = () => rawValue();

    const selectOption = (id: number, label: string) => {
      if (props.readonly) return;
      if (!props.required && currentId() === id) {
        props.record?.set(props.name, false);
      } else {
        props.record?.set(props.name, [id, label]);
      }
    };

    return () => {
      const valueId = currentId();
      const currentLabel = rawLabel() || (() => {
        const found = choices.value.find((c) => c[0] === valueId);
        return found ? found[1] : '';
      })();

      if (props.readonly) {
        return h('div', { class: 'o_field_badges o_field_widget o_readonly', style: 'display: flex; flex-wrap: wrap; gap: 4px;' }, [
          currentLabel ? h('span', {
            class: 'o_selection_badge o_selection_badge_readonly',
            'data-value': String(valueId ?? ''),
            style: badgeBaseStyle + SELECTED_STYLE + 'cursor: default;'
          }, currentLabel) : h('span', { style: 'color: #94a3b8;' }, '—')
        ]);
      }

      const options = [...choices.value];
      if (valueId && !options.some((c) => c[0] === valueId) && currentLabel) {
        options.unshift([valueId, currentLabel]);
      }

      return h('div', { class: 'o_field_badges o_field_widget o_field_badges_many2one', style: 'display: flex; flex-wrap: wrap; gap: 4px;' }, [
        ...options.map(([id, label]) => {
          const isSelected = valueId !== false && valueId === id;
          return h('span', {
            key: String(id),
            class: ['o_selection_badge', isSelected ? 'o_selection_badge_selected' : ''],
            'data-value': String(id),
            role: 'button',
            tabindex: 0,
            style: badgeBaseStyle + (isSelected ? SELECTED_STYLE : UNSELECTED_STYLE),
            onClick: (e: MouseEvent) => {
              e.stopPropagation();
              selectOption(id, label);
            }
          }, label);
        })
      ]);
    };
  }
});
