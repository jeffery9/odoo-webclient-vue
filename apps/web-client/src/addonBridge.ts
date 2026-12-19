import {
  computed,
  defineComponent,
  h,
  inject,
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  provide,
  reactive,
  ref,
  resolveComponent,
  watch,
  watchEffect,
} from 'vue';
import {
  componentRegistry,
  viewRegistry,
  rendererRegistry,
  actionRegistry,
  viewWidgetRegistry,
  errorHandlerRegistry,
  formatterRegistry,
  subscribeBusEvents,
  emitBusEvent,
  dialogService,
  shellRegistry,
  registerShellSurface,
  isShellSurfaceImplemented,
  missingCoreShellSurfaces,
  SHELL_SURFACES,
  CORE_SHELL_SURFACES,
} from '@odoo/vue-runtime';
import { actionManager } from './actionManager.js';
import { handoffToNativeOdoo } from './shell/nativeFallback.js';
import { getOdooLoader, requireOdooModule } from './odooRuntime.js';

/**
 * Shared Vue runtime helpers exposed to plain-JavaScript addon scripts.
 *
 * Addon scripts loaded through `webclient_vue.assets_custom` cannot resolve
 * bare `vue` specifiers and must not ship a second Vue runtime. Exposing the
 * host instance's helpers lets them author components as plain objects
 * (`setup` + `h`) while reusing the shell's single Vue copy and its globally
 * registered Element Plus components via `resolveComponent`.
 */
const vueKit = Object.freeze({
  h,
  defineComponent,
  ref,
  reactive,
  computed,
  watch,
  watchEffect,
  onMounted,
  onBeforeUnmount,
  onUpdated,
  nextTick,
  resolveComponent,
  provide,
  inject,
});

type RegistryKind =
  | 'field'
  | 'fields'
  | 'view'
  | 'views'
  | 'renderer'
  | 'renderers'
  | 'action'
  | 'actions'
  | 'view_widget'
  | 'viewWidget'
  | 'viewWidgets'
  | 'error_handler'
  | 'errorHandler'
  | 'formatter'
  | 'formatters'
  | 'shell'
  | 'shell_surface'
  | 'surface';

type RegisterFn = (kind: RegistryKind, name: string, value: any, options?: { sequence?: number; force?: boolean }) => void;

type QueuedCall =
  | { kind: 'register'; args: [RegistryKind, string, any, any?] }
  | { kind: 'bus'; args: [string, (payload?: any) => void] };

function dispatchRegister(kind: RegistryKind, name: string, value: any, options?: any): boolean {
  if (typeof name !== 'string' || !name || value === undefined || value === null) return false;
  switch (kind) {
    case 'field':
    case 'fields':
      componentRegistry.add(name, value, options);
      return true;
    case 'view':
    case 'views':
      viewRegistry.add(name, value, options);
      return true;
    case 'renderer':
    case 'renderers':
      rendererRegistry.add(name, value, options);
      return true;
    case 'action':
    case 'actions':
      actionRegistry.add(name, value, options);
      return true;
    case 'view_widget':
    case 'viewWidget':
    case 'viewWidgets':
      viewWidgetRegistry.add(name, value, options);
      return true;
    case 'error_handler':
    case 'errorHandler':
      errorHandlerRegistry.add(name, value, options);
      return true;
    case 'formatter':
    case 'formatters':
      formatterRegistry.add(name, value, options);
      return true;
    case 'shell':
    case 'shell_surface':
    case 'surface':
      return registerShellSurface(name, value, options);
    default:
      return false;
  }
}

function createRuntimeApi(host: any) {
  return {
    /** True when the native Odoo module loader is loaded on the page. */
    get available() {
      return Boolean(getOdooLoader(host));
    },
    get loader() {
      return getOdooLoader(host);
    },
    require: (moduleName: string) => requireOdooModule(moduleName, host),
    has: (moduleName: string) => {
      const loader: any = getOdooLoader(host);
      if (loader?.modules?.has) return loader.modules.has(moduleName);
      return requireOdooModule(moduleName, host) !== null;
    },
    /** Native `@odoo/owl` module exports. */
    get owl() {
      return requireOdooModule('@odoo/owl', host);
    },
    /** Native `@web/core/registry` module exports (including `registry`). */
    get registry() {
      return requireOdooModule('@web/core/registry', host);
    },
    /** Native `@web/env` module exports (`makeEnv`, `mountComponent`, ...). */
    get env() {
      return requireOdooModule('@web/env', host);
    },
    /** Native `@web/session` module exports. */
    get session() {
      return requireOdooModule('@web/session', host);
    },
  };
}

