import { defineComponent, h } from 'vue';

export const OdooPage = defineComponent({
  name: 'OdooPage',
  props: {
    node: { type: Object, required: true },
    renderNode: { type: Function, required: true }
  },
  setup(props) {
    return () => {
      const children = (props.node.children || [])
        .map((c: any) => props.renderNode(c))
        .flat()
        .filter(Boolean);

      return h('div', {
        class: 'o_page',
        style: 'display: flex; flex-direction: column; gap: 16px; width: 100%; box-sizing: border-box;'
      }, children);
    };
  }
});
