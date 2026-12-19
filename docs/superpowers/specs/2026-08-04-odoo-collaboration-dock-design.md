# Odoo IDE-Style Split-Pane Contextual Dock Specification

## 1. 🌌 Design Paradigm (设计理念)

In typical enterprise ERP workflows, business transactions and communication threads are decoupled. Users are forced to navigate between list/form views (data-entry) and messaging applications (discussion).

This design introduces **Approach B: The IDE-Style Split-Pane Contextual Dock**. By dividing the main workspace into a **Primary Workspace Pane (70%)** and a **Contextual Collaboration Dock (30%)**, we seamlessly marry complex business rendering with immediate, real-time message tracking, follower management, and instant IM messaging.

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        Top Navigation Header                           │
├──────────────────────────────────────┬─────────────────────────────────┤
│                                      │   Persistent Side Dock (30%)    │
│                                      │ ┌─────────────────────────────┐ │
│                                      │ │ Tabs: 🎯 Context | 💬 Discuss│ │
│        Primary Workspace (70%)       │ ├─────────────────────────────┤ │
│                                      │ │                             │ │
│        - Kanban / List / Form        │ │ [Tab Context]               │ │
│        - Pivot / Gantt / Graph       │ │   Active Record Chatter     │ │
│                                      │ │                             │ │
│        - Full Interactive View       │ │ [Tab Discuss]               │ │
│                                      │ │   IM Group & Direct DM Chat │ │
│                                      │ └─────────────────────────────┘ │
└──────────────────────────────────────┴─────────────────────────────────┘
```

---

## 2. 📐 Architecture & Layout Integration (全局架构与布局)

The application main viewport is divided into two non-overlapping panes under a flexible CSS Grid wrapper with `height: 100vh; overflow: hidden;`:

### 2.1 Pane Dimensions (布局规范)
- **Primary Workspace Panel (70% width)**: Renders standard search panels, control panels, and all compiled Odoo view renderers (`FormRenderer`, `ListRenderer`, `KanbanRenderer`, `GraphRenderer`, etc.).
- **Collaboration Dock (30% width / Fixed 380px)**: Named `OdooCollaborationDock`. It features a glassmorphic blurred layout with:
  - Flex-column orientation (`display: flex; flex-direction: column;`).
  - Top tab switching selector (**【🎯 单据随动】** vs. **【💬 讨论】**).
  - Dynamic collapsing support (`isDockOpen: ref(true)`) with smooth CSS sliding transitions.

### 2.2 Global Reactive State (全局状态对齐)
We extend `apps/web-client/src/workspace/state.ts` with:
- `isDockOpen`: `ref<boolean>(true)` - Determines whether the right-hand panel is visible or collapsed.
- `activeDockTab`: `ref<'context' | 'discuss'>('context')` - Track active panel workspace modes.
- `activeDiscussChannelId`: `ref<string | null>(null)` - Pointer to the active IM Discuss channel.

---

## 3. 🧠 Bulletproof Capability Discovery (防弹特性能自发现与沙箱保护)

Not all models in Odoo inherit from `mail.thread` (Chatter) or `mail.activity.mixin` (Activities). Querying Chatter RPCs on unsupported models causes severe Python backend crashes. We implement a **Two-Tier Defensive Sandbox** to block unauthorized RPCs.

### 3.1 Two-Tier Capability Discovery (双层过滤特征)

```text
               [ Form View / Model Loaded ]
                            │
                            ▼
               [ Tier 1: Relation Check ]
             Does 'message_ids' exist AND 
         relation point to 'mail.message' ?
                            │
            ┌───────────────┴───────────────┐
           YES                              NO
            │                               │
            ▼                               ▼
 [ Tier 2: Capability Probe ]     [ Chatter Unsupported ]
  Silent RPC call or cached check           (Disabled)
            │
    ┌───────┴───────┐
 SUCCESS          FAIL (AttributeError / RPC error)
    │               │
    ▼               ▼
 [ Cached: True ]  [ Cached: False ]
  (Ready)           (Graceful Fallback)
```

1. **Tier 1: Static Relation Target Check (静态关系校验)**:
   We examine `activeModelFields.value` loaded via `fields_get`. A model is statically considered a candidate for Chatter if and only if:
   - Field `message_ids` exists AND its metadata `relation` is exactly `'mail.message'`.
   - Field `message_follower_ids` exists AND its metadata `relation` is exactly `'mail.followers'`.
   - Field `activity_ids` exists AND its metadata `relation` is exactly `'mail.activity'`.

2. **Tier 2: Runtime Method-Level Capability Probe (动态方法探测)**:
   We establish a global memory cache:
   ```typescript
   export const modelCapabilityCache = reactive<Record<string, {
     chatter: boolean;
     activity: boolean;
   }>>({});
   ```
   On first load of any candidate model, we perform a silent, zero-UI dry-run check. If the backend returns a method-missing ORM signature (such as `"has no attribute"` or `"method not found"`), we capture the exception, silently suppress it from the user console, and flag `modelCapabilityCache[model].chatter = false`.

### 3.2 Dynamic Fallback UX (自适应降级流程)
- If a model is determined to have **no Chatter support**:
  - The **【🎯 单据随动】** tab is disabled/置灰.
  - The panel automatically switches to **【💬 讨论】** tab, preserving the IM feature so the sidebar remains highly functional.
  - When viewing the disabled 單據随动 tab, we render a glassmorphic empty-state card:
    `"⚠️ 当前模型(x_model)未启用沟通历史与活动 Mixin"`

---

## 4. 🔗 Dual-Track Synchronization (双轨数据联动)

### 4.1 Selection Tracking (点击自动流转)
Whenever a user clicks a row in `ListRenderer` or a card in `KanbanRenderer`, we mutate:
```typescript
selectedRecord.value = activeRecord;
```
If `isDockOpen.value` is `true`, the `activeDockTab` automatically ensures the `context` tab is selected.

### 4.2 Auto-Reactive Fetching (自适应重载)
The embedded `OdooChatter` component watches `props.record.id` or `selectedRecord`. When it detects a new ID on a Chatter-supported model, it immediately triggers `loadData()`, pulling followers, activities, and timeline threads synchronously via standard JSON-RPC.

---

## 5. 🧪 Testing Strategy (测试矩阵)

### 5.1 Static Relation Check Unit Test
Verify that the `isChatterSupported` computed property correctly detects chatter candidacy using mock schemas containing both real and simulated decoy `message_ids` fields.

### 5.2 Failure Isolation Sandbox Test
Verify that model capability failures (missing backend methods) are caught silently and flagged correctly in `modelCapabilityCache`, with no crimson error modals presented to the viewport.

### 5.3 Selection Sync Test
Verify that selecting records in various renderers updates the right-hand collaboration context automatically.
