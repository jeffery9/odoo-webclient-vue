import { computed, h } from 'vue';
import { ElPagination } from 'element-plus';
import { activeMenu, activeMenuName } from './state.js';
import { activeAction } from '../workspace/state.js';
import { OdooCogMenu } from '@odoo/vue-runtime';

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
    const currentPage = computed(() =>
      Math.floor(props.currentOffset / Math.max(1, props.currentLimit)) + 1
    );

    // Deep-linked actions have no menu entry selected, so fall back to the
    // action name for the root crumb instead of rendering an empty title.
    const rootCrumb = computed(() => activeMenu.value?.name || activeAction.value?.name || '');
    const leafCrumb = computed(() => {
      if (props.activeViewType === 'form' && props.selectedRecord) {
        return props.selectedRecord.get('name') || props.selectedRecord.get('display_name') || '';
      }
      return activeMenuName.value || '';
    });

    return () => h('div', { class: 'o_control_panel' }, [
      h('div', { class: 'o_cp_left' }, [
        h('div', { class: 'o_breadcrumb' }, [
          rootCrumb.value
            ? h('span', { class: 'o_breadcrumb_link', onClick: props.onBackToList }, rootCrumb.value)
            : null,
          rootCrumb.value && leafCrumb.value
            ? h('span', { class: 'o_breadcrumb_separator' }, '/')
            : null,
          leafCrumb.value ? h('span', null, leafCrumb.value) : null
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
                
                // Beautifully encapsulated COG context action gear component!
                props.readonlyMode && props.selectedRecord && props.selectedRecord.id !== null
                  ? h(OdooCogMenu, {
                      record: props.selectedRecord,
                      onDuplicate: props.onDuplicateRecord,
                      onArchive: props.onArchiveRecord,
                      onDelete: props.onDeleteRecord
                    })
                  : null
              ])
        ])
      ]),

      h('div', { class: 'o_cp_right' }, [
        h('div', { style: 'display: flex; gap: 16px; align-items: center;' }, [
          props.activeViewType !== 'form' ? h('div', { class: 'o_pager o_ecosystem_pager' }, [
            h(ElPagination, {
              background: true,
              small: true,
              layout: 'prev, next',
              currentPage: currentPage.value,
              pageSize: props.currentLimit,
              total: props.totalRecordsCount,
              'onUpdate:currentPage': () => { /* keep the controlled page in sync with Odoo offset */ },
              onPrevClick: props.onPagePrev,
              onNextClick: props.onPageNext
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
