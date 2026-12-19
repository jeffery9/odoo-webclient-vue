import { buildOdooPath } from '@odoo/sdk';

/** Query parameter the Odoo addon controller reads to choose the native shell. */
export const NATIVE_SHELL_QUERY_PARAM = 'webclient';
export const NATIVE_SHELL_QUERY_VALUE = 'odoo';
export const VUE_SHELL_QUERY_VALUE = 'vue';
/** Response header the controller sets so tests/tools can observe the shell. */
export const NATIVE_SHELL_HEADER = 'X-WebClient-Shell';

const HANDOFF_GUARD_PREFIX = 'webclient_vue_native_handoff:';
const HANDOFF_GUARD_WINDOW_MS = 5000;

export interface NativeHandoffRequest {
  /** Missing shell surface, view or client-action id, e.g. `chrome.navbar`. */
  surface?: string;
  /** Machine-readable reason used by tests and diagnostics. */
  reason?: string;
  /** Action descriptor currently rendered, when the fallback is route-specific. */
  action?: any;
  /** View type that Vue does not implement, when applicable. */
  viewType?: string;
  /** Override the source href (tests). */
  href?: string;
}

export interface NativeHandoffEnv {
  href?: string;
  assign?: (url: string) => void;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  now?: () => number;
}

export interface NativeHandoffResult {
  navigated: boolean;
  url: string;
  reason: 'navigated' | 'already-native' | 'loop-guard';
}

function currentHref(env?: NativeHandoffEnv): string {
  if (env?.href) return env.href;
  if (typeof window !== 'undefined' && window.location) return window.location.href;
  return 'http://localhost/odoo';
}

/** True when the URL already asks for the native Odoo Web Client. */
export function isNativeShellRequested(href?: string): boolean {
  try {
    const url = new URL(href || currentHref());
    return url.searchParams.get(NATIVE_SHELL_QUERY_PARAM) === NATIVE_SHELL_QUERY_VALUE;
  } catch {
    return false;
  }
}

/**
 * Build the Odoo-native URL for the current route. The path is preserved so
 * the native Web Client opens the same action/record; only the `webclient`
 * marker selects Odoo's own shell instead of the Vue shell. Client actions
 * are canonicalised to `/odoo/action-<id>` because their tag cannot be
 * resolved by the native router.
 */
export function buildNativeFallbackUrl(
  request: NativeHandoffRequest = {},
  env?: NativeHandoffEnv
): string {
  const sourceHref = request.href || currentHref(env);
  let url: URL;
  try {
    url = new URL(sourceHref, 'http://localhost');
  } catch {
    return sourceHref;
  }

  const action = request.action;
  const isOdooPath = /^\/(odoo|scoped_app)(\/|$)/.test(url.pathname);
  if (
    action &&
    action.type === 'ir.actions.client' &&
    action.id !== undefined &&
    action.id !== null &&
    isOdooPath
  ) {
    const prefix = url.pathname.startsWith('/scoped_app') ? 'scoped_app' : 'odoo';
    url.pathname = buildOdooPath({ action: action.id, prefix });
    url.hash = '';
  }

  url.searchParams.set(NATIVE_SHELL_QUERY_PARAM, NATIVE_SHELL_QUERY_VALUE);
  if (request.viewType) {
    url.searchParams.set('view_type', request.viewType);
  }
  return url.toString();
}

/**
 * Hand the current route over to Odoo's native Web Client.
 *
 * A short session-scoped guard prevents reload loops when the native page
 * itself cannot render a route and the browser bounces back to the Vue shell.
 */
export function handoffToNativeOdoo(
  request: NativeHandoffRequest = {},
  env?: NativeHandoffEnv
): NativeHandoffResult {
  const sourceHref = request.href || currentHref(env);
  const url = buildNativeFallbackUrl(request, env);
  if (isNativeShellRequested(sourceHref)) {
    return { navigated: false, url, reason: 'already-native' };
  }

  const now = env?.now || Date.now;
  const storage =
    env && 'storage' in env
      ? env.storage
      : typeof sessionStorage !== 'undefined'
        ? sessionStorage
        : null;
  const guardKey = `${HANDOFF_GUARD_PREFIX}${url}`;
  if (storage) {
    try {
      const previous = Number(storage.getItem(guardKey) || 0);
      if (previous && now() - previous < HANDOFF_GUARD_WINDOW_MS) {
        return { navigated: false, url, reason: 'loop-guard' };
      }
      storage.setItem(guardKey, String(now()));
    } catch {
      // Storage can be unavailable in privacy modes; navigate anyway.
    }
  }

  const assign =
    env?.assign ||
    ((target: string) => {
      if (typeof window !== 'undefined' && window.location) {
        window.location.assign(target);
      }
    });
  assign(url);
  return { navigated: true, url, reason: 'navigated' };
}
