import { defineComponent, h, ref } from 'vue';

export const OdooActivityBeacon = defineComponent({
  name: 'OdooActivityBeacon',
  props: {
    record: { type: Object, required: true },
    activity: { type: Object as any, default: null }
  },
  emits: ['action-completed'],
  setup(props, { emit }) {
    const showPopover = ref(false);

    const completeActivity = async () => {
      if (!props.record?.env?.rpc || !props.activity?.id) return;
      const rpc = props.record.env.rpc;
      try {
        await rpc.silent_call('mail.activity', 'action_feedback', [[props.activity.id]], {
          feedback: 'Completed via UI Beacon'
        });
        emit('action-completed', props.activity.id);
        showPopover.value = false;
        await props.record.read(); // Trigger headless refresh reload
      } catch (e) {
        console.warn('Failed to complete activity via Beacon:', e);
      }
    };

    return () => {
      const act = props.activity;
      const dotColor = !act ? '#cbd5e1' : (act.status === 'overdue' ? '#ef4444' : (act.status === 'today' ? '#E9A12E' : '#01A299'));
      
      return h('div', {
        style: 'position: relative; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;',
        onClick: (e: any) => { e.stopPropagation(); showPopover.value = !showPopover.value; }
      }, [
        // Clock dot
        h('span', {
          style: `width: 8px; height: 8px; border-radius: 50%; display: inline-block; background: ${dotColor}; box-shadow: 0 0 6px ${dotColor};`
        }),

        // Interactive Glassmorphic Popover
        showPopover.value && act ? h('div', {
          style: 'position: absolute; top: 12px; right: 0; width: 220px; background: rgba(255, 255, 255, 0.95); backdrop-filter: blur(12px); border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; z-index: 1000; box-shadow: 0 4px 12px rgba(0,0,0,0.1); text-align: left; display: flex; flex-direction: column; gap: 6px;',
          onClick: (e: any) => e.stopPropagation()
        }, [
          h('div', { style: 'font-weight: 600; font-size: 11px; color: #1e293b;' }, act.summary),
          h('div', { style: 'font-size: 9px; color: #94a3b8;' }, `期限: ${act.date_deadline}`),
          h('button', {
            style: 'background: #714B67; color: white; border: none; padding: 4px 8px; border-radius: 4px; font-size: 10px; font-weight: bold; cursor: pointer; align-self: flex-end;',
            onClick: completeActivity
          }, '✓ 标记完成')
        ]) : null
      ]);
    };
  }
});
