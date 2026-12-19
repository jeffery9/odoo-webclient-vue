import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { installAddonBridge } from '../src/addonBridge.js';
import { actionRegistry } from '@odoo/vue-runtime';

describe('Vue UX demo addon (Element Plus spotlight tour)', () => {
  test('bridge exposes the shared Vue helper surface to addon scripts', () => {
    const host: any = {};
    const bridge = installAddonBridge(host);

    expect(bridge.vue).toBeTruthy();
    expect(typeof bridge.vue.h).toBe('function');
    expect(typeof bridge.vue.defineComponent).toBe('function');
    expect(typeof bridge.vue.ref).toBe('function');
    expect(typeof bridge.vue.resolveComponent).toBe('function');
    expect(typeof bridge.vue.onMounted).toBe('function');
  });

  test('spotlight_tour.js queues then registers the client action after WEB_CLIENT_READY', () => {
    const source = readFileSync(
      new URL('../../../addons/webclient_vue_ux_demo/static/src/js/spotlight_tour.js', import.meta.url),
      'utf8'
    );

    const handlers: Record<string, Array<() => void>> = {};
    const stub = {
      onBusEvent: (name: string, handler: () => void) => {
        (handlers[name] = handlers[name] || []).push(handler);
      },
    };
    const host: any = { odooWebclientVue: stub };

    // The addon asset runs before the Vue bundle; it must only queue a handler.
    new Function('window', source)(host);
    expect(handlers.WEB_CLIENT_READY).toHaveLength(1);
    expect(actionRegistry.has('webclient_vue_ux_demo.spotlight_tour')).toBe(false);

    // The shell installs the real bridge, then emits WEB_CLIENT_READY.
    installAddonBridge(host);
    handlers.WEB_CLIENT_READY[0]();

    expect(actionRegistry.has('webclient_vue_ux_demo.spotlight_tour')).toBe(true);
    const component: any = actionRegistry.get('webclient_vue_ux_demo.spotlight_tour');
    expect(component.name).toBe('VueUxSpotlightTour');
    expect(typeof component.setup).toBe('function');

    actionRegistry.remove('webclient_vue_ux_demo.spotlight_tour');
  });
});
