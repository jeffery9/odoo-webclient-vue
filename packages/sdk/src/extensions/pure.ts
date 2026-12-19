// Framework-free admission rules for Odoo WebClient extension points.
// Every function is bounded and failure-isolated so hostile addon descriptors
// cannot escape the registered contract surface.

export const EXTENSION_LIMIT = 64;

export const CLIENT_ACTION_TARGETS = Object.freeze(['current', 'fullscreen', 'new', 'main', 'self']);

export const ACTION_PROP_KEYS = Object.freeze([
  'action', 'actionId', 'className', 'globalState', 'state', 'resId', 'updateActionState',
]);

export const VIEW_DESCRIPTOR_KEYS = Object.freeze([
  'type', 'Controller', 'Renderer', 'Model', 'ArchParser', 'props', 'Compiler',
  'buttonTemplate', 'searchMenuTypes', 'SearchModel', 'SearchPanel', 'ControlPanel',
  'buttonDialogTemplate',
]);

/** Bus events shared between the shell and business addons. */
export const BUS_EVENT_NAMES = Object.freeze([
  'ACTION_MANAGER:UPDATE', 'ACTION_MANAGER:UI-UPDATED', 'WEB_CLIENT_READY',
  'CLEAR-CACHES', 'RPC:RESPONSE', 'FIELD_IS_DIRTY', 'NEED_LOCAL_CHANGES',
  'FORM-CONTROLLER:FORM-IN-DIALOG:ADD', 'FORM-CONTROLLER:FORM-IN-DIALOG:REMOVE',
  'WILL_SAVE_URGENTLY', 'ACCIDENTAL_DISCARD', 'CLEAR-UNCOMMITTED-CHANGES',
]);
export const WEB_CLIENT_READY = 'WEB_CLIENT_READY';
export const CLEAR_UNCOMMITTED_CHANGES = 'CLEAR-UNCOMMITTED-CHANGES';
export const ACTION_MANAGER_UPDATE = 'ACTION_MANAGER:UPDATE';

export interface ExtensionContract {
  id: string;
  category: string;
  level: 'L1' | 'L2' | 'L3';
  consumer: string;
  evidence: string;
}

/** Extension-contract specification as data: id -> level, consumer, evidence.
 *  L1 = direct consumer, L2 = adapter host, L3 = explicit boundary. */
