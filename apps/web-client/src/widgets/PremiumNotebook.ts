import { defineComponent, h, ref } from 'vue';
import { ElTabPane, ElTabs } from 'element-plus';
import { Modifier } from '@odoo/sdk';
import { OdooPage } from '@odoo/vue-runtime';

/**
 * Element Plus-backed Odoo notebook.
 *
 * ElTabs owns the composite tab UI while Odoo keeps the contract: page nodes,
 * modifier-driven visibility, label resolution, active-page lazy rendering and
 * the `o_notebook` class hooks remain unchanged.
 */
export const PremiumNotebook = defineComponent({
  name: 'PremiumNotebook',
  props: {
    node: { type: Object, required: true },
    renderNode: { type: Function, required: true },
    record: { type: Object, required: true }
  },
  setup(props) {
    const activeName = ref('0');

    return () => {
      const visiblePages = (props.node?.children || []).filter((page: any) => {
        if (page?.tag !== 'page') return false;
        const compiled = Modifier.compile({
          attrs: page.attrs?.attrs,
          readonly: page.attrs?.readonly,
          invisible: page.attrs?.invisible,
          required: page.attrs?.required,
          states: page.attrs?.states
        });
        return !Modifier.evaluate(compiled, props.record as any, {}).invisible;
      });

      if (visiblePages.length === 0) return null;

      let activeIndex = Number(activeName.value);
      if (!Number.isInteger(activeIndex) || activeIndex < 0 || activeIndex >= visiblePages.length) {
        activeIndex = 0;
        activeName.value = '0';
      }

      return h('div', {
        class: 'o_notebook o_ecosystem_notebook',
        style: 'margin-top: 24px; display: flex; flex-direction: column; width: 100%;'
      }, [
        h(ElTabs, {
          modelValue: activeName.value,
          class: 'o_notebook_headers',
          'onUpdate:modelValue': (name: any) => { activeName.value = String(name); }
        }, () => visiblePages.map((page: any, index: number) =>
          h(ElTabPane, {
            key: String(index),
            name: String(index),
            label: page.attrs?.string || `Tab ${index + 1}`,
            class: 'o_notebook_page'
          }, {
            default: () => index === activeIndex
              ? h('div', { class: 'o_notebook_content' }, [
                  h(OdooPage, { node: page, renderNode: props.renderNode })
                ])
              : null
          })
        ))
      ]);
    };
  }
});
