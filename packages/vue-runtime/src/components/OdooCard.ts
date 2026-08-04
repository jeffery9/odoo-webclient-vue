import { defineComponent, h, inject } from 'vue';
import { componentRegistry } from '../registry.js';
import { ACTION_MANAGER_KEY } from '../di.js';

export const OdooCard = defineComponent({
  name: 'OdooCard',
  props: {
    arch: { type: Object, required: true },
    record: { type: Object, required: true },
    draggable: { type: Boolean, default: false }
  },
  emits: ['click', 'dragstart'],
  setup(props, { emit }) {
    const actionManager = inject(ACTION_MANAGER_KEY, null) as any;

    return () => {
      const cardFields = (props.arch?.children || []).filter((c: any) => c.tag === 'field');
      const fieldsVNodes = cardFields.map((f: any) => {
        const fieldName = f.attrs.name;
        const stringLabel = f.attrs.string || fieldName;
        const widgetName = f.attrs.widget || 'char';
        const widgetComp = componentRegistry.has(widgetName) ? componentRegistry.get(widgetName) : componentRegistry.get('char');
        return h('div', { class: 'o_card_field flex items-center justify-between text-[11px] text-slate-500 mt-1.5' }, [
          h('span', { class: 'font-medium text-slate-400' }, stringLabel + ':'),
          h(widgetComp, { record: props.record, name: fieldName, readonly: true })
        ]);
      });

      const titleField = cardFields[0]?.attrs?.name || 'name';
      const titleVal = props.record.get ? props.record.get(titleField) : props.record[titleField];

      const otherFields = fieldsVNodes.slice(1);

      // Extract floating avatar if user name or record avatar is available
      const userName = props.record.get ? (props.record.get('user_id')?.[1] || props.record.get('partner_id')?.[1]) : '';
      const avatarBubble = userName ? h('div', {
        class: 'o_kanban_avatar w-6 h-6 rounded-full bg-purple-100 border border-purple-200 text-purple-700 flex items-center justify-center text-[10px] font-bold shadow-sm',
        style: 'align-self: flex-end; margin-top: 8px;'
      }, userName.substring(0, 2).toUpperCase()) : null;

      return h('div', {
        class: 'o_subview_card bg-white border border-slate-150 p-4 rounded-xl shadow-sm hover:shadow-md cursor-pointer transition-all duration-200 flex flex-col gap-1 select-none o_hover_lift',
        style: 'min-width: 200px; flex: 1 1 200px;',
        draggable: props.draggable,
        onDragstart: (e: DragEvent) => emit('dragstart', e),
        onClick: () => {
          emit('click', props.record);
          if (actionManager) {
            actionManager.doAction({
              name: 'Edit Relation Card',
              res_model: 'sub.model',
              type: 'ir.actions.act_window',
              views: [[false, 'form']],
              target: 'new',
              res_id: props.record.id
            });
          }
        }
      }, [
        h('strong', { class: 'o_kanban_record_title text-sm text-slate-700 font-semibold truncate hover:text-[#714B67] transition-colors' }, String(titleVal || 'No Title')),
        otherFields.length > 0 ? h('div', { class: 'o_kanban_fields_container border-t border-slate-100/50 pt-2 mt-1' }, otherFields) : null,
        avatarBubble
      ]);
    };
  }
});
