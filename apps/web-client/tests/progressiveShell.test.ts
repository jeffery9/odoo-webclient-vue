import { describe, test, expect, beforeAll } from 'vitest';
import { createSSRApp, defineComponent, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import {
  SHELL_SURFACES,
  CORE_SHELL_SURFACES,
  shellRegistry,
  registerShellSurface,
  isShellSurfaceImplemented,
  missingCoreShellSurfaces,
  rendererRegistry,
  actionRegistry,
} from '@odoo/vue-runtime';
import { ShellSurface } from '../src/shell/ShellSurface.js';
import { resolveViewSurface, resolveClientActionSurface } from '../src/shell/viewSurfaces.js';
import { MainWorkspace } from '../src/workspace/MainWorkspace.js';
import { activeAction, activeViewType, viewArchs } from '../src/workspace/state.js';
import { executeActionDescriptor } from '../src/workspace/actions.js';
import {
  buildNativeFallbackUrl,
  handoffToNativeOdoo,
  isNativeShellRequested,
  NATIVE_SHELL_QUERY_PARAM,
  NATIVE_SHELL_QUERY_VALUE,
  NATIVE_SHELL_HEADER,
} from '../src/shell/nativeFallback.js';
import { installAddonBridge } from '../src/addonBridge.js';
import { registerVueShellSurfaces } from '../src/shell/surfaces.js';
import { ControlPanel } from '../src/layout/ControlPanel.js';
import { activeMenu, activeMenuName } from '../src/layout/state.js';

describe('Progressive shell takeover contract', () => {
  beforeAll(() => {
    registerVueShellSurfaces();
  });
  test('registry distinguishes Vue-implemented surfaces from Odoo fallbacks', () => {
    expect(SHELL_SURFACES.NAVBAR).toBe('chrome.navbar');
    expect(CORE_SHELL_SURFACES).toContain(SHELL_SURFACES.WORKSPACE);
    expect(NATIVE_SHELL_HEADER).toBe('X-WebClient-Shell');
    expect(NATIVE_SHELL_QUERY_PARAM).toBe('webclient');
    expect(NATIVE_SHELL_QUERY_VALUE).toBe('odoo');

    const component = defineComponent({ name: 'TestSurface', render: () => h('div') });
    expect(registerShellSurface('test.progressive_surface', component)).toBe(true);
    expect(isShellSurfaceImplemented('test.progressive_surface')).toBe(true);
    expect(shellRegistry.get('test.progressive_surface').component).toBe(component);
    expect(registerShellSurface('', component)).toBe(false);
    shellRegistry.remove('test.progressive_surface');
    expect(isShellSurfaceImplemented('test.progressive_surface')).toBe(false);
  });

  test('missing core surfaces force the whole page back to the native shell', () => {
    const saved = shellRegistry.get(SHELL_SURFACES.NAVBAR);
    try {
      shellRegistry.remove(SHELL_SURFACES.NAVBAR);
      expect(missingCoreShellSurfaces()).toEqual([SHELL_SURFACES.NAVBAR]);
    } finally {
      shellRegistry.add(SHELL_SURFACES.NAVBAR, saved);
    }
    expect(missingCoreShellSurfaces()).toEqual([]);
  });

  test('unimplemented client actions and view types resolve to null (native fallback)', () => {
    expect(resolveViewSurface('list')?.surface).toBe('view.list');
    expect(resolveViewSurface('form')?.component).toBeTruthy();
    expect(resolveViewSurface('tree')?.viewType).toBe('list');
    expect(resolveViewSurface('map')).toBeNull();
    expect(resolveViewSurface('cohort')).toBeNull();

    const CustomView = { name: 'CustomCohortView' };
    rendererRegistry.add('cohort', CustomView);
    try {
      expect(resolveViewSurface('cohort')?.component).toBe(CustomView);
    } finally {
      rendererRegistry.remove('cohort');
    }

    const CustomAction = defineComponent({ name: 'CustomClientAction', render: () => h('div') });
    expect(resolveClientActionSurface('not.registered.tag')).toBeNull();
    actionRegistry.add('test.client_action', CustomAction);
    try {
      const resolved = resolveClientActionSurface('test.client_action');
      expect(resolved?.surface).toBe('action.test.client_action');
      expect(resolved?.component).toBe(CustomAction);
    } finally {
      actionRegistry.remove('test.client_action');
    }
  });
});

describe('Native Odoo fallback URL and handoff', () => {
  test('preserves the route and marks it for the native shell', () => {
    const url = buildNativeFallbackUrl(
      {},
      { href: 'http://erp.example/odoo/action-67?menu_id=5&view_type=list' }
    );
    expect(url).toContain('/odoo/action-67');
    expect(url).toContain('webclient=odoo');
    expect(url).toContain('menu_id=5');
    expect(isNativeShellRequested(url)).toBe(true);
    expect(isNativeShellRequested('http://erp.example/odoo/action-67')).toBe(false);
  });

  test('canonicalises unimplemented client actions and keeps the view type', () => {
    const actionUrl = buildNativeFallbackUrl(
      {
        action: { type: 'ir.actions.client', id: 87, tag: 'mysubscription.dashboard' },
        href: 'http://erp.example/odoo/action-mysubscription.dashboard?menu_id=3',
      },
      {}
    );
    expect(new URL(actionUrl).pathname).toBe('/odoo/action-87');
    expect(new URL(actionUrl).searchParams.get('webclient')).toBe('odoo');

    const viewUrl = buildNativeFallbackUrl(
      {
        viewType: 'cohort',
        href: 'http://erp.example/odoo/action-67?menu_id=5',
      },
      {}
    );
    expect(new URL(viewUrl).pathname).toBe('/odoo/action-67');
    expect(new URL(viewUrl).searchParams.get('view_type')).toBe('cohort');
    expect(new URL(viewUrl).searchParams.get('webclient')).toBe('odoo');
  });

  test('handoff navigates once and guards against redirect loops', () => {
    const storage = new Map<string, string>();
    const envStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value); },
      removeItem: (key: string) => { storage.delete(key); },
    };
    const assigned: string[] = [];
    const env = {
      href: 'http://erp.example/odoo/action-87?menu_id=3',
      assign: (url: string) => assigned.push(url),
      storage: envStorage,
      now: () => 1000,
    };

    const first = handoffToNativeOdoo({ surface: 'action.mysubscription.dashboard', action: { type: 'ir.actions.client', id: 87 } }, env);
    expect(first.navigated).toBe(true);
    expect(first.reason).toBe('navigated');
    expect(assigned).toHaveLength(1);
    expect(assigned[0]).toContain('/odoo/action-87');
    expect(assigned[0]).toContain('webclient=odoo');

    const second = handoffToNativeOdoo({ surface: 'action.mysubscription.dashboard', action: { type: 'ir.actions.client', id: 87 } }, env);
    expect(second.navigated).toBe(false);
    expect(second.reason).toBe('loop-guard');
    expect(assigned).toHaveLength(1);

    const alreadyNative = handoffToNativeOdoo(
      { surface: 'action.other' },
      { ...env, href: 'http://erp.example/odoo/action-87?webclient=odoo' }
    );
    expect(alreadyNative.navigated).toBe(false);
    expect(alreadyNative.reason).toBe('already-native');
  });
});

