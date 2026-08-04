import { defineComponent, h } from 'vue';

export const OdooChatterFollowers = defineComponent({
  name: 'OdooChatterFollowers',
  props: {
    isFollowed: { type: Boolean, default: false },
    loading: { type: Boolean, default: false }
  },
  emits: ['toggle'],
  setup(props, { emit }) {
    return () => h('div', {
      class: 'p-3 bg-slate-50/50 border-b border-slate-100 flex items-center justify-between',
      style: 'display: flex; justify-content: space-between; align-items: center; padding: 10px 16px; border-bottom: 1px solid #f1f5f9; background: rgba(248, 250, 252, 0.5);'
    }, [
      h('span', { style: 'font-size: 12px; font-weight: 500; color: #64748b;' }, '关注此文档'),
      h('button', {
        class: 'o_hover_lift',
        style: props.isFollowed
          ? 'background: #f0fdf4; border: 1px solid #bbf7d0; color: #16a34a; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 4px;'
          : 'background: white; border: 1px solid #e2e8f0; color: #714B67; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 4px;',
        onClick: () => emit('toggle')
      }, [
        h('i', { class: props.isFollowed ? 'fa fa-check' : 'fa fa-plus' }),
        h('span', null, props.isFollowed ? '正在关注 (Following)' : '关注 (Follow)')
      ])
    ]);
  }
});
