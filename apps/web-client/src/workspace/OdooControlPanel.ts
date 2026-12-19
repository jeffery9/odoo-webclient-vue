import { h, defineComponent, ref, watch } from 'vue';
import { activeClient } from '../auth/state.js';
import { activeContext } from './state.js';
import { SearchView, extractSearchDefaults } from '@odoo/vue-runtime';

export const OdooControlPanel = defineComponent({
  name: 'OdooControlPanel',
  props: {
    arch: { type: Object, required: true },
    fields: { type: Object, default: () => ({}) },
    onSearchChange: { type: Function, required: true }
  },
  setup(props) {
    const fieldValues = ref<Record<string, any>>({});
    const activeFilters = ref<string[]>([]);
    const activeGroupBys = ref<string[]>([]);
    let defaultsApplied = false;

    const hasSearchView = () => (
      props.arch
      && props.arch.tag === 'search'
      && Array.isArray(props.arch.children)
      && props.arch.children.length > 0
    );

    const applyDefaults = () => {
      if (!hasSearchView()) return;
      const defaults = extractSearchDefaults(
        props.arch,
        activeContext.value || {},
        props.fields as Record<string, any>
      );
      fieldValues.value = defaults.fieldValues;
      activeFilters.value = defaults.activeFilters;
      activeGroupBys.value = defaults.activeGroupBys;
      defaultsApplied = true;
    };

    applyDefaults();
    watch(() => props.arch, () => {
      if (!defaultsApplied) applyDefaults();
    });

    const handleSearchChange = (state: { domain: any[]; groupBy: string[] }) => {
      props.onSearchChange(state);
    };

    return () => {
      return h('div', {
        class: 'o_odoo_control_panel'
      }, [
        h(SearchView, {
          arch: props.arch,
          fieldValues: fieldValues.value,
          'onUpdate:fieldValues': (val: any) => { fieldValues.value = val; },
          activeFilters: activeFilters.value,
          'onUpdate:activeFilters': (val: any) => { activeFilters.value = val; },
          activeGroupBys: activeGroupBys.value,
          'onUpdate:activeGroupBys': (val: any) => { activeGroupBys.value = val; },
          activeClient: activeClient.value,
          activeContext: activeContext.value,
          fields: props.fields,
          onSearchChange: handleSearchChange
        })
      ]);
    };
  }
});
