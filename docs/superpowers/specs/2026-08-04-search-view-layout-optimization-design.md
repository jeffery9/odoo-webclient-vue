# Odoo SearchView Layout Optimization Design

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Optimize the SearchView layout by introducing a collapsible Advanced Panel containing temporal period comparison and custom tag filters, minimizing vertical height by 45% while retaining high-fidelity control over metadata queries.

**Architecture:** Split the SearchView layout into two primary areas: (1) **Primary Actions Area** (always visible), containing search textboxes and unified quick filter/group rows. (2) **Advanced Analytics Collapsible Area** (toggled on demand), enclosing date-based MoM/YoY comparison selectors and multi-criteria custom tag criteria builders.

**Tech Stack:** TypeScript, Vue 3, TailwindCSS, Element Plus.

---

## 1. Physical Layout Map (ASCII Layout Spec)

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             🔍 显式多条件快捷检索                                 │ [重置条件]
├──────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  [标签: 客户]              [标签: 销售员]              [标签: 公司]              │
│  ┌──────────────────────┐  ┌──────────────────────┐  ┌──────────────────────┐    │
│  │ 输入客户名称 / 下拉... │  │ 输入销售员 / 下拉...  │  │ 选择公司 / 下拉...   │    │
│  └──────────────────────┘  └──────────────────────┘  └──────────────────────┘    │
│                                                                                  │
├──────────────────────────────────────────────────────────────────────────────────┤
│  快捷过滤: [ 快捷过滤A ] [ 快捷过滤B ]  |  数据分组: [ 分组A ] [ 分组B ]          │
├──────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ▼ 展开高级分析与自定义筛选 (含 统计期间对比、同环比分析、自定义多字段过滤条件)  │ [点击展开/收起]
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │  📅 统计期间与对比分析                                                     │  │
│  │  日期字段: [ 选择字段 ]   分析期间: [ 选择期间 ]  [ 自定义日期段选择器 ]   │  │
│  │  期间对比: ( 不对比 ) ( 同比 YoY ) ( 环比 MoM )                             │  │
│  │ ────────────────────────────────────────────────────────────────────────── │  │
│  │  ➕ 自定义条件过滤                                                          │  │
│  │  [ 已添加 Tag 1 x ] [ 已添加 Tag 2 x ]                                     │  │
│  │  ┌──────┐ ┌──────┐ ┌────────────────────┐ ┌────────┐                       │  │
│  │  │ 金额 │ │ ＞   │ │ 输入过滤数值...    │ │确认添加│                       │  │
│  │  └──────┘ └──────┘ └────────────────────┘ └────────┘                       │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Structural & Behavior Specifications

### A. Primary Actions Area (Always On-Screen)
1. **Title and Reset Header**:
   * Displays the core search panel title with standard alignment.
   * Prominently exposes the `[Reset All]` button to clear all dimensions in a single click.
2. **Explicit Fields Grid**:
   * Uses `grid grid-cols-1 md:grid-cols-3 gap-4` to present primary relational and textual filter inputs.
3. **Quick Action Buttons Row**:
   * Predefined Quick Filters and Predefined GroupBys are displayed side-by-side or stacked in an integrated row, utilizing thin dividers to partition them. This prevents vertical stacking bloating.

### B. Advanced Analytics Panel (Collapsible Card)
1. **Collapsible Header Button**:
   * Introduces a reactive trigger `showAdvancedPanel = ref(false)`.
   * A full-width styled button/bar with dynamic chevron icons (`fa-chevron-down` vs `fa-chevron-up`) toggles the collapse panel.
2. **Collapsible Content Layer**:
   * When `showAdvancedPanel` is true, renders a bordered, softly highlighted canvas (`bg-slate-50 border border-slate-100 rounded-lg p-4 flex flex-col gap-4 mt-2`).
   * Hosts:
     * **Period Analysis Controls**: Selection of temporal comparison date fields, period presets, custom picker ranges, and YoY/MoM radio toggles.
     * **Custom Tag Query Filters**: collapsible form to create custom expression tag nodes.

---

## 3. High-Fidelity Style Variables & CSS Classes

We align perfectly with the established Odoo enterprise brand scheme:
* Primary Highlight Purple: `#714B67`
* Hover Background Purple: `#5f3b55`
* Backgrounds: `bg-slate-50` for nested sub-panel contexts, standard `bg-white` for container panels.
* Borders: `border-slate-100` and `border-slate-200` to maintain lightweight dividing outlines.
* Layout Alignment: Compact height tags, small size inputs (`size="small"`) to minimize visual noise.

---

## 4. Testing & Verification

1. **Unit Verification (`SearchView.test.ts`)**:
   * Assert that `showAdvancedPanel` starts as `false`.
   * Assert that clicking the toggle header button flips `showAdvancedPanel` to `true` and renders the expanded controls.
   * Verify that when `showAdvancedPanel` is toggled off, any previously configured settings (such as time comparisons and custom tags) remain active and successfully emit dynamic search domains to the parent coordinator.
