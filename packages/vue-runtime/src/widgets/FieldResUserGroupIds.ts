import { defineComponent, h, ref, onMounted, getCurrentInstance } from 'vue';
import { extractRelationIds } from './relationValue.js';
import { getRecordRpcClient } from '../composables/relationRpc.js';

interface HierarchyGroup {
  id: number;
  name: string;
  comment?: any;
  privilege_id?: number | false;
}

interface HierarchyPrivilege {
  id: number;
  name: string;
  category_id?: number | false;
  description?: string | false;
  placeholder?: string;
  group_ids: number[];
}

interface HierarchyCategory {
  id: number | string;
  name: string;
  privilege_ids: number[];
}

/**
 * Odoo `res_user_group_ids` widget used on res.users / res.groups forms to
 * display the privilege-based access rights hierarchy.
 */
export const FieldResUserGroupIds = defineComponent({
  name: 'FieldResUserGroupIds',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const fallbackHierarchy = ref<any>(null);
    const fetching = ref(false);

    const readHierarchy = (): any => {
      const fromRecord = props.record?.get ? props.record.get('view_group_hierarchy') : undefined;
      if (fromRecord && typeof fromRecord === 'object') return fromRecord;
      return fallbackHierarchy.value;
    };

    const loadHierarchy = async () => {
      if (readHierarchy() || fetching.value) return;
      const id = props.record?.id ?? (props.record?.get ? props.record.get('id') : null);
      const model = props.record?.modelName || (props.record as any)?.model;
      if (!id || !model) return;
      const client = getRecordRpcClient(props.record);
      if (!client || typeof client.call !== 'function') return;
      fetching.value = true;
      try {
        const rows = await client.call(model, 'web_read', [[id]], {
          specification: { view_group_hierarchy: {} }
        });
        if (Array.isArray(rows) && rows[0] && rows[0].view_group_hierarchy) {
          fallbackHierarchy.value = rows[0].view_group_hierarchy;
        }
      } catch (_error) {
        // keep empty hierarchy when the field is unavailable
      } finally {
        fetching.value = false;
      }
    };

    if (getCurrentInstance()) {
      onMounted(() => { void loadHierarchy(); });
    }

    const buildSelection = (privilege: HierarchyPrivilege, groups: Record<string, HierarchyGroup>) => {
      const options: Array<[number | false, string]> = [[false, privilege.placeholder || '']];
      for (const gid of privilege.group_ids || []) {
        const group = groups[String(gid)];
        if (group) options.push([gid, group.name]);
      }
      return options;
    };

    const commitIds = (ids: number[]) => {
      props.record?.set(props.name, [[6, 0, ids]]);
    };

    return () => {
      const hierarchy = readHierarchy();
      if (!hierarchy || typeof hierarchy !== 'object') {
        return h('div', { class: 'o_field_res_user_group_ids o_field_widget' });
      }
      const groups: Record<string, HierarchyGroup> = hierarchy.groups || {};
      const privileges: Record<string, HierarchyPrivilege> = hierarchy.privileges || {};
      const rawCategories: HierarchyCategory[] = Array.isArray(hierarchy.categories) ? [...hierarchy.categories] : [];

      const categoryByPrivilege = new Map<number | string, HierarchyCategory>();
      for (const category of rawCategories) {
        for (const pid of category.privilege_ids || []) {
          categoryByPrivilege.set(pid, category);
        }
      }
      const uncategorized = Object.values(privileges).filter((p) => !categoryByPrivilege.has(p.id));
      if (uncategorized.length > 0) {
        rawCategories.push({
          id: 'other',
          name: 'Other',
          privilege_ids: uncategorized.map((p) => p.id)
        });
      }

      const selectedIds = extractRelationIds(props.record?.get(props.name));
      const selectedSet = new Set<number>(selectedIds);
      const extraGroups = Object.values(groups)
        .filter((group) => !group.privilege_id)
        .sort((a, b) => String(a.name).localeCompare(String(b.name)));

      const updateSelection = (privilege: HierarchyPrivilege, rawValue: string) => {
        const nextIds = extractRelationIds(props.record?.get(props.name));
        const withoutPrivilege = nextIds.filter((gid) => !(privilege.group_ids || []).includes(gid));
        if (rawValue !== '' && rawValue !== 'false') {
          const gid = Number(rawValue);
          if (!Number.isNaN(gid)) withoutPrivilege.push(gid);
        }
        commitIds(withoutPrivilege);
      };

      const toggleExtraGroup = (groupId: number, checked: boolean) => {
        const next = new Set<number>(extractRelationIds(props.record?.get(props.name)));
        if (checked) next.add(groupId);
        else next.delete(groupId);
        commitIds(Array.from(next));
      };

      const blocks: any[] = [];
      for (const category of rawCategories) {
        const rows: any[] = [];
        for (const pid of category.privilege_ids || []) {
          const privilege = privileges[String(pid)];
          if (!privilege) continue;
          const options = buildSelection(privilege, groups);
          const currentGid = [...(privilege.group_ids || [])].reverse().find((gid) => selectedSet.has(gid));
          const currentValue = currentGid !== undefined ? String(currentGid) : '';
          const label = privilege.name || String(privilege.id);
          rows.push(h('div', {
            key: `privilege_${privilege.id}`,
            class: 'o_field_privilege',
            'data-privilege': String(privilege.id),
            title: privilege.description || undefined,
            style: 'display: flex; align-items: center; gap: 12px; padding: 4px 0;'
          }, [
            h('label', {
              class: 'o_form_label',
              style: 'min-width: 160px; font-weight: 600; font-size: 13px; color: #334155; margin: 0;'
            }, label),
            props.readonly
              ? h('span', {
                  class: 'o_field_privilege_value o_readonly',
                  style: 'font-size: 13px; color: #1e293b;'
                }, (options.find((option) => String(option[0]) === currentValue) || [null, ''])[1] || '')
              : h('select', {
                  class: 'o_input o_res_user_group_select',
                  value: currentValue,
                  'data-privilege': String(privilege.id),
                  style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; min-width: 220px; background: white;',
                  onChange: (e: any) => updateSelection(privilege, String(e.target.value ?? ''))
                }, options.map((option, index) => h('option', {
                  key: `${String(option[0])}_${index}`,
                  value: option[0] === false ? '' : String(option[0]),
                  selected: (option[0] === false ? '' : String(option[0])) === currentValue
                }, option[1] || '')))
          ]));
        }
        if (rows.length > 0) {
          blocks.push(h('div', {
            key: `category_${String(category.id)}`,
            class: 'o_group_category',
            'data-category': String(category.id),
            style: 'margin-bottom: 12px;'
          }, [
            h('div', {
              class: 'o_group_category_name',
              style: 'font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #714B67; margin-bottom: 4px;'
            }, category.name || String(category.id)),
            ...rows
          ]));
        }
      }

      if (extraGroups.length > 0) {
        blocks.push(h('div', {
          key: 'extra_rights',
          class: 'o_extra_rights_group',
          style: 'margin-bottom: 12px;'
        }, [
          h('div', {
            class: 'o_group_category_name',
            style: 'font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #714B67; margin-bottom: 4px;'
          }, 'Extra Rights'),
          ...extraGroups.map((group) => h('label', {
            key: `extra_${group.id}`,
            class: 'o_extra_right o_form_label',
            title: group.comment || undefined,
            style: 'display: flex; align-items: center; gap: 8px; padding: 3px 0; font-weight: 500; font-size: 13px; color: #334155; margin: 0;'
          }, [
            h('input', {
              type: 'checkbox',
              class: 'o_extra_right_input',
              'data-group-id': String(group.id),
              checked: selectedSet.has(group.id),
              disabled: props.readonly,
              onChange: (e: any) => {
                if (props.readonly) return;
                toggleExtraGroup(group.id, Boolean(e.target.checked));
              }
            }),
            group.name
          ]))
        ]));
      }

      return h('div', {
        class: 'o_field_res_user_group_ids o_field_widget',
        style: 'width: 100%; display: block;'
      }, blocks);
    };
  }
});
