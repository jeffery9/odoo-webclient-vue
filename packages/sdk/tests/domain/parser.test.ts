import { describe, test, expect } from 'vitest';
import { Domain } from '../../src/domain/parser.js';

describe('Odoo Domain Parser', () => {
  test('should parse a single leaf domain', () => {
    const raw = [['state', '=', 'sale']];
    const parsed = Domain.parse(raw);
    expect(parsed).toEqual(['state', '=', 'sale']);
  });

  test('should parse implicit AND domains', () => {
    const raw = [
      ['state', '=', 'sale'],
      ['user_id', '=', 1]
    ];
    const parsed = Domain.parse(raw);
    expect(parsed).toEqual({
      operator: '&',
      operands: [
        ['state', '=', 'sale'],
        ['user_id', '=', 1]
      ]
    });
  });

  test('should parse explicit logical operators', () => {
    const raw = [
      '|',
      ['state', '=', 'sale'],
      ['user_id', '=', 1]
    ];
    const parsed = Domain.parse(raw);
    expect(parsed).toEqual({
      operator: '|',
      operands: [
        ['state', '=', 'sale'],
        ['user_id', '=', 1]
      ]
    });
  });
});

describe('Odoo Domain Normalizer', () => {
  test('should simplify redundant wrapper and operators', () => {
    const ast = {
      operator: '&' as const,
      operands: [['state', '=', 'sale'] as any]
    };
    const normalized = Domain.normalize(ast);
    expect(normalized).toEqual(['state', '=', 'sale']);
  });
});

describe('Odoo Domain Serializer (toRPC)', () => {
  test('should serialize single leaf node into simple array', () => {
    const ast = ['state', '=', 'sale'] as any;
    const rpc = Domain.toRPC(ast);
    expect(rpc).toEqual([['state', '=', 'sale']]);
  });

  test('should serialize logical and/or prefix operators', () => {
    const ast = {
      operator: '|' as const,
      operands: [
        ['state', '=', 'sale'] as any,
        {
          operator: '&' as const,
          operands: [
            ['user_id', '=', 1],
            ['active', '=', true]
          ]
        }
      ]
    };
    const rpc = Domain.toRPC(ast);
    expect(rpc).toEqual([
      '|',
      ['state', '=', 'sale'],
      '&',
      ['user_id', '=', 1],
      ['active', '=', true]
    ]);
  });
});

describe('Odoo Domain Evaluator', () => {
  const record = {
    state: 'sale',
    user_id: 1,
    active: true,
    amount: 150.5,
    name: 'Topdon OBD2'
  };

  test('should evaluate standard comparisons correctly', () => {
    expect(Domain.evaluate(['state', '=', 'sale'], record)).toBe(true);
    expect(Domain.evaluate(['state', '!=', 'draft'], record)).toBe(true);
    expect(Domain.evaluate(['amount', '>', 100], record)).toBe(true);
    expect(Domain.evaluate(['amount', '<=', 150.5], record)).toBe(true);
  });

  test('should evaluate field-to-field comparisons using the $field: prefix', () => {
    const testRecord = {
      credit: 500,
      debt: 300,
      limit: 500,
      status: 'active',
      status_alias: 'active'
    };
    expect(Domain.evaluate(['credit', '>', '$field:debt'], testRecord)).toBe(true);
    expect(Domain.evaluate(['credit', '=', '$field:limit'], testRecord)).toBe(true);
    expect(Domain.evaluate(['debt', '>', '$field:credit'], testRecord)).toBe(false);
    expect(Domain.evaluate(['status', '=', '$field:status_alias'], testRecord)).toBe(true);
  });

  test('should evaluate in and not in operators', () => {
    expect(Domain.evaluate(['user_id', 'in', [1, 2, 3]], record)).toBe(true);
    expect(Domain.evaluate(['user_id', 'not in', [4, 5]], record)).toBe(true);
  });

  test('should evaluate like and ilike substring searches', () => {
    expect(Domain.evaluate(['name', 'like', 'OBD2'], record)).toBe(true);
    expect(Domain.evaluate(['name', 'ilike', 'obd2'], record)).toBe(true);
    expect(Domain.evaluate(['name', 'like', 'random'], record)).toBe(false);
  });

  test('should evaluate complex logical trees', () => {
    const ast = Domain.parse([
      '|',
      ['state', '=', 'draft'],
      '&',
      ['user_id', '=', 1],
      ['active', '=', true]
    ]);
    expect(Domain.evaluate(ast, record)).toBe(true);
  });
});

