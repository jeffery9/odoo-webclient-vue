# Odoo Tabbed ERP Advanced Search Hub Design Specification

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the simplified collapsed card inside the `SearchView` collapsible panel with a high-performance, Tabbed ERP Advanced Search Hub. This hub explicitly lists all available fields in a structured criteria matrix with operator selectors, provides a dedicated Group By ordering tab, and bundles temporal comparisons and custom criteria.

**Architecture:** Split the `SearchView` into (1) **Primary Basic Search** (always on screen, 1-2 prominent textboxes), (2) **Full-Width Click Toggler Divider**, and (3) **Tabbed Advanced Search Hub** (collapsible, using Element Plus `ElTabs` & `ElTabPane`).

---

## 1. Tabbed Panel Layout (ASCII Visual Blueprint)

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             🔍 显式多条件快捷检索                                 │ [重置条件]
├──────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  Order: [ 搜索Order...       ]   PARTNER: [ 搜索PARTNER...     ]                 │
│                                                                                  │
├──────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ▼ 展开高级页签检索中心 (含显式多条件表格、多级分组、统计期间)                     │ [点击展开/收起]
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │  [ 🔍 显式多条件检索 ]    [ 🗂️ 数据分组页签 ]    [ 📅 统计期间分析 ]          │  │
│  │ ────────────────────────────────────────────────────────────────────────── │  │
│  │  启用   字段名称     比较条件                 检索数值                     │  │
│  │ ────────────────────────────────────────────────────────────────────────── │  │
│  │  [✓]    订单编号     [ 包含 (like)  ▼ ]       [ 搜索订单编号...         ]  │  │
│  │  [ ]    客户         [ 等于 (=)     ▼ ]       [ 选择客户... (下拉)      ]  │  │
│  │  [✓]    创建日期     [ 在...之间    ▼ ]       [ 2026-08-01 至 2026-08-31]  │  │
│  │  [ ]    总金额       [ 大于 (>)     ▼ ]       [ 输入金额数值...         ]  │  │
│  │ ────────────────────────────────────────────────────────────────────────── │  │
│  │  *提示：仅勾选首列 [✓] 激活的行，才会被加入联合查询 Domain 中。              │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Dynamic State & UI Contract

### A. Core Reactive State (`SearchView.ts`)
*   `activeTab = ref('query_table')`: Tracks active tab pane (`query_table`, `group_by`, `period_analysis`).
*   `queryRows = ref<Record<string, { isActive: boolean; operator: string; value: any }>>({})`: Maps each field name to its explicit query criteria.
    *   *Self-healing default initialization*: On mount or when `arch` changes, dynamically populate `queryRows` with fields found in `arch.children`. Set `isActive` to `false` (or `true` if previously filled with active text) and set a standard default operator based on field types.

### B. Tab 1: 🔍 显式多条件检索 (Field Query Table)
An elegant horizontal table layout explicitly listing all fields compiled from search arch.
1.  **Row Grid Columns**:
    *   **启用/激活 Checkbox (`ElCheckbox`)**: Set `queryRows[fieldName].isActive`.
    *   **字段名称 (Label)**: Dynamic resolved string or field name.
    *   **比较条件 (ElSelect)**:
        *   Textual fields: `=`, `!=`, `like`
        *   Relational fields: `=`, `!=`
        *   Numeric / Temporal fields: `=`, `!=`, `>`, `<`, `between`
    *   **检索数值 (Adaptive Inputs)**:
        *   If operator is `between` and field type is date/datetime: render range selector `ElDatePicker`.
        *   If field has a relation: render relational sugestions dropdown selector `ElSelect`.
        *   Else: standard `ElInput` placeholder.

### C. Tab 2: 🗂️ 数据分组页签 (Group By Dimension)
Consolidates and isolates all Odoo predefined and custom GroupBy dimensions into a dedicated page.
*   Presents flat checkbox buttons representing available GroupBy fields.
*   Enforces hierarchical multi-level grouping arrays in order of user selection.

### D. Tab 3: 📅 统计期间分析 (Temporal Period Analysis)
Consolidates temporal preset dropdowns (This Month, Quarter, Year), custom picker range, YoY / MoM radio selectors, and comparison fields.

---

## 3. High-Fidelity Style Specs & Brand Alignment

*   Tab Headers: Standard Element Plus tabs style styled with Odoo corporate purple hover theme (`color: #714B67`).
*   Table Layout: Compact cell heights, clean light border (`border-slate-100`), subtle alternate row stripes for ultimate Chinese ERP density.
*   Input Controls: Small size (`size="small"`) to minimize spacing overhead.

---

## 4. Test Verification Plan

1.  **Unit Tests (`SearchView.test.ts`)**:
    *   Assert that `queryRows` initializes correctly with all fields in search arch.
    *   Assert that toggling the `ElCheckbox` on a specific row dynamically appends or excludes its criteria inside the emitted `searchChange` Domain array.
    *   Verify `ElTabs` rendering with proper panes (`query_table`, `group_by`, `period_analysis`).
