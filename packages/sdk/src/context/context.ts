import { Expression } from './expression.js';

const UNSAFE_CONTEXT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainContextObject(value: any): value is Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function copyOwnContextKeys(target: Record<string, any>, source: Record<string, any>): void {
  for (const key of Object.keys(source)) {
    if (UNSAFE_CONTEXT_KEYS.has(key)) continue;
    Object.defineProperty(target, key, {
      value: source[key],
      enumerable: true,
      configurable: true,
      writable: true
    });
  }
}

export class Context {
  /**
   * Merges multiple context layers sequentially.
   * Priority goes from left to right (rightmost layer overrides leftmost layer).
   */
  static merge(
    layers: (Record<string, any> | string | undefined | null)[],
    env: Record<string, any>
  ): Record<string, any> {
    const merged: Record<string, any> = {};

    for (const layer of layers) {
      if (!layer) continue;

      if (typeof layer === 'string') {
        const trimmed = layer.trim();
        if (trimmed === '') continue;

        try {
          const ast = Expression.parse(trimmed);
          const evaluated = Expression.evaluate(ast, env);
          if (isPlainContextObject(evaluated)) {
            copyOwnContextKeys(merged, evaluated);
          } else if (evaluated !== null && evaluated !== undefined) {
            console.warn(`Ignoring non-dictionary context expression result: "${trimmed}"`);
          }
        } catch (e) {
          console.warn(`Failed to parse or evaluate context expression: "${trimmed}"`, e);
        }
      } else if (isPlainContextObject(layer)) {
        copyOwnContextKeys(merged, layer);
      }
    }

    return merged;
  }
}