describe('Domain parser edge cases and Python literal compatibility', () => {
  test('parseString must not rewrite tokens inside string literals', () => {
    expect(Domain.parseString("[('name', '=', 'True')]")).toEqual([['name', '=', 'True']]);
    expect(Domain.parseString("[('name', '=', 'None')]")).toEqual([['name', '=', 'None']]);
    expect(Domain.parseString("[('name', '=', 'allowed_company_ids')]")).toEqual([
      ['name', '=', 'allowed_company_ids']
    ]);
    expect(Domain.parseString("[('name', '=', 'False')]")).toEqual([['name', '=', 'False']]);
  });

  test('parseString resolves context identifiers only from the provided env', () => {
    const env = { uid: 7, active_id: 42, allowed_company_ids: [1, 3] };
    expect(Domain.parseString("[('user_id', '=', uid)]", env)).toEqual([['user_id', '=', 7]]);
    expect(Domain.parseString("[('id', 'in', allowed_company_ids)]", env)).toEqual([
      ['id', 'in', [1, 3]]
    ]);
    expect(() => Domain.parseString("[('company_id', '=', company_id)]")).toThrow(/Unknown domain variable/);
    expect(() => Domain.parseString("[('company_id', '=', company_id)]", {})).toThrow(
      /Unknown domain variable/
    );
    expect(() => Domain.parseString("[('name', '=', 'unterminated)]")).toThrow(/Unterminated string/);
  });

  test('parseString supports escapes, nested containers, trailing commas and scientific notation', () => {
    expect(
      Domain.parseString(
        "[('name', '=', 'O\\'Brien'), ('state', 'in', ['a', 'b',]), ('amount', '>', 1e2),]"
      )
    ).toEqual([
      ['name', '=', "O'Brien"],
      ['state', 'in', ['a', 'b']],
      ['amount', '>', 100]
    ]);
    expect(Domain.parseString("[('code', '=', '\\x41')]")).toEqual([['code', '=', 'A']]);
    expect(Domain.parseString('()')).toEqual([]);
    expect(() => Domain.parseString("{'a': 1}")).toThrow(/list or tuple/);
  });

  test('toRPC must handle empty domains, reject malformed nodes and keep all implicit AND operands', () => {
    expect(Domain.toRPC(Domain.parse([]))).toEqual([]);
    expect(() => Domain.toRPC({ operator: '!', operands: [] })).toThrow();
    expect(() => Domain.toRPC({ operator: '&', operands: [['a', '=', 1]] })).not.toThrow();
    expect(Domain.toRPC(Domain.parse([['a', '=', 1]]))).toEqual([['a', '=', 1]]);
    expect(
      Domain.toRPC(Domain.parse([['a', '=', 1], ['b', '=', 2], ['c', '=', 3]]))
    ).toEqual(['&', '&', ['a', '=', 1], ['b', '=', 2], ['c', '=', 3]]);
    expect(() => Domain.toRPC(['a', '='] as any)).toThrow();
  });

  test('evaluate handles many2one tuples, boolean/number equality and wildcard like patterns', () => {
    expect(Domain.evaluate(['partner_id', '=', 7], { partner_id: [7, 'Mitchell'] })).toBe(true);
    expect(Domain.evaluate(['active', '=', 1], { active: true })).toBe(true);
    expect(Domain.evaluate(['active', '=', 0], { active: false })).toBe(true);
    expect(Domain.evaluate(['active', '=', 'True'], { active: true })).toBe(false);
    expect(Domain.evaluate(['name', 'like', 'a%b'], { name: 'xxaYYbzz' })).toBe(true);
    expect(Domain.evaluate(['name', '=like', 'a%'], { name: 'abc' })).toBe(true);
    expect(Domain.evaluate(['name', '=like', 'a%'], { name: 'xabc' })).toBe(false);
    expect(Domain.evaluate(['name', 'ilike', 'ABC'], { name: 'xxabcxx' })).toBe(true);
    expect(Domain.evaluate(['name', '=ilike', 'AB_'], { name: 'abz' })).toBe(true);
    expect(Domain.evaluate(['id', 'in', [1, 2]], { id: 2 })).toBe(true);
    expect(Domain.evaluate(['ids', 'in', [2, 3]], { ids: [2, 4] })).toBe(true);
    expect(Domain.evaluate(['ids', 'in', [[1, 2], 3]], { ids: [1, 2] })).toBe(true);
  });

  test('evaluate validates malformed leaves and rejects unsupported hierarchical operators', () => {
    expect(() => Domain.evaluate(['field', '='] as any, { field: undefined })).toThrow(/Invalid domain leaf/);
    expect(() => Domain.evaluate(['parent_id', 'child_of', [1, 2]] as any, { parent_id: 2 })).toThrow(
      /requires server-side/
    );
    expect(() => Domain.evaluate(['x', 'unknown', 1] as any, { x: 1 })).toThrow(/Unsupported domain operator/);
  });
});
