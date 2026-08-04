import { h, ref } from 'vue';
import { activeMenu, activeMenuName } from './state.js';

export const ControlPanel = {
  name: 'ControlPanel',
  props: {
    activeViewType: { type: String, required: true },
    selectedRecord: { type: Object, default: null },
    readonlyMode: { type: Boolean, required: true },
    searchQuery: { type: String, required: true },
    currentOffset: { type: Number, required: true },
    currentLimit: { type: Number, required: true },
    totalRecordsCount: { type: Number, required: true },
    onPageNext: { type: Function, required: true },
    onPagePrev: { type: Function, required: true },
    onSearchInput: { type: Function, required: true },
    onCreate: { type: Function, required: true },
    onToggleEdit: { type: Function, required: true },
    onSaveChanges: { type: Function, required: true },
    onDiscardChanges: { type: Function, required: true },
    onBackToList: { type: Function, required: true },
    onSetViewType: { type: Function, required: true },
    onDuplicateRecord: { type: Function, default: null },
    onArchiveRecord: { type: Function, default: null },
    onDeleteRecord: { type: Function, default: null }
  },
  setup(props: any) {
    const isCogOpen = ref(false);

    const handleExport = () => {
      isCogOpen.value = false;
      const rec = props.selectedRecord;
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

    return () => h('div', { class: 'o_control_panel' }, [
      h('div', { class: 'o_cp_left' }, [
        h('div', { class: 'o_breadcrumb' }, [
          h('span', { class: 'o_breadcrumb_link', onClick: props.onBackToList }, activeMenu.value?.name),
          h('span', { class: 'o_breadcrumb_separator' }, '/'),
          h('span', null, props.activeViewType === 'form' && props.selectedRecord ? (props.selectedRecord.get('name') || props.selectedRecord.get('display_name')) : activeMenuName.value)
        ]),
        h('div', { class: 'o_cp_buttons' }, [
          props.activeViewType !== 'form'
            ? h('button', { class: 'o_btn_primary', onClick: props.onCreate }, 'New')
            : h('div', { style: 'display: flex; gap: 8px; align-items: center;' }, [
                props.readonlyMode
                  ? h('button', { class: 'o_btn_primary', onClick: props.onToggleEdit }, 'Edit')
                  : h('button', { class: 'o_btn_primary', onClick: props.onSaveChanges }, 'Save'),
                !props.readonlyMode
                  ? h('button', { class: 'o_btn_secondary', onClick: props.onDiscardChanges }, 'Discard')
                  : h('button', { class: 'o_btn_secondary', onClick: props.onBackToList }, 'Back to List'),
                
                // Beautiful standard COG context action gear dropdown next to buttons!
                props.readonlyMode && props.selectedRecord && props.selectedRecord.id !== null
                  ? h('div', { class: 'o_cp_cog_dropdown', style: 'position: relative;' }, [
                      h('button', {
                        class: 'o_btn_secondary',
                        style: 'padding: 6px 10px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 500; height: 32px;',
                        onClick: () => { isCogOpen.value = !isCogOpen.value; }
                      }, '⚙ ▽'),
                      isCogOpen.value ? h('div', {
                        class: 'o_cog_dropdown_menu shadow-lg border border-slate-200 bg-white rounded-md py-1',
                        style: 'position: absolute; top: 100%; left: 0; margin-top: 4px; min-width: 140px; z-index: 100; text-align: left; display: flex; flex-direction: column;'
                      }, [
                        h('button', {
                          class: 'o_cog_menu_item',
                          style: 'width: 100%; border: none; background: none; text-align: left; padding: 8px 16px; font-size: 13px; cursor: pointer; color: #334155; transition: background 0.15s;',
                          onClick: () => { isCogOpen.value = false; props.onDuplicateRecord && props.onDuplicateRecord(); }
                        }, '复制 (Duplicate)'),
                        h('button', {
                          class: 'o_cog_menu_item',
                          style: 'width: 100%; border: none; background: none; text-align: left; padding: 8px 16px; font-size: 13px; cursor: pointer; color: #334155; transition: background 0.15s;',
                          onClick: () => { isCogOpen.value = false; props.onArchiveRecord && props.onArchiveRecord(); }
                        }, props.selectedRecord?.get('active') !== false ? '归档 (Archive)' : '取消归档 (Unarchive)'),
                        h('button', {
                          class: 'o_cog_menu_item',
                          style: 'width: 100%; border: none; background: none; text-align: left; padding: 8px 16px; font-size: 13px; cursor: pointer; color: #ef4444; transition: background 0.15s;',
                          onClick: () => { isCogOpen.value = false; props.onDeleteRecord && props.onDeleteRecord(); }
                        }, '删除 (Delete)'),
                        h('button', {
                          class: 'o_cog_menu_item',
                          style: 'width: 100%; border: none; background: none; text-align: left; padding: 8px 16px; font-size: 13px; cursor: pointer; color: #334155; transition: background 0.15s; border-top: 1px solid #e2e8f0; margin-top: 4px; padding-top: 10px;',
                          onClick: handleExport
                        }, '导出 JSON (Export)')
                      ]) : null
                    ])
                  : null
              ])
        ])
      ]),

      h('div', { class: 'o_cp_right' }, [
        h('div', { style: 'display: flex; gap: 16px; align-items: center;' }, [
          props.activeViewType !== 'form' ? h('div', { class: 'o_pager' }, [
            h('span', { class: 'o_pager_value' }, `${props.currentOffset + 1}-${Math.min(props.currentOffset + props.currentLimit, props.totalRecordsCount)}`),
            h('span', null, '/'),
            h('span', null, props.totalRecordsCount),
            h('button', { class: 'o_pager_btn', disabled: props.currentOffset === 0, onClick: props.onPagePrev }, '‹'),
            h('button', { class: 'o_pager_btn', disabled: props.currentOffset + props.currentLimit >= props.totalRecordsCount, onClick: props.onPageNext }, '›')
          ]) : null,

          props.activeViewType !== 'form' ? h('div', { class: 'o_cp_searchview' }, [
            h('span', null, '🔍'),
            h('input', {
              class: 'o_cp_searchview_input',
              placeholder: `Search ${activeMenu.value?.name || 'Records'}...`,
              value: props.searchQuery,
              onInput: (e: any) => props.onSearchInput(e.target.value)
            })
          ]) : null,

          h('div', { class: 'o_cp_switch_buttons' }, [
            h('button', { class: ['o_switch_btn', props.activeViewType === 'list' ? 'active' : ''], onClick: () => props.onSetViewType('list') }, 'List ☰'),
            h('button', { class: ['o_switch_btn', props.activeViewType === 'kanban' ? 'active' : ''], onClick: () => props.onSetViewType('kanban') }, 'Kanban ⚃'),
            h('button', { class: ['o_switch_btn', props.activeViewType === 'form' ? 'active' : ''], disabled: !props.selectedRecord, onClick: () => props.onSetViewType('form') }, 'Form ▭')
          ])
        ])
      ])
    ]);
  }
};