export const EXTENSION_CONTRACTS: readonly ExtensionContract[] = Object.freeze([
  { id: 'K01', category: 'ACTION_MANAGER:UPDATE', level: 'L1', consumer: 'AppActionContainer', evidence: 'webclient/actions/action_container.js' },
  { id: 'K01b', category: 'action stack', level: 'L2', consumer: 'App', evidence: 'webclient/actions/action_plugin.js' },
  { id: 'K02', category: 'services', level: 'L1', consumer: 'boot()/mountComponent', evidence: 'core/services.js' },
  { id: 'K03', category: 'actions', level: 'L1', consumer: 'NativeActionScreen', evidence: 'webclient/actions/action_plugin.js' },
  { id: 'K04', category: 'action_handlers', level: 'L1', consumer: 'App.executeOdooAction', evidence: 'webclient/actions/action_plugin.js' },
  { id: 'K05', category: 'ir.actions.report handlers', level: 'L1', consumer: 'App.reportHandlerEntries', evidence: 'webclient/actions/action_plugin.js' },
  { id: 'K06', category: 'views', level: 'L1', consumer: 'AppView.nativeViewDescriptor', evidence: 'views/view.js' },
  { id: 'K07', category: 'fields', level: 'L1', consumer: 'RecordField.nativeComponent', evidence: 'views/fields/field.js' },
  { id: 'K08', category: 'view_widgets', level: 'L1', consumer: 'AppView.nativeWidget', evidence: 'views/widgets/widget.js' },
  { id: 'K09', category: 'main_components', level: 'L1', consumer: 'RegistryComponents', evidence: 'core/main_components_container.js' },
  { id: 'K10', category: 'systray', level: 'L1', consumer: 'Systray.nativeItems', evidence: 'webclient/navbar/navbar.js' },
  { id: 'K11', category: 'user_menuitems', level: 'L1', consumer: 'UserMenu.nativeItems', evidence: 'webclient/user_menu/user_menu.js' },
  { id: 'K12', category: 'cogMenu', level: 'L1', consumer: 'CogMenu.loadRegistryItems', evidence: 'search/cog_menu/cog_menu.js' },
  { id: 'K13', category: 'web.assets_backend_lazy', level: 'L1', consumer: 'AppView.loadLazyViewBundle', evidence: 'views/view.js' },
  { id: 'K14', category: 'web.assets_web_print/web.assets_web_dark', level: 'L1', consumer: 'shell template', evidence: 'views/webclient_templates.xml' },
  { id: 'K15', category: 'standardFieldProps/extractProps', level: 'L2', consumer: 'RecordField.nativeProps', evidence: 'views/fields/standard_field_props.js' },
  { id: 'K16', category: 'form_compilers', level: 'L3', consumer: 'form_compiler extension hook', evidence: 'views/form/form_compiler.js' },
  { id: 'K17', category: 'debug/command_provider/formatters', level: 'L3', consumer: 'CommandPalette', evidence: 'core/commands/command_service.js' },
  { id: 'K18', category: 'mail.*/discuss.*', level: 'L3', consumer: 'mail Store', evidence: 'addons/mail/static/src' },
  { id: 'K19', category: 'web_tour.tours/public_components', level: 'L3', consumer: 'test assets', evidence: 'web.assets_unit_tests' },
  { id: 'K20', category: 'web.assets_backend', level: 'L1', consumer: '__manifest__.py', evidence: 'odoo/tools/js_transpiler.py' },
  { id: 'K21', category: 'patch()/t-inherit web.*', level: 'L3', consumer: 'component_overrides', evidence: 'core/utils/patch.js' },
  { id: 'K22', category: 'error_handlers', level: 'L1', consumer: 'App.errorHandlerEntries', evidence: 'core/errors/error_handlers.js' },
  { id: 'K23', category: 'error_dialogs', level: 'L1', consumer: 'App.errorDialogFor', evidence: 'core/errors/error_dialogs.js' },
  { id: 'K24', category: 'share_target_items', level: 'L1', consumer: 'App.shareTargetItems', evidence: 'webclient/share_target/share_target_service.js' },
  { id: 'K25', category: 'group_config_items', level: 'L1', consumer: 'App.groupConfigItems', evidence: 'views/view_components/group_config_menu.js' },
  { id: 'K26', category: 'kanban_examples', level: 'L1', consumer: 'AppView.kanbanExamples', evidence: 'views/kanban/kanban_renderer.js' },
  { id: 'K27', category: 'sample_server', level: 'L1', consumer: 'AppView.sampleServer', evidence: 'model/sample_server.js' },
  { id: 'K28', category: 'lazy_components', level: 'L1', consumer: 'AppView.lazyComponents', evidence: 'core/lazy_component.js' },
  { id: 'K29', category: 'public_components', level: 'L2', consumer: 'App.publicComponents', evidence: 'public/public_component_interaction.js' },
  { id: 'K30', category: 'formatters', level: 'L1', consumer: 'App.formatterEntries', evidence: 'views/utils.js' },
  { id: 'K31', category: 'views descriptor keys', level: 'L2', consumer: 'admitViewDescriptor', evidence: 'views/view.js' },
  { id: 'K32', category: 'view props chain', level: 'L1', consumer: 'AppView.viewControllerContract', evidence: 'views/view.js' },
  { id: 'K33', category: 'bus events', level: 'L1', consumer: 'App.busEventSubscriptions', evidence: 'core/errors/error_service.js' },
  { id: 'K34', category: 'ACTION_MANAGER:UPDATE {}', level: 'L1', consumer: 'AppActionContainer', evidence: 'webclient/actions/action_plugin.js' },
  { id: 'K35', category: 'client action state', level: 'L1', consumer: 'App.clientActionFromState', evidence: 'webclient/actions/action_plugin.js' },
  { id: 'K36', category: 'client action URL roundtrip', level: 'L2', consumer: 'App.clientActionStateUrl', evidence: 'webclient/actions/action_plugin.js' },
  { id: 'K37', category: 'asset/template boundary scale', level: 'L3', consumer: 'doc/webclient-vue-spec.md', evidence: 'web_enterprise/__manifest__.py' },
  { id: 'K38', category: 'declared differences', level: 'L2', consumer: 'doc/webclient-vue-spec.md', evidence: 'webclient contract audit' },
  { id: 'K39', category: 'module internal/test boundary', level: 'L3', consumer: 'doc/webclient-vue-spec.md', evidence: 'web_tour/__manifest__.py' },
] as ExtensionContract[]);
Object.freeze(EXTENSION_CONTRACTS);

const KEY_RE = /^[A-Za-z][A-Za-z0-9_.-]{0,127}$/;

function plainObject(value: any): value is Record<string, any> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
function boundedKey(raw: any): string | null {
  return typeof raw === 'string' && KEY_RE.test(raw) ? raw : null;
}
function boundedFunction(raw: any): Function | null {
  return typeof raw === 'function' ? raw : null;
}
function boundedAdmissible(raw: any): any {
  return boundedFunction(raw) || (plainObject(raw) ? raw : null);
}
function boundedText(raw: any, max = 128): string {
  return typeof raw === 'string' && raw.length <= max ? raw : '';
}
function boundedSequence(raw: any): number {
  return Number.isFinite(raw) ? raw : 50;
}

