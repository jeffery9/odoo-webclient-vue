import { admitBusEvents, BUS_EVENT_NAMES, EXTENSION_LIMIT } from '@odoo/sdk';

type BusListener = (payload?: any) => void;

const listeners = new Map<string, Set<BusListener>>();

/** Subscribe to a closed set of Odoo shell bus events. Returns an unsubscribe function. */
export function subscribeBusEvents(
  subscriptions: Record<string, (payload?: any) => void>
): () => void {
  const admitted = admitBusEvents(subscriptions);
  const registered: Array<{ name: string; invoke: BusListener }> = [];
  for (const { name, invoke } of admitted) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name)!.add(invoke as BusListener);
    registered.push({ name, invoke: invoke as BusListener });
  }
  return () => {
    for (const { name, invoke } of registered) {
      listeners.get(name)?.delete(invoke);
    }
  };
}

/** Emit a declared bus event; unknown names are ignored. */
export function emitBusEvent(name: string, payload?: any): boolean {
  if (!(BUS_EVENT_NAMES as readonly string[]).includes(name)) return false;
  const handlers = listeners.get(name);
  if (!handlers) return true;
  for (const handler of Array.from(handlers).slice(0, EXTENSION_LIMIT)) {
    try { handler(payload); } catch { /* a subscriber never blocks others */ }
  }
  return true;
}

export function clearBusEvents(): void {
  listeners.clear();
}
