export function getRecordRpcClient(record: any): any {
  return record?.rpcClient || record?.client || record?.model?.client || null;
}

function getLegacyRpc(record: any): any {
  const rpc = record?.model?.sdk?.rpc;
  return rpc && typeof rpc.call === 'function' ? rpc : null;
}

export async function relationNameSearch(
  record: any,
  model: string,
  query: string,
  domain: any[] = [],
  context: Record<string, any> = {},
  limit = 8
): Promise<Array<[number, string]>> {
  const legacy = getLegacyRpc(record);
  if (legacy) {
    const res = await legacy.call('name_search', { model, name: query, args: domain, context, limit });
    return Array.isArray(res) ? res : [];
  }
  const client = getRecordRpcClient(record);
  if (client && typeof client.call === 'function') {
    const res = await client.call(model, 'name_search', [], { name: query, domain, context, limit });
    return Array.isArray(res) ? res : [];
  }
  return [];
}

export async function relationNameGet(
  record: any,
  model: string,
  id: number,
  context: Record<string, any> = {}
): Promise<[number, string] | null> {
  const legacy = getLegacyRpc(record);
  if (legacy) {
    const res = await legacy.call('name_get', { model, args: [id], context });
    return Array.isArray(res) && res.length > 0 ? res[0] : null;
  }
  const client = getRecordRpcClient(record);
  if (client && typeof client.search_read === 'function') {
    const rows = await client.search_read(model, [['id', '=', id]], ['display_name'], 1, 0, context);
    if (Array.isArray(rows) && rows.length > 0) {
      const row = rows[0];
      return [id, row.display_name ?? row.name ?? `Record ${id}`];
    }
    return null;
  }
  if (client && typeof client.call === 'function') {
    const rows = await client.call(model, 'search_read', [], { domain: [['id', '=', id]], fields: ['display_name'], limit: 1, context });
    if (Array.isArray(rows) && rows.length > 0) {
      const row = rows[0];
      return [id, row.display_name ?? row.name ?? `Record ${id}`];
    }
  }
  return null;
}

export async function relationSearchRead(
  record: any,
  model: string,
  domain: any[],
  fields: string[],
  limit = 20,
  context: Record<string, any> = {}
): Promise<any[]> {
  const legacySessionRpc = record?.model?.session?.rpc;
  if (typeof legacySessionRpc === 'function') {
    const res = await legacySessionRpc({ model, method: 'search_read', args: [domain, fields] });
    return Array.isArray(res) ? res : [];
  }
  const client = getRecordRpcClient(record);
  if (client && typeof client.search_read === 'function') {
    const res = await client.search_read(model, domain, fields, limit, 0, context);
    return Array.isArray(res) ? res : [];
  }
  if (client && typeof client.call === 'function') {
    const res = await client.call(model, 'search_read', [], { domain, fields, limit, context });
    return Array.isArray(res) ? res : [];
  }
  return [];
}