/** Normalize an `actions` registry item into a mountable or invokable contract. */
export function clientActionContract(entry: any, action: any, Component: any): any {
  if (typeof entry !== 'function' || !plainObject(action) || typeof Component !== 'function') return null;
  const isComponent = Boolean(entry.prototype) && entry.prototype instanceof Component;
  let extracted: any = {};
  if (typeof entry.extractProps === 'function') {
    try { extracted = entry.extractProps(action) || {}; } catch { return null; }
    if (!plainObject(extracted)) return null;
  }
  const displayName = typeof entry.displayName === 'string' && entry.displayName.length <= 128
    ? entry.displayName : typeof entry.displayName === 'number' ? String(entry.displayName) : '';
  const path = typeof entry.path === 'string' && entry.path.length <= 128 ? entry.path : '';
  const target = (CLIENT_ACTION_TARGETS as readonly string[]).includes(entry.target) ? entry.target : null;
  return {
    kind: isComponent ? 'component' : 'function',
    Component: isComponent ? entry : null,
    invoke: isComponent ? null : entry,
    props: { ...extracted, ...(plainObject(action.params) ? action.params : {}), action, actionId: action.id ?? null },
    displayName,
    path,
    target,
  };
}

/** `action_handlers`: handlers keyed by action type (or the wildcard). */
export function admitActionHandlers(
  entries: Array<[string, any]>,
  actionType: any,
  limit = EXTENSION_LIMIT
): Array<{ key: string; index: number; invoke: Function }> {
  if (!Array.isArray(entries) || typeof actionType !== 'string') return [];
  const admitted: Array<{ key: string; index: number; invoke: Function }> = [];
  entries.forEach(([key, handler], index) => {
    if (admitted.length >= limit || typeof handler !== 'function') return;
    if (key !== actionType && key !== '*') return;
    admitted.push({ key, index, invoke: handler });
  });
  return admitted.sort((a, b) => {
    if (a.key === b.key) return a.index - b.index;
    if (a.key === actionType) return -1;
    if (b.key === actionType) return 1;
    return a.index - b.index;
  });
}

/** `ir.actions.report handlers`: ordered short-circuit handlers. */
export function admitReportHandlers(
  entries: Array<[string, any]>,
  limit = EXTENSION_LIMIT
): Array<{ key: string; invoke: Function }> {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter(([, handler]) => typeof handler === 'function')
    .slice(0, limit)
    .map(([key, invoke]) => ({ key, invoke }));
}

/** Odoo `loadView`: arch js_class > props.jsClass > props.type. */
export function viewSubType(archAttrs: any, props: any = {}): string | null {
  const arch = plainObject(archAttrs) ? boundedKey(archAttrs.js_class) : null;
  const fromProps = plainObject(props) ? boundedKey(props.jsClass) : null;
  const type = plainObject(props) ? boundedKey(props.type) : null;
  return arch || fromProps || type || null;
}

/** Resolved view sub-type name (arch js_class > props.jsClass), or null. */
export function viewJsClass(archAttrs: any, props: any = {}): string | null {
  const arch = plainObject(archAttrs) ? boundedKey(archAttrs.js_class) : null;
  const fromProps = plainObject(props) ? boundedKey(props.jsClass) : null;
  return arch || fromProps || null;
}

/** Compute root classes for a view: base, view type, js_class and arch classes. */
export function viewRootClasses(
  archAttrs: any,
  viewType: any,
  base = '',
  jsClass = '',
  hasView: ((name: string) => boolean) | null = null
): string {
  const names: string[] = [];
  const known = (name: string) => {
    if (typeof hasView !== 'function') return true;
    try { return Boolean(hasView(name)); } catch { return false; }
  };
  const push = (value: any) => {
    if (typeof value !== 'string') return;
    for (const part of value.split(/\s+/)) {
      if (part && !names.includes(part)) names.push(part);
    }
  };
  push(base);
  if (typeof viewType === 'string' && /^[a-z][a-z0-9_]*$/.test(viewType) && known(viewType)) push(`o_${viewType}_view`);
  const arch = plainObject(archAttrs) ? archAttrs : {};
  const klass = boundedKey(arch.js_class) || boundedKey(jsClass);
  if (klass && known(klass)) push(`o_${klass}_view`);
  if (typeof arch.class === 'string') push(arch.class);
  return names.join(' ');
}

/** Validate a `views` registry descriptor without copying Odoo internals. */
export function admitViewDescriptor(descriptor: any, viewTypes: string[] = []): any {
  if (!plainObject(descriptor)) return null;
  const type = boundedKey(descriptor.type);
  if (!type || (Array.isArray(viewTypes) && viewTypes.length && !viewTypes.includes(type))) return null;
  const Controller = boundedFunction(descriptor.Controller);
  if (!Controller) return null;
  for (const key of ['Renderer', 'Model', 'ArchParser', 'Compiler', 'props']) {
    if (descriptor[key] === undefined || descriptor[key] === null) continue;
    if (typeof descriptor[key] !== 'function') return null;
  }
  for (const key of ['SearchModel', 'SearchPanel', 'ControlPanel']) {
    if (descriptor[key] === undefined || descriptor[key] === null) continue;
    if (typeof descriptor[key] !== 'function' && !plainObject(descriptor[key])) return null;
  }
  for (const key of ['buttonTemplate', 'buttonDialogTemplate']) {
    if (descriptor[key] !== undefined && descriptor[key] !== null && typeof descriptor[key] !== 'string') return null;
  }
  if (descriptor.searchMenuTypes !== undefined && !Array.isArray(descriptor.searchMenuTypes)) return null;
  return {
    type,
    Controller,
    Renderer: boundedFunction(descriptor.Renderer),
    Model: boundedFunction(descriptor.Model),
    ArchParser: boundedFunction(descriptor.ArchParser),
    Compiler: boundedFunction(descriptor.Compiler),
    props: boundedFunction(descriptor.props),
    buttonTemplate: typeof descriptor.buttonTemplate === 'string' ? descriptor.buttonTemplate : null,
    buttonDialogTemplate: typeof descriptor.buttonDialogTemplate === 'string' ? descriptor.buttonDialogTemplate : null,
    searchMenuTypes: Array.isArray(descriptor.searchMenuTypes) ? [...descriptor.searchMenuTypes] : [],
    SearchModel: boundedAdmissible(descriptor.SearchModel),
    SearchPanel: boundedAdmissible(descriptor.SearchPanel),
    ControlPanel: boundedAdmissible(descriptor.ControlPanel),
  };
}

