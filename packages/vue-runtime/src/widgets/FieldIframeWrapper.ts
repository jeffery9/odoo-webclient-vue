import { defineComponent, h } from 'vue';

/**
 * Odoo `iframe_wrapper` field widget: renders a text/html field inside an
 * iframe so preview markup (including its own styles) does not leak into the
 * host document.
 */
export const FieldIframeWrapper = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    return () => {
      const raw = props.record?.get(props.name);
      const html = raw === false || raw === null || raw === undefined ? '' : String(raw);
      return h('div', {
        class: 'o_preview_iframe_wrapper',
        style: 'width: 100%; height: 100%; min-height: 520px; display: flex;'
      }, [
        h('iframe', {
          class: 'o_preview_iframe',
          srcdoc: html,
          title: 'Preview',
          style: 'width: 100%; min-height: 520px; height: 100%; border: 0; background: white;'
        })
      ]);
    };
  }
});
