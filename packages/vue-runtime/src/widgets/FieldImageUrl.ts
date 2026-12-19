import { defineComponent, h, ref } from 'vue';

export const FieldImageUrl = defineComponent({
  name: 'FieldImageUrl',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    alt: { type: String, default: 'Image' },
    class: { type: String, default: '' }
  },
  setup(props) {
    const failed = ref(false);
    const fallbackSrc = '/web/static/img/placeholder.png';

    return () => {
      const raw = props.record?.get ? props.record.get(props.name) : props.record?.[props.name];
      const src = raw ? String(raw) : '';
      const size = Array.isArray(props.options?.size) ? props.options.size : null;
      const width = size && Number(size[0]) > 0 ? `${Number(size[0])}px` : null;
      const height = size && Number(size[1]) > 0 ? `${Number(size[1])}px` : null;
      const styleParts: string[] = [];
      if (width) styleParts.push(`width: ${width}`);
      if (height) styleParts.push(`height: ${height}`);
      if (width || height) styleParts.push('object-fit: contain');
      if (!src) {
        return h('span', { class: ['o_field_image_url o_field_image_url_empty', props.class].filter(Boolean).join(' '), style: styleParts.join('; ') });
      }
      return h('img', {
        class: ['o_field_image_url img img-fluid', props.class].filter(Boolean).join(' '),
        src: failed.value ? fallbackSrc : src,
        alt: props.alt || 'Image',
        loading: 'lazy',
        style: styleParts.join('; ') || undefined,
        onError: () => {
          failed.value = true;
        }
      });
    };
  }
});
