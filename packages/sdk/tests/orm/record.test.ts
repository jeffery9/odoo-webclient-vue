import { describe, test, expect, vi, beforeEach } from 'vitest';
import { RecordProxy } from '../../src/orm/record.js';
import { RPCClient } from '../../src/rpc/client.js';

describe('Odoo Reactive Record Proxy & Transaction Cache', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  test('should read standard pristine field values', () => {
    const pristineData = { id: 42, name: 'OBD2 Scanner', price: 99.9 };
    const record = new RecordProxy('product.product', pristineData);

    // Read through proxy getters
    expect(record.get('name')).toBe('OBD2 Scanner');
    expect(record.get('price')).toBe(99.9);
    expect(record.isDirty).toBe(false);
  });

  test('should trap field writes, accumulate in dirty changes, and support discard', () => {
    const pristineData = { id: 42, name: 'OBD2 Scanner', price: 99.9 };
    const record = new RecordProxy('product.product', pristineData);

    // Write fields
    record.set('name', 'Premium OBD2 Scanner');
    
    expect(record.isDirty).toBe(true);
    expect(record.get('name')).toBe('Premium OBD2 Scanner'); // should return dirty value
    expect(record.get('price')).toBe(99.9); // should return unchanged pristine value
    expect(record.changes).toEqual({ name: 'Premium OBD2 Scanner' });

    // Discard/rollback changes
    record.discard();
    expect(record.isDirty).toBe(false);
    expect(record.get('name')).toBe('OBD2 Scanner'); // rolled back
    expect(record.changes).toEqual({});
  });

  test('should save changes to Odoo server using RPCClient', async () => {
    // Mock standard Odoo write response (returns true on success)
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ jsonrpc: '2.0', id: 1, result: true })
    });

    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const pristineData = { id: 42, name: 'OBD2 Scanner', price: 99.9 };
    const record = new RecordProxy('product.product', pristineData, client);

    record.set('name', 'Premium OBD2 Scanner');
    
    await record.save();

    expect(record.isDirty).toBe(false);
    expect(record.get('name')).toBe('Premium OBD2 Scanner'); // pristine data is now updated
    expect(record.changes).toEqual({});
    
    expect(fetch).toHaveBeenCalledTimes(1);
    const [, options] = (fetch as any).mock.calls[0];
    const body = JSON.parse(options.body);
    expect(body.params.method).toBe('write');
    expect(body.params.args).toEqual([[42], { name: 'Premium OBD2 Scanner' }]);
  });

  test('should fallback correctly for display_name according to Odoo convention', () => {
    // 1. pristine display_name exists
    const rec1 = new RecordProxy('res.partner', { id: 10, display_name: 'Mitchell Admin', name: 'Mitchell' });
    expect(rec1.get('display_name')).toBe('Mitchell Admin');

    // 2. display_name missing, fallback to name
    const rec2 = new RecordProxy('res.partner', { id: 11, name: 'Marc Demo' });
    expect(rec2.get('display_name')).toBe('Marc Demo');

    // 3. both missing, fallback to (model_name, id)
    const rec3 = new RecordProxy('purchase.order', { id: 42 });
    expect(rec3.get('display_name')).toBe('(purchase.order, 42)');

    // 4. new record with both missing, fallback to (model_name, new)
    const rec4 = new RecordProxy('purchase.order', {});
    expect(rec4.get('display_name')).toBe('(purchase.order, new)');
  });

  test('should fetch a single record by id through read() and merge it into pristine data', async () => {
    (fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: [{ id: 91, model: 'res.partner', name: 'Contact', explanation: 'Foundational model' }]
      })
    });
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const record = new RecordProxy('ir.model', { id: 91 }, client);
    record.set('name', 'dirty');

    await record.read({ lang: 'en_US' }, ['id', 'model', 'name', 'explanation']);

    expect(record.get('name')).toBe('Contact');
    expect(record.get('model')).toBe('res.partner');
    expect(record.isDirty).toBe(false);
    const [, options] = (fetch as any).mock.calls[0];
    const body = JSON.parse(options.body);
    expect(body.params.model).toBe('ir.model');
    expect(body.params.method).toBe('search_read');
    expect(body.params.kwargs.domain).toEqual([['id', '=', 91]]);
    expect(body.params.kwargs.fields).toEqual(['id', 'model', 'name', 'explanation']);
    expect(body.params.kwargs.context).toEqual({ lang: 'en_US', active_test: false });
  });

  test('should treat false id as a new record and create instead of writing', async () => {
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ jsonrpc: '2.0', id: 1, result: 77 })
    });
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const record = new RecordProxy('res.partner', { id: false, name: 'Draft' }, client);

    expect(record.id).toBeNull();
    expect(record.get('id')).toBeNull();
    record.set('name', 'Created');
    await record.save();

    const body = JSON.parse((fetch as any).mock.calls[0][1].body);
    expect(body.params.method).toBe('create');
    expect(body.params.args).toEqual([{ name: 'Created' }]);
    expect(record.id).toBe(77);
    expect(record.get('id')).toBe(77);
    expect(new RecordProxy('res.partner', { id: false }).get('display_name')).toBe(
      '(res.partner, new)'
    );
  });

  test('should not expose Object.prototype members as record fields', () => {
    const record = new RecordProxy('res.partner', { name: 'Partner' });
    expect(record.get('toString')).toBeUndefined();
    expect(record.get('constructor')).toBeUndefined();
  });
});
