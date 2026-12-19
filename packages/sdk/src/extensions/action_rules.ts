// Pure decisions for the action manager, router state and controller stack.

export const VIEW_TYPES = Object.freeze([
  'list', 'form', 'pivot', 'calendar', 'gantt', 'graph', 'kanban',
  'hierarchy', 'activity', 'map', 'grid', 'qweb',
]);

export const NATIVE_ACTION_DRIVERS = Object.freeze([
  'ACTION_MANAGER:UPDATE',
  'ACTION_MANAGER_UPDATE',
  '@web/core/browser/router',
  '@web/webclient/actions/action_container',
  'nextState.actionStack',
]);

export const ACTION_SERVICE_METHODS = Object.freeze([
  'doAction', 'doActionButton', 'loadAction', 'loadState', 'restore', 'switchView',
]);
export const ACTION_SERVICE_GETTERS = Object.freeze(['currentAction', 'currentController']);
export const ACTION_STACK_LIMIT = 32;
export const CONTROLLER_TITLE_LIMIT = 256;
export const SEARCH_QUERY_KEYS = Object.freeze([
  'search', 'search_facets', 'search_filters', 'search_groupby',
]);

/** Native ActionDialog size mapping for `context.dialog_size`. */
export const DIALOG_SIZES = Object.freeze({
  'extra-large': 'xl',
  large: 'lg',
  medium: 'md',
  small: 'sm',
});

const MAX_VIEW_TYPE = 32;
const VIEW_TYPE_RE = /^[a-z][a-z0-9_]*$/;
const STATE_ACTION_RE = /^(?:[0-9]{1,16}|[a-z0-9_.-]{1,128})$/;

