import { RPCClient } from '../rpc/client.js';

function normalizeRecordId(value: any): number | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    value = Number(trimmed);
  }
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
}

export class RecordProxy {
  private model: string;
  private _data: Record<string, any>;
  private _changes: Record<string, any> = {};
  private client?: RPCClient;
  private onchangeHandlers: { fields: string[]; handler: (record: RecordProxy) => void }[] = [];
  private isTriggeringOnchange = false;

  constructor(model: string, data: any, client?: RPCClient) {
    this.model = model;
    this._data = data && typeof data === 'object' ? { ...data } : {};
    this.client = client;
  }

  get modelName(): string {
    return this.model;
  }

  get rpcClient(): RPCClient | undefined {
    return this.client;
  }

  get id(): number | null {
    const raw = Object.prototype.hasOwnProperty.call(this._changes, 'id')
      ? this._changes.id
      : this._data.id;
    return normalizeRecordId(raw);
  }

  get isDirty(): boolean {
    return Object.keys(this._changes).length > 0;
  }

  get changes(): Record<string, any> {
    return this._changes;
  }

  get(field: string): any {
    const hasChange = Object.prototype.hasOwnProperty.call(this._changes, field);
    const hasData = Object.prototype.hasOwnProperty.call(this._data, field);
    if (field === 'id') {
      return this.id;
    }
    if (field === 'display_name') {
      const val = hasChange ? this._changes[field] : (hasData ? this._data[field] : undefined);
      if (val !== undefined && val !== null && val !== '') {
        return val;
      }
      const nameVal = Object.prototype.hasOwnProperty.call(this._changes, 'name')
        ? this._changes['name']
        : (Object.prototype.hasOwnProperty.call(this._data, 'name') ? this._data['name'] : undefined);
      if (nameVal !== undefined && nameVal !== null && nameVal !== '') {
        return nameVal;
      }
      return `(${this.model}, ${this.id ?? 'new'})`;
    }

    if (hasChange) {
      return this._changes[field];
    }
    return hasData ? this._data[field] : undefined;
  }

  set(field: string, value: any): void {
    const pristine = Object.prototype.hasOwnProperty.call(this._data, field)
      ? this._data[field]
      : undefined;
    if (pristine === value) {
      delete this._changes[field];
    } else {
      this._changes[field] = value;
    }

    // Trigger onchange handlers if we are not already in a triggering loop
    if (!this.isTriggeringOnchange) {
      this.isTriggeringOnchange = true;
      try {
        for (const { fields, handler } of this.onchangeHandlers) {
          if (fields.includes(field)) {
            handler(this);
          }
        }
      } finally {
        this.isTriggeringOnchange = false;
      }
    }
  }

  registerOnchange(fields: string[], handler: (record: RecordProxy) => void): void {
    this.onchangeHandlers.push({ fields, handler });
  }

  discard(): void {
    this._changes = {};
  }

  async save(context?: any): Promise<void> {
    if (!this.isDirty) return;

    if (!this.client) {
      throw new Error('Cannot save record changes: no RPCClient attached');
    }

    const id = this.id;
    if (id !== null) {
      await this.client.write(this.model, [id], this._changes, context);
      Object.assign(this._data, this._changes);
      this._changes = {};
    } else {
      // Merge initial defaults inside _data with dirty changes inside _changes for new record creations
      const creationValues = { ...this._data, ...this._changes };
      delete creationValues.id; // Ensure raw null/false id is omitted
      const newId = await this.client.create(this.model, creationValues, context);
      this._data.id = newId;
      if (Object.prototype.hasOwnProperty.call(this._changes, 'id')) {
        delete this._changes.id;
      }
      Object.assign(this._data, this._changes);
      this._changes = {};
    }
  }

  async read(context?: any, fields?: string[]): Promise<void> {
    if (!this.client || this.id === null) return;
    const rows = await this.client.search_read(
      this.model,
      [['id', '=', this.id]],
      fields,
      1,
      0,
      { ...(context || {}), active_test: false }
    );
    if (rows && rows.length > 0) {
      Object.assign(this._data, rows[0]);
      this._changes = {};
    }
  }

  toRawJSON(): Record<string, any> {
    const res: Record<string, any> = {};
    const keys = new Set([...Object.keys(this._data), ...Object.keys(this._changes)]);
    for (const key of keys) {
      res[key] = this.get(key);
    }
    return res;
  }
}