function createBridgeApi(host: any) {
  const onRegister: RegisterFn = (kind, name, value, options) => {
    dispatchRegister(kind, name, value, options);
  };

  return {
    version: '20.0.1.0.0',
    _ready: true,
    vue: vueKit,
    runtime: createRuntimeApi(host),
    register: onRegister,
    registerField: (name: string, component: any, options?: any) => dispatchRegister('field', name, component, options),
    registerView: (name: string, value: any, options?: any) => dispatchRegister('view', name, value, options),
    registerRenderer: (name: string, component: any, options?: any) => dispatchRegister('renderer', name, component, options),
    registerAction: (tag: string, component: any, options?: any) => dispatchRegister('action', tag, component, options),
    registerViewWidget: (name: string, component: any, options?: any) => dispatchRegister('view_widget', name, component, options),
    registerErrorHandler: (name: string, handler: any, options?: any) => dispatchRegister('error_handler', name, handler, options),
    registerFormatter: (name: string, formatter: any, options?: any) => dispatchRegister('formatter', name, formatter, options),
    registerShellSurface: (id: string, entry: any, options?: any) => registerShellSurface(id, entry, options),
    shell: {
      surfaces: SHELL_SURFACES,
      coreSurfaces: CORE_SHELL_SURFACES,
      registry: shellRegistry,
      register: (id: string, entry: any, options?: any) => registerShellSurface(id, entry, options),
      has: isShellSurfaceImplemented,
      missingCore: missingCoreShellSurfaces,
      fallbackToNative: (request?: any) => handoffToNativeOdoo(request),
    },
    onBusEvent: (name: string, handler: (payload?: any) => void) => subscribeBusEvents({ [name]: handler }),
    subscribeBusEvents,
    emitBusEvent,
    dialogService,
    action: {
      doAction: (action: any) => actionManager.doAction(action),
      doActionButton: (params: any) => actionManager.doActionButton(params),
      loadAction: (actionId: number | string, context?: Record<string, any>) => actionManager.loadAction(actionId, context),
      registerActionHandler: (type: string, handler: any) => actionManager.registerActionHandler(type, handler),
      unregisterActionHandler: (type: string) => actionManager.unregisterActionHandler(type),
      registerReportHandler: (key: string, handler: any) => actionManager.registerReportHandler(key, handler),
      get currentAction() { return actionManager.currentAction; },
      get breadcrumbs() { return actionManager.breadcrumbs; },
    },
    services: {
      action: actionManager,
      dialog: dialogService,
    },
  };
}

export type OdooWebclientVueBridge = ReturnType<typeof createBridgeApi> & {
  _queue?: QueuedCall[];
  _register?: RegisterFn;
  _onBusEvent?: (name: string, handler: (payload?: any) => void) => void;
};

/** Install the Odoo addon extension bridge on `window.odooWebclientVue`.
 *  Third-party addons can register Vue fields, actions, views and widgets from
 *  scripts included in the `webclient_vue.assets_custom` asset bundle. */
export function installAddonBridge(target?: any): OdooWebclientVueBridge {
  const host = target || (typeof window !== 'undefined' ? window : {});
  const existing = host.odooWebclientVue || {};
  const api = createBridgeApi(host);
  const bridge: OdooWebclientVueBridge = { ...existing, ...api };

  // Flush registrations queued by the inline shell bootstrap script.
  const queue: QueuedCall[] | undefined = Array.isArray(existing._queue) ? existing._queue : undefined;
  if (queue) {
    for (const entry of queue) {
      try {
        if (!entry || !Array.isArray(entry.args)) continue;
        if (entry.kind === 'register') {
          const [kind, name, value, options] = entry.args;
          dispatchRegister(kind, name, value, options);
        } else if (entry.kind === 'bus') {
          const [name, handler] = entry.args;
          if (typeof handler === 'function') {
            subscribeBusEvents({ [name]: handler });
          }
        }
      } catch {
        // A malformed queued extension must never block app startup.
      }
    }
  }
  bridge._queue = [];
  host.odooWebclientVue = bridge;
  if (host.odoo && typeof host.odoo === 'object') {
    host.odoo.webclientVue = bridge;
  }
  return bridge;
}
