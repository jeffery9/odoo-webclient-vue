# Odoo Web Client Vue (`odoo-webclient-vue`)

[![Vitest Unit Tests](https://img.shields.io/badge/Vitest-300%2F300%20Passed-brightgreen)](https://github.com/jeffery9/odoo-webclient-vue)
[![Framework](https://img.shields.io/badge/Framework-Vue%203-4fc08d)](https://vuejs.org/)
[![Language](https://img.shields.io/badge/Language-TypeScript-blue)](https://www.typescriptlang.org/)
[![Odoo Version](https://img.shields.io/badge/Odoo-v20%20baseline-714B67)](https://www.odoo.com/)

[English](./README.md) | 简体中文

`odoo-webclient-vue` 是一个**可行性验证工程**，目标是仅替换 Odoo webclient 的 **shell（外壳）**。它验证了外壳界面（浏览器框架、布局、主题、对话框框架）可以在保持 Odoo 客户端运行时作为底层基座的前提下完成替换；而真正的生产级替代实现，必须继续以该运行时为依赖基础。生产级实现有意不纳入本仓库范围，交由下游实现者完成。

只有外壳层（shell surface）是可替换的。OWL、registry、patch、services、QWeb 编译器、ORM 插件以及 Odoo 自带的视图类/字段类必须保持已加载且身份稳定。本仓库中的 Vue 渲染器与生态适配器属于可行性验证的见证物，它们**不是**完整的 Odoo Web Client 实现，也不宣称具备外壳一致性。Odoo 模块同样可以用 Vue 编写前端组件，但只能作为适配器注册在新的 registry 键下，并保留 Odoo 的 descriptors/props/events/RPC 语义；原生 OWL 的 `registry.add` / `patch` 扩展方式仍是兼容性基线。

## 两项职责

1. **用丰富的 Vue 生态资源替换 Odoo webclient 外壳。** 浏览器框架、布局、主题、对话框框架与复合视图 UI 均从现有 Vue 库封装而来，而非重新实现：包括 Element Plus（`ElInput`、`ElTable`、`ElTabs`、`ElSelectV2`、`ElPagination` 等）、`vue-echarts`/ECharts、`vue-pivottable`、`frappe-gantt`、Leaflet、Tiptap 以及 `@vuepic/vue-datepicker`。应用层 registry（`componentRegistry`、`rendererRegistry`、`viewWidgetRegistry`）将这些适配器约束在 Odoo 契约之内，同时不改变 `@odoo/vue-runtime` 的默认行为。
2. **为 Vue 编写的 Odoo 客户端组件提供工程化支持。** 其他 Odoo 附加模块可以通过 `webclient_vue.assets_custom` 交付预构建的 Vue 组件，并通过 `window.odooWebclientVue` 注册，无需修改核心代码。资源加载顺序、registry 种类、字段 props 契约、边界与验证路径详见 **[docs/odoo-addon-deployment.md](./docs/odoo-addon-deployment.md)**。

这两项职责都只是可行性验证的见证物；生产级的单文件组件（SFC）构建工具链，以及对 Odoo 运行时类的批量替换，均属于后续工作。整体指导原则是优先复用 Vue 生态，再将其封装为兼容 Odoo 的契约。

外壳替换采用**渐进式接管**：Odoo 原生 Web Client 始终是基线。每个外壳 surface（`shellRegistry`）以及每种视图/客户端动作能力都在运行时解析；Vue 已实现则使用 Vue，否则该 surface 或路由交还给 Odoo 原生 Web Client（`?webclient=odoo`），而不是渲染占位内容。详见 [渐进式外壳接管](./docs/odoo-addon-deployment.md#progressive-shell-takeover)。

---

## 📸 截图

### 🔑 1. 企业级登录与同步门户

Odoo Enterprise Connect 门户支持动态选择服务端地址、发现数据库，并将用户安全地同步到 Odoo 的 JSON-RPC 各层。

| 标准开发模式视图 | 紧凑生产模式视图 |
| :---: | :---: |
| <img src="./docs/images/login-portal.png" width="400px" alt="Odoo Web Client Vue - Login Portal"/> | <img src="./docs/images/login-portal-compact.png" width="400px" alt="Odoo Web Client Vue - Compact Login Portal"/> |

### ⚏ 2. 高还原度的 Odoo 企业版应用切换器

提供高度自适应的 CSS 网格浮层，带按名称自动生成渐变色的图标、快捷搜索过滤，以及连接到真实 Odoo 19 实例的九宫格菜单（waffle menu）导航。

<p align="center">
  <img src="./docs/images/app-switcher.png" width="800px" alt="Odoo Web Client Vue - App Switcher"/>
</p>

### ☰ 3. 动态采购订单列表视图与侧边导航栏

展示统一的列表视图渲染引擎，加载真实 Odoo 19 的 **`purchase.order`**（请求报价）列，具备多维多条件过滤、分组汇总逻辑、分类侧边栏直达导航以及分页记录计数。

<p align="center">
  <img src="./docs/images/list-view.png" width="800px" alt="Odoo Web Client Vue - List View"/>
</p>

### ▭ 4. 实时采购订单创建表单视图（FormRenderer）

实现 Odoo 经典的 `<sheet>` 卡片视图与响应式 CSS 网格布局，在各种屏幕尺寸下对齐 `<group>` 元素并自动绑定标签，作用于实时的 `purchase.order` 模型。

<p align="center">
  <img src="./docs/images/form-view.png" width="800px" alt="Odoo Web Client Vue - Form View"/>
</p>

### 🧩 5. Odoo 20.0 附加模块模式下的 Vue 外壳（真实浏览器截图）

以下截图采集自正在运行的 Docker Compose 栈（`http://localhost:8079`），展示 `webclient_vue` 附加模块接管后的 Vue 外壳，底层 Odoo 原生运行时以稳定身份加载。

| Vue 外壳主页 / 应用切换器 | 带真实菜单、图标与筛选面的 Apps 看板 |
| :---: | :---: |
| <img src="./docs/images/shell-home-menu.png" width="400px" alt="Odoo Web Client Vue - 外壳主页菜单"/> | <img src="./docs/images/shell-apps-kanban.png" width="400px" alt="Odoo Web Client Vue - Apps 看板"/> |

| 客户列表与搜索栏 | Filters / 快捷搜索下拉面板 |
| :---: | :---: |
| <img src="./docs/images/shell-customers-list.png" width="400px" alt="Odoo Web Client Vue - 客户列表"/> | <img src="./docs/images/shell-search-filters.png" width="400px" alt="Odoo Web Client Vue - 搜索筛选面板"/> |

| 带 Notebook 页签的用户表单 | Vue 导航栏中的个人资料菜单 |
| :---: | :---: |
| <img src="./docs/images/shell-users-form.png" width="400px" alt="Odoo Web Client Vue - 用户表单"/> | <img src="./docs/images/shell-profile-menu.png" width="400px" alt="Odoo Web Client Vue - 个人资料菜单"/> |

### 🧩 6. Vue 编写的附加模块组件与原生回退

`webclient_vue_ux_demo` 通过 `webclient_vue.assets_custom` 交付纯 JS 的 Vue 组件，Element Plus `ElTour` 直接运行在 Vue 外壳之上。尚未由 Vue 实现的路由或外壳 surface 会交还给 Odoo 原生 Web Client（`?webclient=odoo`），而不是显示占位内容。

| 来自 Vue 附加模块的聚光灯引导（`ElTour`） | Odoo 原生 Web Client 回退基线 |
| :---: | :---: |
| <img src="./docs/images/shell-spotlight-tour.png" width="400px" alt="Odoo Web Client Vue - 聚光灯引导附加模块"/> | <img src="./docs/images/shell-native-fallback.png" width="400px" alt="Odoo Web Client Vue - 原生回退"/> |

---

## 🌟 核心亮点与架构优势

*   **无 Controller 的 MVVM 架构**
    *   摒弃类 Django 或类 Backbone 的复杂控制器状态。
    *   直接将响应式 **`RecordProxy`** 包装器接入宿主框架的响应式引擎（Vue reactive refs）作为物理数据汇聚点，实现实时数据绑定。
*   **视图预编译（AOT）**
    *   用户浏览器中不再运行沉重的 XML 解析器。
    *   所有原始 Odoo XML 视图与 QWeb 模板均编译为高性能、结构化的 JSON AST。
*   **高还原度的 Odoo RNG 语义**
    *   使用现代 CSS Grid 与自动标签绑定实现 `<sheet>` 卡片布局、`<header>` 状态栏流程以及响应式嵌套 `<group>` 布局。
    *   升级支持 Odoo 19 内联 Python 修饰符引擎（`invisible`、`readonly`、`required`）。
*   **内置高级分析与渲染器**
    *   **Graph 渲染器**：基于 `echarts` 的响应式柱状图、折线图与饼图。
    *   **Pivot 渲染器**：基于 `vue-pivottable` 的拖拽式交叉分析表。
    *   **Map 渲染器**：基于 `Leaflet` 的交互式地图标记与自动聚合。
    *   **Gantt 渲染器**：基于 `frappe-gantt` 的任务时间线进度可视化。
    *   **QWeb 渲染器**：动态求值 `t-if`、`t-foreach`、`t-esc` 与局部作用域绑定。
*   **原生 Odoo 附加模块兼容性**
    *   可打包为原生 Odoo 模块并直接部署。
    *   自动注入来自 Odoo 后端会话的单点登录（SSO）上下文与 CSRF 令牌，安装后**无需任何登录配置**。

---

## 📂 Monorepo 结构

```
odoo-webclient-vue/
├── packages/
│   ├── sdk/                # @odoo/sdk — 与框架无关的语义内核（RPC、会话、ORM、Domain/Context/Modifiers、Arch/QWeb IR、Action/路由）
│   └── vue-runtime/        # @odoo/vue-runtime — Vue 渲染器、字段/复合组件、注册表、外壳原语、QWeb 引擎
├── apps/
│   └── web-client/         # Vue 3 外壳编排器、Vue 生态适配器、附加模块桥接、全局样式
├── addons/
│   ├── webclient_vue/      # Odoo 20 附加模块：提供 Vue 外壳页面、复用原生运行时、发布 assets_custom 通道
│   └── webclient_vue_ux_demo/ # 示例附加模块：通过 assets_custom + 桥接交付 Vue 组件
├── scripts/                # build-addon.mjs（Vite 构建 → 附加模块静态包）、check-addon.py（manifest/模板/产物校验）
├── docs/                   # 部署指南、验证报告、截图库
├── TODO.md                 # 可行性路线图与进度看板
├── QUICKSTART.md           # 安装、编译与开发环境搭建指南
└── ARCHITECTURE.md         # 架构设计与分层职责深入说明
```

### 各层职责与联系

| 分层 | 路径 | 职责 | 依赖 |
| :--- | :--- | :--- | :--- |
| **SDK** | `packages/sdk`（`@odoo/sdk`） | 与框架无关的语义核心：JSON-RPC/会话/总线、Domain 与 Context/Expression/Modifier 运行时、响应式 `RecordProxy` ORM、`ActionManager`/路由、Arch/QWeb 语义 IR 编译器及扩展准入规则。 | 仅依赖 Odoo JSON-RPC，不依赖 Vue 或应用层代码。 |
| **Vue 运行时** | `packages/vue-runtime`（`@odoo/vue-runtime`） | 消费 SDK 的 Vue 表现层运行时：注册表（`componentRegistry`、`rendererRegistry`、`viewWidgetRegistry`、`shellRegistry`）、组合式函数、视图渲染器、字段/复合组件、对话框/Notebook/Chatter 原语、DI 与事件总线。 | `@odoo/sdk` + 宿主 Vue 运行时。 |
| **Web Client（外壳）** | `apps/web-client` | 外壳编排器：启动引导、渐进式 `ShellSurface` 区域、路由/历史同步、会话与公司状态、工作区 Action 调度、Element Plus/ECharts/Tiptap 等生态适配器、`window.odooWebclientVue` 桥接与 `runtime` 暴露。 | `@odoo/sdk`、`@odoo/vue-runtime`、经由桥接暴露的原生运行时导出。 |
| **附加模块（Addons）** | `addons/webclient_vue`、`addons/webclient_vue_ux_demo` | Odoo 服务端与部署边界：`webclient_vue` 继承 `Home.web_client`、提供外壳模板，将 `web.assets_web` 裁剪为 `assets_runtime`（仅移除 `main.js`/`start.js`）并声明 `assets_custom`；示例模块演示第三方通过桥接编写 Vue 组件。 | Odoo 20 服务端、`web.assets_web`、构建后的 `web-client` 产物。 |

```text
Odoo 20 服务端（数据库、认证、会话、菜单、动作、ORM RPC）
        │
addons/webclient_vue ── 提供外壳页面 + assets_runtime + assets_custom
        │                         │
        │                         └── Odoo 原生运行时（OWL、registry、env、patch、services、QWeb、ORM、视图/字段类）
        │                                身份稳定的基座 — 绝不重新标识
        ▼
apps/web-client（外壳 surface + Action 编排 + 生态适配器 + 附加模块桥接）
        ├── packages/vue-runtime（渲染器、组件、注册表、外壳原语）
        └── packages/sdk（RPC、会话、ORM、Domain/Context/Modifiers、Arch IR、Action/路由）
```

只有外壳 surface 被替换，Odoo 原生运行时始终作为已加载的基座保留。自定义附加模块通过 `webclient_vue.assets_custom` 交付纯 JS 的 Vue 组件，并通过 `window.odooWebclientVue` 注册（或覆盖某个外壳 surface）；原生 OWL 的 `registry.add` / `patch` 扩展方式仍是兼容性基线。完整职责矩阵与边界见 [ARCHITECTURE.md](./ARCHITECTURE.md#21-workspace-layers-sdk-vue-runtime-web-client-addons)。

---

## 🚀 快速开始与开发

支持两种部署模式，均已完成真机验证：

- **模式 A — `webclient_vue` Odoo 附加模块（推荐）**：安装到 Odoo 中，由 Odoo 在同一个 HTTP 端口与同源下提供 Vue 外壳，无需额外启动 Node/静态服务器或开放新端口；会话、CSRF、菜单与 ORM RPC 同源共享，纯 JS Vue 扩展通过 `webclient_vue.assets_custom` 自动加载。
- **模式 B — 独立 `apps/web-client` app（可选）**：通过 `VITE_ODOO_TARGET` 配置 Vite 代理独立运行，用于本地开发、预览或前后端分离场景；`window.odooWebclientVue` 桥接同样可用，但扩展脚本需由独立应用/页面自行导入或引入。两种模式的完整说明见 **[两种部署模式](./docs/odoo-addon-deployment.md#two-deployment-modes)**。

### 快速开始（NPM Workspaces）

```bash
# 克隆仓库
git clone https://github.com/jeffery9/odoo-webclient-vue.git
cd odoo-webclient-vue

# 安装并初始化 workspaces
npm install

# 运行单元测试（全部 workspace 共 300 项测试通过）
npm run test

# 编译并构建生产资源
npm run build

# 构建可部署的 Odoo 模块包（addons/webclient_vue/static/webclient）
npm run build:addon

# 校验 Odoo 附加模块的 manifest、controller、template 与构建产物
npm run check:addon
```

### 作为 Odoo 模块部署（推荐）

仓库自带一个可行性验证用 Odoo 20 附加模块，位于 `addons/webclient_vue`。先执行 `npm run build:addon` 构建产物，再将仓库的 `addons` 目录加入 Odoo 的 `addons_path`，更新应用列表并安装 **WebClient Vue**。Odoo 会在自身 HTTP 端口与同源下提供编译后的 Vue 外壳（无需独立服务器或额外端口），共用会话 Cookie、CSRF 令牌、菜单与 ORM RPC 端点。该模块继承 Odoo 的 `Home.web_client`，保留 Odoo 的认证、会话、CSRF、菜单与 ORM 端点，并在 `/web`、`/odoo` 与 `/scoped_app` 渐进式提供 Vue 外壳（包含 `/odoo/...` 深层链接与浏览器历史路由），作为可行性验证的见证物：凡 Vue 尚未实现的视图、客户端动作或外壳 surface，都会交还给 Odoo 原生 Web Client，而不是显示占位内容。原生 Odoo `HttpCase` 测试位于 `addons/webclient_vue/tests/`。真正的生产级外壳替换还必须保留运行时基座与扩展挂载点；本附加模块并不宣称达到该一致性门槛。详情、原生测试命令与已记录的边界见 **[docs/odoo-addon-deployment.md](./docs/odoo-addon-deployment.md)**。

### 可选：独立运行 web-client app

`apps/web-client` 也可以独立启动（用于本地开发、预览或前后端分离部署），通过 Vite 代理连接 Odoo 后端。该方式是可选的；部署 `webclient_vue` 时无需单独运行它。Vite 代理与配置方式见 **[QUICKSTART.md](./QUICKSTART.md)**。

*关于连接真实 Odoo 数据库、运行 Vite 开发代理服务器以及打包资源的更多细节，请参阅 **[开发者快速开始指南](./QUICKSTART.md)**。*

---

## 🗺️ 路线图与贡献指南

**[TODO.md](./TODO.md)** 记录了原型的可行性验证任务与证据。具体的生产级实现有意交由下游实现者完成；本仓库的交付物是经过记录的可行性结论及其验证记录。

欢迎贡献！为保护项目所有权，并为将来对该客户端进行双许可或商业化打包保留可能，所有贡献者在提交 Pull Request 之前，都必须阅读并接受我们的 **[贡献者许可协议（CLA）](./CLA.md)**。

---

## 📄 许可证

本项目采用 **GNU Affero General Public License v3（AGPL-3.0-or-later）** 许可 - 详情请见 **[LICENSE](./LICENSE)** 文件。

原始作者与版权所有人（Jeffery）保留完整的商业转授权权利，不受本许可约束，可不受限制地进行专有化 SaaS 托管及双许可分发。
