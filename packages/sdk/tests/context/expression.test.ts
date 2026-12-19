import { describe, test, expect } from 'vitest';
import { Expression } from '../../src/context/expression.js';

describe('Odoo Expression Parser & Evaluator', () => {
  test('should parse and evaluate single identifiers and literals', () => {
    const env = { uid: 2, active_id: 42 };
    
    expect(Expression.evaluate(Expression.parse('uid'), env)).toBe(2);
    expect(Expression.evaluate(Expression.parse('active_id'), env)).toBe(42);
    expect(Expression.evaluate(Expression.parse('42'), env)).toBe(42);
    expect(Expression.evaluate(Expression.parse("'done'"), env)).toBe('done');
  });

  test('should parse and evaluate binary comparison expressions', () => {
    const env = { state: 'sale', amount: 150 };

    expect(Expression.evaluate(Expression.parse("state == 'sale'"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("state != 'draft'"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("amount > 100"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("amount <= 50"), env)).toBe(false);
  });

  test('should parse and evaluate Odoo dictionary/context literals', () => {
    const env = { uid: 5, active_id: 100 };
    const expr = "{'default_user_id': uid, 'active_id': active_id, 'readonly': True}";
    
    const parsed = Expression.parse(expr);
    const result = Expression.evaluate(parsed, env);
    
    expect(result).toEqual({
      default_user_id: 5,
      active_id: 100,
      readonly: true
    });
  });

  test('should evaluate Python operators, collections and builtins', () => {
    const env: Record<string, any> = {
      x: 5,
      flag: true,
      name: 'sale',
      module_type: 'official',
      website: false,
      items: [3, 1, 2],
      record: {
        state: { value: 'Installed', raw_value: 'installed' },
        to_buy: { value: 'No', raw_value: false },
        shortdesc: { value: 'Sales', raw_value: 'Sales' }
      }
    };

    expect(Expression.evaluate(Expression.parse("x > 1 and x < 10"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("website in (False, '')"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("state not in ('installed', 'to install')"), { ...env, state: 'uninstalled' })).toBe(true);
    expect(Expression.evaluate(Expression.parse("name == 'sale' or flag"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("'yes' if flag else 'no'"), env)).toBe('yes');
    expect(Expression.evaluate(Expression.parse("'no' if website else 'yes'"), env)).toBe('yes');
    expect(Expression.evaluate(Expression.parse("1 < x <= 5"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("None is None and x is not None"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("7 // 2 + 2 ** 3"), env)).toBe(11);
    expect(Expression.evaluate(Expression.parse("'a' + 'b'"), env)).toBe('ab');
    expect(Expression.evaluate(Expression.parse("{'items': [1, 2, (3, False)], 'ok': True}"), env)).toEqual({
      items: [1, 2, [3, false]],
      ok: true
    });
    expect(Expression.evaluate(Expression.parse("len('abc')"), env)).toBe(3);
    expect(Expression.evaluate(Expression.parse("str(True)"), env)).toBe('True');
    expect(Expression.evaluate(Expression.parse("int('42')"), env)).toBe(42);
    expect(Expression.evaluate(Expression.parse("sorted(items)"), env)).toEqual([1, 2, 3]);
    expect(Expression.evaluate(Expression.parse("sum(items)"), env)).toBe(6);
    expect(Expression.evaluate(Expression.parse("min(items) + max(items)"), env)).toBe(4);
    expect(Expression.evaluate(Expression.parse("round(3.14159, 2)"), env)).toBe(3.14);
    expect(Expression.evaluate(Expression.parse("range(3)"), env)).toEqual([0, 1, 2]);
    expect(Expression.evaluate(Expression.parse("record.state.raw_value == 'installed'"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("record.state == 'installed'"), env)).toBe(true);
    expect(Expression.evaluate(Expression.parse("record.shortdesc.value"), env)).toBe('Sales');
    expect(Expression.isTruthy(env.record.to_buy)).toBe(false);
    expect(Expression.isTruthy(env.record.state)).toBe(true);
  });

  test('should reject unsafe property access in expressions', () => {
    const env = { obj: { safe: 1 } };
    expect(Expression.evaluate(Expression.parse('obj.__proto__'), env)).toBeUndefined();
    expect(Expression.evaluate(Expression.parse('obj.constructor'), env)).toBeUndefined();
  });
});
