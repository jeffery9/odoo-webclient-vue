import { defineComponent, h, ref } from 'vue';

export const OdooChatterActivities = defineComponent({
  name: 'OdooChatterActivities',
  props: {
    activities: { type: Array, required: true }
  },
  emits: ['add', 'complete'],
  setup(props, { emit }) {
    const showActivityForm = ref(false);
    const newActivityType = ref('todo');
    const newActivitySummary = ref('');

    const submitActivity = () => {
      if (!newActivitySummary.value.trim()) return;
      emit('add', {
        type: newActivityType.value,
        summary: newActivitySummary.value.trim()
      });
      newActivitySummary.value = '';
      showActivityForm.value = false;
    };

    return () => h('div', {
      class: 'p-3 border-b border-slate-100',
      style: 'padding: 12px 16px; border-bottom: 1px solid #f1f5f9; background: white;'
    }, [
      h('div', { style: 'display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;' }, [
        h('span', { style: 'font-size: 12px; font-weight: 600; color: #475569; display: flex; align-items: center; gap: 4px;' }, [
          h('i', { class: 'fa fa-calendar-check-o', style: 'color: #01A299;' }),
          h('span', null, '安排的活动 (Activities)')
        ]),
        h('button', {
          style: 'background: none; border: none; color: #01A299; font-size: 11px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 4px;',
          onClick: () => { showActivityForm.value = !showActivityForm.value; }
        }, [
          h('i', { class: 'fa fa-plus-circle' }),
          h('span', null, '安排活动')
        ])
      ]),

      // Schedule Activity Mini Form
      showActivityForm.value ? h('div', { style: 'background: #f8fafc; padding: 10px; border-radius: 6px; border: 1px solid #e2e8f0; margin-bottom: 8px; display: flex; flex-direction: column; gap: 8px;' }, [
        h('div', { style: 'display: flex; gap: 6px;' }, [
          h('select', {
            style: 'padding: 4px 6px; font-size: 11px; border: 1px solid #cbd5e1; border-radius: 4px; outline: none;',
            value: newActivityType.value,
            onChange: (e: any) => { newActivityType.value = e.target.value; }
          }, [
            h('option', { value: 'todo' }, '待办事项 (To-Do)'),
            h('option', { value: 'call' }, '电话 (Call)'),
            h('option', { value: 'email' }, '邮件 (Email)')
          ]),
          h('input', {
            style: 'flex-grow: 1; padding: 4px 8px; font-size: 11px; border: 1px solid #cbd5e1; border-radius: 4px; outline: none;',
            placeholder: '简短摘要...',
            value: newActivitySummary.value,
            onInput: (e: any) => { newActivitySummary.value = e.target.value; }
          })
        ]),
        h('div', { style: 'display: flex; justify-content: flex-end; gap: 6px;' }, [
          h('button', {
            style: 'background: #cbd5e1; color: #475569; border: none; padding: 3px 8px; border-radius: 3px; font-size: 10px; font-weight: 600; cursor: pointer;',
            onClick: () => { showActivityForm.value = false; }
          }, '取消'),
          h('button', {
            style: 'background: #01A299; color: white; border: none; padding: 3px 8px; border-radius: 3px; font-size: 10px; font-weight: 600; cursor: pointer;',
            onClick: submitActivity
          }, '确认')
        ])
      ]) : null,

      // Activities list
      props.activities.length === 0
        ? h('div', { style: 'text-align: center; color: #94a3b8; font-size: 11px; padding: 6px 0;' }, '暂无安排的活动')
        : h('div', { style: 'display: flex; flex-direction: column; gap: 6px;' }, 
            (props.activities as any[]).map(act => {
              const icon = act.type === 'email' ? 'fa-envelope-o' : (act.type === 'call' ? 'fa-phone' : 'fa-check-square-o');
              return h('div', { key: act.id, style: 'background: #f0fdfa; border: 1px solid #ccfbf1; padding: 8px 10px; border-radius: 4px; display: flex; align-items: center; justify-content: space-between;' }, [
                h('div', { style: 'display: flex; align-items: center; gap: 8px;' }, [
                  h('i', { class: `fa ${icon}`, style: 'color: #01A299; font-size: 12px;' }),
                  h('div', { style: 'display: flex; flex-direction: column;' }, [
                    h('span', { style: 'font-size: 11px; font-weight: 600; color: #115e59;' }, act.summary),
                    h('span', { style: 'font-size: 9px; color: #14b8a6;' }, `期限: ${act.date}`)
                  ])
                ]),
                h('button', {
                  style: 'border: none; background: transparent; cursor: pointer; color: #01A299; font-size: 10px; font-weight: bold;',
                  onClick: () => emit('complete', act.id)
                }, '✓ 标记完成')
              ]);
            })
          )
    ]);
  }
});
