# lingwu-plugin-vetta（灵坞桌宠桥接）

open-vetta 插件：把会话的 8 态推给本机灵坞（`127.0.0.1:18731–18740`）。**只报状态，不选动作**；动作由灵坞按角色包场景规则决定。**自动连接，无需配对码或 token。**

## 安装

1. `npm install && npm run build`，得到 `release/lingwu-plugin-vetta-0.1.0.vettapkg`。
2. Vetta Desktop → 设置 → 插件 → 选择本地 `.vettapkg` 安装并授权。
3. 启动灵坞即可自动连接；插件状态页会显示已连接端口与最近事件。

## 权限

- `agent.hooks.register` / `agent.hookHandler.execute`：12 个 Coding Agent 钩子
- `agent.session.read`：`ctx.conversation.on` 对话事件
- `network.fetch`：`ctx.network.request` 上报（`allowedHosts` 仅 `127.0.0.1`）
- `ui.slot.workspace-view`：连接诊断状态页

## 行为约定

- 钩子内永不 `await` 网络：只入队，120ms 合并，只保留最新状态。
- 终态不重发：`done`/`error`/`paused` 由灵坞状态机 3s 回落；心跳只发当前非终态。
- 单次工具失败不升级 `error`；只有 `turn-end` 的错误值才报 `error`。
- `PermissionRequest` 只有在宿主实际触发时才上报 `waiting`；若宿主未迁移该事件，不会伪造。
- 请求头固定带 `X-Lingwu-Bridge: 1`；无 Origin、无 cookie、无 token。

## 双宠提示

若同时保留 open-vetta 自带桌宠，请在 Vetta 的桌宠设置中关闭它，否则同一会话会被画两遍。