/** `getFieldFromRegistry` prefixes: js_class, view type, then bare keys. The
 *  requested widget is searched across all prefixes first; only then does the
 *  field type fall back across the same prefixes. */
export function fieldRegistryKeys(fieldType: string, widget: string, viewType: string, jsClass?: string): string[] {
  const prefixes: string[] = [];
  for (const prefix of [jsClass, viewType, '']) {
    if (typeof prefix === 'string' && prefix && boundedKey(prefix) && !prefixes.includes(prefix)) prefixes.push(prefix);
  }
  prefixes.push('');
  const keys: string[] = [];
  for (const part of [widget, fieldType]) {
    const key = boundedKey(part);
    if (!key) continue;
    for (const prefix of prefixes) {
      const candidate = prefix ? `${prefix}.${key}` : key;
      if (!keys.includes(candidate)) keys.push(candidate);
    }
  }
  return keys.slice(0, EXTENSION_LIMIT);
}

export interface FieldRegistryLike {
  contains(key: string): boolean;
  get(key: string): any;
}

/** First registered field entry, or null (fallback to the default field). */
export function admitFieldEntry(
  registry: FieldRegistryLike | null | undefined,
  keys: any
): { key: string; entry: any; Component: Function } | null {
  if (!registry || typeof registry.contains !== 'function' || typeof registry.get !== 'function') return null;
  if (!Array.isArray(keys)) return null;
  for (const key of keys.slice(0, EXTENSION_LIMIT)) {
    if (typeof key !== 'string') continue;
    let value: any = null;
    try {
      if (!registry.contains(key)) continue;
      value = registry.get(key);
    } catch { continue; }
    if (typeof value === 'function') return { key, entry: null, Component: value };
    if (plainObject(value) && typeof value.component === 'function') {
      return { key, entry: value, Component: value.component };
    }
  }
  return null;
}

/** First registered field component, or null. */
export function admitFieldComponent(
  registry: FieldRegistryLike | null | undefined,
  keys: any
): { key: string; Component: Function } | null {
  const hit = admitFieldEntry(registry, keys);
  return hit ? { key: hit.key, Component: hit.Component } : null;
}

/** View widgets registry admission. */
export function admitViewWidget(registry: FieldRegistryLike | null | undefined, name: string): { key: string; Component: Function } | null {
  const key = boundedKey(name);
  if (!key || !registry || typeof registry.get !== 'function') return null;
  let value: any = null;
  try { value = registry.get(key); } catch { return null; }
  if (typeof value === 'function') return { key, Component: value };
  if (plainObject(value) && typeof value.component === 'function') return { key, Component: value.component };
  return null;
}

export function viewWidgetEntryExtractProps(entry: any, widgetInfo: any, readonly = false): Record<string, any> {
  if (!plainObject(entry) || typeof entry.extractProps !== 'function') return {};
  if (!plainObject(widgetInfo)) return {};
  let extracted: any = null;
  try { extracted = entry.extractProps(widgetInfo, { readonly: Boolean(readonly) }); } catch { return {}; }
  if (!plainObject(extracted)) return {};
  return Object.fromEntries(Object.entries(extracted).slice(0, EXTENSION_LIMIT));
}

export function viewWidgetEntryClasses(entry: any): string[] {
  if (!plainObject(entry)) return [];
  const raw = entry.additionalClasses;
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\s+/) : [];
  return items
    .filter((item) => typeof item === 'string' && /^[A-Za-z0-9_:-]{1,64}$/.test(item))
    .slice(0, EXTENSION_LIMIT);
}

