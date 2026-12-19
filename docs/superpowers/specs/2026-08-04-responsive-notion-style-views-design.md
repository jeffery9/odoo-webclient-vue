# UX/UI Specification: Responsive Notion/Linear-Style Form & List Views

This design specification details the responsive layout, visual guidelines, behavioral logic, and component adapters for the next-generation minimalist UX of the Odoo Semantic Compatibility SDK. This moves our workspace away from traditional heavy-border classic ERP tables toward a sleek, borderless, high-density, multi-device adaptive interface styled after modern tools like Linear, Notion, and Slack.

---

## 1. Global Visual & Aesthetic Token System

All components across `@odoo/vue-runtime` and the SPA client must conform to this minimalist palette:

| Visual Element | Token / Tailwind Class | CSS Style | Purpose |
|---|---|---|---|
| Core Brand Color | `#714B67` (Slate Purple) | `--el-color-primary` | Primary highlights, CTA button actions, and headers. |
| Accent Color | `#01A299` (Teal) | `text-[#01A299]` | Secondary success state, active navigation highlight. |
| Slate Border | `border-slate-100` | `border: 1px solid #f1f5f9;` | Thin, soft container separators. |
| Soft Card BG | `bg-white/80` | `backdrop-filter: blur(12px);` | Semi-transparent frosted-glass containers. |
| High Density Grid | `gap-4 md:gap-6` | - | Dynamic scaling grid tracks. |

---

## 2. Form View Architecture (FormRenderer)

The `FormRenderer` is stripped of its heavy "paper sheet" card backdrops. It adapts natively from wide desktop viewports down to touch-sensitive mobile screens.

```text
  [ Desktop Viewport ]                                    [ Mobile Viewport (<768px) ]
┌──────────────────────────────────────────────┐        ┌──────────────────────────────┐
│  Form Sheet (Borderless Full Width)          │        │  Header Buttons (Full Width) │
│  ┌──────────────────┐ ┌───────────────────┐  │        ├──────────────────────────────┤
│  │ Left Group Card  │ │ Right Group Card  │  │        │  o_notebook_swiper_tabs      │
│  │ (colspan: 2)     │ │ (colspan: 2)      │  │        ├──────────────────────────────┤
│  └──────────────────┘ └───────────────────┘  │        │  Group Card 1 (colspan: 1)   │
│  ┌────────────────────────────────────────┐  │        │  Label                       │
│  │  Notebook Page (Page 1 Active)         │  │        │  [Input (100% Width)]        │
│  └────────────────────────────────────────┘  │        ├──────────────────────────────┤
└──────────────────────────────────────────────┘        │  Chatter Bottom Sheet        │
                                                        └──────────────────────────────┘
```

### 2.1 Spatial Scale & Spacing Rules
* **Container Padding**: Desktop is padded via `p-8` (32px), Tablet/Mobile dynamically scales down to `p-4` (16px) or `p-3` (12px) to maximize real estate on smaller screens.
* **Grid Track Folding**:
  * **Desktop (≥1024px)**: `<group col="4">` compiles to grid columns `display: grid; grid-template-columns: repeat(2, auto 1fr);`.
  * **Tablet (768px to 1023px)**: Any 4-column group degrades to a standard 2-column layout (`repeat(1, auto 1fr)` pair).
  * **Mobile (<768px)**: Grids collapse completely. Form labels and inputs stack vertically: labels render inline as uppercase secondary labels above inputs, and inputs stretch to `width: 100%` width.

### 2.2 Horizontal Page Swiper (Swiper Tabs)
* When rendering `<notebook>` page triggers on mobile, standard tabs wrap and clutter the screen.
* Under 768px, tab lists wrap in a single line with `flex-direction: row; flex-wrap: nowrap; overflow-x: auto; -webkit-overflow-scrolling: touch;`. Left-right touch gestures scroll the tab bar smoothly with hidden browser scrollbars.

### 2.3 Adaptive Chatter Thread Drawer
The heavy bottom `oe_chatter` section is decoupled into a viewport-dependent widget:
* **Large Viewports (≥768px)**: Renders as a滑出式右侧固定抽屉 (Fixed Right Slide Drawer) of width `380px`. Utilizes frosted-glass styling (`backdrop-blur-md bg-white/85 border-l border-slate-150`).
* **Small Viewports (<768px)**: Decouples into a Bottom Sheet dialog that slides up from the lower viewport edge. It locks height to 85% of screen height, offering easy, ergonomic access for thumbs.

---

## 3. List View Architecture (ListRenderer)

The `ListRenderer` moves away from Excel-like dense grids to a modern, card-like fluid list.

### 3.1 Stripeless & Borderless Spacing
* Columns utilize no vertical border dividers (`border-r-0`).
* Cells use touch-friendly vertical padding: `p-3.5 md:p-3` (14px desktop / 12px mobile).
* Grid dividers are restricted to a single 1px bottom border `border-b border-slate-100`.

### 3.2 Hover Card Lifting Effect
* Instead of merely changing row color, hovering a row in desktop mode triggers an aesthetic hover transform:
  * Slight transform scaling: `transform: translateY(-1px) translateZ(0);`
  * Elevates cell background slightly.
  * Adds soft shadow: `box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);`
  * Row corners round softly (`rounded-lg`) during hover.

### 3.3 Floating Bubble Action Bar
When `editable` is set on a list action, instead of stuffing "Confirm/Cancel" buttons inside table rows:
* Clicking a row displays a floating black bubble bar in the absolute bottom-center of the screen:
  `[ ✓ 保存 (Save) ] [ ✗ 丢弃 (Discard) ]`
* Fully animated with CSS transitions (`translate-y-0 opacity-100` from `translate-y-4 opacity-0`).

### 3.4 First-Column Freezing (Mobile Sticky Column)
* When a list table is scrolled horizontally on narrow displays, the first critical column (usually `name` or `number`) is locked in place using `position: sticky; left: 0; z-index: 10; bg-white;`. This prevents users from losing context.

---

## 4. Implementation Phase Checklist & Acceptance Goals

1. **Global CSS Variable Injection**: Add token and utility variables to `apps/web-client/src/main.ts` or custom assets.
2. **FormRenderer Refactoring**: Apply responsive media queries and grid-flex fold transformations.
3. **ListRenderer Refactoring**: Strip vertical borders, implement hover lifting effects and first-column freezing.
4. **Chatter Drawer**: Create the adaptive Slide Drawer/Bottom Sheet drawer wrapper.
5. **Interactive Verification**: Validate with Playwright responsive screen resizing and Vitest unit rendering checks.
