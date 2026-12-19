import { describe, test, expect, vi } from 'vitest';
import { HashRouter, parseOdooLocation, buildOdooPath } from '../../src/action/router.js';

describe('Odoo Hash Router Sync', () => {
  test('should parse active parameters from standard Odoo URL hashes', () => {
    const mockLocation = { hash: '#action=sale.order&id=42&view_type=form' };
    const router = new HashRouter(mockLocation);

    const params = router.getParams();
    expect(params).toEqual({
      action: 'sale.order',
      id: '42',
      view_type: 'form'
    });
  });

  test('should serialize action state parameters to URL hash format', () => {
    const mockLocation = { hash: '' };
    const router = new HashRouter(mockLocation);

    router.setParams({
      action: 'res.partner',
      view_type: 'list',
      limit: 80
    });

    expect(mockLocation.hash).toBe('#action=res.partner&view_type=list&limit=80');
  });

  test('should support register change listener for hash/popstate updates', () => {
    const mockLocation = { hash: '#action=sale.order' };
    const router = new HashRouter(mockLocation);

    const spy = vi.fn();
    router.onNavigate(spy);

    // Simulate location hash change
    mockLocation.hash = '#action=res.partner&id=10';
    router.triggerNavigate();

    expect(spy).toHaveBeenCalledWith({
      action: 'res.partner',
      id: '10'
    });
  });
});

describe('Odoo 20 path router', () => {
  test('parses numeric, xmlid, path and model deep links', () => {
    expect(parseOdooLocation('/odoo/action-67')).toMatchObject({ action: 67 });
    expect(parseOdooLocation('/odoo/action-base.action_res_users')).toMatchObject({
      action: 'base.action_res_users'
    });
    expect(parseOdooLocation('/odoo/users')).toMatchObject({ action: 'users' });
    expect(parseOdooLocation('/odoo/res.users')).toMatchObject({ model: 'res.users' });
    expect(parseOdooLocation('/odoo/m-website')).toMatchObject({ model: 'website' });
    expect(parseOdooLocation('/scoped_app/action-67/2')).toMatchObject({ action: 67, resId: 2 });
    expect(parseOdooLocation('/odoo/action-67/new')).toMatchObject({ action: 67, resId: 'new' });
    expect(parseOdooLocation('/odoo/5/action-67/3')).toMatchObject({
      action: 67,
      activeId: 5,
      resId: 3
    });
    expect(parseOdooLocation('/odoo/action-67', '?menu_id=9&view_type=kanban')).toMatchObject({
      action: 67,
      menuId: '9',
      viewType: 'kanban'
    });
  });

  test('parses legacy /web hash state', () => {
    expect(
      parseOdooLocation('/web', '', '#action=base.action_res_users&id=2&view_type=form')
    ).toMatchObject({ action: 'base.action_res_users', resId: 2, viewType: 'form' });
    expect(parseOdooLocation('/web', '', '#action=67&view_type=list')).toMatchObject({
      action: 67
    });
    expect(parseOdooLocation('/web', '', '#view_type=form&model=res.partner')).toMatchObject({
      model: 'res.partner',
      resId: 'new'
    });
    expect(parseOdooLocation('/web')).toMatchObject({ params: {} });
    expect(parseOdooLocation('/web', '', '#section')).toMatchObject({ params: {} });
  });

  test('builds canonical Odoo paths', () => {
    expect(buildOdooPath({ action: 67 })).toBe('/odoo/action-67');
    expect(buildOdooPath({ action: 'base.action_res_users' })).toBe(
      '/odoo/action-base.action_res_users'
    );
    expect(buildOdooPath({ action: 'users' })).toBe('/odoo/users');
    expect(buildOdooPath({ action: 67, resId: 2 })).toBe('/odoo/action-67/2');
    expect(buildOdooPath({ action: 67, resId: 'new' })).toBe('/odoo/action-67/new');
    expect(buildOdooPath({ model: 'res.users' })).toBe('/odoo/res.users');
    expect(buildOdooPath({ model: 'website' })).toBe('/odoo/m-website');
    expect(buildOdooPath({ action: 67, resId: 2, prefix: 'scoped_app' })).toBe(
      '/scoped_app/action-67/2'
    );
    expect(buildOdooPath({})).toBe('/odoo');
  });

  test('round-trips built paths through the parser', () => {
    const cases = [
      { action: 67 },
      { action: 67, resId: 2 },
      { action: 67, resId: 'new' as const },
      { model: 'res.users' },
      { model: 'res.users', resId: 2 },
      { action: 'base.action_res_users' }
    ];
    for (const state of cases) {
      expect(parseOdooLocation(buildOdooPath(state))).toMatchObject(state);
    }
    expect(buildOdooPath({ activeId: 5 })).toBe('/odoo/5');
    expect(parseOdooLocation('/odoo/5')).toMatchObject({ activeId: 5 });
    expect(parseOdooLocation(buildOdooPath({ activeId: 5, action: 67 }))).toMatchObject({
      activeId: 5,
      action: 67
    });
  });

  test('handles malformed percent-encoding and unsafe query keys without throwing', () => {
    const parsed = parseOdooLocation(
      '/odoo/action-67',
      '?menu_id=%E0%A4%A&view_type=form&__proto__=polluted',
      '#id=%E0%A4%A&constructor=bad'
    );
    expect(parsed.action).toBe(67);
    expect(parsed.viewType).toBe('form');
    expect(parsed.params.menu_id).toBe('%E0%A4%A');
    expect(Object.prototype.hasOwnProperty.call(parsed.params, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsed.params, 'constructor')).toBe(false);
    expect(({} as any).polluted).toBeUndefined();

    const router = new HashRouter({ hash: '#action=%E0%A4%A&id=%&__proto__=x' });
    expect(router.getParams()).toEqual({ action: '%E0%A4%A', id: '%' });
    expect(({} as any).polluted).toBeUndefined();
  });

  test('removes browser hashchange listener on dispose', () => {
    const listeners = new Map<string, Function>();
    const fakeWindow = {
      addEventListener: vi.fn((name: string, fn: Function) => listeners.set(name, fn)),
      removeEventListener: vi.fn((name: string, fn: Function) => {
        if (listeners.get(name) === fn) listeners.delete(name);
      }),
    };
    vi.stubGlobal('window', fakeWindow);
    try {
      const router = new HashRouter({ hash: '#action=1' });
      expect(fakeWindow.addEventListener).toHaveBeenCalledWith('hashchange', expect.any(Function));
      const handler = listeners.get('hashchange');
      expect(handler).toBeTypeOf('function');
      router.dispose();
      expect(fakeWindow.removeEventListener).toHaveBeenCalledWith('hashchange', handler);
      expect(listeners.has('hashchange')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
