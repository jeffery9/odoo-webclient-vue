import { defineComponent, h, ref } from 'vue';

export const OdooChatterComposer = defineComponent({
  name: 'OdooChatterComposer',
  emits: ['submit'],
  setup(props, { emit }) {
    const activeChatterTab = ref<'message' | 'note'>('message');
    const chatterText = ref('');

    const submit = () => {
      if (!chatterText.value.trim()) return;
      emit('submit', {
        text: chatterText.value.trim(),
        isNote: activeChatterTab.value === 'note'
      });
      chatterText.value = '';
    };

    return () => h('div', null, [
      // MESSAGES TABS (Log Note vs. Send Message Input Selection)
      h('div', { class: 'flex border-b border-slate-100 bg-slate-50/50 p-2', style: 'display: flex; gap: 8px; padding: 8px; border-bottom: 1px solid #f1f5f9; background: #f8fafc/50;' }, [
        h('button', {
          style: `border: none; padding: 6px 12px; border-radius: 4px; font-size: 11px; cursor: pointer; font-weight: 600; ${activeChatterTab.value === 'message' ? 'background: #714B67; color: white;' : 'background: transparent; color: #64748b;'}`,
          onClick: () => { activeChatterTab.value = 'message'; }
        }, '写信 / 发送消息'),
        h('button', {
          style: `border: none; padding: 6px 12px; border-radius: 4px; font-size: 11px; cursor: pointer; font-weight: 600; ${activeChatterTab.value === 'note' ? 'background: #714B67; color: white;' : 'background: transparent; color: #64748b;'}`,
          onClick: () => { activeChatterTab.value = 'note'; }
        }, '记录备注')
      ]),

      // MESSAGING INPUT FORM
      h('div', { class: 'p-3 border-b border-slate-100 bg-white flex flex-col gap-2', style: 'display: flex; flex-direction: column; gap: 8px; padding: 12px; border-bottom: 1px solid #f1f5f9;' }, [
        h('textarea', {
          class: 'w-full p-2 border border-slate-150 rounded text-xs outline-none',
          style: 'width: 100%; box-sizing: border-box; resize: none; height: 60px; outline: none; border: 1px solid #e2e8f0; border-radius: 4px; font-family: inherit; padding: 8px; font-size: 12px;',
          placeholder: activeChatterTab.value === 'message' ? '写信 / 发送消息...' : '记录内部备注...',
          value: chatterText.value,
          onInput: (e: any) => { chatterText.value = e.target.value; }
        }),
        h('button', {
          class: 'btn btn-primary btn-sm align-self-end o_hover_lift',
          style: 'background: #714B67; color: white; border: none; padding: 6px 14px; border-radius: 4px; font-size: 11px; font-weight: 600; cursor: pointer; align-self: flex-end;',
          onClick: submit
        }, '提交')
      ])
    ]);
  }
});
