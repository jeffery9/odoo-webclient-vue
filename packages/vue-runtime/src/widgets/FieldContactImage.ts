import { defineComponent, h } from 'vue';
import { binaryValueToDataUrl } from './binary.js';

function toDataUrl(value: any): string {
  return binaryValueToDataUrl(value);
}

export const FieldContactImage = defineComponent({
  name: 'FieldContactImage',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const raw = props.record?.get ? props.record.get(props.name) : props.record?.[props.name];
      const size = Array.isArray(props.options?.size) ? props.options.size : [130, 130];
      const width = Number(size[0]) || 130;
      const height = Number(size[1]) || 130;
      const src = toDataUrl(raw);
      const imgClass = props.options?.img_class || 'border rounded h-100 object-fit-contain';
      const containerStyle = `width: ${width}px; height: ${height}px; display: flex; align-items: center; justify-content: center; overflow: hidden;`;

      const image = src
        ? h('img', {
            class: `o_field_contact_image_img ${imgClass}`,
            src,
            alt: 'Avatar',
            style: `max-width: ${width}px; max-height: ${height}px; object-fit: contain;`
          })
        : h('div', {
            class: 'o_field_contact_image_placeholder d-flex align-items-center justify-content-center border rounded text-muted',
            style: `width: ${width}px; height: ${height}px; background: #f1f5f9; color: #94a3b8; font-size: 12px;`
          }, [
            h('i', { class: 'fa fa-user-circle-o', style: 'font-size: 42px;' })
          ]);

      if (props.readonly) {
        return h('div', { class: 'o_field_contact_image o_readonly', style: containerStyle }, [image]);
      }

      return h('div', { class: 'o_field_contact_image_container', style: 'display: flex; flex-direction: column; gap: 6px; align-items: center;' }, [
        h('div', { class: 'o_field_contact_image', style: containerStyle }, [image]),
        h('input', {
          type: 'file',
          accept: 'image/*',
          class: 'o_field_contact_image_input',
          style: 'font-size: 10px; max-width: 130px;',
          onChange: (e: any) => {
            const file = e.target?.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (event: any) => {
              const result = String(event?.target?.result || '');
              const commaIndex = result.indexOf(',');
              props.record?.set(props.name, commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
            };
            reader.readAsDataURL(file);
          }
        })
      ]);
    };
  }
});