describe('ShellSurface outlet renders Vue or falls back to Odoo', () => {
  test('renders the registered Vue component for an implemented surface', async () => {
    const VueSurface = defineComponent({
      name: 'VueTestSurface',
      props: { label: { type: String, default: '' } },
      render() {
        return h('span', { class: 'vue-surface' }, `vue:${this.label}`);
      },
    });
    registerShellSurface('test.outlet', VueSurface);
    try {
      const app = createSSRApp({
        render: () => h(ShellSurface, {
          surface: 'test.outlet',
          componentProps: { label: 'ok' },
        }),
      });
      const html = await renderToString(app);
      expect(html).toContain('class="vue-surface"');
      expect(html).toContain('vue:ok');
      expect(html).not.toContain('o_vue_native_fallback');
    } finally {
      shellRegistry.remove('test.outlet');
    }
  });

  test('renders the native fallback notice when Vue has no implementation', async () => {
    const app = createSSRApp({
      render: () => h(ShellSurface, { surface: 'view.cohort' }),
    });
    const html = await renderToString(app);
    expect(html).toContain('o_vue_native_fallback');
    expect(html).toContain('data-vue-surface="view.cohort"');
    expect(html).toContain('Odoo native Web Client');
  });
});

describe('Addon bridge progressive shell surface API', () => {
  test('addon scripts can register or override shell surfaces', () => {
    const host: any = {};
    const bridge = installAddonBridge(host) as any;
    expect(bridge.shell.surfaces.NAVBAR).toBe(SHELL_SURFACES.NAVBAR);
    expect(typeof bridge.shell.register).toBe('function');
    expect(typeof bridge.registerShellSurface).toBe('function');
    expect(typeof bridge.shell.fallbackToNative).toBe('function');
    expect(bridge.shell.has('chrome.test_bridge_surface')).toBe(false);

    const AddonSurface = defineComponent({ name: 'AddonSurface', render: () => h('div') });
    bridge.registerShellSurface('chrome.test_bridge_surface', AddonSurface);
    expect(bridge.shell.has('chrome.test_bridge_surface')).toBe(true);
    expect(shellRegistry.get('chrome.test_bridge_surface').component).toBe(AddonSurface);
    shellRegistry.remove('chrome.test_bridge_surface');
  });
});

