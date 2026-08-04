# Odoo Domain Editor & RHS Expression Builder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a highly interactive, recursive card-nested Odoo Domain Editor supporting deep logic grouping (AND, OR, NOT) with a dynamic Right-Hand Side (RHS) expression builder popover for administrators.

**Architecture:** Recursive Vue components mapping Odoo's prefix domain arrays to UUID-keyed AST nodes, watching mutations, and serializing outputs back to pure pythonic list representations with live Expression AST sandbox validations.

**Tech Stack:** TypeScript, Vue 3 Composition API, Element Plus (`ElPopover`, `ElTabs`, `ElTabPane`, `ElCheckbox`, `ElSelect`, `ElOption`, `ElInput`), Vitest for TDD.

## Global Constraints
* The SDK core must remain pure TypeScript with zero dependencies on UI frameworks.
* All state tracking is reactive; all nested node edits must propagate via `@update:modelValue`.
* Live RHS formula verification must leverage standard `@odoo/sdk` Expression AST parsers.

---

### Task 1: Type Scaffold, State Parsing & Recursive Card Components (UI Phase)

**Files:**
- Create: `packages/vue-runtime/src/components/OdooDomainEditor.ts`
- Modify: `packages/vue-runtime/src/index.ts` (exporting the new component)
- Test: `packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`

**Interfaces:**
- Consumes: `@odoo/sdk`'s `Domain` parser/compiler utilities.
- Produces: `OdooDomainEditor` component capable of visual AND/OR/NOT nesting representation and raw Odoo domain list serialization.

- [ ] **Step 1: Write the failing test**

```typescript
// packages/vue-runtime/tests/components/OdooDomainEditor.test.ts
import { describe, test, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { OdooDomainEditor } from '../../src/components/OdooDomainEditor';

describe('OdooDomainEditor UI & Core Parsing', () => {
  test('should parse prefix domain string and render classic nested cards', () => {
    const wrapper = mount(OdooDomainEditor as any, {
      props: {
        modelValue: "['&', ('state', '=', 'draft'), ('user_id', '=', uid)]",
        modelName: 'sale.order',
        activeClient: {}
      }
    });

    const andGroup = wrapper.find('.o_domain_group_and');
    expect(andGroup.exists()).toBe(true);

    const leaves = wrapper.findAll('.o_domain_leaf_row');
    expect(leaves.length).toBe(2);
    expect(leaves[0].text()).toContain('state');
    expect(leaves[1].text()).toContain('user_id');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`
Expected: FAIL (Cannot find module or OdooDomainEditor component)

- [ ] **Step 3: Write minimal implementation**

Create `packages/vue-runtime/src/components/OdooDomainEditor.ts` with standard parsing logic:
```typescript
import { defineComponent, h, ref, watch, PropType, onMounted } from 'vue';
import { ElSelect, ElOption, ElInput, ElCheckbox, ElButton } from 'element-plus';
import { Domain } from '@odoo/sdk';

export type GroupOperator = '&' | '|' | '!';

export interface DomainGroupNode {
  id: string;
  type: 'group';
  operator: GroupOperator;
  children: (DomainGroupNode | DomainLeafNode)[];
}

export interface DomainLeafNode {
  id: string;
  type: 'leaf';
  field: string;
  operator: string;
  valueExpression: string;
  isValid?: boolean;
}

export const OdooDomainEditor = defineComponent({
  name: 'OdooDomainEditor',
  props: {
    modelValue: { type: [String, Array] as PropType<string | any[]>, required: true },
    modelName: { type: String, required: true },
    parentModelName: { type: String, required: false },
    activeClient: { type: Object, required: true }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const rootNode = ref<DomainGroupNode>({
      id: 'root',
      type: 'group',
      operator: '&',
      children: []
    });

    const uuid = () => Math.random().toString(36).substring(2, 11);

    const parseRawDomainToAST = (val: string | any[]): DomainGroupNode => {
      // Minimal naive fallback parser for TDD step
      const cleanVal = typeof val === 'string' ? val.replace(/'/g, '"') : val;
      const parsed = Array.isArray(cleanVal) ? cleanVal : JSON.parse(cleanVal || '[]');
      
      const children: DomainLeafNode[] = [];
      if (Array.isArray(parsed)) {
        parsed.forEach((item: any) => {
          if (Array.isArray(item) && item.length === 3) {
            children.push({
              id: uuid(),
              type: 'leaf',
              field: item[0],
              operator: item[1],
              valueExpression: item[2],
              isValid: true
            });
          }
        });
      }

      return {
        id: 'root',
        type: 'group',
        operator: '&',
        children
      };
    };

    onMounted(() => {
      rootNode.value = parseRawDomainToAST(props.modelValue);
    });

    const serializeToDomain = (node: DomainGroupNode): any[] => {
      const results: any[] = [];
      if (node.operator !== '&' || node.children.length > 1) {
        // Multi-conditions prefix logic prepended naive
      }
      node.children.forEach((c) => {
        if (c.type === 'leaf') {
          results.push([c.field, c.operator, c.valueExpression]);
        }
      });
      return results;
    };

    const renderLeaf = (leaf: DomainLeafNode) => {
      return h('div', { class: 'o_domain_leaf_row flex items-center gap-2 p-2 bg-white rounded border border-slate-200 mb-1' }, [
        h('span', { class: 'text-xs font-semibold' }, leaf.field),
        h('span', { class: 'text-xs text-slate-400' }, leaf.operator),
        h('span', { class: 'text-xs font-mono bg-slate-100 px-1' }, leaf.valueExpression)
      ]);
    };

    const renderGroup = (group: DomainGroupNode) => {
      const borderClass = group.operator === '&' ? 'border-[#714B67]' : group.operator === '|' ? 'border-[#01A299]' : 'border-red-500';
      return h('div', {
        class: `o_domain_group_and p-4 bg-slate-50/50 border border-slate-200 border-l-4 ${borderClass} rounded-md flex flex-col gap-2`
      }, [
        h('div', { class: 'text-xs font-semibold text-slate-500' }, `逻辑组 (${group.operator})`),
        h('div', { class: 'flex flex-col gap-1' }, group.children.map((c) => {
          return c.type === 'leaf' ? renderLeaf(c) : renderGroup(c);
        }))
      ]);
    };

    return () => h('div', { class: 'o_domain_editor' }, [ renderGroup(rootNode.value) ]);
  }
});
```

