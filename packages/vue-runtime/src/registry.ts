import { h } from 'vue';
import { OdooActivityBeacon } from './components/OdooActivityBeacon.js';

export class Registry<T = any> {
  private items = new Map<string, T>();

  add(name: string, item: T): this {
    this.items.set(name, item);
    return this;
  }

  get(name: string): T {
    const item = this.items.get(name);
    if (!item) {
      throw new Error(`Registry item not found: ${name}`);
    }
    return item;
  }

  has(name: string): boolean {
    return this.items.has(name);
  }
}

export const componentRegistry = new Registry<any>();
export const viewRegistry = new Registry<any>();
export const modelFieldRegistry = new Registry<string>();
export const rendererRegistry = new Registry<any>();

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
