import { definePlugin, type PluginContext } from "@vetta-org/plugin-sdk";
import { createElement } from "react";

import {
  reduceConversationEvent,
  reduceHookEvent,
  type ConversationLike,
  type HookLike,
  type SessionRecord,
  type Snapshot,
} from "./reducer";
import { StatusView } from "./StatusView";
import { bridgeStore } from "./store";
import "./style.css";

const PLUGIN_ID = "lingwu-plugin-vetta";
const PLUGIN_VERSION = "0.1.0";
const PLUGIN = { id: PLUGIN_ID, version: PLUGIN_VERSION };
const SCHEMA = "lingwu-ingest/1";
const BRIDGE_HEADER = "X-Lingwu-Bridge";
const SCOPES = ["im-claw", "conversation", "project", "batch", "automation", "kb-processing", "cli"] as const;
const HOOKS = [
  "SessionStart",
  "SessionEnd",
  "UserPromptSubmit",
  "PreToolUse",
  "PermissionRequest",
  "PostToolUse",
  "PostToolUseFailure",
  "PreCompact",
  "PostCompact",
  "SubagentStart",
  "SubagentStop",
  "Stop",
] as const;
const HEADERS = { [BRIDGE_HEADER]: "1" } as Record<string, string>;

export default definePlugin({
  async activate(ctx: PluginContext) {
    const records = new Map<string, SessionRecord>();
    let activeSession: string | undefined;
    let seq = 0;
    let latest: Snapshot | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inflight = false;
    let connectedPort: number | undefined;
    let failures = 0;
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let disposed = false;

    async function probePorts(): Promise<number | undefined> {
      const { ports } = bridgeStore.get();
      for (const port of ports) {
        if (disposed) return undefined;
        try {
          const res = await ctx.network.request({
            url: `http://127.0.0.1:${port}/v1/selftest`,
            method: "GET",
            headers: HEADERS,
            timeoutMs: 500,
            responseType: "json",
          });
          if (res.status === 200) {
            connectedPort = port;
            failures = 0;
            bridgeStore.patch({ boundPort: port, connected: true, lastError: undefined });
            return port;
          }
        } catch {
          /* 该端口没有灵坞：继续 */
        }
      }
      connectedPort = undefined;
      bridgeStore.patch({ boundPort: undefined, connected: false });
      return undefined;
    }

    async function flush(): Promise<void> {
      timer = null;
      const snap = latest;
      if (!snap || disposed) return;
      if (inflight) {
        timer = setTimeout(() => void flush(), 60);
        return;
      }
      const port = connectedPort ?? (await probePorts());
      if (!port) {
        failures += 1;
        const delay = [1000, 2000, 5000, 15000][Math.min(failures - 1, 3)];
        timer = setTimeout(() => {
          latest = snap;
          void flush();
        }, delay);
        return;
      }
      inflight = true;
      try {
        const res = await ctx.network.request({
          url: `http://127.0.0.1:${port}/v1/events`,
          method: "POST",
          timeoutMs: 1200,
          headers: HEADERS,
          body: { type: "json", value: { schema: SCHEMA, plugin: PLUGIN, events: [{ ...snap, seq: ++seq }] } },
          responseType: "json",
        });
        if (res.status === 200) {
          failures = 0;
          bridgeStore.patch({ connected: true, lastSentAt: Date.now(), lastError: undefined });
        } else {
          bridgeStore.patch({ lastError: `HTTP ${res.status}` });
          if (res.status === 403 || res.status === 404) {
            connectedPort = undefined;
            await probePorts();
          } else {
            failures += 1;
          }
        }
      } catch (error) {
        failures += 1;
        bridgeStore.patch({ lastError: error instanceof Error ? error.message : String(error) });
        connectedPort = undefined;
        await probePorts();
      } finally {
        inflight = false;
        if (latest !== snap) timer = setTimeout(() => void flush(), 0);
        else if (failures > 0 && !timer) {
          const delay = [1000, 2000, 5000, 15000][Math.min(failures - 1, 3)];
          timer = setTimeout(() => void flush(), delay);
        }
      }
    }

    function hasLiveSession(): boolean {
      for (const record of records.values()) {
        if (record.state !== "idle" && record.state !== "offline" && record.state !== "done" && record.state !== "error" && record.state !== "paused") {
          return true;
        }
      }
      return false;
    }

    function syncHeartbeat(): void {
      const needed = hasLiveSession();
      if (needed && !heartbeat) {
        heartbeat = setInterval(() => {
          if (!latest) return;
          if (latest.state === "done" || latest.state === "error" || latest.state === "paused") {
            latest = { ...latest, state: "idle", confidence: "observed", ts: Date.now() };
          } else {
            latest = { ...latest, ts: Date.now() };
          }
          void flush();
        }, 15_000);
      } else if (!needed && heartbeat) {
        clearInterval(heartbeat);
        heartbeat = null;
      }
    }

    function report(snapshot: Snapshot | null): void {
      if (!snapshot) return;
      latest = snapshot;
      bridgeStore.patch({ lastSnapshot: snapshot });
      syncHeartbeat();
      if (!timer) timer = setTimeout(() => void flush(), 120);
    }

    void probePorts();

    const disposables: Array<{ dispose(): void }> = [];
    for (const eventName of HOOKS) {
      disposables.push(
        ctx.agent.registerHook({
          id: `lingwu-${eventName}`,
          eventName,
          scope_use: SCOPES,
          handler: ({ event }) => {
            try {
              report(reduceHookEvent(records, event as unknown as HookLike));
            } catch {
              /* 永不向宿主抛错 */
            }
            return { action: "continue" };
          },
        }),
      );
    }

    disposables.push(
      ctx.conversation.on((event) => {
        try {
          if (event.type === "conversation-changed") {
            activeSession = event.conversation.id ?? undefined;
          }
          report(reduceConversationEvent(records, event as unknown as ConversationLike, Date.now(), activeSession));
        } catch {
          /* 永不向宿主抛错 */
        }
      }),
    );

    disposables.push(
      ctx.ui.registerWorkspaceView({
        id: "status",
        label: "灵坞桌宠桥接",
        description: "连接状态（自动连接，无需配对）",
        sidebar: false,
        component: StatusView,
      }),
    );

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      if (heartbeat) clearInterval(heartbeat);
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          /* 忽略 */
        }
      }
      records.clear();
    };
  },
});
