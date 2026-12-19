import { describe, test, expect } from 'vitest';
import { Registry, componentRegistry, collaborationRegistry } from '../src/registry.js';
import { subscribeBusEvents, emitBusEvent } from '../src/eventBus.js';
import { ACTION_MANAGER_KEY, ROUTER_KEY, SESSION_KEY } from '../src/di.js';
import { provide, inject, defineComponent, createApp } from 'vue';
import { ActionManager } from '@odoo/sdk';
import { registerCoreComponents } from '../src/widgets/index.js';

describe('Odoo Vue Component Registry & DI Bus', () => {
  test('should support registering core components dynamically', () => {
    // Clear any previous registry items to verify pure startup sequence
    (componentRegistry as any).items.clear();
    expect(componentRegistry.has('char')).toBe(false);

    // Call dynamic setup pipeline
    registerCoreComponents();

    expect(componentRegistry.has('char')).toBe(true);
    expect(componentRegistry.has('text')).toBe(true);
    expect(componentRegistry.has('progressbar')).toBe(true);
    expect(componentRegistry.has('priority')).toBe(true);
    expect(componentRegistry.has('percentage')).toBe(true);
  });

  test('should register and retrieve items by category/name successfully', () => {
    const fieldsRegistry = new Registry<any>();

    const MockMany2One = { name: 'FieldMany2one' };
    fieldsRegistry.add('many2one', MockMany2One);

    expect(fieldsRegistry.has('many2one')).toBe(true);
    expect(fieldsRegistry.get('many2one')).toBe(MockMany2One);
    expect(fieldsRegistry.has('char')).toBe(false);
  });

  test('should throw an error when retrieving unregistered items', () => {
    const registry = new Registry<any>();
    expect(() => registry.get('many2one')).toThrow('Registry item not found: many2one');
  });

  test('should declare valid InjectionKeys for Vue provide/inject DI boundaries', () => {
    expect(typeof ACTION_MANAGER_KEY).toBe('symbol');
    expect(typeof ROUTER_KEY).toBe('symbol');
    expect(typeof SESSION_KEY).toBe('symbol');
  });

  test('should support sequenced entries, contains and force options in Registry', () => {
    const registry = new Registry<any>();
    registry.add('late', 'late', { sequence: 90 });
    registry.add('early', 'early', { sequence: 10 });
    registry.add('late', 'new-late');
    expect(registry.contains('late')).toBe(true);
    expect(registry.getEntries()).toEqual([
      ['early', 'early'],
      ['late', 'new-late'],
    ]);
    registry.add('early', 'kept', { force: false });
    expect(registry.get('early')).toBe('early');
    expect(registry.remove('early')).toBe(true);
    expect(registry.contains('early')).toBe(false);
  });

  test('should deliver declared bus events and ignore unknown or invalid subscriptions', () => {
    let received: any = null;
    const unsubscribe = subscribeBusEvents({
      'CLEAR-CACHES': (payload) => { received = payload; },
      'UNKNOWN_EVENT': () => { throw new Error('should not be admitted'); },
    });
    expect(emitBusEvent('CLEAR-CACHES', { source: 'test' })).toBe(true);
    expect(received).toEqual({ source: 'test' });
    expect(emitBusEvent('UNKNOWN_EVENT', 1)).toBe(false);
    unsubscribe();
    emitBusEvent('CLEAR-CACHES', { source: 'after' });
    expect(received).toEqual({ source: 'test' });
  });
});

describe('CollaborationRegistry Decoupled Injection Pattern', () => {
  test('should register custom row decorators and evaluate them with correct classes and styles', () => {
    const mockRecord = { id: 1, type: 'urgent' };
    
    // Register custom row decorator
    collaborationRegistry.registerRowDecorator('mock_urgent', (record) => {
      if (record.type === 'urgent') {
        return { class: 'text-red-600', style: 'border: 2px solid red;' };
      }
      return {};
    });

    const decoration = collaborationRegistry.evaluateRowDecorators(mockRecord, false);
    expect(decoration.class).toContain('text-red-600');
    expect(decoration.style).toContain('border: 2px solid red;');
  });

  test('should evaluate default activity row decorator correctly', () => {
    const recordWithActivities = { activity_ids: [101] };
    const decoration = collaborationRegistry.evaluateRowDecorators(recordWithActivities, true);
    expect(decoration.style).toContain('background-color: #fffbeb;');
  });

  test('should evaluate default activity card decorator correctly and return OdooActivityBeacon', () => {
    const recordWithActivities = { activity_ids: [101], get: (key: string) => [101] };
    const cards = collaborationRegistry.evaluateCardDecorators(recordWithActivities, true);
    expect(cards.length).toBe(1);
    // The extra node returned should be the activity beacon VNode
    expect(cards[0].type.name).toBe('OdooActivityBeacon');
  });
});
