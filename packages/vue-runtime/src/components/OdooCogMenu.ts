import { defineComponent, h, ref } from 'vue';

export const OdooCogMenu = defineComponent({
  name: 'OdooCogMenu',
  props: {
    record: { type: Object, required: true },
    onDuplicate: { type: Function, default: null },
    onArchive: { type: Function, default: null },
    onDelete: { type: Function, default: null },
    onExport: { type: Function, default: null }
  },
  setup(props) {
    const isCogOpen = ref(false);

    const handleExportDefault = () => {
      isCogOpen.value = false;
      if (props.onExport) {
        props.onExport();
        return;
      }
      const rec = props.record;
      if (!rec) return;
      const raw = typeof rec.toRawJSON === 'function' ? rec.toRawJSON() : rec;
      const jsonStr = JSON.stringify(raw, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${rec.model || 'record'}_${rec.id || 'new'}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    return () => {
      if (!props.record || props.record.id === null) return null;

      return h('div', { class: 'o_cp_cog_dropdown', style: 'position: relative;' }, [
        h('button', {
          class: 'o_btn_secondary',
          style: 'padding: 6px 10px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 500; height: 32px; border: 1px solid #cbd5e1; background: white; border-radius: 4px; cursor: pointer; color: #475569; transition: all 0.15s;',
          onClick: () => { isCogOpen.value = !isCogOpen.value; }
        }, '⚙ ▽'),
        isCogOpen.value ? h('div', {
          class: 'o_cog_dropdown_menu shadow-lg border border-slate-200 bg-white rounded-md py-1',
          style: 'position: absolute; top: 100%; left: 0; margin-top: 4px; min-width: 140px; z-index: 100; text-align: left; display: flex; flex-direction: column;'
        }, [
          props.onDuplicate ? h('button', {
            class: 'o_cog_menu_item',
            style: 'width: 100%; border: none; background: none; text-align: left; padding: 8px 16px; font-size: 13px; cursor: pointer; color: #334155; transition: background 0.15s;',
            onClick: () => { isCogOpen.value = false; props.onDuplicate(); }
          }, '复制 (Duplicate)') : null,
          props.onArchive ? h('button', {
            class: 'o_cog_menu_item',
            style: 'width: 100%; border: none; background: none; text-align: left; padding: 8px 16px; font-size: 13px; cursor: pointer; color: #334155; transition: background 0.15s;',
            onClick: () => { isCogOpen.value = false; props.onArchive(); }
          }, props.record?.get('active') !== false ? '归档 (Archive)' : '取消归档 (Unarchive)') : null,
          props.onDelete ? h('button', {
            class: 'o_cog_menu_item',
            style: 'width: 100%; border: none; background: none; text-align: left; padding: 8px 16px; font-size: 13px; cursor: pointer; color: #ef4444; transition: background 0.15s;',
            onClick: () => { isCogOpen.value = false; props.onDelete(); }
          }, '删除 (Delete)') : null,
          h('button', {
            class: 'o_cog_menu_item',
            style: 'width: 100%; border: none; background: none; text-align: left; padding: 8px 16px; font-size: 13px; cursor: pointer; color: #334155; transition: background 0.15s; border-top: 1px solid #e2e8f0; margin-top: 4px; padding-top: 10px;',
            onClick: handleExportDefault
          }, '导出 JSON (Export)')
        ]) : null
      ]);
    };
  }
});
