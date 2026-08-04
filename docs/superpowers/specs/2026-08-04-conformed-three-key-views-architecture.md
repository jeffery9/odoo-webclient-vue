# Odoo Conformed Three Key Views Specification (Form / List / Kanban)

## 1. 📐 Architectural Contract & Paradigm Split (语义对齐与表现重构契约)

We align strictly with the **Odoo Semantic Contract** and explicitly reject the Odoo Web Native legacy.

```text
                Odoo XML / QWeb Semantic Contract
                               │
            ┌──────────────────┴──────────────────┐
            ▼                                     ▼
     Aligned Semantic IR                    Presentation Layer (Rewrite!)
   - XML Arch Field Tree                   - CSS Grid 12-Col Responsive
   - Notebook Tabs Structure               - Mobile Swipe Navigation
   - Modifier Evaluation Context           - Client-side Reactive Pinia Proxy
   - ORM Onchange & Write RPC              - Open-closed Decoupled Registries
```

---

## 2. 📝 Form View: Adaptive Grid & persistent Collaboration Dock (表单视图规格)

### 2.1 12-Col Responsive Grid (12列响应式弹性栅格)
- **Grid Layout**: `<group>` nodes compile to dynamic CSS Grid classes, dropping standard tables in favor of:
  - **Desktop (>= 1024px)**: 4-column balanced grid.
  - **Tablet (>= 768px)**: 2-column stacked grid.
  - **Mobile (< 768px)**: 1-column layout folding automatically to prevent any label truncation.
- **Title Headings**: Standard `.oe_title` maps directly to:
  - `h1` (28px) for primary name fields.
  - `h2` (20px) for parent or category fields.
  - `label` (11px, bold, muted slate uppercase text) for metadata labels.

### 2.2 Touch Swiper Notebook (移动端手势滑块)
- **Desktop/Tablet**: Standard tab bar with custom pointer highlights.
- **Mobile (< 768px)**: When tab count exceeds 3, the tab bar automatically transitions into a **Touch Swiper** container featuring a smooth horizontal slider and a subtle right-side gradient overlay to signal hidden overflow.

### 2.3 Persistent Right-Hand Collaboration Dock (70/30 双向坞)
- **Form Layout Partition**: A 100vh CSS Grid divided into:
  - **70% Primary Data Pane**: Glassmorphic sheet container displaying form fields.
  - **30% (Fixed 380px) Dock**: Persistent right-side workspace displaying Chatter timeline, followers, activities, and real-time collaboration widgets.

---

## 3. 📊 List View: Stateless Cells & Overlay Contextual Headers (列表视图规格)

### 3.1 Stateless Cell Rendering (无状态单元格性能飞跃)
- **Cell Lifecycle**: List rows operate strictly with **Vue Functional Render Nodes** to bypass Vue lifecycle instance overhead on reading modes.
- **State Promotion**: Only the active inline row toggled into `editable` mode mounts standard reactive component instances (`readonly: false`). This reduces component counts by over $95\%$ for long datagrids.

### 3.2 Overlay Context Header (悬浮多选快捷条)
- **Interaction**: Checking a record checkbox triggers the immediate sliding descent of an **Overlay Action Header** in place of the table column headers.
- **Aesthetics**: Glassmorphic translucent blur (`backdrop-filter: blur(8px)`) overlay featuring a batch actions array (Delete, Approve, Archive) to keep actions context-centric.

### 3.3 Colspan Overrides (跨列全宽通铺段落)
- **Section & Note Rows**: Elements defined with `display_type === 'line_section'` or `display_type === 'line_note'` override column indexing, enforcing a strict `colspan="100"` cell layout for Notion-style clear separation of sections.

---

## 4. 🗂️ Kanban View: Pipeline Drag-and-Drop & Reactive Cards (看板视图规格)

### 4.1 Native HTML5 Physics Drag-and-Drop (原生拖拽与虚线占位)
- **Draggability**: Kanban cards are equipped with HTML5 native draggable hooks mapped to client-side reactive ORM transitions.
- **Drop Zones**: Entering a lane with a dragged card renders a **Dashed Placeholder Slot** depicting target card height with physics lift easing animations.
- **Optimistic ORM Updates**: Dropping triggers a background `write` transaction with local state update, avoiding whole column structural flashes.

### 4.2 Decoupled Card Decorations (解耦卡片装饰)
- **No Monkey-Patching**: In-card collaboration elements (clock badges, beacons) are processed exclusively using the type-safe `CollaborationRegistry`.
- **Introspection Guard**: Beacons only mount if the active fields exist in the compilation schema, safely preventing AttributeError errors during metadata mismatch cycles.
