// Build the Cloudflare Pages asset bundle from the embedded Pachinko models.
// The repository keeps models as gzip+base64 text (so GitHub batch pushes work),
// split across models.js (5 central characters) and models2.js (10 bosses)
// because the single 5.15MB file failed pushes with HTTP 413.
// Cloudflare receives one binary GLB per character/boss and serves it with CDN cache.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePaths = ["models.js", "models2.js"].map((name) =>
  path.join(root, "static/games/pachinko", name));
const outDir = path.join(root, "cloudflare-dist");
const modelDir = path.join(outDir, "models/v1");

const models = new Map();
const blockPattern = /^\s{2}([A-Za-z0-9_-]+):\s*\n([\s\S]*?)(?=^\s{2}[A-Za-z0-9_-]+:\s*$|^\};)/gm;
for (const sourcePath of sourcePaths) {
  const source = await readFile(sourcePath, "utf8");
  for (const match of source.matchAll(blockPattern)) {
    const [, kind, block] = match;
    const base64 = [...block.matchAll(/"([A-Za-z0-9+/=]+)"/g)].map((part) => part[1]).join("");
    if (base64.length < 1000) continue;
    if (models.has(kind)) {
      throw new Error(`${kind}: duplicate model across models.js/models2.js`);
    }
    const glb = gunzipSync(Buffer.from(base64, "base64"));
    if (glb.subarray(0, 4).toString("ascii") !== "glTF") {
      throw new Error(`${kind}: decoded file is not a GLB`);
    }
    models.set(kind, glb);
  }
}

if (models.size !== 15) {
  throw new Error(`Expected 15 Pachinko GLB models, found ${models.size}: ${[...models.keys()].join(", ")}`);
}

await rm(outDir, { recursive: true, force: true });
await mkdir(modelDir, { recursive: true });

for (const [kind, glb] of models) {
  await writeFile(path.join(modelDir, `${kind}.glb`), glb);
  console.log(`${kind}.glb ${glb.length} bytes`);
}

await writeFile(path.join(outDir, "_headers"), `/models/*
  Access-Control-Allow-Origin: https://snackgames.pythonanywhere.com
  Cache-Control: public, max-age=31536000, immutable
  X-Content-Type-Options: nosniff
  Vary: Origin
`);

await writeFile(path.join(outDir, "index.html"), `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow">
<title>啵啵小遊戲所資產</title></head><body>Static game assets.</body></html>
`);

console.log(`Cloudflare asset bundle ready: ${models.size} models`);
