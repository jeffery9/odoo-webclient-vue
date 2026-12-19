export interface HashLocation {
  hash: string;
}

/**
 * Resolved location as understood by the Odoo 20 Web Client router.
 *
 * Odoo 20 encodes the current action in the pathname:
 *   /odoo/action-<id or xmlid>
 *   /odoo/<action path>            (e.g. /odoo/users)
 *   /odoo/<model>[/<resId>]        (e.g. /odoo/res.users/2)
 *   /odoo/m-<model>                (models without a dot)
 *   /odoo/<active_id>/action-<id>/<resId>
 * /scoped_app mirrors /odoo. Legacy /web#action=... URLs stay supported.
 */
export interface OdooRouteState {
  action?: number | string;
  model?: string;
  resId?: number | 'new';
  activeId?: number;
  menuId?: string;
  viewType?: string;
  params: Record<string, string>;
}

const isNumericSegment = (value: string): boolean => /^\d+$/.test(value);
const UNSAFE_PARAM_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch (_error) {
    return value;
  }
};

const parseQueryString = (raw: string): Record<string, string> => {
  const params: Record<string, string> = {};
  const clean = raw.replace(/^[?#]/, '');
  if (!clean) return params;
  if (raw.startsWith('#') && !clean.includes('=')) {
    // Plain anchor links are not router state.
    return params;
  }
  for (const pair of clean.split('&')) {
    if (!pair) continue;
    const [rawKey, rawVal = ''] = pair.split('=');
    const key = safeDecode(rawKey.replace(/\+/g, ' '));
    if (!key || UNSAFE_PARAM_KEYS.has(key)) continue;
    params[key] = safeDecode(rawVal.replace(/\+/g, ' '));
  }
  return params;
};

export function parseOdooLocation(pathname: string, search = '', hash = ''): OdooRouteState {
  const params: Record<string, string> = {
    ...parseQueryString(search || ''),
    ...parseQueryString(hash || ''),
  };
  const route: OdooRouteState = { params };

  const [prefix, ...segments] = (pathname || '').split('/').filter(Boolean);
  if (prefix === 'odoo' || prefix === 'scoped_app') {
    let hasPathAction = false;
    for (let index = 0; index < segments.length; index++) {
      const part = segments[index];
      if (part === 'new' || isNumericSegment(part)) continue;
      const left = index > 0 ? segments[index - 1] : undefined;
      const right = index + 1 < segments.length ? segments[index + 1] : undefined;
      const entry: { action?: number | string; model?: string; resId?: number | 'new'; activeId?: number } = {};
      if (left && isNumericSegment(left)) entry.activeId = Number(left);
      if (right === 'new') entry.resId = 'new';
      else if (right && isNumericSegment(right)) entry.resId = Number(right);
      if (part.startsWith('action-')) {
        const idPart = part.slice('action-'.length);
        if (idPart) entry.action = isNumericSegment(idPart) ? Number(idPart) : idPart;
      } else if (part.startsWith('m-')) {
        entry.model = part.slice(2);
      } else if (part.includes('.')) {
        entry.model = part;
      } else {
        entry.action = part;
      }
      if (entry.action !== undefined || entry.model) {
        hasPathAction = true;
        route.action = undefined;
        route.model = undefined;
        route.activeId = undefined;
        route.resId = undefined;
        Object.assign(route, entry);
      }
    }
    if (hasPathAction) {
      route.menuId = params.menu_id;
      route.viewType = params.view_type;
      return route;
    }
    if (segments.length === 1 && isNumericSegment(segments[0])) {
      route.activeId = Number(segments[0]);
      route.menuId = params.menu_id;
      route.viewType = params.view_type;
      return route;
    }
  }

  // Legacy /web#action=... state (also accepts /odoo?... without a path action).
  const rawAction = params.action;
  if (rawAction) {
    const stripped = rawAction.startsWith('action-') ? rawAction.slice('action-'.length) : rawAction;
    route.action = isNumericSegment(stripped) ? Number(stripped) : stripped;
  } else if (params.model) {
    route.model = params.model;
  }
  const rawResId = params.id || params.res_id || params.resId;
  if (rawResId) {
    if (rawResId === 'new') route.resId = 'new';
    else if (isNumericSegment(rawResId)) route.resId = Number(rawResId);
  } else if (params.view_type === 'form' && (route.action !== undefined || route.model)) {
    route.resId = 'new';
  }
  if (params.menu_id) route.menuId = params.menu_id;
  if (params.view_type) route.viewType = params.view_type;
  return route;
}

export interface OdooPathState {
  action?: number | string | null;
  model?: string | null;
  resId?: number | 'new' | null;
  activeId?: number | null;
  prefix?: 'odoo' | 'scoped_app';
}

export function buildOdooPath(state: OdooPathState): string {
  const prefix = state.prefix || 'odoo';
  const parts: string[] = [];
  if (typeof state.activeId === 'number' && Number.isFinite(state.activeId)) {
    parts.push(String(state.activeId));
  }
  const action = state.action;
  if (action !== undefined && action !== null && action !== '') {
    if (typeof action === 'number') {
      parts.push(`action-${action}`);
    } else {
      const value = String(action);
      if (isNumericSegment(value)) parts.push(`action-${value}`);
      else if (value.startsWith('action-')) parts.push(value);
      else if (value.includes('.')) parts.push(`action-${value}`);
      else parts.push(value);
    }
  } else if (state.model) {
    const model = state.model.includes('.') ? state.model : `m-${state.model}`;
    parts.push(model);
  }
  if (state.resId === 'new') parts.push('new');
  else if (typeof state.resId === 'number' && Number.isFinite(state.resId)) parts.push(String(state.resId));
  return parts.length > 0 ? `/${prefix}/${parts.join('/')}` : `/${prefix}`;
}

export class HashRouter {
  private location: HashLocation;
  private listeners: ((params: Record<string, string>) => void)[] = [];
  private boundTrigger = () => this.triggerNavigate();
  private listeningWindow: any = null;

  constructor(location?: HashLocation) {
    this.location = location || (typeof globalThis !== 'undefined' && (globalThis as any).location) || { hash: '' };
    
    // Bind real browser window event listener if present
    if (typeof globalThis !== 'undefined' && (globalThis as any).window) {
      this.listeningWindow = (globalThis as any).window;
      this.listeningWindow.addEventListener('hashchange', this.boundTrigger);
    }
  }

  getParams(): Record<string, string> {
    const hash = this.location.hash || '';
    const cleanHash = hash.replace(/^#\??/, '');
    if (!cleanHash) return {};

    const params: Record<string, string> = {};
    const pairs = cleanHash.split('&');
    for (const pair of pairs) {
      const [rawKey, val] = pair.split('=');
      const key = rawKey ? safeDecode(rawKey.replace(/\+/g, ' ')) : '';
      if (key && !UNSAFE_PARAM_KEYS.has(key)) {
        params[key] = val ? safeDecode(val.replace(/\+/g, ' ')) : '';
      }
    }
    return params;
  }

  setParams(params: Record<string, string | number>): void {
    const pairs: string[] = [];
    for (const [key, val] of Object.entries(params)) {
      if (UNSAFE_PARAM_KEYS.has(key)) continue;
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(val))}`);
    }
    const hashString = pairs.length > 0 ? `#${pairs.join('&')}` : '';
    this.location.hash = hashString;
  }

  onNavigate(callback: (params: Record<string, string>) => void): () => void {
    this.listeners.push(callback);
    return () => {
      const index = this.listeners.indexOf(callback);
      if (index >= 0) this.listeners.splice(index, 1);
    };
  }

  dispose(): void {
    if (this.listeningWindow) {
      this.listeningWindow.removeEventListener('hashchange', this.boundTrigger);
      this.listeningWindow = null;
    }
    this.listeners = [];
  }

  triggerNavigate(): void {
    const currentParams = this.getParams();
    for (const listener of [...this.listeners]) {
      try {
        listener(currentParams);
      } catch (e) {
        console.error('Error during router navigation callback execution', e);
      }
    }
  }
}
