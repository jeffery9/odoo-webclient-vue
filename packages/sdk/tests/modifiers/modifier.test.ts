import { describe, test, expect } from 'vitest';
import { Modifier } from '../../src/modifiers/modifier.js';

describe('Odoo Modifier DSL Compiler', () => {
  const recordActive = { state: 'done', user_id: 1 };
  const recordDraft = { state: 'draft', user_id: 2 };

  test('should compile and evaluate attrs dictionary rules', () => {
    const spec = {
      attrs: "{'readonly': [('state', '=', 'done')], 'invisible': [('user_id', '=', 2)]}"
    };
    const compiled = Modifier.compile(spec);

    const activeEval = Modifier.evaluate(compiled, recordActive, {});
    expect(activeEval.readonly).toBe(true);
    expect(activeEval.invisible).toBe(false);

    const draftEval = Modifier.evaluate(compiled, recordDraft, {});
    expect(draftEval.readonly).toBe(false);
    expect(draftEval.invisible).toBe(true);
  });

  test('should handle static invisible/readonly/required shortcut attributes', () => {
    const spec = {
      readonly: '1',
      invisible: 'true',
      required: true
    };
    const compiled = Modifier.compile(spec);
    const result = Modifier.evaluate(compiled, recordActive, {});

    expect(result.readonly).toBe(true);
    expect(result.invisible).toBe(true);
    expect(result.required).toBe(true);
  });

  test('should compile states attributes into standard invisible conditions', () => {
    const spec = {
      states: 'draft,sent'
    };
    const compiled = Modifier.compile(spec);

    // If states="draft,sent", it should be visible in draft, sent, and invisible in other states like 'done'.
    const draftEval = Modifier.evaluate(compiled, recordDraft, {});
    expect(draftEval.invisible).toBe(false);

    const activeEval = Modifier.evaluate(compiled, recordActive, {});
    expect(activeEval.invisible).toBe(true);
  });

  test('should compile and evaluate Odoo 19 native python expressions in modifiers', () => {
    const spec = {
      invisible: "(state == 'draft') and (not active)",
      readonly: "user_id == 2"
    };
    const compiled = Modifier.compile(spec);

    const matchRecord = { state: 'draft', active: false, user_id: 2 };
    const mismatchRecord = { state: 'done', active: true, user_id: 1 };

    const matchEval = Modifier.evaluate(compiled, matchRecord, {});
    expect(matchEval.invisible).toBe(true);
    expect(matchEval.readonly).toBe(true);

    const mismatchEval = Modifier.evaluate(compiled, mismatchRecord, {});
    expect(mismatchEval.invisible).toBe(false);
    expect(mismatchEval.readonly).toBe(false);
  });

  test('should evaluate dynamic attrs expressions with the record and environment', () => {
    const compiled = Modifier.compile({
      attrs: "{'invisible': [('user_id', '=', uid)], 'readonly': state == 'done'}"
    });
    expect(compiled.attrsExpr).toBeTruthy();

    const env = { uid: 2 };
    expect(Modifier.evaluate(compiled, recordDraft, env)).toEqual({
      invisible: true,
      readonly: false,
      required: false
    });
    expect(Modifier.evaluate(compiled, recordActive, env)).toEqual({
      invisible: false,
      readonly: true,
      required: false
    });
  });

  test('should isolate modifier evaluation from Object.prototype members', () => {
    const compiled = Modifier.compile({
      invisible: "toString == 'leak' or constructor == 'leak'",
      readonly: 'user_id == 2'
    });
    const env = { state: 'draft' };
    expect(Modifier.evaluate(compiled, { user_id: 2 }, env)).toEqual({
      invisible: false,
      readonly: true,
      required: false
    });
  });

  test('should reject malformed modifier expressions explicitly', () => {
    expect(() => Modifier.compile({ invisible: 'state ==' })).toThrow(/Failed to parse modifier expression/);
    expect(() => Modifier.compile({ attrs: "{'readonly': [" })).toThrow(/Failed to parse attrs expression/);
  });
});