/** Declarative view extension slots: match view type / js_class / model. */
export function admitViewExtensions(entries: Array<[string, any]>, scope: any = {}, env: any = null, limit = EXTENSION_LIMIT): any[] {
  if (!Array.isArray(entries)) return [];
  const wanted = plainObject(scope) ? scope : {};
  const admitted: any[] = [];
  entries.forEach(([key, entry]) => {
    if (admitted.length >= limit || !boundedKey(key) || !plainObject(entry)) return;
    const Component = boundedFunction(entry.Component);
    if (!Component) return;
    for (const dimension of ['viewType', 'jsClass', 'model']) {
      const value = entry[dimension];
      if (value === undefined || value === null || value === '*') continue;
      if (typeof value !== 'string' || value !== wanted[dimension]) return;
    }
    if (typeof entry.isDisplayed === 'function') {
      let visible = false;
      try { visible = Boolean(entry.isDisplayed(env, wanted)); } catch { return; }
      if (!visible) return;
    }
    const sequence = Number.isFinite(entry.sequence) ? entry.sequence : 50;
    admitted.push({ key, Component, props: plainObject(entry.props) ? entry.props : {}, sequence });
  });
  return admitted.sort((a, b) => a.sequence - b.sequence);
}

/** Overrides for named components: the last (highest sequence) wins. */
export function admitComponentOverrides(entries: Array<[string, any]>, limit = EXTENSION_LIMIT): any[] {
  if (!Array.isArray(entries)) return [];
  const admitted: any[] = [];
  entries.forEach(([key, entry]) => {
    if (admitted.length >= limit || !plainObject(entry)) return;
    const target = boundedKey(entry.target || key);
    const Component = boundedFunction(entry.Component);
    if (!target || !Component) return;
    const sequence = Number.isFinite(entry.sequence) ? entry.sequence : 50;
    admitted.push({ target, Component, sequence });
  });
  return admitted.sort((a, b) => a.sequence - b.sequence);
}

/** Pure merge of a component table; only existing names can be overridden. */
export function mergeComponentTable(table: Record<string, any>, overrides: Array<[string, any]>): Record<string, any> {
  const merged = plainObject(table) ? { ...table } : {};
  for (const override of admitComponentOverrides(overrides)) {
    if (Object.prototype.hasOwnProperty.call(merged, override.target)) merged[override.target] = override.Component;
  }
  return merged;
}

export function contractById(id: string): ExtensionContract | null {
  return EXTENSION_CONTRACTS.find((contract) => contract.id === id) || null;
}
export function contractsForCategory(category: any): ExtensionContract[] {
  if (typeof category !== 'string') return [];
  return EXTENSION_CONTRACTS.filter((contract) => contract.category === category);
}
export function contractsByLevel(level: any): ExtensionContract[] {
  if (level !== 'L1' && level !== 'L2' && level !== 'L3') return [];
  return EXTENSION_CONTRACTS.filter((contract) => contract.level === level);
}

/** Admit the detail of ACTION_MANAGER:UPDATE without reproducing Odoo's stack. */
export function admitActionManagerUpdate(detail: any, Component: any): any {
  if (!plainObject(detail) || typeof Component !== 'function') return null;
  if (Object.keys(detail).length === 0) {
    return { id: null, Component: null, componentProps: {}, fullscreen: false, clear: true };
  }
  if (!Number.isFinite(detail.id) || detail.id < 0) return null;
  const Candidate = boundedFunction(detail.Component);
  if (!Candidate || !Candidate.prototype || !(Candidate.prototype instanceof Component)) return null;
  return {
    id: detail.id,
    Component: Candidate,
    componentProps: plainObject(detail.componentProps) ? detail.componentProps : {},
    fullscreen: Boolean(detail.fullscreen),
    clear: false,
  };
}

/** Odoo `standardFieldProps` = {name, record, readonly?, id?}. */
export function standardFieldProps(record: any, name: any, options: any = {}): Record<string, any> | null {
  const fieldName = boundedKey(name);
  if (!fieldName || !record || (typeof record !== 'object' && typeof record !== 'function')) return null;
  const opts = plainObject(options) ? options : {};
  const props: Record<string, any> = { name: fieldName, record };
  if (opts.readonly !== undefined && opts.readonly !== null) props.readonly = Boolean(opts.readonly);
  const id = boundedKey(opts.id);
  if (id) props.id = id;
  return props;
}

/** Field component extractProps, bounded and failure-isolated. */
export function fieldExtractProps(entry: any, props: any): Record<string, any> {
  const extract = typeof entry === 'function'
    ? (typeof entry.extractProps === 'function' ? entry.extractProps : null)
    : (plainObject(entry) && typeof entry.extractProps === 'function' ? entry.extractProps : null);
  if (!extract) return {};
  let extracted: any = null;
  try { extracted = extract.call(entry, props); } catch { return {}; }
  if (!plainObject(extracted)) return {};
  return Object.fromEntries(Object.entries(extracted).slice(0, EXTENSION_LIMIT));
}

// ---- Bounded admission for the remaining contract surface ----------------------------

export function admitErrorHandlers(entries: Array<[string, any]>, limit = EXTENSION_LIMIT): Array<{ key: string; index: number; invoke: Function }> {
  if (!Array.isArray(entries)) return [];
  const admitted: Array<{ key: string; index: number; invoke: Function }> = [];
  entries.forEach(([key, entry], index) => {
    if (admitted.length >= limit || !boundedKey(key)) return;
    const invoke = boundedFunction(entry) || (plainObject(entry) && boundedFunction(entry.fn));
    if (invoke) admitted.push({ key, index, invoke });
  });
  return admitted;
}