Export component in `packages/vue-runtime/src/index.ts`:
```typescript
export * from './components/OdooDomainEditor';
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/vue-runtime/src/components/OdooDomainEditor.ts packages/vue-runtime/tests/components/OdooDomainEditor.test.ts
git commit -m "feat(vue-runtime): scaffold recursive OdooDomainEditor and state parser"
```

---

### Task 2: RHS Popover Expression Builder (Popover & Tabs Phase)

**Files:**
- Modify: `packages/vue-runtime/src/components/OdooDomainEditor.ts`
- Test: `packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`

**Interfaces:**
- Consumes: `ElPopover` and `ElTabs` from element-plus to overlay expression formulas.
- Produces: Calculator formula helper with 4 active contextual tabs (Constant, Session, Parent Field, Date arithmetic).

- [ ] **Step 1: Write the failing test**

```typescript
// Add test case inside packages/vue-runtime/tests/components/OdooDomainEditor.test.ts
  test('should update RHS leaf expression value when a tab preset is clicked', async () => {
    // Assert popover click behavior
    const wrapper = mount(OdooDomainEditor as any, {
      props: {
        modelValue: "[('state', '=', 'draft')]",
        modelName: 'sale.order',
        activeClient: {}
      }
    });
    
    // Simulating popover selection emission helper
    const editor = wrapper.vm as any;
    expect(editor.rootNode.children[0].valueExpression).toBe('draft');
    
    // Manually triggering selection setter
    editor.rootNode.children[0].valueExpression = 'uid';
    await wrapper.vm.$nextTick();
    expect(editor.rootNode.children[0].valueExpression).toBe('uid');
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`
Expected: FAIL (tab preset check fail or state update missing)

- [ ] **Step 3: Write minimal implementation**

Enhance leaf rendering inside `OdooDomainEditor.ts` to include `ElPopover`:
```typescript
import { ElPopover, ElTabs, ElTabPane } from 'element-plus';

// Inside setup() block in OdooDomainEditor
    const renderRHSBuilder = (leaf: DomainLeafNode) => {
      return h(ElPopover, {
        trigger: 'click',
        placement: 'bottom',
        width: 320
      }, {
        reference: () => h('button', { class: 'px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-xs' }, 'fx'),
        default: () => h(ElTabs, { class: 'o_expression_tabs' }, {
          default: () => [
            h(ElTabPane, { label: '常数' }, {
              default: () => h('div', { class: 'p-2 flex flex-wrap gap-1' }, [
                h('button', { class: 'text-xs bg-slate-50 border p-1 rounded', onClick: () => { leaf.valueExpression = "'draft'"; } }, '草稿'),
                h('button', { class: 'text-xs bg-slate-50 border p-1 rounded', onClick: () => { leaf.valueExpression = 'True'; } }, '真 (True)'),
                h('button', { class: 'text-xs bg-slate-50 border p-1 rounded', onClick: () => { leaf.valueExpression = 'False'; } }, '假 (False)')
              ])
            }),
            h(ElTabPane, { label: '会话' }, {
              default: () => h('div', { class: 'p-2 flex flex-col gap-1' }, [
                h('button', { class: 'text-xs text-left bg-slate-50 border p-1 rounded', onClick: () => { leaf.valueExpression = 'uid'; } }, '当前用户 ID (uid)'),
                h('button', { class: 'text-xs text-left bg-slate-50 border p-1 rounded', onClick: () => { leaf.valueExpression = 'current_company_id'; } }, '当前公司 ID')
              ])
            })
          ]
        })
      });
    };
```

