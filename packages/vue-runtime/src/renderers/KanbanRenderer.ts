import { defineComponent, h, inject, computed } from 'vue';
import { ACTION_MANAGER_KEY } from '../di.js';
import { OdooCard } from '../components/OdooCard.js';
import { collaborationRegistry } from '../registry.js';
import { collectTemplates } from '../qweb/engine.js';

export const KanbanRenderer = defineComponent({
  name: 'KanbanRenderer',
  props: {
    arch: { type: Object, required: true },
    records: { type: Array, required: true },
    model: { type: String, required: false },
    fields: { type: Object, default: () => ({}) },
    groups: { type: Array, default: null }
  },
  emits: ['selectRecord'],
  setup(props, { emit }) {
    const groupByField = computed(() => props.arch?.attrs?.default_group_by || '');
    const templates = computed(() => collectTemplates(props.arch));
    const cardTemplate = computed(() => templates.value?.card || null);

    // Dynamically derive relational/selection groups from active record set
    const columns = computed(() => {
      const fName = groupByField.value;
      if (!fName) return [];

      const groupsMap = new Map<string | number, { id: any; name: string; records: any[] }>();

      (props.records || []).forEach((rec: any) => {
        const val = rec.get ? rec.get(fName) : rec[fName];
        let id: string | number = '__undefined__';
        let name = '未分组';

        if (Array.isArray(val)) {
          id = val[0];
          name = val[1];
        } else if (typeof val === 'object' && val !== null) {
          id = val.id;
          name = val.name;
        } else if (val !== undefined && val !== null && val !== '') {
          id = val;
          name = String(val);
        }

        if (!groupsMap.has(id)) {
          groupsMap.set(id, { id, name, records: [] });
        }
        groupsMap.get(id)!.records.push(rec);
      });

      return Array.from(groupsMap.values());
    });

    const handleSelectCard = (record: any) => {
      emit('selectRecord', record);
    };

    // Native HTML5 Drag and Drop Handlers for pipeline card moving
    const onDragStart = (e: DragEvent, recordId: number | string) => {
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(recordId));
      }
    };

    const onDrop = (e: DragEvent, targetGroupId: any, targetGroupName: string) => {
      e.preventDefault();
      const recordId = e.dataTransfer?.getData('text/plain');
      const fieldName = groupByField.value;
      if (recordId && fieldName) {
        const record = (props.records as any[]).find((r: any) => String(r.id) === recordId);
        if (record) {
          const val = record.get ? record.get(fieldName) : record[fieldName];
          const actualGroupVal = targetGroupId === '__undefined__' ? null : targetGroupId;
          
          if (Array.isArray(val)) {
            record.set(fieldName, actualGroupVal ? [actualGroupVal, targetGroupName] : null);
          } else {
            record.set(fieldName, actualGroupVal);
          }
        }
      }
    };

    // Beautiful Glassmorphic Odoo-style card builder reusing OdooCard!
    const renderCard = (rec: any) => {
      const card = h(OdooCard, {
        key: rec.id,
        arch: props.arch,
        record: rec,
        fields: props.fields,
        templates: templates.value,
        cardTemplate: cardTemplate.value,
        draggable: true,
        onDragstart: (e: DragEvent) => onDragStart(e, rec.id),
        onClick: () => handleSelectCard(rec)
      });

      const values = rec._values || rec.data || rec;
      const hasActivityField = values ? ('activity_ids' in values || 'activity_state' in values) : false;
      const extraNodes = collaborationRegistry.evaluateCardDecorators(rec, hasActivityField);

      if (extraNodes.length > 0) {
        return h('div', { class: 'relative o_kanban_decorated_card_container' }, [
          card,
          ...extraNodes
        ]);
      }

      return card;
    };

    return () => {
      // 0. Server-side grouped columns (selected via Group By in the search bar)
      const serverGroups = Array.isArray(props.groups) ? props.groups as any[] : null;
      if (serverGroups && serverGroups.length > 0) {
        return h('div', {
          class: 'o_kanban_board o_kanban_grouped flex gap-4 overflow-x-auto p-6 bg-slate-50/50 min-h-[500px]',
          style: 'box-sizing: border-box; align-items: flex-start;'
        }, serverGroups.map((group) => {
          return h('div', {
            key: group.key,
            class: 'o_kanban_group flex-shrink-0 w-[280px] bg-slate-100/70 border border-slate-200/50 rounded-2xl p-4 flex flex-col gap-3 min-h-[400px]'
          }, [
            h('div', { class: 'o_kanban_group_header flex items-center justify-between border-b border-slate-200/40 pb-2 mb-1' }, [
              h('span', { class: 'o_group_label text-sm font-bold text-slate-700' }, group.label),
              h('span', { class: 'o_group_count text-xs font-semibold px-2.5 py-0.5 bg-slate-200 text-slate-500 rounded-full' }, String(group.count))
            ]),
            h('div', { class: 'o_kanban_cards_container flex flex-col gap-2.5 overflow-y-auto max-h-[70vh]' }, (group.records || []).map(renderCard))
          ]);
        }));
      }

      // 1. Render Column Lanes Board (Kanban Pipeline Mode)
      if (groupByField.value && columns.value.length > 0) {
        return h('div', {
          class: 'o_kanban_board flex gap-4 overflow-x-auto p-6 bg-slate-50/50 min-h-[500px]',
          style: 'box-sizing: border-box; align-items: flex-start;'
        }, columns.value.map((col) => {
          return h('div', {
            key: col.id,
            class: 'o_kanban_group flex-shrink-0 w-[280px] bg-slate-100/70 border border-slate-200/50 rounded-2xl p-4 flex flex-col gap-3 min-h-[400px]',
            onDragover: (e: DragEvent) => e.preventDefault(),
            onDrop: (e: DragEvent) => onDrop(e, col.id, col.name)
          }, [
            // Column Header
            h('div', { class: 'o_kanban_group_header flex items-center justify-between border-b border-slate-200/40 pb-2 mb-1' }, [
              h('span', { class: 'text-sm font-bold text-slate-700' }, col.name),
              h('span', { class: 'text-xs font-semibold px-2.5 py-0.5 bg-slate-200 text-slate-500 rounded-full' }, String(col.records.length))
            ]),
            // Cards Container
            h('div', { class: 'o_kanban_cards_container flex flex-col gap-2.5 overflow-y-auto max-h-[70vh]' }, col.records.map(renderCard))
          ]);
        }));
      }

      // 2. Render Grid fallback List of Cards (Standard Card Board Grid)
      return h('div', {
        class: 'o_kanban_view grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 p-6 bg-slate-50/50'
      }, (props.records || []).map(renderCard));
    };
  }
});
