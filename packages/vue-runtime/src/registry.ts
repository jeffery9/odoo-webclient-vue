import { h, ref, computed, ComputedRef } from 'vue';
import { OdooActivityBeacon } from './components/OdooActivityBeacon.js';

export interface RegistryAddOptions {
  /** Replace an existing entry. Defaults to true to match historical behaviour. */
  force?: boolean;
  /** Lower values are returned first by `getEntries()`. */
  sequence?: number;
}

export class Registry<T = any> {
  // Kept as a plain Map so existing tooling/tests can inspect or clear it.
  private items = new Map<string, T>();
  private sequences = new Map<string, number>();
  private order: string[] = [];
  private version = ref(0);

  add(name: string, item: T, options?: RegistryAddOptions): this {
    if (options && options.force === false && this.items.has(name)) {
      return this;
    }
    if (!this.items.has(name)) {
      this.order.push(name);
    }
    this.items.set(name, item);
    const sequence = Number.isFinite(options?.sequence) ? Number(options?.sequence) : 50;
    this.sequences.set(name, sequence);
    this.version.value++;
    return this;
  }

  remove(name: string): boolean {
    if (!this.items.has(name)) return false;
    this.items.delete(name);
    this.sequences.delete(name);
    this.order = this.order.filter((key) => key !== name);
    this.version.value++;
    return true;
  }

  contains(name: string): boolean {
    return this.items.has(name);
  }

  has(name: string): boolean {
    return this.items.has(name);
  }

  get(name: string): T {
    const item = this.items.get(name);
    if (item === undefined) {
      throw new Error(`Registry item not found: ${name}`);
    }
    return item;
  }

  getEntries(): Array<[string, T]> {
    return this.order
      .map((key, index) => ({ key, index, sequence: this.sequences.get(key) ?? 50 }))
      .sort((a, b) => a.sequence - b.sequence || a.index - b.index)
      .filter(({ key }) => this.items.has(key))
      .map(({ key }) => [key, this.items.get(key) as T] as [string, T]);
  }

  keys(): string[] {
    return this.getEntries().map(([key]) => key);
  }

  /** Reactive lookup for use inside Vue render functions. */
  use(key: string): ComputedRef<T | null> {
    return computed(() => {
      this.version.value;
      return this.items.has(key) ? this.items.get(key) as T : null;
    });
  }
}

export const componentRegistry = new Registry<any>();
export const viewRegistry = new Registry<any>();
export const modelFieldRegistry = new Registry<string>();
export const rendererRegistry = new Registry<any>();
export const actionRegistry = new Registry<any>();
export const viewWidgetRegistry = new Registry<any>();
export const errorHandlerRegistry = new Registry<any>();
export const formatterRegistry = new Registry<any>();

// Declarative Collaboration Registry Pattern (No Monkey-Patching!)
export type RowDecoratorFn = (record: any, hasActivityField: boolean) => { class?: string; style?: string };
export type CardDecoratorFn = (record: any, hasActivityField: boolean) => any; // returns a VNode or null

export class CollaborationRegistry {
  private rowDecorators = new Map<string, RowDecoratorFn>();
  private cardDecorators = new Map<string, CardDecoratorFn>();

  registerRowDecorator(name: string, fn: RowDecoratorFn): this {
    this.rowDecorators.set(name, fn);
    return this;
  }

  registerCardDecorator(name: string, fn: CardDecoratorFn): this {
    this.cardDecorators.set(name, fn);
    return this;
  }

  evaluateRowDecorators(record: any, hasActivityField: boolean): { class: string; style: string } {
    let mergedClass = '';
    let mergedStyle = '';
    for (const fn of this.rowDecorators.values()) {
      const result = fn(record, hasActivityField);
      if (result.class) mergedClass += ' ' + result.class;
      if (result.style) mergedStyle += ' ' + result.style;
    }
    return { class: mergedClass.trim(), style: mergedStyle.trim() };
  }

  evaluateCardDecorators(record: any, hasActivityField: boolean): any[] {
    const extraNodes: any[] = [];
    for (const fn of this.cardDecorators.values()) {
      const result = fn(record, hasActivityField);
      if (result) {
        extraNodes.push(result);
      }
    }
    return extraNodes;
  }
}

export const collaborationRegistry = new CollaborationRegistry();

// Register Default Activities Row Decorator
collaborationRegistry.registerRowDecorator('activity_tint', (record: any, hasActivityField: boolean) => {
  if (!hasActivityField) return {};
  const values = record._values || record.data || record;
  const recActivities = record.get ? record.get('activity_ids') : (values ? values.activity_ids : null);
  const hasUncompletedActivity = recActivities && recActivities.length > 0;
  if (hasUncompletedActivity) {
    return { style: 'background-color: #fffbeb;' };
  }
  return {};
});

// Register Default Activities Kanban Card Decorator
collaborationRegistry.registerCardDecorator('activity_beacon', (record: any, hasActivityField: boolean) => {
  if (!hasActivityField) return null;
  const values = record._values || record.data || record;
  const recActivities = record.get ? record.get('activity_ids') : (values ? values.activity_ids : null);
  const recActivityState = record.get ? record.get('activity_state') : (values ? values.activity_state : null);

  return h(OdooActivityBeacon, {
    record,
    activity: recActivities && recActivities.length > 0 ? {
      id: recActivities[0],
      summary: '待办事项',
      date_deadline: '今天',
      status: recActivityState || 'today'
    } : null,
    class: 'absolute top-2 right-2 z-10 o_kanban_activity_badge'
  });
});
