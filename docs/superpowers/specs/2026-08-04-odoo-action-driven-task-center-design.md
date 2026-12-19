# Odoo Action-Driven Task Center Specification (Headless Paradigm)

> **Scope note**: Historical design draft from the feasibility prototype. "Drop-in replacement" below is not a claim of shell conformance; a production replacement must depend on and preserve Odoo's client runtime, and concrete implementation is downstream work.

## 1. 🌌 Design Paradigm (无头客户端设计理念)

We strictly reject client-side custom hardcoded business rules. The Odoo Semantic Compatibility client is a **headless, metadata-driven interaction framework**. 

The server is the absolute, single source of truth for all business rules, workflows, and stage transitions. The client's responsibility is solely to:
1. Render visual cues (**Activity Beacons**) based on returned relational metadata.
2. Provide interactive entry-points (**⚡ Systray Action Center** and hover popovers) for executing standard actions.
3. Transmit clean RPC transactions to the Odoo backend when actions are taken, and automatically reflect server-state mutations via reactive bindings with zero interface flicker.

### 🔌 Supreme Compatibility Constraint (原生 API 绝对兼容)
The prototype must utilize **100% standard, vanilla Odoo RPC methods and parameters**. It uses no custom server endpoints, custom controllers or modified parameters. This is a feasibility witness against the registered baseline, not a drop-in compatibility claim for any Odoo version; conformance must be re-checked against the target Odoo version's runtime.
- **Activity Completion**: Targets `mail.activity`'s standard method `action_feedback` (with standard parameters `[activity_ids], feedback`).
- **Activity Scheduling**: Targets standard model `create` method of `mail.activity` with vanilla relational fields (`res_model`, `res_id`, `summary`, `activity_type_id`, `date_deadline`).
- **Unified Querying**: Queries uncompleted items using standard `search_read` with domain `[('user_id', '=', uid)]`.

---

## 2. 📐 Layout & Systray Integration (全局导航与今日工作台)

### 2.1 ⚡ Systray Navbar Action Center (顶部今日协同中枢)
We inject a persistent ⚡ (Lightning) icon into the primary navigation bar.

- **Dynamic Count Badge (未完成徽标)**: Displays the active, uncompleted activities count fetched dynamically from the `mail.activity` relation.
- **Action Dashboard Menu (今日面板)**:
  - Fetched dynamically via `mail.activity`'s standard `search_read`.
  - Grouped into three semantic sections: `Overdue` (🔴), `Today` (🟡), and `Planned` (🟢) based on `date_deadline`.
- **Navigation Dispatcher (自适应聚焦定位)**:
  - Clicking any activity task card automatically navigates the main viewport to the associated document:
    ```typescript
    const focusActivityRecord = async (activity: { res_model: string; res_id: number }) => {
      // 1. Resolve view actions dynamically based on model name
      const matchedMenu = menus.value.find(m => m.model === activity.res_model);
      if (matchedMenu) {
        activeMenu.value = matchedMenu;
        activeViewType.value = 'form';
      }
      
      // 2. Initialize active RecordProxy with target ID
      const record = new RecordProxy(activity.res_model, { id: activity.res_id });
      selectedRecord.value = record;
      
      // 3. Open Right Collaboration Dock to show Chatter timeline
      isDockOpen.value = true;
      activeDockTab.value = 'context';
    };
    ```

---

## 3. 🔴 View Beacons & Interactive Popovers (视图灯塔信标)

### 3.1 Kanban Card Beacons (看板时钟信标)
- Renders an interactive clock icon at the top-right corner of each Kanban card representing active activity status derived from backend values:
  - `🔴 Overdue`, `🟡 Today`, `🟢 Planned`, `⚪ Empty` (indicating no activity is scheduled).
- **Hover/Click Popover**: Hovering or clicking the clock icon triggers a lightweight glassmorphic popover displaying the activity summary and an interactive **【✓ 标记完成 (Complete)】** button.

### 3.2 List Table Activity Column (表格行渐进色)
- In `ListRenderer.ts`, if the active model supports activities, a dedicated `Activity` column is appended.
- Table rows are subtly tinted based on the urgency of their scheduled activities:
  - Overdue activities: Soft crimson-red row overlay.
  - Due today: Soft amber-yellow row overlay.

---

## 4. 🧠 Headless Transaction & Reactivity Stitching (无头数据闭环)

Our client executes transitions purely through generic, schema-agnostic Odoo controller ORM methods.

### 4.1 Activity Feedback (标记完成事务)
When a user clicks "✓ 标记完成" on the top ⚡ bar, a Kanban card popover, or the OdooChatter activities panel, we transmit a standard RPC feedback transaction:

```typescript
export async function completeActivityHeadless(record: RecordProxy, activityId: number, feedbackText = 'Completed') {
  if (!record?.env?.rpc) return;
  const rpc = record.env.rpc;

  try {
    // 1. Send native Odoo activity feedback RPC
    await rpc.silent_call('mail.activity', 'action_feedback', [[activityId]], {
      feedback: feedbackText
    });

    // 2. Trigger reactive model reload.
    // The server will execute base_automation workflows, mutate the stage, and schedule follow-ups.
    // By re-loading, the client reflects the new stage and new scheduled activities automatically!
    await record.read(); 
    
    // 3. Update the top ⚡ Systray activities cache
    await reloadGlobalActivities(rpc);
  } catch (e) {
    console.error('Failed to complete activity on headless layer:', e);
  }
}
```

This guarantees 100% compliance with native Odoo Python server logic, fully protecting transactional security and database integrity.

