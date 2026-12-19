import { defineComponent, h } from 'vue';
import { binaryValueToDataUrl } from './binary.js';

export const FieldImage = defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const val = props.record?.get(props.name);
      const size = Array.isArray(props.options?.size) ? props.options.size : null;
      const width = size && Number(size[0]) > 0 ? Number(size[0]) : 64;
      const height = size && Number(size[1]) > 0 ? Number(size[1]) : 64;
      const converted = binaryValueToDataUrl(val);
      const srcVal = converted ||
        'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="100%" height="100%" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="10" fill="%2394a3b8">Image</text></svg>';
      const imgStyle = `max-width: ${width}px; max-height: ${height}px; border-radius: 4px; object-fit: contain; border: 1px solid #e2e8f0;`;
      const imgClass = props.options?.img_class || 'o_field_image';

      if (props.readonly) {
        return h('img', { class: `o_field_image o_readonly ${imgClass}`, src: srcVal, style: imgStyle });
      }

      return h('div', { class: 'o_field_image_container', style: 'display: flex; flex-direction: column; gap: 4px;' }, [
        h('img', { src: srcVal, style: imgStyle }),
        h('input', {
          type: 'file',
          accept: 'image/*',
          style: 'font-size: 10px; width: 120px;',
          onChange: (e: any) => {
            const file = e.target.files?.[0];
            if (file) {
              const reader = new FileReader();
              reader.onload = (event: any) => {
                const result = String(event?.target?.result || '');
                const idx = result.indexOf(',');
                props.record?.set(props.name, idx >= 0 ? result.slice(idx + 1) : result);
              };
              reader.readAsDataURL(file);
            }
          }
        })
      ]);
    };
  }
});
