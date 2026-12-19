import { defineComponent, h, ref, computed } from 'vue';

export const OdooChatterMessageList = defineComponent({
  name: 'OdooChatterMessageList',
  props: {
    messages: { type: Array, required: true },
    searchQuery: { type: String, default: '' },
    activeGroup: { type: String, default: 'all' }
  },
  emits: ['search', 'group-change'],
  setup(props, { emit }) {
    const localQuery = ref(props.searchQuery);

    const updateSearch = (val: string) => {
      localQuery.value = val;
      emit('search', val);
    };

    const filteredMessages = computed(() => {
      let msgs = props.messages as any[];

      // 1. Segmentation filter
      if (props.activeGroup === 'discussions') {
        msgs = msgs.filter(m => !m.isTracking);
      } else if (props.activeGroup === 'tracking') {
        msgs = msgs.filter(m => m.isTracking);
      }

      // 2. Local search query filtering
      const query = localQuery.value.trim().toLowerCase();
      if (query) {
        msgs = msgs.filter(m => m.body.toLowerCase().includes(query) || m.author.toLowerCase().includes(query));
      }

      return msgs;
    });

    return () => h('div', { style: 'display: flex; flex-direction: column; flex-grow: 1; overflow: hidden;' }, [
      // -------------------------------------------------------------
      // SEARCH & SEGMENTATION AREA
      // -------------------------------------------------------------
      h('div', { style: 'background: #f8fafc; border-bottom: 1px solid #f1f5f9; padding: 12px 16px; display: flex; flex-direction: column; gap: 10px;' }, [
        // Search Input Bar
        h('div', { style: 'position: relative; display: flex; align-items: center;' }, [
          h('span', { style: 'position: absolute; left: 10px; color: #94a3b8; font-size: 12px;' }, '🔍'),
          h('input', {
            style: 'width: 100%; box-sizing: border-box; padding: 6px 10px 6px 30px; font-size: 11px; border: 1px solid #e2e8f0; border-radius: 9999px; outline: none; background: white;',
            placeholder: '搜索沟通记录或值变化...',
            value: localQuery.value,
            onInput: (e: any) => { updateSearch(e.target.value); }
          }),
          localQuery.value ? h('button', {
            style: 'position: absolute; right: 10px; background: none; border: none; cursor: pointer; color: #cbd5e1; font-size: 10px;',
            onClick: () => { updateSearch(''); }
          }, '✕') : null
        ]),

        // Pill filter selection
        h('div', { style: 'display: flex; gap: 6px;' }, [
          h('button', {
            class: 'o_hover_lift',
            style: `border: none; padding: 4px 10px; border-radius: 9999px; font-size: 10px; font-weight: 600; cursor: pointer; transition: all 0.2s; ${props.activeGroup === 'all' ? 'background: #714B67; color: white; box-shadow: 0 2px 6px rgba(113,75,103,0.25);' : 'background: white; border: 1px solid #e2e8f0; color: #64748b;'}`,
            onClick: () => emit('group-change', 'all')
          }, '全部'),
          h('button', {
            class: 'o_hover_lift',
            style: `border: none; padding: 4px 10px; border-radius: 9999px; font-size: 10px; font-weight: 600; cursor: pointer; transition: all 0.2s; ${props.activeGroup === 'discussions' ? 'background: #714B67; color: white; box-shadow: 0 2px 6px rgba(113,75,103,0.25);' : 'background: white; border: 1px solid #e2e8f0; color: #64748b;'}`,
            onClick: () => emit('group-change', 'discussions')
          }, '💬 讨论'),
          h('button', {
            class: 'o_hover_lift',
            style: `border: none; padding: 4px 10px; border-radius: 9999px; font-size: 10px; font-weight: 600; cursor: pointer; transition: all 0.2s; ${props.activeGroup === 'tracking' ? 'background: #714B67; color: white; box-shadow: 0 2px 6px rgba(113,75,103,0.25);' : 'background: white; border: 1px solid #e2e8f0; color: #64748b;'}`,
            onClick: () => emit('group-change', 'tracking')
          }, '📊 值变化 (Audit)')
        ])
      ]),

      // -------------------------------------------------------------
      // DISCUSSION THREAD LIST
      // -------------------------------------------------------------
      h('div', { class: 'flex-grow overflow-y-auto p-4 flex flex-col gap-3', style: 'flex-grow: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; padding: 16px; background: #fafafb;' }, 
        filteredMessages.value.length === 0
          ? [h('div', { style: 'text-align: center; color: #94a3b8; font-size: 12px; padding: 40px 0;' }, '暂无历史沟通记录')]
          : filteredMessages.value.map(msg => {
              const borderStyle = msg.isNote ? 'border-left: 3px solid #714B67;' : 'border-left: 3px solid transparent;';
              return h('div', { key: msg.id, class: 'bg-white p-3 rounded-lg border border-slate-100 shadow-sm flex gap-3', style: `background: white; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9; display: flex; gap: 12px; text-align: left; ${borderStyle}` }, [
                h('div', { class: 'w-8 h-8 rounded-full bg-[#714B67] text-white flex items-center justify-center font-bold text-xs', style: 'width: 32px; height: 32px; border-radius: 50%; background: #714B67; color: white; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 12px; flex-shrink: 0;' }, msg.avatar),
                h('div', { class: 'flex flex-col gap-1', style: 'display: flex; flex-direction: column; gap: 4px;' }, [
                  h('div', { class: 'flex items-center gap-2', style: 'display: flex; align-items: center; gap: 8px;' }, [
                    h('span', { class: 'font-semibold text-xs text-slate-800', style: 'font-weight: 600; font-size: 12px; color: #1e293b;' }, msg.author),
                    h('span', { class: 'text-[10px] text-slate-400', style: 'font-size: 10px; color: #94a3b8;' }, msg.time),
                    msg.isTracking ? h('span', { style: 'font-size: 9px; padding: 1px 6px; background: #f0fdfa; border: 1px solid #ccfbf1; color: #0d9488; border-radius: 3px;' }, '值变化') : (msg.isNote ? h('span', { style: 'font-size: 9px; padding: 1px 6px; background: #faf5ff; border: 1px solid #e9d5ff; color: #701a75; border-radius: 3px;' }, '备注') : null)
                  ]),
                  h('p', { class: 'text-xs text-slate-600 margin-0', style: 'font-size: 12px; color: #475569; margin: 0; line-height: 1.5;' }, msg.body)
                ])
              ]);
            })
      )
    ]);
  }
});
