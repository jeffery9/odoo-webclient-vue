# Technical Specification: Odoo Domain Editor & RHS Expression Builder

This design specification details the architecture, rendering logic, dynamic state conversion, and right-hand side (RHS) expression-building layers for the Odoo Domain Editor. This component enables system administrators and low-code developers to visually construct and validate complex nested domains (AND, OR, NOT groups) with powerful dynamic values (context, session variables, parent references, and timezone-agnostic date offset formulas).

---

## 1. Core Vision & Requirements

### 1.1 Objective & Target Audience
The component serves **System Administrators and Low-Code Developers (Audience B)**. It provides a visual nested logic tree capable of matching Odoo's native prefix syntax and arbitrary nesting depth, while offering a guided RHS editor to build valid Python-like expressions evaluated by the server.

### 1.2 Use Cases
* **Window Action Domain Limits**: Visual composition of record limits on action definitions.
* **Relational Field Domains**: Direct inline construction of relational domain attributes (e.g. `domain="[('company_id', '=', parent.company_id)]"`).
* **Record Rules Definition**: Configuring complex enterprise access rules safely.

---

## 2. Technical Architecture & Data Models

The editor uses an Abstract Syntax Tree (AST) structure compatible with the SDK's core Domain parser. To support Vue's reactivity and stable list key mapping, each node in the editing tree is assigned a unique UUID.

### 2.1 AST Type Definitions (`DomainEditorNode`)
```typescript
export type GroupOperator = '&' | '|' | '!';

export interface DomainGroupNode {
  id: string;               // Unique client-side tracking UUID
  type: 'group';
  operator: GroupOperator;  // & (AND), | (OR), ! (NOT)
  children: (DomainGroupNode | DomainLeafNode)[];
}

export interface DomainLeafNode {
  id: string;               // Unique client-side tracking UUID
  type: 'leaf';
  field: string;            // Left-hand side Odoo field (e.g., 'partner_id')
  operator: string;         // Operator (e.g., '=', '!=', 'in', 'like', 'child_of')
  valueExpression: string;  // Right-hand side dynamic expression (e.g., 'parent.company_id')
}

export type DomainEditorNode = DomainGroupNode | DomainLeafNode;
```

### 2.2 Serialization & Parsing (The Lifecycle Bridge)
* **Import (String/Array ──► Reactive AST)**:
  1. The input string or array is parsed using `@odoo/sdk`'s `Domain.parse()`.
  2. The parser produces standard AST logical blocks (`AndNode`, `OrNode`, `LeafNode`).
  3. A recursive mapper walks this tree, assigning standard UUIDs and generating a reactive `DomainGroupNode` state.
* **Export (Reactive AST ──► Raw Odoo Domain String)**:
  1. A deep watcher listens to the state tree.
  2. A recursive serializer walks the node structures, striping away the tracking `id` and flattening logical connectors to standard prefix nested array format (e.g. `['&', ['state', '=', 'draft'], ['user_id', '=', 'uid']]`).
  3. The array is formatted back into a python-compatible domain list string and emitted through `@update:modelValue`.

---

## 3. UI & Visual Component Design (Option A: Classic Card Nesting)

The layout is conformed strictly with **Option A (Classic Odoo Purple Nested Cards)**, matching Odoo's corporate guidelines.

### 3.1 Logical Nested Card Styling Rules
* **AND Group (`&`)**: Soft gray card background (`bg-slate-50/50`) with an explicit Odoo Purple left border highlight (`border-l-4 border-[#714B67]`). Contains a header label "并且 (AND)" and action buttons to "添加子条件" (Add Leaf) or "添加逻辑组" (Add Group).
* **OR Group (`|`)**: Highlighted with an Odoo Teal left border (`border-l-4 border-[#01A299]`) and header "或者 (OR)".
* **NOT Group (`!`)**: Highlighted with an Alert Orange/Red left border (`border-l-4 border-red-500`) and header "非 (NOT)". Contains exactly one child node container.

### 3.2 Leaf Node Component Layout
Each Leaf is rendered on a single horizontal row with high spatial density:
* **Checkbox Activator**: Toggle to temporarily disable/enable current branch leaf.
* **Left-Hand Side Field Selector (`ElSelect`)**: Dynamically populated with Odoo model fields matching metadata schema.
* **Comparison Operator (`ElSelect`)**: Options customized based on selected field type (e.g., `child_of` for m2o/hierarchy, `like` for char, numeric operators for int/float).
* **Right-Hand Side Input Wrapper**: Comprises a text field displaying the active expression string, alongside a formula trigger button (`fa fa-calculator`) to evoke the Popover.

---

## 4. RHS Expression Builder (Option 1: Popover Tabs Selection)

Clicking the calculator button next to any RHS input displays a targeted contextual `ElPopover`.

### 4.1 Tab Structure
1. **💾 常数 (Constants)**: Quick pre-sets for `True`, `False`, `None`, and empty array `[]` as well as standard strings.
2. **👤 会话变量 (Session Props)**: Injects global Odoo security and session identifiers:
   * `uid`: Active user ID.
   * `current_company_id`: Current active company.
   * `allowed_company_ids`: Active company set array.
   * `context.get('default_partner_id')`: Fallbacks.
3. **📁 父表引用 (Parent Fields)**: Scans parent metadata through `parentModelName` and lists active parent properties (e.g., `parent.partner_id`, `parent.state`). Double-clicking a field automatically appends the `parent.` path prefix.
4. **📅 时间日期偏移 (Date Arithmetic)**: A step-by-step assistant for temporal offsets:
   * Preset selections (e.g., "今天", "本周开始", "30天前").
   * Generates conformed python-like timezone-agnostic strings:
     * `datetime.date.today()`
     * `datetime.date.today() - timedelta(days=30)`

---

## 5. Parser Integration & Safety Sandbox

To maintain server integrity and prevent malformed domain uploads, the editor implements real-time compilation and sandbox rules.

### 5.1 Real-Time Syntax Verification
* On every keystroke or selection in the RHS text area, the system tries to compile the expression:
  ```typescript
  try {
    Expression.parse(leafNode.valueExpression);
    leafNode.isValid = true;
  } catch (err) {
    leafNode.isValid = false;
    // Mark row border as red, append tooltip displaying error trace
  }
  ```
* If any node in the AST has `isValid === false`, the overall component emits `validationChange` event with `false` to block parent saving transactions.

### 5.2 Sandbox Security Rules
The parser verifies that hand-written formulas contain only whitelisted symbols:
* **Allowed Identifiers**: `uid`, `user`, `context`, `parent`, `current_company_id`, `allowed_company_ids`, `active_id`, `active_ids`.
* **Allowed Methods**: `datetime.date.today()`, `datetime.datetime.now()`, `timedelta()`, `time()`.
* Any external module import or unauthorized Python method invocation (e.g., file system or network APIs) is actively flagged as an invalid security hazard and rejected in real-time.

---

## 6. Implementation Checklist & Verification Criteria

1. **Scaffold Component Shell**: Register widget type `'domain_editor'` inside `@odoo/vue-runtime`.
2. **Recursive Logic Component**: Build `DomainNodeRenderer` supporting dynamic deep indentation and delete operators.
3. **RHS Popover**: Write the element popover displaying the 4 predefined functional tabs.
4. **SDK Compiler Sync**: Bind RHS outputs to `Expression.parse()` validation pipelines.
5. **E2E & TDD coverage**: Add unit tests checking recursive group additions, popover selection updates, and raw Python string serializations.
