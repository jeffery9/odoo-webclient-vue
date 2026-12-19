import { describe, test, expect } from 'vitest';
import {
  EXTENSION_LIMIT,
  EXTENSION_CONTRACTS,
  BUS_EVENT_NAMES,
  CLIENT_ACTION_TARGETS,
  VIEW_DESCRIPTOR_KEYS,
  contractById,
  contractsByLevel,
  admitActionHandlers,
  admitReportHandlers,
  viewSubType,
  viewRootClasses,
  admitViewDescriptor,
  fieldRegistryKeys,
  admitFieldEntry,
  clientActionContract,
  clientActionFromState,
  viewDescriptorProps,
  admitBusEvents,
  clientActionStateUrl,
  admitSearchQuery,
  actionDialogInfo,
  viewTypeFor,
  admitController,
  controllerForAction,
  pushController,
  popController,
  currentController,
  breadcrumbsFor,
  controllerState,
  admitControllerState,
  actionServiceContract,
  codeFieldMode,
  fieldKind,
  fieldRequestedWidget,
  fieldWidgetKeyCandidates,
  widgetAcceptsKind,
  resolveFieldWidgetEntry,
} from '../../src/extensions/index.js';

describe('Extension contract admission', () => {
  test('exposes the declared extension contract table and event closed set', () => {
    expect(EXTENSION_LIMIT).toBe(64);
    expect(EXTENSION_CONTRACTS.length).toBeGreaterThanOrEqual(39);
    expect(contractById('K31')?.level).toBe('L2');
    expect(contractsByLevel('L1').length).toBeGreaterThan(0);
    expect(BUS_EVENT_NAMES).toContain('ACTION_MANAGER:UPDATE');
    expect(BUS_EVENT_NAMES).toContain('CLEAR-UNCOMMITTED-CHANGES');
    expect(CLIENT_ACTION_TARGETS).toContain('new');
    expect(VIEW_DESCRIPTOR_KEYS).toContain('Controller');
  });

  test('admits action and report handlers by type or wildcard', () => {
    const fn = () => null;
    const entries: Array<[string, any]> = [
      ['ir.actions.act_window', fn],
      ['*', fn],
      ['ir.actions.client', 'not-a-function'],
    ];
    const admitted = admitActionHandlers(entries, 'ir.actions.report');
    expect(admitted.map((entry) => entry.key)).toEqual(['*']);
    expect(admitActionHandlers(entries, 'ir.actions.act_window').length).toBe(2);
    expect(admitReportHandlers([['qweb-pdf', fn], ['bad', 1]])).toEqual([{ key: 'qweb-pdf', invoke: fn }]);
  });

  test('resolves view subtype and root classes in Odoo precedence order', () => {
    expect(viewSubType({ js_class: 'sale_order_form' }, { jsClass: 'other', type: 'form' })).toBe('sale_order_form');
    expect(viewSubType({}, { jsClass: 'other', type: 'form' })).toBe('other');
    expect(viewSubType({}, { type: 'form' })).toBe('form');
    expect(viewRootClasses({ js_class: 'sale_order_list', class: 'o_extra' }, 'list', 'o_view_controller', '', () => true))
      .toBe('o_view_controller o_list_view o_sale_order_list_view o_extra');
    expect(viewRootClasses({ js_class: 'unknown_class' }, 'list', '', '', (name) => name === 'list'))
      .toBe('o_list_view');
  });

  test('validates view descriptors and controller props bounded to declared keys', () => {
    const Controller = () => null;
    const Renderer = () => null;
    const descriptor = {
      type: 'list',
      Controller,
      Renderer,
      buttonTemplate: 'web.ViewButton',
      props: () => ({ extra: 1, buttonTemplate: 'overridden' }),
    };
    const admitted = admitViewDescriptor(descriptor, ['list', 'form']);
    expect(admitted.type).toBe('list');
    expect(admitted.Controller).toBe(Controller);
    expect(admitted.buttonTemplate).toBe('web.ViewButton');
    expect(admitViewDescriptor({ type: 'bad!' }, ['list'])).toBeNull();
    expect(admitViewDescriptor({ type: 'form' })).toBeNull();

    const merged = viewDescriptorProps({ buttonTemplate: 'generic' }, descriptor);
    expect(merged.extra).toBe(1);
    expect(merged.buttonTemplate).toBe('generic');
  });

  test('resolves field widget keys with js_class, view and fallback order', () => {
    const keys = fieldRegistryKeys('char', 'many2many_tags', 'form', 'sale_form');
    expect(keys).toEqual([
      'sale_form.many2many_tags', 'form.many2many_tags', 'many2many_tags',
      'sale_form.char', 'form.char', 'char',
    ]);

    const rejected = admitBusEvents({
      'ACTION_MANAGER:UPDATE': 'not-a-function',
      'NOT_A_BUS_EVENT': () => null,
    } as any);
    expect(rejected).toEqual([]);

    const handlers = admitBusEvents({
      'CLEAR-CACHES': () => null,
      'ACTION_MANAGER:UPDATE': () => null,
    });
    expect(handlers.map((entry) => entry.name)).toEqual(['ACTION_MANAGER:UPDATE', 'CLEAR-CACHES']);
  });

  test('admits field entries and resolves field widgets polymorphically', () => {
    const Component = () => null;
    const registry = {
      contains: (key: string) => key === 'form.many2many_tags' || key === 'char',
      get: (key: string) => (key === 'form.many2many_tags' ? { component: Component } : () => null),
    };
    expect(admitFieldEntry(registry, fieldRegistryKeys('many2many', 'many2many_tags', 'form', ''))?.key)
      .toBe('form.many2many_tags');

    expect(codeFieldMode({ options: { mode: 'xml' } })).toBe('qweb');
    expect(codeFieldMode({ options: { mode: 'evil' } })).toBe('text');
    expect(fieldKind({ kind: 'integer' })).toBe('integer');
    expect(fieldRequestedWidget({ kind: 'many2many', widget: 'many2many_tags' })).toBe('many2many_tags');
    expect(widgetAcceptsKind({ kinds: ['many2many'] }, 'many2many')).toBe(true);
    expect(widgetAcceptsKind({ kinds: ['integer'] }, 'char')).toBe(false);
    expect(widgetAcceptsKind({}, 'char')).toBe(true);

    expect(fieldWidgetKeyCandidates({ kind: 'many2many', widget: 'many2many_tags' }, 'form', 'sale_form')).toEqual([
      'sale_form.many2many_tags', 'form.many2many_tags', 'many2many_tags',
      'sale_form.many2many', 'form.many2many', 'many2many',
      'sale_form.char', 'form.char', 'char',
    ]);

    const hit = resolveFieldWidgetEntry(
      { kind: 'many2many', widget: 'many2many_tags' },
      'form',
      (key) => (key === 'many2many_tags' ? { component: Component, kinds: ['many2many'] } : undefined)
    );
    expect(hit.key).toBe('many2many_tags');
    expect(hit.widget.component).toBe(Component);

    // Incompatible explicit widget falls back to the field type default.
    const fallback = resolveFieldWidgetEntry(
      { kind: 'char', widget: 'progressbar' },
      'form',
      (key) => (key === 'progressbar' ? { component: Component, kinds: ['integer'] } : key === 'char' ? { component: Component } : undefined)
    );
    expect(fallback.key).toBe('char');
  });

  test('normalizes client action contracts and URL state', () => {
    class BaseComponent {}
    class ClientAction extends BaseComponent {
      static displayName = 'Client Action';
      static path = 'client_action_path';
      static target = 'current';
      static extractProps(action: any) { return { fromAction: action.id }; }
    }
    const contract = clientActionContract(ClientAction, { id: 7, params: { p: 1 } }, BaseComponent);
    expect(contract.kind).toBe('component');
    expect(contract.Component).toBe(ClientAction);
    expect(contract.props).toMatchObject({ fromAction: 7, p: 1, actionId: 7 });
    expect(contract.displayName).toBe('Client Action');

    const byPath = {
      contains: () => false,
      getEntries: () => [['my.tag', { path: 'my_path' }]],
    };
    const resolved = clientActionFromState(byPath, { action: 'my_path', active_id: 5 });
    expect(resolved.tag).toBe('my.tag');
    expect(resolved.context.active_id).toBe(5);

    const stateUrl = clientActionStateUrl({ type: 'ir.actions.client', tag: 'my.tag', path: 'my_path' }, { active_id: 5 });
    expect(stateUrl.key).toBe('my_path');
    expect(stateUrl.action.path).toBe('my_path');
  });

  test('computes dialog info and action controller stack', () => {
    const info = actionDialogInfo({
      type: 'ir.actions.act_window',
      target: 'new',
      name: 'Create Partner',
      context: { dialog_size: 'large' },
      res_model: 'res.partner',
    }, { dialog_size: 'small' });
    expect(info).toMatchObject({ title: 'Create Partner', size: 'lg', header: true, footer: true, bodyClass: 'o_act_window' });
    expect(actionDialogInfo({ type: 'ir.actions.act_window', target: 'current' })).toBeNull();

    expect(admitSearchQuery({ search: 'abc', unknown: 1, search_filters: 'x' })).toEqual({ search: 'abc', search_filters: 'x' });
    expect(viewTypeFor({ view_mode: 'kanban,tree,form' })).toBe('kanban');
    expect(viewTypeFor({ views: [[false, 'form']] })).toBe('form');

    const action = { id: 10, type: 'ir.actions.act_window', name: 'Partners', res_model: 'res.partner', views: [[false, 'list']] };
    const controller = controllerForAction(action, { sequence: 1 });
    expect(controller.title).toBe('Partners');
    expect(controller.viewType).toBe('list');
    expect(admitController({ id: 'x', action })).toMatchObject({ id: 'x', title: 'Partners' });
    expect(admitController(null)).toBeNull();

    let stack = pushController([], controller);
    stack = pushController(stack, controllerForAction({ ...action, id: 11, name: 'Form', res_id: 5 }, { sequence: 2 }));
    expect(stack.length).toBe(2);
    expect(breadcrumbsFor(stack).map((bc) => bc.title)).toEqual(['Partners', 'Form']);
    expect(currentController(stack).action.id).toBe(11);
    const popped = popController(stack);
    expect(popped.stack.length).toBe(1);
    expect(popped.controller.action.id).toBe(11);

    expect(controllerState(controller)).toEqual({ action: '10', viewType: 'list', resId: null });
    expect(admitControllerState({ action: '10', viewType: 'form', resId: 5 })).toEqual({ action: '10', viewType: 'form', resId: 5 });
    expect(admitControllerState({ action: 'bad action', viewType: 'form' })).toBeNull();

    const service = { doAction() {}, doActionButton() {}, loadAction() {} };
    expect(actionServiceContract(service).missing).toEqual(['loadState', 'restore', 'switchView']);
  });
});
