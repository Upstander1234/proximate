// Flattened contact sheet of kit members (as authored colours).  node tools/avatar/kitSheet.mjs [filter] [out.png]
import sharp from "sharp"; import fs from "node:fs";
const filt = process.argv[2] || ""; const out = process.argv[3] || "tools/avatar/compare-out/kit.png";
const idx = JSON.parse(fs.readFileSync("public/avatars/kit/index.json", "utf8")).members.filter((m) => m.id.includes(filt));
const W = 479, H = 1024, S = 0.5; const tiles = [];
for (const m of idx) { const man = JSON.parse(fs.readFileSync(`public/avatars/kit/${m.id}/manifest.json`, "utf8"));
  const comps = man.order.map((n) => man.layers.find((l) => l.name === n)).filter(Boolean).map((l) => ({ input: `public/avatars/kit/${m.id}/${l.file}` }));
  tiles.push(await sharp({ create: { width: W, height: H, channels: 4, background: "#e6e6e6" } }).composite(comps).png().toBuffer().then((b) => sharp(b).resize(Math.round(W * S)).png().toBuffer())); }
const cols = Math.min(8, tiles.length), rows = Math.ceil(tiles.length / cols), tw = Math.round(W * S), th = Math.round(H * S);
await sharp({ create: { width: cols * tw, height: rows * th, channels: 4, background: "#e6e6e6" } }).composite(tiles.map((t, i) => ({ input: t, left: (i % cols) * tw, top: Math.floor(i / cols) * th }))).png().toFile(out);
console.log(out, idx.length);
