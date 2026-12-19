import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { RPCClient, OdooAccessError, OdooValidationError } from '../../src/rpc/client.js';

describe('Odoo RPC Client & Batching', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('should execute standard single call_kw RPC request', async () => {
    const mockResponse = {
      jsonrpc: '2.0',
      id: 1,
      result: { name: 'Administrator', id: 2 }
    };

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockResponse
    });

    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const result = await client.call('res.users', 'read', [[2]], { fields: ['name'] });

    expect(result).toEqual({ name: 'Administrator', id: 2 });
    expect(fetch).toHaveBeenCalledTimes(1);

    const [url, options] = (fetch as any).mock.calls[0];
    expect(url).toBe('http://localhost:8069/web/dataset/call_kw');

    const body = JSON.parse(options.body);
    expect(body).toEqual({
      jsonrpc: '2.0',
      method: 'call',
      id: expect.any(Number),
      params: {
        model: 'res.users',
        method: 'read',
        args: [[2]],
        kwargs: { fields: ['name'] }
      }
    });
  });

  test('should call Odoo call_button route with model method path and params', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ jsonrpc: '2.0', id: 1, result: { type: 'ir.actions.act_window_close' } }),
    });

    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const result = await client.callButton('sale.order', 'action_confirm', [[42]], { context: { active_id: 42 } });

    expect(result).toEqual({ type: 'ir.actions.act_window_close' });
    const [url, options] = (fetch as any).mock.calls[0];
    expect(url).toBe('http://localhost:8069/web/dataset/call_button/sale.order/action_confirm');
    const body = JSON.parse(options.body);
    expect(body.params).toEqual({
      model: 'sale.order',
      method: 'action_confirm',
      args: [[42]],
      kwargs: { context: { active_id: 42 } },
    });
  });

  test('should load actions by xmlid/path string and run server actions', async () => {
    (fetch as any)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ jsonrpc: '2.0', id: 1, result: { id: 5, type: 'ir.actions.act_window' } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ jsonrpc: '2.0', id: 2, result: { type: 'ir.actions.act_window_close' } }) });

    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const action = await client.loadAction('sale.action_orders', { active_id: 2 });
    expect(action.id).toBe(5);

    const runResult = await client.runAction(9, { active_id: 2 });
    expect(runResult.type).toBe('ir.actions.act_window_close');

    const [loadUrl, loadOptions] = (fetch as any).mock.calls[0];
    expect(loadUrl).toBe('http://localhost:8069/web/action/load');
    expect(JSON.parse(loadOptions.body).params).toEqual({
      action_id: 'sale.action_orders',
      context: { active_id: 2 },
    });
    const [runUrl, runOptions] = (fetch as any).mock.calls[1];
    expect(runUrl).toBe('http://localhost:8069/web/action/run');
    expect(JSON.parse(runOptions.body).params).toEqual({
      action_id: 9,
      context: { active_id: 2 },
    });
  });

  test('should batch multiple concurrent requests into a single HTTP POST', async () => {
    (fetch as any).mockImplementationOnce(async (url: string, options: any) => {
      const requests = JSON.parse(options.body);
      const mockBatchResponse = requests.map((req: any, index: number) => ({
        jsonrpc: '2.0',
        id: req.id,
        result: index === 0 ? 'value_a' : 'value_b'
      }));
      return {
        ok: true,
        json: async () => mockBatchResponse
      };
    });

    const client = new RPCClient({ endpoint: 'http://localhost:8069', batch: true });

    // Trigger two requests in the same microtask tick
    const promiseA = client.call('res.partner', 'name_get', [[1]], {});
    const promiseB = client.call('res.partner', 'name_get', [[2]], {});

    const [resA, resB] = await Promise.all([promiseA, promiseB]);

    expect(resA).toBe('value_a');
    expect(resB).toBe('value_b');

    // Only one HTTP request should have been made
    expect(fetch).toHaveBeenCalledTimes(1);

    const [, options] = (fetch as any).mock.calls[0];
    const body = JSON.parse(options.body);

    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBe(2);
    expect(body[0].params.args).toEqual([[1]]);
    expect(body[1].params.args).toEqual([[2]]);
  });

  test('should support high-level ORM helper shortcuts', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });

    // 1. read
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ jsonrpc: '2.0', id: 1, result: [{ id: 5, name: 'Partner 5' }] })
    });
    const partners = await client.read('res.partner', [5], ['name']);
    expect(partners).toEqual([{ id: 5, name: 'Partner 5' }]);

    // 2. create
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ jsonrpc: '2.0', id: 2, result: 10 })
    });
    const newId = await client.create('res.partner', { name: 'New Partner' });
    expect(newId).toBe(10);
  });

  test('should map server errors to typed client-side Odoo exceptions', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });

    // Simulate standard Odoo AccessError response structure
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        error: {
          code: 200,
          message: 'Odoo Server Error',
          data: {
            name: 'odoo.exceptions.AccessError',
            message: 'Document type: Partner, Operation: read'
          }
        }
      })
    });

    await expect(client.read('res.partner', [5], [])).rejects.toThrow(OdooAccessError);
  });

  test('should inject csrf_token inside request params when csrfToken is set', async () => {
    const mockResponse = {
      jsonrpc: '2.0',
      id: 1,
      result: { success: true }
    };

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockResponse
    });

    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    client.setCSRFToken('test_csrf_token_12345');
    
    await client.request('/web/dataset/call_kw', { model: 'res.users', method: 'read' });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [, options] = (fetch as any).mock.calls[0];
    const body = JSON.parse(options.body);

    expect(body.params.csrf_token).toBe('test_csrf_token_12345');
  });

  test('should trigger onWarning callback when standard warning envelope is in response result', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const warningSpy = vi.fn();
    client.onWarning = warningSpy;

    const mockResponse = {
      jsonrpc: '2.0',
      id: 1,
      result: {
        value: { name: 'New value' },
        warning: { title: 'Invalid quantity', message: 'You cannot sell negative quantities.' }
      }
    };

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => mockResponse
    });

    const result = await client.call('sale.order.line', 'onchange', [], {});
    expect(result.value).toEqual({ name: 'New value' });
    expect(warningSpy).toHaveBeenCalledTimes(1);
    expect(warningSpy).toHaveBeenCalledWith({
      title: 'Invalid quantity',
      message: 'You cannot sell negative quantities.'
    });
  });

  test('should trigger onWarning callback in batch flush loop', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069', batch: true });
    const warningSpy = vi.fn();
    client.onWarning = warningSpy;

    (fetch as any).mockImplementationOnce(async (url: string, options: any) => {
      const requests = JSON.parse(options.body);
      const mockBatchResponse = requests.map((req: any, index: number) => ({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          value: { id: index + 1 },
          warning: index === 0 ? { title: 'Batch Warn', message: 'Warning Message' } : null
        }
      }));
      return {
        ok: true,
        json: async () => mockBatchResponse
      };
    });

    const promiseA = client.call('res.partner', 'write', [[1], {}], {});
    const promiseB = client.call('res.partner', 'write', [[2], {}], {});

    await Promise.all([promiseA, promiseB]);

    expect(warningSpy).toHaveBeenCalledTimes(1);
    expect(warningSpy).toHaveBeenCalledWith({
      title: 'Batch Warn',
      message: 'Warning Message'
    });
  });

  test('should unwrap JSON-RPC envelopes and surface errors and warnings on GET requests', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const warningSpy = vi.fn();
    client.onWarning = warningSpy;

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ lang: 'en_US', modules: {} })
    });
    expect(await client.loadTranslations('en_US')).toEqual({ lang: 'en_US', modules: {} });

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: {
          root: { children: [] },
          warning: { title: 'GET Warn', message: 'Careful' }
        }
      })
    });
    expect(await client.loadMenus()).toEqual({
      root: { children: [] },
      warning: { title: 'GET Warn', message: 'Careful' }
    });
    expect(warningSpy).toHaveBeenCalledWith({ title: 'GET Warn', message: 'Careful' });

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        jsonrpc: '2.0',
        id: 2,
        error: {
          code: 100,
          message: 'Access denied',
          data: { name: 'odoo.exceptions.AccessError', message: 'Not allowed' }
        }
      })
    });
    await expect(client.loadMenus()).rejects.toThrow(OdooAccessError);
  });

  test('should include response body in HTTP error messages', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    (fetch as any).mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => 'Traceback: backend exploded'
    });

    await expect(client.request('/web/action/load', { action_id: 1 })).rejects.toThrow(
      /HTTP Error: 500 - Traceback: backend exploded/
    );
  });

  test('should preserve raw views and legacy aliases from loadViews', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const rawViews = {
      list: { arch: '<tree><field name="name"/></tree>' },
      form: { arch: '<form><field name="name"/></form>' }
    };
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: { views: rawViews, models: { 'res.partner': { fields: { name: { type: 'char' } } } } }
      })
    });

    const response = await client.loadViews('res.partner', [[false, 'tree'], [false, 'form']]);
    expect(response.views).toEqual(rawViews);
    expect(response.fields_views.list).toBe(rawViews.list);
    expect(response.fields_views.tree).toBe(rawViews.list);
    expect(response.fields_views.form).toBe(rawViews.form);
    expect(response.models['res.partner'].fields.name.type).toBe('char');
    const body = JSON.parse((fetch as any).mock.calls[0][1].body);
    expect(body.params.kwargs.views).toEqual([[false, 'list'], [false, 'form']]);
  });
});
