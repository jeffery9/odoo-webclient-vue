import { defineComponent, h, ref } from 'vue';

const writeClipboard = async (text: string): Promise<boolean> => {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_error) {
    // Fall through to the legacy copy path.
  }
  try {
    if (typeof document !== 'undefined' && document.body) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
      document.body.removeChild(textarea);
      return Boolean(ok);
    }
  } catch (_error) {
    // Ignore clipboard failures.
  }
  return false;
};

const createCopyClipboard = (showFieldValue: boolean) => defineComponent({
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    string: { type: String, default: '' }
  },
  setup(props) {
    const copied = ref(false);
    const handleCopy = async (e: MouseEvent) => {
      e.stopPropagation();
      const raw = props.record?.get(props.name);
      const text = raw === false || raw === null || raw === undefined ? '' : String(raw);
      if (!text) return;
      const ok = await writeClipboard(text);
      if (ok) {
        copied.value = true;
        setTimeout(() => { copied.value = false; }, 1200);
      }
    };
    return () => {
      const raw = props.record?.get(props.name);
      const value = raw === false || raw === null || raw === undefined ? '' : String(raw);
      const button = h('button', {
        type: 'button',
        class: 'o_clipboard_button',
        title: 'Copy',
        'data-copied': copied.value ? '1' : '0',
        style: 'border: 1px solid #cbd5e1; background: white; color: #475569; border-radius: 6px; padding: 4px 8px; cursor: pointer; font-size: 12px; line-height: 1;',
        onClick: handleCopy
      }, copied.value ? '✓' : '📋');
      if (!showFieldValue) {
        return value ? button : null;
      }
      return h('div', {
        class: 'o_field_copy_clipboard',
        style: 'display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0;'
      }, [
        h('span', {
          class: 'o_field_copy_clipboard_value',
          style: 'flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;'
        }, value),
        value ? button : null
      ]);
    };
  }
});

/** Odoo `CopyClipboardButton`: only the copy button for the field value. */
export const FieldCopyClipboardButton = createCopyClipboard(false);

/** Odoo `CopyClipboardField`: renders the field value next to the copy button. */
export const FieldCopyClipboardField = createCopyClipboard(true);
