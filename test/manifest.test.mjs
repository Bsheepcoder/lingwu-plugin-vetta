import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";

const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const plugin = JSON.parse(await readFile(new URL("../plugin.json", import.meta.url), "utf8"));

test("清单与包版本一致，无配对存储权限", () => {
  assert.equal(plugin.id, "lingwu-plugin-vetta");
  assert.equal(plugin.version, pkg.version);
  assert.equal(plugin.pluginApiVersion, "^2.0.0");
  assert.equal(plugin.entry, "dist/mf-manifest.json");
  assert.deepEqual(plugin.network, { allowedHosts: ["127.0.0.1"] });
  for (const required of [
    "agent.hooks.register",
    "agent.hookHandler.execute",
    "agent.session.read",
    "network.fetch",
    "ui.slot.workspace-view",
  ]) {
    assert.ok(plugin.permissions.includes(required), `缺权限 ${required}`);
  }
  assert.equal(plugin.permissions.some((p) => p.startsWith("storage.")), false);
  assert.equal(plugin.permissions.some((p) => p.startsWith("secrets.")), false);
});
