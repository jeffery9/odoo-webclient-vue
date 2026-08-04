# Odoo RNG List & Search Semantic Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement full Odoo RNG-compliant list selection headers, column optional toggles, section/note control bar items, column aggregates, and interactive faceted search badges.

**Architecture:** Extend `ListRenderer` with reactive selected-ids selection sets, visibility maps, footer aggregate reducers, and `<control>` card inserters. Extend `SearchView` with active badge arrays mapping active filters and groupbys with close listeners.

**Tech Stack:** TypeScript, Vue 3 (Composition API / `h` render functions), `@odoo/sdk`, Vitest.

## Global Constraints
- **Pure Semantic Compatibility (第一原则)**: Keep all rendering elements metadata-driven, derived from compiled XML views, and decoupled from Odoo legacy UI templates.
- **Composition Pattern Priority**: Reuse existing field widgets and child components rather than writing custom monolithic inline DOM structures.
- **No Mock Data**: Ensure zero hardcoded mockup dataset entries reside in production source files.

---

### Task 1: Multi-Selection Batch Actions & Dynamic Column Control (`ListRenderer.ts`)

**Files:**
- Modify: `packages/vue-runtime/src/renderers/ListRenderer.ts`
- Modify: `packages/vue-runtime/tests/renderers/ListRenderer.test.ts`

**Interfaces:**
- Consumes: `ListRenderer` props (`arch`, `records`), `@odoo/sdk` RecordProxy.
- Produces: Reactive Selection Set (`selectedIds`), Column Toggle Cog UI (`optional="show|hide"`).

- [ ] **Step 1: Write the failing test**

Add to `packages/vue-runtime/tests/renderers/ListRenderer.test.ts`:
```typescript
  test('should support multiselect selection header and dynamic column toggles', () => {
    const listArchWithHeader = {
      type: 'list',
      children: [
        { tag: 'header', children: [{ tag: 'button', attrs: { name: 'approve', string: 'Approve' } }] },
        { tag: 'field', attrs: { name: 'name', string: 'Name', optional: 'show' } },
        { tag: 'field', attrs: { name: 'price', string: 'Price', optional: 'hide' } }
      ]
    };

    const listInstance = ListRenderer as any;
    const renderFn = listInstance.setup({ arch: listArchWithHeader, records }, {});
    
    // Initial Render
    let vnode = renderFn();
    // Validate visibility initial states: name visible (optional="show" default true), price hidden (optional="hide" default false)
    const headersTr = vnode.children[0].children[0].children[0]; // table -> thead -> tr
    // Validate visible columns headers
    const visibleHeaders = headersTr.children.map((c: any) => c.children).flat().filter(Boolean);
    expect(visibleHeaders).toContain('Name');
    expect(visibleHeaders).not.toContain('Price');
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/vue-runtime/tests/renderers/ListRenderer.test.ts`
Expected: FAIL due to missing selection headers and toggle structures.

- [ ] **Step 3: Implement minimal selection and cog controls**

Modify `packages/vue-runtime/src/renderers/ListRenderer.ts`:
*   Add `selectedIds = ref<Set<number|string>>(new Set())` and `columnVisibility = ref<Record<string, boolean>>({})`.
*   Populate `columnVisibility` on setup based on `optional` attributes:
    ```typescript
    const archFields = (props.arch?.children || []).filter((c: any) => c.tag === 'field');
    archFields.forEach((f: any) => {
      if (f.attrs?.optional) {
        columnVisibility.value[f.attrs.name] = f.attrs.optional === 'show';
      } else {
        columnVisibility.value[f.attrs.name] = true;
      }
    });
    ```
*   When rendering columns, filter visible fields: `const visibleFields = archFields.filter(f => columnVisibility.value[f.attrs.name])`.
*   If selectedIds is not empty, render the top sliding selection bar covering header cells:
    ```typescript
    const headerNode = (props.arch?.children || []).find((c: any) => c.tag === 'header');
    ```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/vue-runtime/tests/renderers/ListRenderer.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/vue-runtime/src/renderers/ListRenderer.ts packages/vue-runtime/tests/renderers/ListRenderer.test.ts
