import { describe, test, expect } from 'vitest';
import { ArchCompiler } from '../../src/arch/compiler.js';

describe('Odoo XML Arch & QWeb Compiler', () => {
  test('should compile basic Odoo view XML with nested elements and modifiers', () => {
    const xml = `
      <form string="Partner">
          <group>
              <field name="name" required="1"/>
              <field name="email" widget="email" attrs="{'readonly': [('state', '=', 'done')]}"/>
          </group>
          <button name="action_confirm" type="object" string="Confirm"/>
      </form>
    `;

    const compiled = ArchCompiler.compile(xml);

    expect(compiled.tag).toBe('form');
    expect(compiled.attrs.string).toBe('Partner');
    
    // Group children
    const group = compiled.children?.[0];
    expect(group?.tag).toBe('group');
    
    // Field 1: name
    const fieldName = group?.children?.[0];
    expect(fieldName?.tag).toBe('field');
    expect(fieldName?.attrs.name).toBe('name');
    expect(fieldName?.modifiers?.required).toBe(true);

    // Field 2: email
    const fieldEmail = group?.children?.[1];
    expect(fieldEmail?.tag).toBe('field');
    expect(fieldEmail?.attrs.name).toBe('email');
    expect(fieldEmail?.attrs.widget).toBe('email');
    // modifiers.readonly is compiled from attrs
    expect(fieldEmail?.modifiers?.readonly).toEqual(['state', '=', 'done']);

    // Button: action_confirm
    const button = compiled.children?.[1];
    expect(button?.tag).toBe('button');
    expect(button?.attrs.name).toBe('action_confirm');
    expect(button?.attrs.type).toBe('object');
  });

  test('should compile QWeb conditionals and directives natively', () => {
    const xml = `
      <form>
          <field name="name"/>
          <t t-if="state == 'done'">
              <field name="date_done"/>
          </t>
      </form>
    `;

    const compiled = ArchCompiler.compile(xml);

    expect(compiled.tag).toBe('form');
    expect(compiled.children?.[0].tag).toBe('field');

    const qwebIf = compiled.children?.[1];
    expect(qwebIf?.tag).toBe('t');
    expect(qwebIf?.type).toBe('if');
    expect(qwebIf?.expr).toBe("state == 'done'");
    expect(qwebIf?.children?.[0].tag).toBe('field');
    expect(qwebIf?.children?.[0].attrs.name).toBe('date_done');
  });

  test('should preserve meaningful text nodes and drop formatting whitespace', () => {
    const xml = `
      <form>
          <sheet>
              <div class="note">Hello <b>world</b></div>
              <button name="action_confirm" type="object">Confirm</button>
          </sheet>
      </form>
    `;
    const compiled = ArchCompiler.compile(xml);
    const sheet = compiled.children?.[0];
    const div = sheet?.children?.[0];
    expect(div?.children?.[0]).toEqual({ type: 'text', text: 'Hello' });
    expect(div?.children?.[1].tag).toBe('b');
    expect(div?.children?.[1].children?.[0]).toEqual({ type: 'text', text: 'world' });
    const button = sheet?.children?.[1];
    expect(button?.children?.[0]).toEqual({ type: 'text', text: 'Confirm' });
  });

  test('should decode XML entities and expose t-if metadata on any tag', () => {
    const xml = `<form><field name="website" invisible="website != ''"/><a href="https://example.com?a=1&amp;b=2">Link</a></form>`;
    const compiled = ArchCompiler.compile(xml);
    expect(compiled.children?.[0].attrs.invisible).toBe("website != ''");
    expect(compiled.children?.[1].attrs.href).toBe('https://example.com?a=1&b=2');
  });

  test('should ignore XML declaration and compile modifiers on sheet and page tags', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <form>
        <sheet invisible="state == 'done'">
          <notebook>
            <page string="Lines" readonly="1">
              <field name="name"/>
            </page>
          </notebook>
        </sheet>
      </form>`;
    const compiled = ArchCompiler.compile(xml);
    expect(compiled.tag).toBe('form');
    const sheet = compiled.children?.[0];
    expect(sheet?.tag).toBe('sheet');
    expect(sheet?.modifiers?.invisible).toBeTruthy();
    const page = sheet?.children?.[0]?.children?.[0];
    expect(page?.tag).toBe('page');
    expect(page?.modifiers?.readonly).toBe(true);
  });

  test('should retain both t-if and t-foreach when declared on the same node', () => {
    const xml = `<form><t t-foreach="lines" t-as="line" t-if="line.active"><field name="name"/></t></form>`;
    const compiled = ArchCompiler.compile(xml);
    const loopNode = compiled.children?.[0];
    expect(loopNode?.type).toBe('foreach');
    expect(loopNode?.expr).toBe('lines');
    expect(loopNode?.as).toBe('line');
    expect(loopNode?.ifExpr).toBe('line.active');
    expect(loopNode?.children?.[0].attrs.name).toBe('name');
  });
});
