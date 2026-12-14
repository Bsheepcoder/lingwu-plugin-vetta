import assert from "node:assert/strict";
import { test } from "node:test";

import { reduceConversationEvent, reduceHookEvent } from "../src/reducer.ts";

function run(...events) {
  const records = new Map();
  let snap;
  for (const event of events) snap = reduceHookEvent(records, event, 1000);
  return { snap, records };
}

test("钩子映射：UserPromptSubmit→thinking，PreToolUse→working，PostToolUse→thinking，Stop→done", () => {
  const a = run({ eventName: "UserPromptSubmit", sessionId: "s", turnId: "t" });
  assert.equal(a.snap.state, "thinking");
  const b = run(
    { eventName: "UserPromptSubmit", sessionId: "s", turnId: "t" },
    { eventName: "PreToolUse", sessionId: "s", tool: { hostName: "bash" } },
  );
  assert.equal(b.snap.state, "working");
  assert.equal(b.snap.evidence.raw, "bash");
  const c = run(
    { eventName: "PreToolUse", sessionId: "s", tool: { hostName: "bash" } },
    { eventName: "PostToolUse", sessionId: "s", tool: { hostName: "bash" } },
  );
  assert.equal(c.snap.state, "thinking");
  const d = run({ eventName: "Stop", sessionId: "s" });
  assert.equal(d.snap.state, "done");
});

test("单次工具失败不升 error；isInterrupt→paused", () => {
  const a = run({ eventName: "PostToolUseFailure", sessionId: "s", error: "grep no match", isInterrupt: false });
  assert.equal(a.snap.state, "working");
  assert.equal(a.snap.evidence.kind, "tool-failure");
  const b = run({ eventName: "PostToolUseFailure", sessionId: "s", isInterrupt: true });
  assert.equal(b.snap.state, "paused");
});

test("PermissionRequest→waiting；后续工具事件退出等待", () => {
  const a = run({ eventName: "PermissionRequest", sessionId: "s", tool: { hostName: "bash" } });
  assert.equal(a.snap.state, "waiting");
  const b = run(
    { eventName: "PermissionRequest", sessionId: "s", tool: { hostName: "bash" } },
    { eventName: "PreToolUse", sessionId: "s", tool: { hostName: "bash" } },
  );
  assert.equal(b.snap.state, "working");
});

test("对话事件：turn-end aborted→paused，其余→done；未知 stopReason 不猜", () => {
  const records = new Map();
  assert.equal(reduceConversationEvent(records, { type: "turn-start" }, 1000, "s").state, "thinking");
  assert.equal(
    reduceConversationEvent(records, { type: "turn-end", stopReason: "aborted" }, 1001, "s").state,
    "paused",
  );
  assert.equal(
    reduceConversationEvent(records, { type: "turn-end", stopReason: "whatever" }, 1002, "s").state,
    "done",
  );
});