export function runErrorHandlers(handlers: any[], error: any, env: any = null): { key: string; result: any } | null {
  if (!Array.isArray(handlers)) return null;
  for (const handler of handlers.slice(0, EXTENSION_LIMIT)) {
    if (!plainObject(handler) || typeof handler.invoke !== 'function') continue;
    let result: any = null;
    try { result = handler.invoke(error, env); } catch { continue; }
    if (result) return { key: handler.key, result };
  }
  return null;
}

export function admitErrorDialogs(entries: Array<[string, any]>, limit = EXTENSION_LIMIT): Array<{ key: string; Component: Function }> {
  if (!Array.isArray(entries)) return [];
  const admitted: Array<{ key: string; Component: Function }> = [];
  entries.forEach(([key, entry]) => {
    if (admitted.length >= limit || !boundedKey(key)) return;
    const Component = boundedFunction(entry) || (plainObject(entry) && boundedFunction(entry.Component));
    if (Component) admitted.push({ key, Component });
  });
  return admitted;
}

export function errorDialogFor(admitted: any[], error: any): Function | null {
  if (!Array.isArray(admitted)) return null;
  const name = typeof error === 'string' ? error
    : plainObject(error) && typeof error.name === 'string' ? error.name : '';
  if (!name) return null;
  const hit = admitted.find((entry) => plainObject(entry) && entry.key === name);
  return hit ? hit.Component : null;
}

export function admitShareTargetItems(entries: Array<[string, any]>, env: any = null, limit = EXTENSION_LIMIT): any[] {
  if (!Array.isArray(entries)) return [];
  const admitted: any[] = [];
  entries.forEach(([key, entry]) => {
    if (admitted.length >= limit || !boundedKey(key) || !plainObject(entry)) return;
    const Component = boundedFunction(entry.Component);
    if (!Component) return;
    if (typeof entry.isDisplayed === 'function') {
      let visible = false;
      try { visible = Boolean(entry.isDisplayed(env)); } catch { return; }
      if (!visible) return;
    }
    admitted.push({ key, Component, label: boundedText(entry.label), sequence: boundedSequence(entry.sequence) });
  });
  return admitted.sort((a, b) => a.sequence - b.sequence);
}

export function admitGroupConfigItems(entries: Array<[string, any]>, env: any = null, limit = EXTENSION_LIMIT): any[] {
  if (!Array.isArray(entries)) return [];
  const admitted: any[] = [];
  entries.forEach(([key, entry]) => {
    if (admitted.length >= limit || !plainObject(entry)) return;
    const label = boundedText(entry.label);
    const method = boundedFunction(entry.method);
    if (!label || !method) return;
    if (typeof entry.isVisible === 'function') {
      let visible = false;
      try { visible = Boolean(entry.isVisible(env)); } catch { return; }
      if (!visible) return;
    }
    admitted.push({
      key: boundedKey(key) || '', label, method,
      class: boundedText(entry.class), icon: boundedText(entry.icon),
      sequence: boundedSequence(entry.sequence),
    });
  });
  return admitted.sort((a, b) => a.sequence - b.sequence);
}

export function admitKanbanExamples(registry: any, model: string): string[] {
  const key = boundedKey(model);
  if (!key || !registry || typeof registry.get !== 'function') return [];
  let value: any = null;
  try { value = registry.get(key); } catch { return []; }
  const list = Array.isArray(value) ? value
    : plainObject(value) && Array.isArray(value.examples) ? value.examples : [];
  return list.filter((entry: any) => typeof entry === 'string' && entry.length <= 128).slice(0, EXTENSION_LIMIT);
}

export function admitSampleServer(registry: any, model: string): { key: string; invoke: Function } | null {
  const key = boundedKey(model);
  if (!key || !registry || typeof registry.get !== 'function') return null;
  let entry: any = null;
  try { entry = registry.get(key); } catch { return null; }
  const invoke = boundedFunction(entry) || (plainObject(entry) && boundedFunction(entry.invoke));
  return invoke ? { key, invoke } : null;
}

export function admitLazyComponents(registry: any, Component: any, limit = EXTENSION_LIMIT): Record<string, Function> {
  if (!registry || typeof registry.get !== 'function' || typeof Component !== 'function') return {};
  let entries: any = null;
  try { entries = registry.get(Component); } catch { return {}; }
  if (!plainObject(entries)) return {};
  const admitted: Record<string, Function> = {};
  for (const [key, value] of Object.entries(entries).slice(0, limit)) {
    if (!boundedKey(key)) continue;
    const lazy = boundedFunction(value) || (plainObject(value) && boundedFunction(value.Component));
    if (lazy) admitted[key] = lazy as Function;
  }
  return admitted;
}

