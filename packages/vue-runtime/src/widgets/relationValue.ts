/**
 * Normalize x2many field values coming from Odoo web_read / search_read / local
 * edits into a plain list of record ids.
 *
 * Accepted shapes:
 * - `[1, 2, 3]`
 * - `[[id, display_name], ...]`
 * - `[{ id, display_name }, ...]` (plain objects)
 * - RecordProxy instances (`.id` / `.get('id')`)
 * - ORM command lists: `[[6, 0, [1, 2]], [4, 3], ...]`
 */
export function extractRelationIds(raw: any): number[] {
  const ids: number[] = [];
  const pushId = (value: any) => {
    if (value === null || value === undefined || value === false) return;
    if (typeof value === 'number') {
      if (Number.isFinite(value)) ids.push(value);
      return;
    }
    if (typeof value === 'string' && /^\d+$/.test(value)) {
      ids.push(Number(value));
      return;
    }
    if (Array.isArray(value)) {
      if (value.length === 0) return;
      const head = value[0];
      if (typeof head === 'number' && typeof value[1] === 'string') {
        ids.push(head);
        return;
      }
      if (typeof head === 'number' && [0, 1, 2, 3, 4, 5, 6].includes(head) && (value.length >= 2 || head === 6)) {
        if (head === 6) {
          if (Array.isArray(value[2])) value[2].forEach(pushId);
          return;
        }
        if (head === 4) {
          if (typeof value[1] === 'number') ids.push(value[1]);
          return;
        }
        return;
      }
      if (value.length === 1) {
        pushId(head);
        return;
      }
      return;
    }
    if (typeof value === 'object') {
      if (typeof value.id === 'number') {
        ids.push(value.id);
        return;
      }
      if (typeof value.get === 'function') {
        const id = value.get('id');
        if (typeof id === 'number') ids.push(id);
      }
    }
  };
  if (Array.isArray(raw)) {
    raw.forEach(pushId);
  } else {
    pushId(raw);
  }
  return Array.from(new Set(ids));
}

export function relationValueId(raw: any): number | null {
  const ids = extractRelationIds(raw);
  return ids.length > 0 ? ids[0] : null;
}

export function relationValueName(raw: any): string {
  if (Array.isArray(raw)) {
    if (raw.length >= 2 && typeof raw[1] === 'string') return raw[1];
    const first = raw[0];
    if (first && typeof first === 'object') {
      if (typeof first.get === 'function') {
        return String(first.get('display_name') ?? first.get('name') ?? '');
      }
      return String((first as any).display_name ?? (first as any).name ?? '');
    }
  }
  if (raw && typeof raw === 'object') {
    if (typeof raw.get === 'function') {
      return String(raw.get('display_name') ?? raw.get('name') ?? '');
    }
    return String((raw as any).display_name ?? (raw as any).name ?? '');
  }
  return '';
}
