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
    expect(Expression.evaluate(Expression.parse('obj.toString'), env)).toBeUndefined();
    expect(Expression.evaluate(Expression.parse('toString'), env)).toBeUndefined();
    expect(Expression.evaluate(Expression.parse('valueOf'), env)).toBeUndefined();
    expect(Expression.evaluate(Expression.parse('__defineGetter__'), env)).toBeUndefined();
  });

  test('should match Python equality, arithmetic and builtin semantics', () => {
    expect(Expression.evaluate(Expression.parse('True == 1'), {})).toBe(true);
    expect(Expression.evaluate(Expression.parse('False == 0'), {})).toBe(true);
    expect(Expression.evaluate(Expression.parse("True == '1'"), {})).toBe(false);
    expect(Expression.evaluate(Expression.parse('a == b'), { a: { x: 1 }, b: { x: 1, y: 2 } })).toBe(false);
    expect(Expression.evaluate(Expression.parse('a == b'), { a: { x: undefined }, b: { y: undefined } })).toBe(false);
    expect(Expression.evaluate(Expression.parse('-7 % 2'), {})).toBe(1);
    expect(Expression.evaluate(Expression.parse('7 % -2'), {})).toBe(-1);
    expect(Expression.evaluate(Expression.parse('sorted([10, 2, 1])'), {})).toEqual([1, 2, 10]);
    expect(Expression.evaluate(Expression.parse('sorted(["b", "a", "c"])'), {})).toEqual(['a', 'b', 'c']);
    expect(Expression.evaluate(Expression.parse('round(2.5)'), {})).toBe(2);
    expect(Expression.evaluate(Expression.parse('round(3.5)'), {})).toBe(4);
    expect(Expression.evaluate(Expression.parse('round(3.14159, 2)'), {})).toBe(3.14);
    expect(Expression.evaluate(Expression.parse('min("cab")'), {})).toBe('a');
    expect(Expression.evaluate(Expression.parse('max("cab")'), {})).toBe('c');
    expect(Expression.isTruthy(NaN)).toBe(true);
  });

  test('should reject invalid numeric builtin input and empty min/max', () => {
    expect(() => Expression.evaluate(Expression.parse("int('abc')"), {})).toThrow();
    expect(() => Expression.evaluate(Expression.parse("float('')"), {})).toThrow();
    expect(() => Expression.evaluate(Expression.parse('min([])'), {})).toThrow();
    expect(() => Expression.evaluate(Expression.parse('max()'), {})).toThrow();
    expect(() => Expression.evaluate(Expression.parse('range(0, 3, 0)'), {})).toThrow();
  });

  test('should parse scientific notation, nested numeric literals and string escapes', () => {
    expect(Expression.evaluate(Expression.parse('1e3 + .5'), {})).toBe(1000.5);
    expect(Expression.evaluate(Expression.parse("'\\x41\\u0042'"), {})).toBe('AB');
  });

  test('should unwrap formatted field references for arithmetic', () => {
    const env = { x: { value: 'Hi', raw_value: 'Hi' }, n: { value: '2', raw_value: 2 } };
    expect(Expression.evaluate(Expression.parse("x + '!'"), env)).toBe('Hi!');
    expect(Expression.evaluate(Expression.parse('n + 1'), env)).toBe(3);
  });
});