export function admitPublicComponents(entries: Array<[string, any]>, allowedNames: string[] | null = null, limit = EXTENSION_LIMIT): Array<{ key: string; Component: Function }> {
  if (!Array.isArray(entries)) return [];
  const admitted: Array<{ key: string; Component: Function }> = [];
  entries.forEach(([key, entry]) => {
    if (admitted.length >= limit || !boundedKey(key)) return;
    if (Array.isArray(allowedNames) && !allowedNames.includes(key)) return;
    const Component = boundedFunction(entry) || (plainObject(entry) && boundedFunction(entry.Component));
    if (Component) admitted.push({ key, Component });
  });
  return admitted;
}

export function admitFormatters(entries: Array<[string, any]>, limit = EXTENSION_LIMIT): any[] {
  if (!Array.isArray(entries)) return [];
  const admitted: any[] = [];
  entries.forEach(([key, entry]) => {
    if (admitted.length >= limit || !boundedKey(key)) return;
    const invoke = boundedFunction(entry) || (plainObject(entry) && boundedFunction(entry.format));
    if (!invoke) return;
    admitted.push({
      key, invoke,
      extractOptions: plainObject(entry) ? boundedFunction(entry.extractOptions) : null,
    });
  });
  return admitted;
}

export function formatWithFormatter(admitted: any[], fieldType: any, value: any, options: any = {}): any {
  if (!Array.isArray(admitted) || typeof fieldType !== 'string') return null;
  const hit = admitted.find((entry) => plainObject(entry) && entry.key === fieldType);
  if (!hit || typeof hit.invoke !== 'function') return null;
  const opts = plainObject(options) ? { ...options } : {};
  if (hit.extractOptions) {
    let extracted: any = null;
    try { extracted = hit.extractOptions(opts); } catch { return null; }
    if (!plainObject(extracted)) return null;
    Object.assign(opts, Object.fromEntries(Object.entries(extracted).slice(0, EXTENSION_LIMIT)));
  }
  try { return hit.invoke(value, opts); } catch { return null; }
}

/** `subs`: bounded descr.props(viewProps, descr, config) with generic props
 *  taking priority over the descriptor's default button templates. */
export function viewDescriptorProps(viewProps: any, descriptor: any, config: any = {}): Record<string, any> {
  const base = plainObject(viewProps) ? { ...viewProps } : {};
  const admitted = admitViewDescriptor(descriptor);
  if (!admitted || !admitted.props) return base;
  let extra: any = null;
  try { extra = admitted.props(base, admitted, plainObject(config) ? config : {}); } catch { return base; }
  if (!plainObject(extra)) return base;
  const merged = { ...base, ...Object.fromEntries(Object.entries(extra).slice(0, EXTENSION_LIMIT)) };
  for (const key of ['buttonTemplate', 'buttonDialogTemplate']) {
    if (base[key] !== undefined) merged[key] = base[key];
  }
  return merged;
}

/** Subscriptions limited to the declared bus-event closed set (or an explicit allow-list). */
export function admitBusEvents(
  subscriptions: any,
  allowed: string[] = BUS_EVENT_NAMES as unknown as string[],
  limit = EXTENSION_LIMIT
): Array<{ name: string; invoke: Function }> {
  if (!plainObject(subscriptions)) return [];
  const names = new Set(
    (Array.isArray(allowed) ? allowed : []).filter((name): name is string => typeof name === 'string' && name.length > 0)
  );
  const admitted: Array<{ name: string; invoke: Function; order: number }> = [];
  let order = 0;
  for (const [name, invoke] of Object.entries(subscriptions)) {
    if (admitted.length >= limit) break;
    if (!names.has(name) || typeof invoke !== 'function') continue;
    admitted.push({ name, invoke, order: order++ });
  }
  return admitted
    .sort((a, b) => {
      const aRank = (BUS_EVENT_NAMES as readonly string[]).indexOf(a.name);
      const bRank = (BUS_EVENT_NAMES as readonly string[]).indexOf(b.name);
      const aOrder = aRank >= 0 ? aRank : BUS_EVENT_NAMES.length + a.order;
      const bOrder = bRank >= 0 ? bRank : BUS_EVENT_NAMES.length + b.order;
      return aOrder - bOrder;
    })
    .map(({ name, invoke }) => ({ name, invoke }));
}

export function admitClearUncommittedCallbacks(entries: Array<[string, any]>, limit = EXTENSION_LIMIT): Array<{ key: string; invoke: Function }> {
  if (!Array.isArray(entries)) return [];
  const admitted: Array<{ key: string; invoke: Function }> = [];
  entries.forEach(([key, invoke]) => {
    if (admitted.length >= limit || typeof invoke !== 'function') return;
    admitted.push({ key: boundedKey(key) || '', invoke });
  });
  return admitted;
}

