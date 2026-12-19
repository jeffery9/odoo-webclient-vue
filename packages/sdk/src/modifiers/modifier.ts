import { DomainNode } from '../domain/ast.js';
import { Domain } from '../domain/parser.js';
import { Expression } from '../context/expression.js';
import { ExprNode } from '../context/ast.js';

export interface CompiledModifiers {
  invisible?: boolean | DomainNode | any;
  readonly?: boolean | DomainNode | any;
  required?: boolean | DomainNode | any;
  /** Parsed dynamic attrs expression retained for record-aware evaluation. */
  attrsExpr?: ExprNode;
}

export interface ModifierSpec {
  attrs?: string | Record<string, any>;
  readonly?: string | boolean;
  invisible?: string | boolean;
  required?: string | boolean;
  states?: string;
}

const DYNAMIC_ATTR_KEYS = new Set(['invisible', 'readonly', 'required']);
export const MODIFIER_ATTRIBUTE_KEYS = ['invisible', 'readonly', 'required', 'states', 'attrs'] as const;

function containsIdentifier(node: any): boolean {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(containsIdentifier);
  if ((node as any).type === 'identifier') return true;
  return Object.entries(node).some(([key, value]) => key !== 'type' && containsIdentifier(value));
}

export class Modifier {
  static compile(spec: ModifierSpec): CompiledModifiers {
    const compiled: CompiledModifiers = {};

    if (spec.invisible !== undefined) {
      compiled.invisible = this.parseStaticShortcut(spec.invisible);
    }
    if (spec.readonly !== undefined) {
      compiled.readonly = this.parseStaticShortcut(spec.readonly);
    }
    if (spec.required !== undefined) {
      compiled.required = this.parseStaticShortcut(spec.required);
    }

    if (spec.states) {
      const allowedStates = spec.states.split(',').map(s => s.trim());
      const domainNode = ['state', 'not in', allowedStates] as any;

      if (compiled.invisible === undefined || compiled.invisible === false) {
        compiled.invisible = domainNode;
      } else if (compiled.invisible === true) {
        // already always invisible
      } else {
        compiled.invisible = {
          operator: '|',
          operands: [compiled.invisible, domainNode]
        };
      }
    }

    if (spec.attrs) {
      if (typeof spec.attrs === 'string') {
        const trimmed = spec.attrs.trim();
        if (trimmed) {
          let exprAst: ExprNode;
          try {
            exprAst = Expression.parse(trimmed);
          } catch (e) {
            throw new Error(`Failed to parse attrs expression: "${trimmed}" (${(e as Error)?.message || e})`);
          }
          if (containsIdentifier(exprAst)) {
            // Depends on record fields; evaluate with the record context at runtime.
            compiled.attrsExpr = exprAst;
          } else {
            let attrsObj: any;
            try {
              attrsObj = Expression.evaluate(exprAst, {});
            } catch (e) {
              throw new Error(`Failed to evaluate attrs expression: "${trimmed}" (${(e as Error)?.message || e})`);
            }
            this.applyAttrs(compiled, attrsObj);
          }
        }
      } else if (typeof spec.attrs === 'object') {
        this.applyAttrs(compiled, spec.attrs);
      }
    }

    return compiled;
  }

  private static applyAttrs(compiled: CompiledModifiers, attrsObj: any): void {
    if (!attrsObj || typeof attrsObj !== 'object' || Array.isArray(attrsObj)) return;
    for (const [mod, domain] of Object.entries(attrsObj)) {
      if (!DYNAMIC_ATTR_KEYS.has(mod)) continue;
      const modType = mod as 'invisible' | 'readonly' | 'required';
      if (Array.isArray(domain)) {
        const parsedDomain = Domain.parse(domain);
        const existing = compiled[modType];
        if (existing === undefined || existing === false) {
          compiled[modType] = parsedDomain;
        } else if (existing === true) {
          // statically true overrides
        } else {
          compiled[modType] = {
            operator: '|',
            operands: [existing, parsedDomain]
          };
        }
      } else if (typeof domain === 'boolean') {
        compiled[modType] = domain;
      }
    }
  }

  private static parseStaticShortcut(val: any): boolean | any {
    if (typeof val === 'boolean') return val;
    const s = String(val).trim();
    if (s === '') return false;
    if (s === '1' || s.toLowerCase() === 'true') return true;
    if (s === '0' || s.toLowerCase() === 'false') return false;

    // Compile dynamic Python-like expressions (Odoo 19 native syntax)
    try {
      return Expression.parse(s);
    } catch (e) {
      throw new Error(`Failed to parse modifier expression: "${s}" (${(e as Error)?.message || e})`);
    }
  }

  private static createEvalContext(record: Record<string, any>, env: Record<string, any>): Record<string, any> {
    const baseEnv = env || {};
    return new Proxy(baseEnv, {
      get: (target, prop) => {
        if (typeof prop !== 'string') return undefined;
        if (Object.prototype.hasOwnProperty.call(target, prop)) return target[prop];
        if (prop in Object.prototype) return undefined;
        if (!record) return undefined;
        if (typeof (record as any).get === 'function') return (record as any).get(prop);
        return Object.prototype.hasOwnProperty.call(record, prop) ? record[prop] : undefined;
      }
    });
  }

  static evaluate(
    compiled: CompiledModifiers,
    record: Record<string, any>,
    env: Record<string, any>
  ): Record<string, boolean> {
    const evalContext = this.createEvalContext(record, env);
    let effective = compiled;
    if (compiled.attrsExpr) {
      effective = { ...compiled };
      delete effective.attrsExpr;
      try {
        const attrsObj = Expression.evaluate(compiled.attrsExpr, evalContext);
        this.applyAttrs(effective, attrsObj);
      } catch (e) {
        console.warn('Failed to evaluate dynamic attrs expression against record', e);
      }
    }
    return {
      invisible: this.evaluateCondition(effective.invisible, record, evalContext),
      readonly: this.evaluateCondition(effective.readonly, record, evalContext),
      required: this.evaluateCondition(effective.required, record, evalContext)
    };
  }

  private static evaluateCondition(
    condition: boolean | DomainNode | any | undefined,
    record: Record<string, any>,
    evalContext: Record<string, any>
  ): boolean {
    if (condition === undefined) return false;
    if (typeof condition === 'boolean') return condition;

    try {
      // 1. Evaluate legacy Domain array (Odoo 14-16 style attrs)
      if (Array.isArray(condition) || (condition.operator && !condition.type)) {
        return Domain.evaluate(condition, record);
      }

      // 2. Evaluate dynamic Python expression (Odoo 19 style AST)
      if (condition.type) {
        return !!Expression.evaluate(condition, evalContext);
      }
    } catch (e) {
      console.warn('Failed to evaluate modifier domain or expression condition against record', e);
      return false;
    }

    return false;
  }
}