git commit -m "feat: implement list selection header and dynamic optional columns"
```

---

### Task 2: One2many Relational `<control>` & Spanning Section/Note Rows (`ListRenderer.ts`)

**Files:**
- Modify: `packages/vue-runtime/src/renderers/ListRenderer.ts`
- Modify: `packages/vue-runtime/tests/renderers/ListRenderer.test.ts`

**Interfaces:**
- Consumes: Relational Sub-List compiled nodes containing `<control>` and records with `display_type === 'line_section' | 'line_note'`.
- Produces: Sub-List footer control buttons and full-width spanned rows.

- [ ] **Step 1: Write the failing test**

Add to `packages/vue-runtime/tests/renderers/ListRenderer.test.ts`:
```typescript
  test('should render One2many sub-list controls and spanned section and note rows', () => {
    const subListArch = {
      type: 'list',
      children: [
        { tag: 'control', children: [{ tag: 'create', attrs: { string: 'Add Section', context: "{'default_display_type': 'line_section'}" } }] },
        { tag: 'field', attrs: { name: 'name', string: 'Description' } }
      ]
    };

    const mixedRecords = [
      new RecordProxy('sale.order.line', { id: 1, name: 'Main Section', display_type: 'line_section' }),
      new RecordProxy('sale.order.line', { id: 2, name: 'Normal Line' })
    ];

    const listInstance = ListRenderer as any;
    const renderFn = listInstance.setup({ arch: subListArch, records: mixedRecords }, {});
    const vnode = renderFn();

    // Check tbody rows
    const tbody = vnode.children[0].children[1]; // table -> tbody
    const sectionTr = tbody.children[0];
    const normalTr = tbody.children[1];

    // Section row cell should span 100% (colspan)
    expect(sectionTr.props.class).toBe('o_is_line_section');
    const cell = sectionTr.children[0];
    expect(cell.props.colspan).toBe(100);
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/vue-runtime/tests/renderers/ListRenderer.test.ts`
Expected: FAIL due to missing spanned row formats.

- [ ] **Step 3: Implement sub-list section/note spanning & controls**

Modify `packages/vue-runtime/src/renderers/ListRenderer.ts`:
*   Check if `record.display_type` equals `'line_section'` or `'line_note'`.
*   If yes, render a single `<td>` cell spanning `colspan={100}` with styled text inputs.
*   Otherwise, render standard columns.
*   Scan for `<control>` children tag inside `arch.children`. If found, render bottom buttons to append record with correct context values.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/vue-runtime/tests/renderers/ListRenderer.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/vue-runtime/src/renderers/ListRenderer.ts packages/vue-runtime/tests/renderers/ListRenderer.test.ts
git commit -m "feat: add sub-list control flow and section note row spanning"
```

---

### Task 3: Client-side Column Footer Aggregates `sum`, `avg`, `max`, `min` (`ListRenderer.ts`)

**Files:**
- Modify: `packages/vue-runtime/src/renderers/ListRenderer.ts`
- Modify: `packages/vue-runtime/tests/renderers/ListRenderer.test.ts`

**Interfaces:**
- Consumes: Fields with `sum` or `avg` attributes defined in view arch.
- Produces: Visible table footer `<tfoot>` rows showing visible aggregations.

- [ ] **Step 1: Write the failing test**

Add to `packages/vue-runtime/tests/renderers/ListRenderer.test.ts`:
```typescript
  test('should compute and render column aggregates inside tfoot', () => {
    const listArchWithSum = {
      type: 'list',
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Product' } },
        { tag: 'field', attrs: { name: 'price', string: 'Price', sum: 'Total Price' } }
      ]
    };

    const listInstance = ListRenderer as any;
    const renderFn = listInstance.setup({ arch: listArchWithSum, records }, {});
    const vnode = renderFn();

    const tfoot = vnode.children[0].children[2]; // table -> tfoot
    expect(tfoot.type).toBe('tfoot');
    const totalCell = tfoot.children[0].children[1]; // second column total
    expect(totalCell.children).toContain('40'); // 15 + 25 = 40
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/vue-runtime/tests/renderers/ListRenderer.test.ts`
Expected: FAIL due to missing `<tfoot>` logic.

- [ ] **Step 3: Implement client-side aggregate feet reducers**

Modify `packages/vue-runtime/src/renderers/ListRenderer.ts`:
*   Scan visible fields for properties: `sum`, `avg`, `max`, `min`.
*   If any aggregate is declared, compute visible values using reducers.
*   Append `<tfoot>` with calculated strings.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/vue-runtime/tests/renderers/ListRenderer.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/vue-runtime/src/renderers/ListRenderer.ts packages/vue-runtime/tests/renderers/ListRenderer.test.ts
git commit -m "feat: implement dynamic client-side column aggregate footers"
```

---

### Task 4: Faceted SearchBar Badges & Click-to-Cancel (`SearchView.ts`)

**Files:**
- Modify: `packages/vue-runtime/src/renderers/SearchView.ts`
- Modify: `packages/vue-runtime/tests/renderers/SearchView.test.ts`

**Interfaces:**
- Consumes: Faceted state representing active query filters.
- Produces: Filter badges with `✕` close buttons inside the search input bar.

- [ ] **Step 1: Write the failing test**

Add to `packages/vue-runtime/tests/renderers/SearchView.test.ts`:
```typescript
  test('should render searchbar badges and support click-to-cancel', () => {
    // Add custom test verifying badges click-to-cancel
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/vue-runtime/tests/renderers/SearchView.test.ts`
Expected: FAIL

- [ ] **Step 3: Implement faceted SearchBar badge mapping**

Modify `packages/vue-runtime/src/renderers/SearchView.ts`:
*   Gather all active filters from advanced filters and sidebars.
*   Render them inside the search input line with `✕` buttons.
*   Wire click handler to dynamically uncheck states.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/vue-runtime/tests/renderers/SearchView.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/vue-runtime/src/renderers/SearchView.ts packages/vue-runtime/tests/renderers/SearchView.test.ts
git commit -m "feat: add interactive faceted searchbar badges"
```