describe('Progressive takeover for registered addon capabilities', () => {
  test('renders a view type registered through rendererRegistry with Vue', async () => {
    const CohortView = defineComponent({
      name: 'TestCohortView',
      props: { arch: { type: Object, default: null } },
      render() {
        return h('div', { class: 'test-cohort-view' }, 'vue cohort');
      },
    });
    rendererRegistry.add('cohort', CohortView);
    const prevAction = activeAction.value;
    const prevViewType = activeViewType.value;
    const prevArchs = viewArchs.value;
    try {
      activeAction.value = {
        id: 99,
        type: 'ir.actions.act_window',
        res_model: 'res.partner',
        view_mode: 'cohort',
      };
      activeViewType.value = 'cohort' as any;
      viewArchs.value = {};
      const app = createSSRApp({
        render: () => h(MainWorkspace, { onSelectRecord: () => {} }),
      });
      const html = await renderToString(app);
      expect(html).toContain('test-cohort-view');
      expect(html).toContain('vue cohort');
      expect(html).not.toContain('o_vue_native_fallback');
    } finally {
      rendererRegistry.remove('cohort');
      activeAction.value = prevAction;
      activeViewType.value = prevViewType;
      viewArchs.value = prevArchs;
    }
  });

  test('unsupported action types hand off to the native shell instead of throwing', async () => {
    const prevAction = activeAction.value;
    try {
      await expect(
        executeActionDescriptor({
          type: 'ir.actions.act_url',
          url: 'https://example.com',
          target: 'new',
        })
      ).resolves.toBeUndefined();
      expect(activeAction.value?.type).toBe('ir.actions.act_url');

      const app = createSSRApp({
        render: () => h(MainWorkspace, { onSelectRecord: () => {} }),
      });
      const html = await renderToString(app);
      expect(html).toContain('o_vue_native_fallback');
      expect(html).toContain('data-vue-surface="action.ir.actions.act_url"');
      expect(html).toContain('data-vue-fallback-reason="unimplemented-action-type"');
    } finally {
      activeAction.value = prevAction;
    }
  });

  test('navbar surface renders its registered Vue component through the outlet', async () => {
    expect(isShellSurfaceImplemented(SHELL_SURFACES.NAVBAR)).toBe(true);
    const entry = shellRegistry.get(SHELL_SURFACES.NAVBAR);
    expect(entry.component).toBeTruthy();

    const app = createSSRApp({
      render: () => h(ShellSurface, { surface: SHELL_SURFACES.NAVBAR }),
    });
    const html = await renderToString(app);
    expect(html).toContain('o_main_navbar');
    expect(html).not.toContain('o_vue_native_fallback');

    const saved = shellRegistry.get(SHELL_SURFACES.NAVBAR);
    const AddonNavbar = defineComponent({
      name: 'AddonNavbar',
      render: () => h('header', { class: 'addon-navbar' }, 'addon navbar'),
    });
    try {
      registerShellSurface(SHELL_SURFACES.NAVBAR, AddonNavbar);
      const overrideHtml = await renderToString(
        createSSRApp({
          render: () => h(ShellSurface, { surface: SHELL_SURFACES.NAVBAR }),
        })
      );
      expect(overrideHtml).toContain('addon-navbar');
    } finally {
      shellRegistry.add(SHELL_SURFACES.NAVBAR, saved);
    }
  });
});