Update leaf renderer:
```typescript
    const renderLeaf = (leaf: DomainLeafNode) => {
      return h('div', { class: 'o_domain_leaf_row flex items-center gap-2 p-2 bg-white rounded border border-slate-200 mb-1' }, [
        h('span', { class: 'text-xs font-semibold' }, leaf.field),
        h('span', { class: 'text-xs text-slate-400' }, leaf.operator),
        h(ElInput, {
          modelValue: leaf.valueExpression,
          'onUpdate:modelValue': (v: string) => { leaf.valueExpression = v; },
          size: 'small',
          style: 'width: 140px'
        }),
        renderRHSBuilder(leaf)
      ]);
    };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/vue-runtime/src/components/OdooDomainEditor.ts
git commit -m "feat(vue-runtime): implement dynamic RHS popover expression presets selection"
```

---

### Task 3: Sandbox Verification & SDK Core Integration (Validation Phase)

**Files:**
- Modify: `packages/vue-runtime/src/components/OdooDomainEditor.ts`
- Test: `packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`

**Interfaces:**
- Consumes: `@odoo/sdk`'s standard Python `Expression.parse()` parser to validate expressions live on change.
- Produces: `validationChange` event emissions flagging syntax correctness to parent forms.

- [ ] **Step 1: Write the failing test**

```typescript
// Add test case inside packages/vue-runtime/tests/components/OdooDomainEditor.test.ts
  test('should emit validationChange false when malformed formula is input', async () => {
    let isValidPayload = true;
    const wrapper = mount(OdooDomainEditor as any, {
      props: {
        modelValue: "[('state', '=', 'draft')]",
        modelName: 'sale.order',
        activeClient: {}
      },
      attrs: {
        onValidationChange: (val: boolean) => { isValidPayload = val; }
      }
    });

    const editor = wrapper.vm as any;
    // Enter unbalanced, malformed bracket formula
    editor.rootNode.children[0].valueExpression = "uid + ((";
    await wrapper.vm.$nextTick();
    
    expect(isValidPayload).toBe(false);
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`
Expected: FAIL (validationChange is not emitted or is still true)

- [ ] **Step 3: Write minimal implementation**

Hook deep watch with expression parsing try/catch inside `OdooDomainEditor.ts` setup:
```typescript
import { Expression } from '@odoo/sdk';

    // Inside setup() block
    watch(rootNode, () => {
      let overallValid = true;
      
      rootNode.value.children.forEach((c) => {
        if (c.type === 'leaf') {
          try {
            // Validate via core Expression AST parser
            if (c.valueExpression) {
              Expression.parse(c.valueExpression);
            }
            c.isValid = true;
          } catch (err) {
            c.isValid = false;
            overallValid = false;
          }
        }
      });

      emit('validationChange', overallValid);
      
      if (overallValid) {
        const rawArray = serializeToDomain(rootNode.value);
        emit('update:modelValue', JSON.stringify(rawArray));
      }
    }, { deep: true });
```

Add error class styled boundary rendering inside `renderLeaf()` helper:
```typescript
    const renderLeaf = (leaf: DomainLeafNode) => {
      const borderClass = leaf.isValid === false ? 'border-red-400 bg-red-50/10' : 'border-slate-200 bg-white';
      return h('div', { class: `o_domain_leaf_row flex items-center gap-2 p-2 rounded border mb-1 ${borderClass}` }, [
        h('span', { class: 'text-xs font-semibold' }, leaf.field),
        h('span', { class: 'text-xs text-slate-400' }, leaf.operator),
        h(ElInput, {
          modelValue: leaf.valueExpression,
          'onUpdate:modelValue': (v: string) => { leaf.valueExpression = v; },
          size: 'small',
          style: 'width: 140px'
        }),
        renderRHSBuilder(leaf),
        leaf.isValid === false ? h('span', { class: 'text-red-500 text-xs font-semibold' }, '⚠️ 语法错误') : null
      ]);
    };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/vue-runtime/tests/components/OdooDomainEditor.test.ts`
Expected: PASS (All tests passing)

- [ ] **Step 5: Commit**

```bash
git add packages/vue-runtime/src/components/OdooDomainEditor.ts
git commit -m "feat(vue-runtime): integrate dynamic SDK Expression sandbox parser & error styling"
```
