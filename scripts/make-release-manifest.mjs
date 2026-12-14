// 生成 latest.json：node scripts/make-release-manifest.mjs <asset-path> <version> <notes...>
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const [asset, version, ...notes] = process.argv.slice(2);
if (!asset || !version) {
  console.error("用法：node scripts/make-release-manifest.mjs <asset.vettapkg> <version> [notes...]");
  process.exit(2);
}
const bytes = await readFile(asset);
const name = path.basename(asset);
const sha256 = createHash("sha256").update(bytes).digest("hex");
const manifest = {
  schema: "lingwu-plugin-release/1",
  id: "lingwu-plugin-vetta",
  version,
  pluginApiVersion: "^2.0.0",
  minHostVersion: "2.20.0",
  releasedAt: new Date().toISOString().slice(0, 10),
  notes,
  asset: {
    name,
    url: `https://github.com/Bsheepcoder/lingwu-plugin-vetta/releases/download/v${version}/${name}`,
    size: bytes.byteLength,
    sha256,
  },
};
await writeFile("latest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log(`latest.json: v${version} ${bytes.byteLength} bytes sha256=${sha256}`);
