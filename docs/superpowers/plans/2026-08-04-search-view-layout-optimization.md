# SearchView Layout Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Optimize the SearchView layout by introducing a collapsible Advanced Panel containing temporal period comparison and custom tag filters, minimizing vertical height by 45% while retaining high-fidelity control over metadata queries.

**Architecture:** Split the SearchView layout into two primary areas: (1) **Primary Actions Area** (always visible), containing search textboxes and unified quick filter/group rows. (2) **Advanced Analytics Collapsible Area** (toggled on demand), enclosing date-based MoM/YoY comparison selectors and multi-criteria custom tag criteria builders.

**Tech Stack:** TypeScript, Vue 3, TailwindCSS, Element Plus.

## Global Constraints
* Optimize SearchView layout to introducing collapsible Advanced Panel.
* Minimize vertical height by 45% while retaining high-fidelity control over metadata queries.
* Maintain 100% compatibility with existing Vitest test cases.

---

### Task 1: Implement Collapsible State and Layout in SearchView

**Files:**
- Modify: `packages/vue-runtime/src/renderers/SearchView.ts`
- Modify: `packages/vue-runtime/tests/renderers/SearchView.test.ts`

**Interfaces:**
- Consumes: Existing `SearchView` props and state.
- Produces: Collapsible layout with `showAdvancedPanel` state toggled via chevron header.

- [ ] **Step 1: Write the failing test**

Add a test case under the main `describe('SearchView and SearchPanelRenderer')` block in `packages/vue-runtime/tests/renderers/SearchView.test.ts` to assert correct initial collapsed state and reactive toggle transition.

```typescript
  test('should initialize with collapsed advanced panel and toggle visibility upon click', async () => {
    const arch = {
      type: 'search',
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Name' } }
      ]
    };
    const fieldValues = { name: '' };
    const wrapper = mount(SearchView, {
      props: {
        arch,
        fieldValues,
        activeFilters: [],
        activeGroupBys: []
      }
    });

    // 1. Initial State: showAdvancedPanel is false.
    // Button to expand should be visible, but period selectors (like "日期字段:") should not be rendered.
    expect(wrapper.text()).toContain('展开高级分析');
    expect(wrapper.text()).not.toContain('日期字段:');

    // 2. Click the expand button to toggle it
    const toggleBtn = wrapper.find('.o_adv_toggle_btn');
    expect(toggleBtn.exists()).toBe(true);
    await toggleBtn.trigger('click');

    // 3. Expanded State: showAdvancedPanel is true.
    expect(wrapper.text()).toContain('收起高级分析');
    expect(wrapper.text()).toContain('日期字段:');
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/vue-runtime/tests/renderers/SearchView.test.ts`
Expected: FAIL with text search or selector errors.

- [ ] **Step 3: Write minimal implementation**

Modify `packages/vue-runtime/src/renderers/SearchView.ts`:
1. Inside `setup(props, { emit })`, declare:
   ```typescript
   const showAdvancedPanel = ref(false);
   ```
2. Restructure the returned h-render function elements array:
   - Elements 1 (Title Header), 2 (Fields Input Grid), 3 (Quick Filters button row), 4 (GroupBy row) stay as-is (always visible).
   - Insert an elegant full-width toggler bar (Element 4.5):
     ```typescript
     h('div', {
       class: 'o_adv_toggle_bar flex items-center justify-center border-t border-slate-100 pt-2 pb-1'
     }, [
       h('button', {
         class: 'o_adv_toggle_btn text-xs text-slate-400 hover:text-[#714B67] hover:font-semibold transition-all cursor-pointer flex items-center gap-1 bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1 rounded-full shadow-sm',
         onClick: () => { showAdvancedPanel.value = !showAdvancedPanel.value; }
       }, [
         h('i', { class: showAdvancedPanel.value ? 'fa fa-chevron-up' : 'fa fa-chevron-down', style: 'font-size: 10px;' }),
         h('span', null, showAdvancedPanel.value ? '收起高级分析与自定义筛选' : '展开高级分析与自定义筛选')
       ])
     ])
     ```
   - Conditionally render Section 5 (Period Analysis & Comparison) and Section 6 (Custom Tag Filter List & Creation form) nested together inside a single card:
     ```typescript
     showAdvancedPanel.value ? h('div', {
       class: 'o_adv_panel_card bg-slate-50 border border-slate-150 rounded-xl p-4 flex flex-col gap-4 mt-1 transition-all'
     }, [
       // Period Analysis (original Section 5 elements, but without top border-t)
       h('div', { class: 'flex flex-col gap-2' }, [ ... ]),
       // Custom filters creation row (original Section 6 elements, with a clean top border)
       h('div', { class: 'flex flex-col gap-2 border-t border-slate-200 pt-3' }, [ ... ])
     ]) : null
     ```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/vue-runtime/tests/renderers/SearchView.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/vue-runtime/src/renderers/SearchView.ts packages/vue-runtime/tests/renderers/SearchView.test.ts
git commit -m "feat(vue-runtime): implement collapsible advanced analytics panel inside SearchView"
```
