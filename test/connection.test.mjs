import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";

test("插件源码不含配对/token/Authorization，使用桥接头与固定端口段", async () => {
  const [src, store] = await Promise.all([
    readFile(new URL("../src/index.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/store.ts", import.meta.url), "utf8"),
  ]);
  assert.match(src, /X-Lingwu-Bridge/);
  assert.match(store, /18731/);
  assert.equal(/Authorization|pairing|storage\.readFile|storage\.writeFile/.test(src), false);
});