/** Reverse lookup of a client action from URL state (contains / path / tag). */
export function clientActionFromState(registry: any, state: any): any {
  if (!registry || !plainObject(state)) return null;
  const raw = typeof state.action === 'string' ? state.action : '';
  if (!raw) return null;
  let tag = '';
  if (typeof registry.contains === 'function') {
    let hit = false;
    try { hit = Boolean(registry.contains(raw)); } catch { hit = false; }
    if (hit) tag = boundedKey(raw) || '';
  }
  if (!tag && typeof registry.getEntries === 'function') {
    let entries: any = null;
    try { entries = registry.getEntries(); } catch { entries = null; }
    if (Array.isArray(entries)) {
      const found = entries.slice(0, EXTENSION_LIMIT).find(([, entry]: [string, any]) => plainObject(entry) && entry.path === raw);
      if (found) tag = boundedKey(found[0]) || '';
    }
  }
  if (!tag) return null;
  const context = plainObject(state.context) ? { ...state.context } : {};
  if (Number.isFinite(state.active_id)) context.active_id = state.active_id;
  if (Array.isArray(state.active_ids)) {
    context.active_ids = state.active_ids.filter((id: any) => Number.isFinite(id)).slice(0, EXTENSION_LIMIT);
  }
  return { type: 'ir.actions.client', tag, params: state, context };
}

/** Standard props a native/third-party Controller receives. */
export const STANDARD_VIEW_PROPS = Object.freeze([
  'Model', 'Renderer', 'Compiler', 'buttonTemplate', 'buttonDialogTemplate', 'archInfo',
]);

export function viewArchInfo(viewProps: any, descriptor: any, config: any = {}): any {
  const admitted = admitViewDescriptor(descriptor);
  const props = plainObject(viewProps) ? viewProps : {};
  const scope = plainObject(config) ? config : {};
  const source = plainObject(props.archInfo) ? props.archInfo
    : plainObject(scope.archInfo) ? scope.archInfo : {};
  return {
    arch: typeof source.arch === 'string' ? source.arch : '',
    activeActions: plainObject(source.activeActions)
      ? Object.fromEntries(Object.entries(source.activeActions).slice(0, EXTENSION_LIMIT)) : {},
    fields: plainObject(source.fields)
      ? Object.fromEntries(Object.entries(source.fields).slice(0, EXTENSION_LIMIT)) : {},
    type: admitted ? admitted.type : '',
  };
}

export function standardViewProps(viewProps: any, descriptor: any, config: any = {}): any {
  const base = plainObject(viewProps) ? { ...viewProps } : {};
  const admitted = admitViewDescriptor(descriptor);
  if (!admitted) return base;
  const props = {
    Model: admitted.Model || null,
    Renderer: admitted.Renderer || null,
    Compiler: admitted.Compiler || null,
    buttonTemplate: admitted.buttonTemplate || null,
    buttonDialogTemplate: admitted.buttonDialogTemplate || null,
    archInfo: viewArchInfo(base, admitted, config),
  };
  return { ...props, ...base, archInfo: props.archInfo };
}

/** Closed config scope exposed to a hosted Controller. */
export function controllerConfig(scope: any = {}): any {
  const value = plainObject(scope) ? scope : {};
  return Object.freeze({
    breadcrumbs: Array.isArray(value.breadcrumbs) ? value.breadcrumbs.slice(0, EXTENSION_LIMIT) : [],
    getDisplayName: boundedFunction(value.getDisplayName),
    historyBack: boundedFunction(value.historyBack),
    isReloadingController: boundedFunction(value.isReloadingController),
  });
}

export function viewControllerContract(descriptor: any, viewProps: any, config: any = {}): any {
  const admitted = admitViewDescriptor(descriptor);
  if (!admitted) return null;
  const base = plainObject(viewProps) ? { ...viewProps } : {};
  const scope = plainObject(config) ? config : {};
  const merged = viewDescriptorProps(base, admitted, scope);
  const props = standardViewProps(merged, admitted, scope);
  const cfg = controllerConfig(scope);
  return {
    type: admitted.type,
    Controller: admitted.Controller,
    Renderer: admitted.Renderer,
    props: { ...props, config: cfg },
    config: cfg,
  };
}

export async function runClearUncommittedCallbacks(
  callbacks: any[],
  limit = EXTENSION_LIMIT
): Promise<{ ok: boolean; count: number; index?: number; error?: any; reason?: 'declined' | 'error' }> {
  if (!Array.isArray(callbacks)) return { ok: true, count: 0 };
  const entries = callbacks.slice(0, limit);
  let count = 0;
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    if (!plainObject(entry) || typeof entry.invoke !== 'function') continue;
    try {
      const result = await entry.invoke();
      if (result === false) return { ok: false, count, index, reason: 'declined' };
    } catch (error) {
      return { ok: false, count, index, reason: 'error', error };
    }
    count += 1;
  }
  return { ok: true, count };
}

/** Bounded path || id || tag recovery for client action URL state. */
export function clientActionStateUrl(action: any, state: any = {}): any {
  const a = plainObject(action) ? action : {};
  const s = plainObject(state) ? state : {};
  const key = typeof a.path === 'string' ? boundedKey(a.path)
    : Number.isFinite(a.id) ? String(a.id)
    : typeof a.tag === 'string' ? boundedKey(a.tag) : '';
  if (!key) return null;
  return { key, params: s, action: { ...a, path: typeof a.path === 'string' ? a.path : key } };
}