function plain(value: any): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function bounded(value: any, limit: number): string {
  return typeof value === 'string' && value.length <= limit ? value : '';
}
function positive(value: any): number | null {
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
function viewCandidate(value: any): string {
  if (typeof value !== 'string') return '';
  const type = value.trim();
  if (type === 'tree') return 'list';
  return type.length <= MAX_VIEW_TYPE && VIEW_TYPE_RE.test(type) && (VIEW_TYPES as readonly string[]).includes(type) ? type : '';
}

/** Native ActionDialog props for a `target: "new"` action: title, size from
 *  `context.dialog_size`, header/footer flags and the act_window body class.
 *  Context precedence follows Odoo: additionalContext < action.context. */
export function actionDialogInfo(action: any, additionalContext?: any): any {
  if (!plain(action) || action.target !== 'new') return null;
  const context: Record<string, any> = {};
  if (plain(additionalContext)) Object.assign(context, additionalContext);
  if (plain(action.context)) Object.assign(context, action.context);
  const rawTitle = Array.isArray(action.name) ? action.name[0] : action.name;
  const title = (typeof rawTitle === 'string' || typeof rawTitle === 'number')
    ? String(rawTitle).slice(0, CONTROLLER_TITLE_LIMIT) || 'Odoo'
    : 'Odoo';
  const size = typeof context.dialog_size === 'string' && Object.prototype.hasOwnProperty.call(DIALOG_SIZES, context.dialog_size)
    ? (DIALOG_SIZES as Record<string, string>)[context.dialog_size] : 'lg';
  return {
    title,
    size,
    header: context.header === undefined ? true : Boolean(context.header),
    footer: context.footer === undefined ? true : Boolean(context.footer),
    type: action.type,
    bodyClass: action.type === 'ir.actions.act_window' ? 'o_act_window' : '',
  };
}

/** Bounded search keys carried by the address of one controller. */
export function admitSearchQuery(raw: any): Record<string, string> | undefined {
  if (!plain(raw)) return undefined;
  const query: Record<string, string> = {};
  for (const key of SEARCH_QUERY_KEYS) {
    const value = raw[key];
    if (typeof value === 'string' && value && value.length <= 2048) query[key] = value;
  }
  return Object.keys(query).length ? query : undefined;
}

/** First declared view type: explicit option, `views`, then `view_mode`. */
export function viewTypeFor(action: any, options: any = {}): string {
  const env = plain(options) ? options : {};
  const source = plain(action) ? action : {};
  const candidates: any[] = [env.viewType, env.view_type];
  if (Array.isArray(source.views)) {
    for (const pair of source.views.slice(0, 16)) {
      if (Array.isArray(pair) && pair.length === 2) candidates.push(pair[1]);
    }
  }
  if (typeof source.view_mode === 'string') candidates.push(...source.view_mode.split(','));
  for (const candidate of candidates) {
    const type = viewCandidate(candidate);
    if (type) return type;
  }
  return 'list';
}

/** Admit one controller onto the bounded shape the shell container renders. */
export function admitController(raw: any): any {
  if (!plain(raw) || !plain(raw.action)) return null;
  const action = { ...raw.action };
  if (typeof action.type !== 'string' || !action.type || action.type.length > 64) return null;
  const id = bounded(raw.id, 64);
  if (!id) return null;
  const tag = bounded(action.tag, 128);
  const query = admitSearchQuery(raw.query);
  return {
    id,
    action,
    viewType: viewTypeFor(action, raw),
    resId: positive(raw.resId) ?? positive(action.res_id),
    tag,
    title: bounded(action.name, CONTROLLER_TITLE_LIMIT) || tag || id,
    ...(query ? { query } : {}),
  };
}

/** Build a controller for an admitted Odoo action descriptor. */
export function controllerForAction(action: any, options: any = {}): any {
  if (!plain(action)) return null;
  const env = plain(options) ? options : {};
  return admitController({
    id: bounded(env.id, 64) || 'controller-' + String(positive(env.sequence) ?? 1),
    action,
    viewType: viewTypeFor(action, env),
    resId: env.resId ?? action.res_id ?? null,
    ...(env.query ? { query: env.query } : {}),
  });
}

/** Push with Odoo's stack positions, then bound the breadcrumb depth. */
export function pushController(stack: any, controller: any, options: any = {}): any[] {
  const base = Array.isArray(stack) ? stack.slice(-ACTION_STACK_LIMIT) : [];
  const admitted = admitController(controller);
  if (!admitted) return base;
  const env = plain(options) ? options : {};
  let next: any[];
  if (env.clearBreadcrumbs) next = [admitted];
  else if (env.stackPosition === 'replaceCurrentAction' && base.length) {
    next = [...base.slice(0, -1), admitted];
  } else if (env.stackPosition === 'replacePreviousAction' && base.length > 1) {
    next = [...base.slice(0, -2), admitted];
  } else if (Number.isSafeInteger(env.index) && env.index >= 0 && env.index < base.length) {
    next = [...base.slice(0, env.index + 1), admitted];
  } else {
    next = [...base, admitted];
  }
  return next.slice(-ACTION_STACK_LIMIT);
}

export function popController(stack: any): { stack: any[]; controller: any } {
  const base = Array.isArray(stack) ? stack.slice(-ACTION_STACK_LIMIT) : [];
  return { stack: base.slice(0, -1), controller: base.at(-1) || null };
}

export function currentController(stack: any): any {
  if (!Array.isArray(stack) || !stack.length) return null;
  return admitController(stack.at(-1));
}

export function breadcrumbsFor(stack: any): Array<{ id: string; title: string; viewType: string }> {
  if (!Array.isArray(stack)) return [];
  return stack.slice(-ACTION_STACK_LIMIT).map((entry, index) => {
    const controller = admitController(entry);
    return controller ? { id: index + '-' + controller.id, title: controller.title, viewType: controller.viewType } : null;
  }).filter(Boolean) as Array<{ id: string; title: string; viewType: string }>;
}

/** Bounded history state for the router. */
export function controllerState(controller: any): any {
  const admitted = admitController(controller);
  if (!admitted) return null;
  const action = admitted.action;
  const name = typeof action.id === 'number' && Number.isSafeInteger(action.id) && action.id > 0
    ? String(action.id)
    : typeof action.path === 'string' && STATE_ACTION_RE.test(action.path) ? action.path
      : typeof action.xmlid === 'string' && STATE_ACTION_RE.test(action.xmlid) ? action.xmlid
        : admitted.tag && STATE_ACTION_RE.test(admitted.tag) ? admitted.tag : '';
  if (!name) return null;
  return {
    action: name.slice(0, 128), viewType: admitted.viewType, resId: admitted.resId,
    ...(admitted.query ? { query: admitted.query } : {}),
  };
}

export function admitControllerState(raw: any): any {
  if (!plain(raw) || typeof raw.action !== 'string' || !STATE_ACTION_RE.test(raw.action)) return null;
  const viewType = viewCandidate(raw.viewType) || 'list';
  const query = admitSearchQuery(raw.query);
  return { action: raw.action, viewType, resId: positive(raw.resId), ...(query ? { query } : {}) };
}

export function admitActionStackState(raw: any): any[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, ACTION_STACK_LIMIT).map(admitControllerState).filter(Boolean);
}

/** The shell exposes the whole native `action` service surface. */
export function actionServiceContract(service: any): { methods: string[]; getters: string[]; missing: string[] } {
  const target = plain(service) || typeof service === 'function' ? service : null;
  const methods = ACTION_SERVICE_METHODS.filter((name: string) => typeof target?.[name] === 'function');
  const getters = ACTION_SERVICE_GETTERS.filter((name: string) => Boolean(target) && name in target);
  return { methods, getters, missing: ACTION_SERVICE_METHODS.filter((name: string) => !methods.includes(name)) };
}

/** Reverse gate helper: native driver markers present in a source text. */
export function driverMarkers(text: any): string[] {
  if (typeof text !== 'string') return [];
  return NATIVE_ACTION_DRIVERS.filter((marker) => text.includes(marker));
}
