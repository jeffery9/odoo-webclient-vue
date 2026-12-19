import { computed, defineComponent, h, nextTick, onMounted, ref } from 'vue';
import { isShellSurfaceImplemented, shellRegistry, type ShellSurfaceEntry } from '@odoo/vue-runtime';
import { buildNativeFallbackUrl, handoffToNativeOdoo } from './nativeFallback.js';

/**
 * Shown while a route/surface Vue has not implemented is handed over to
 * Odoo's native Web Client. If the handoff is blocked (for example because the
 * browser just bounced back) it offers a manual link instead of looping.
 */
export const NativeFallbackNotice = defineComponent({
  name: 'NativeFallbackNotice',
  props: {
    surface: { type: String, required: true },
    reason: { type: String, default: 'unimplemented' },
    action: { type: Object as () => any, default: null },
    viewType: { type: String, default: '' },
  },
  setup(props) {
    const blocked = ref(false);
    const fallbackUrl = computed(() =>
      buildNativeFallbackUrl({
        surface: props.surface,
        action: props.action,
        viewType: props.viewType || undefined,
        reason: props.reason,
      })
    );

    onMounted(() => {
      nextTick(() => {
        const result = handoffToNativeOdoo({
          surface: props.surface,
          action: props.action,
          viewType: props.viewType || undefined,
          reason: props.reason,
        });
        blocked.value = !result.navigated;
      });
    });

    return () =>
      h(
        'div',
        {
          class: 'o_vue_native_fallback',
          'data-vue-surface': props.surface,
          'data-vue-fallback-reason': props.reason,
          role: 'status',
          style:
            'padding: 24px; margin: 24px auto; max-width: 560px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; color: #334155; font-family: system-ui, sans-serif; box-shadow: 0 1px 3px rgba(15,23,42,0.06);',
        },
        [
          h(
            'div',
            { style: 'font-weight: 600; font-size: 15px; color: #1e293b; margin-bottom: 8px;' },
            'Handing over to the Odoo native Web Client'
          ),
          h(
            'p',
            { style: 'margin: 0 0 8px 0; font-size: 13px; line-height: 1.5;' },
            `The Vue shell does not implement "${props.surface}" yet, so Odoo's own Web Client handles this view.`
          ),
          blocked.value
            ? h(
                'a',
                {
                  class: 'o_vue_native_fallback_link',
                  href: fallbackUrl.value,
                  onClick: (event: MouseEvent) => {
                    // The native Odoo router intercepts internal /odoo links;
                    // stop it so this blocked-handoff link performs a full load.
                    event.preventDefault();
                    event.stopPropagation();
                    if (typeof window !== 'undefined' && window.location) {
                      window.location.assign(fallbackUrl.value);
                    }
                  },
                  style: 'font-size: 13px; color: #714B67; font-weight: 500;',
                },
                'Open in the native Odoo shell'
              )
            : null,
        ]
      );
  },
});

/**
 * Progressive shell outlet. Renders the Vue component registered for the
 * surface, or hands the area over to Odoo's native Web Client when Vue has no
 * implementation for it.
 */
export const ShellSurface = defineComponent({
  name: 'ShellSurface',
  inheritAttrs: false,
  props: {
    surface: { type: String, required: true },
    componentProps: { type: Object as () => Record<string, any>, default: () => ({}) },
    action: { type: Object as () => any, default: null },
    viewType: { type: String, default: '' },
  },
  setup(props, { attrs }) {
    return () => {
      if (!isShellSurfaceImplemented(props.surface)) {
        return h(NativeFallbackNotice, {
          surface: props.surface,
          action: props.action,
          viewType: props.viewType,
          reason: 'unimplemented-shell-surface',
        });
      }
      const entry: ShellSurfaceEntry = shellRegistry.get(props.surface);
      const component = entry?.component;
      if (!component) {
        return h(NativeFallbackNotice, {
          surface: props.surface,
          action: props.action,
          viewType: props.viewType,
          reason: 'missing-shell-component',
        });
      }
      return h(component, { ...props.componentProps, ...attrs });
    };
  },
});
