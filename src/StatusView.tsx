import { useSyncExternalStore } from "react";

import { bridgeStore } from "./store";

export function StatusView() {
  const state = useSyncExternalStore(bridgeStore.subscribe, bridgeStore.get);
  const status = state.connected
    ? `已连接灵坞${state.boundPort ? ` · 端口 ${state.boundPort}` : ""}`
    : "未发现灵坞（请先启动灵坞；插件会自动扫描 18731–18740）";

  return (
    <div className="lingwu-bridge">
      <h1>灵坞桌宠桥接</h1>
      <p>{status}</p>
      <p>无需配对：插件会自动找到本机灵坞，只上报会话状态，不选择动作。</p>
      {state.lastError ? <p>最近错误：{state.lastError}</p> : null}
      <p>
        最近事件：
        {state.lastSnapshot
          ? `${state.lastSnapshot.state} · ${state.lastSnapshot.evidence?.raw ?? "—"} · ${new Date(state.lastSnapshot.ts).toLocaleTimeString()}`
          : "暂无"}
      </p>
    </div>
  );
}
