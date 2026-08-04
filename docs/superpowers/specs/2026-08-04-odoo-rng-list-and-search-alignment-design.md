# Odoo RNG List & Search Semantic Alignment Specification (RNG 深度语义对齐设计规约)

This design specification outlines the architectural blueprint for aligning the Odoo Client SDK and Vue Runtime with Odoo's native view templates (`list_view.rng`, `search_view.rng`). It addresses the gaps in sliding multi-action headers, dynamic column visibility controllers, sub-list control flow with section/note row spanning, client-side column footers, and faceted search badges.

---

## 1. Architectural Overview & Context Integration

Following our **Pure Semantic Compatibility (第一原则)**, all structural modifications and metadata resolutions will remain 100% metadata-driven and decoupled from the presentation DOM.

```text
               Parsed View Arch (Semantic IR)
                             │
            ┌────────────────┴────────────────┐
            ▼                                 ▼
      ListRenderer                      SearchView
            │                                 │
     (Reactive State)                  (Faceted State)
 ┌──────────┼──────────┐                      │
 ▼          ▼          ▼                      ▼
Header    Control    Footers             Faceted Badges
Toolbar   Bar O2M   (Sum/Avg)             [Label ✕]
```

---

## 2. Component Design & Functional Contract

### A. List Multi-Selection Batch Action Header (`<header>`)
1.  **State Management**:
    *   `ListRenderer` maintains a reactive `selectedIds` `Set<number|string>` containing checked row record IDs.
    *   A select-all checkbox in the table header cell toggles selection of all visible records on the current page.
2.  **Compilation & Display**:
    *   The `list` AST is scanned for any child `<header>` element. If found, its child `<button>` tags are parsed into button metadata definitions.
    *   When `selectedIds.size > 0`, `ListRenderer` injects a sliding top bar containing these compiled action buttons, covering the standard table header.
    *   Clicking a header button executes a batch call-kw or a client-action against the complete array of selected IDs.
3.  **Styles**: Scoped CSS rules for `.o_list_selection_header` with a sliding transitions (`transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)`).

### B. Dynamic Columns Cog Controller (`optional="show|hide"`)
1.  **Metadata Parsing**:
    *   The XML/Arch compiler retains the `optional` attribute (`"show" | "hide"`) on list `<field>` nodes.
2.  **Visibility State**:
    *   `ListRenderer` maintains a reactive `columnVisibility` object mapping each field name to its active boolean visibility status.
    *   Initialized as:
        *   `optional="show"` ──► `true`
        *   `optional="hide"` ──► `false`
        *   No `optional` attribute ──► `true` (non-toggleable, always visible).
3.  **The Cog Dropdown Popover**:
    *   A minimal cog `⚙️` button is rendered in the final column header cell of the list view.
    *   Clicking it toggles an absolute overlay containing checkbox list items for each toggleable column field, allowing real-time reactivity when toggled.

### C. Relational 明细/Sub-List Controls & Spans (`<control>`)
1.  **The Control Bar**:
    *   Inside Form view sub-lists (One2many/Many2many), if a `<control>` child node is parsed in the relational view arch, we render a footer control bar.
    *   The bar contains:
        *   `➕ Add a line` (inserts standard blank record).
        *   `📁 Add a section` (creates a row with `display_type === 'line_section'`).
        *   `📝 Add a note` (creates a row with `display_type === 'line_note'`).
2.  **Special Row Layout Spanning**:
    *   If a row has `display_type === 'line_section'`, we render a single `<td>` spanning `colspan="100"` with class `.o_is_line_section`. Background `#f8fafc`, text colored with primary purple `#714B67`, bold, representing a divider.
    *   If a row has `display_type === 'line_note'`, we render a single `<td>` spanning `colspan="100"` with class `.o_is_line_note`. Text is italicized with light gray color representing inline comments.
    *   Both rows support inline edit toggles on their `name` description fields.

### D. Column Footer Aggregates (`sum`, `avg`, `max`, `min`)
1.  **Computation Hook**:
    *   We inspect all `<field>` elements for metadata fields: `sum`, `avg`, `max`, `min`.
2.  **Client-Side Reducers**:
    *   Upon rendering, a table `<tfoot>` is mounted if any of these attributes exist.
    *   Visible float/integer values in the active records dataset are passed through specific functional reducers:
        *   `sum` ──► `visibleRecords.reduce((acc, r) => acc + (Number(r.get(f)) || 0), 0)`
        *   `avg` ──► sum divided by non-null record count.
        *   `max` / `min` ──► standard bounds mapping.
3.  **Styling**:
    *   Footers render aggregate labels (e.g. "合计：" or "平均：") aligned right, styled with classic bookkeeping accounting underlines (`border-top: 1px solid #e2e8f0; border-bottom: 3px double #cbd5e1`).

### E. Faceted SearchBar Badges (Interactive Filter Hub)
1.  **Unified State Mapping**:
    *   `SearchView` maintains a list of `activeBadges`, combining search context, active filters, and groupbys.
2.  **Visual Rendition**:
    *   Renders badges as rounded, interactive inline boxes directly inside the search input bar.
    *   Each filter/groupby badge contains a distinct `✕` cancel button.
3.  **Reactive Re-fetching**:
    *   Clicking `✕` removes the corresponding item from search/groupby states and reactively triggers a dataset query update.

---

## 3. Test & Verification Matrix (TDD)

We will implement dedicated integration tests in Vue-Runtime verifying:
1.  `ListRenderer` selections correctly trigger selection toolbar overlay insertion.
2.  Dynamic cog toggling reactively adds/removes table columns from active rendering lists.
3.  `<control>` bar clicks instantiate O2M records with appropriate `display_type` and span columns.
4.  Client reducers compute correct aggregations (`sum`, `avg`) and render `<tfoot>` cells.
5.  Search badge removal successfully updates the query domains.