---

## 5. 🎨 UX Wireframes & Interaction Flows (用户界面线框图与交互时序)

### 5.1 全局分栏布局与 ⚡ Systray 今日清单面板线框图

本图展示了 **70/30 Split Dock（70% 主数据面板 + 30% 右侧协同坞）** 布局，以及用户点击导航栏 ⚡ 标志激活 **今日协同清单** 下拉面板时的视觉线框。

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [App Home]  Contacts    Sales    ⚡(3)   🔔   [Administrator (A)]                       │ ◄── 顶部导航栏 (⚡ 激活状态)
├─────────────────────────────────┐──────────────────────────────────────────────────────┤
│  ⚡ 今日任务与协同清单          │                                                      │
│  ┌───────────────────────────┐  │                                                      │
│  │ █ TODO  期限: 2026-08-04  │  │                                                      │
│  │ 待跟进销售订单合同签署    │  │                                                      │
│  ├───────────────────────────┤  │                                                      │
│  │ █ EMAIL 期限: 2026-08-03  │  │                                                      │
│  │ 发送发票草稿并归档        │  │                                                      │
│  ├───────────────────────────┤  │                                                      │
│  │ █ CALL  期限: 2026-08-05  │  │                                                      │
│  │ 电话联系 Jeff 确认付款     │  │                                                      │
│  └───────────────────────────┘  │                                                      │
├─────────────────────────────────┴──────────────────────────────┬───────────────────────┤
│  [新建] [保存] [丢弃]  < 1-20 / 42 >                           │  [ ✉ 消息 ] [ 🗪 备注] │ ◄── 右侧协同坞标签切换
├────────────────────────────────────────────────────────────────┼───────────────────────┤
│                                                                │                       │
│  ┌───────────────────────────────┐ ┌────────────────────────┐  │  ┌─────────────────┐  │
│  │ 合作伙伴: Mitchell Admin      │ │ 合作伙伴: Jeff         │  │  │ ✉ Jeff:         │  │
│  │ 邮箱: admin@yourcompany.com   │ │ 邮箱: jeff@odoo.com    │  │  │   合同已寄出    │  │
│  │ 电话: +86 138-0000-0000       │ │ 电话: +86 139-1111-2222│  │  ├─────────────────┤  │
│  │                               │ │                        │  │  │ 🕒 系统创建:    │  │
│  │               🕒(Today)       │ │                        │  │  │   销售订单 SO001│  │
│  └───────────────▲───────────────┘ └────────────────────────┘  │  └─────────────────┘  │
│                  │                                             │                       │
│                  └─ OdooActivityBeacon (悬浮/状态闹钟)          │                       │
│                                                                │                       │
│  ◄────────────────── 70% 左侧主数据看板/列表区 ────────────────►│◄── 30% 右侧协同坞 ───►│
└────────────────────────────────────────────────────────────────┴───────────────────────┘
```

### 5.2 🕒 OdooActivityBeacon 交互浮层线框图

当用户鼠标悬停或点击卡片/表格行中的 **🕒（OdooActivityBeacon 状态小闹钟）** 时，会弹出 Glassmorphic（毛玻璃磨砂效果）的卡片操作框，点击后直接发起标准 Odoo RPC，实现“一键消减协同”。

```text
  ┌───────────────────────────────────────┐
  │ 合作伙伴: Mitchell Admin              │
  │ 邮箱: admin@yourcompany.com           │
  │ 电话: +86 138-0000-0000               │
  │                                       │
  │                        ┌──────────────┴────────────────────────┐
  │                        │ 🕒 待办事项                           │ ◄── 交互浮层 (Popover)
  │                        ├───────────────────────────────────────┤
  │                        │ 任务摘要: 待跟进销售订单合同签署      │
  │                        │ 截止日期: 今天 (2026-08-04)           │
  │                        │ 关联模型: res.partner (ID: 1)         │
  │                        │                                       │
  │                        │                      [ ✓ 标记完成 ]   │ ◄── 一键消减待办 (RPC 触发器)
  │                        └───────────────────────────────────────┘
  └───────────────────────────────────────┘
```

### 5.3 今日协同中心交互时序流（Sequential Flow）

下图刻画了从用户点击 ⚡ 待办，到右侧 Dock 联动，再到操作完成后的“无抖动、局部反应式刷新”完整交互调用链路。

```text
[ 用户 UI ]                      [ Vue state ]                 [ Odoo ORM (RecordProxy) ]         [ Odoo 后端 RPC ]
    │                                 │                                    │                              │
    │──► 1. 点击 ⚡ Systray 列表项 ───►│                                    │                              │
    │                                 │──► 2. 调度导航 focus ─────────────►│                              │
    │                                 │    更新 selectedRecord             │                              │
    │                                 │    切换 activeViewType = 'form'    │                              │
    │                                 │    打开 isDockOpen = true          │                              │
    │◄── 3. 反应式重绘 Form & 右Dock ◄│                                    │                              │
    │                                 │                                    │                              │
    │──► 4. 点击小闹钟 [✓ 标记完成] ───►───────────────────────────────────►│                              │
    │                                 │                                    │──► 5. action_feedback RPC ──►│
    │                                 │                                    │    (mail.activity)           │
    │                                 │                                    │◄── 6. 成功返回 (Success) ────│
    │                                 │◄── 7. 触发 record.read() 重新加载 ◄│                              │
    │◄── 8. 局部刷新 ⚡ / Row 背景 ◄───│                                    │                              │
```