describe('ControlPanel breadcrumb', () => {
  const renderPanel = async (overrides: Record<string, any> = {}) => {
    const props = {
      activeViewType: 'list',
      selectedRecord: null,
      readonlyMode: true,
      searchQuery: '',
      currentOffset: 0,
      currentLimit: 20,
      totalRecordsCount: 2,
      onPageNext: () => {},
      onPagePrev: () => {},
      onSearchInput: () => {},
      onCreate: () => {},
      onToggleEdit: () => {},
      onSaveChanges: () => {},
      onDiscardChanges: () => {},
      onBackToList: () => {},
      onSetViewType: () => {},
      ...overrides,
    };
    return renderToString(createSSRApp({ render: () => h(ControlPanel, props) }));
  };
  const breadcrumbOf = (html: string) => {
    const match = html.match(/<div class="o_breadcrumb">([\s\S]*?)<\/div>/);
    return match ? match[1] : '';
  };

  test('deep-linked action without a selected menu shows the action name', async () => {
    const prevAction = activeAction.value;
    const prevMenu = activeMenu.value;
    const prevMenuName = activeMenuName.value;
    try {
      activeMenu.value = null;
      activeMenuName.value = '';
      activeAction.value = { id: 53, name: 'Customers', type: 'ir.actions.act_window' };

      const listCrumb = breadcrumbOf(await renderPanel());
      expect(listCrumb).toContain('Customers');
      expect(listCrumb).not.toContain('o_breadcrumb_separator');

      const record = { id: null, get: (key: string) => (key === 'name' ? 'Administrator' : '') };
      const formCrumb = breadcrumbOf(await renderPanel({ activeViewType: 'form', selectedRecord: record }));
      expect(formCrumb).toContain('Customers');
      expect(formCrumb).toContain('Administrator');
      expect(formCrumb).toContain('o_breadcrumb_separator');
    } finally {
      activeAction.value = prevAction;
      activeMenu.value = prevMenu;
      activeMenuName.value = prevMenuName;
    }
  });

  test('menu navigation keeps app / menu breadcrumb', async () => {
    const prevAction = activeAction.value;
    const prevMenu = activeMenu.value;
    const prevMenuName = activeMenuName.value;
    try {
      activeMenu.value = { id: 80, name: 'Vue UX' };
      activeMenuName.value = 'Spotlight Tour';
      activeAction.value = { id: 120, name: 'Spotlight Tour', type: 'ir.actions.client' };

      const crumb = breadcrumbOf(await renderPanel());
      expect(crumb).toContain('Vue UX');
      expect(crumb).toContain('Spotlight Tour');
      expect(crumb).toContain('o_breadcrumb_separator');
    } finally {
      activeAction.value = prevAction;
      activeMenu.value = prevMenu;
      activeMenuName.value = prevMenuName;
    }
  });
});
