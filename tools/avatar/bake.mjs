// Offline baker: renders finished character images from the sprite kit on this machine, for publishing on the site.
//   node tools/avatar/bake.mjs <spec.json>
// Spec (see tools/avatar/bake.example.json):
//   members:  "kit" | "bundled" | "all" | [ids]         which drawn combinations (hair x outfit x glasses)
//   palettes: { skin: [...], hair: [...], eyes: [...], upper: [...], lower: [...] }   colours per material binding
//   mode:     "all" (every combination) | { "random": N, "seed": 1 }                   how to sample the palette grid
//   out, width (px, default 479), format ("webp" | "png"), quality, rank (overlay text, default "EMS")
// Output: <out>/<id>.webp plus <out>/index.json mapping every image to its parameters, so the site can list and
// filter them. Recolouring is the same lightness ramp the game uses (sprite.js), done here in Node with no browser.
import sharp from "sharp"; import fs from "node:fs"; import path from "node:path";

const spec = JSON.parse(fs.readFileSync(process.argv[2] || "tools/avatar/bake.example.json", "utf8"));
const out = spec.out || "public/avatars/baked"; fs.mkdirSync(out, { recursive: true });
const W = 479, H = 1024, N = W * H;
const dirs = [];
const kitIx = fs.existsSync("public/avatars/kit/index.json") ? JSON.parse(fs.readFileSync("public/avatars/kit/index.json", "utf8")).members.map((m) => ["public/avatars/kit", m.id]) : [];
const bundled = fs.readdirSync("src/avatar/sprites").filter((d) => fs.existsSync(`src/avatar/sprites/${d}/manifest.json`)).map((d) => ["src/avatar/sprites", d]);
const pickM = spec.members ?? "all";
// a kit member that duplicates a bundled original (same hair, outfit, glasses) is skipped: the original is the real drawing
const keyOf = (root, id) => { const m = JSON.parse(fs.readFileSync(`${root}/${id}/manifest.json`, "utf8")); return `${m.hairStyle}|${m.outfitKind ?? "uniform"}|${m.glasses !== false}`; };
const bundledKeys = new Set(bundled.map(([r, i]) => keyOf(r, i)));
const kitOnly = kitIx.filter(([r, i]) => !bundledKeys.has(keyOf(r, i)));
for (const [root, id] of pickM === "kit" ? kitIx : pickM === "bundled" ? bundled : Array.isArray(pickM) ? [...kitIx, ...bundled].filter(([, i]) => pickM.includes(i)) : [...bundled, ...kitOnly]) dirs.push([root, id]);

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255); };
// identical to sprite.js ramp(): lightness Lb maps to the target, darker scales down (gamma .85), lighter blends to white
function lut(target, Lb) { const T = rgb(target); const t = new Uint8Array(256 * 3); for (let i = 0; i < 256; i++) { const x = i / 255; for (let c = 0; c < 3; c++) t[i * 3 + c] = Math.round(255 * Math.max(0, Math.min(1, x <= Lb ? T[c] * Math.pow(x / Lb, 0.85) : T[c] + (1 - T[c]) * ((x - Lb) / (1 - Lb))))); } return t; }
const closeC = (a, b) => rgb(a).every((v, i) => Math.abs(v - rgb(b)[i]) < 0.03);

const layerCache = new Map();
async function layers(root, id) {
  const k = root + id; if (layerCache.has(k)) return layerCache.get(k);
  const m = JSON.parse(fs.readFileSync(`${root}/${id}/manifest.json`, "utf8")); const bufs = {};
  for (const l of m.layers) bufs[l.name] = await sharp(`${root}/${id}/${l.file}`).ensureAlpha().resize(W, H).raw().toBuffer();
  const ov = m.overlay && fs.existsSync(`${root}/${id}/${m.overlay}`) ? fs.readFileSync(`${root}/${id}/${m.overlay}`, "utf8") : null;
  const r = { m, bufs, ov }; layerCache.set(k, r); return r;
}
async function render(root, id, colours) {
  const { m, bufs, ov } = await layers(root, id); const outB = Buffer.alloc(N * 4);
  for (const name of m.order) { const L = m.layers.find((l) => l.name === name); const b = bufs[name]; if (!L || !b) continue;
    const bind = m.bind[name]; const tgt = bind && colours[bind]; const T = tgt && !closeC(tgt, L.base) ? lut(tgt, L.Lb) : null;
    for (let i = 0; i < N; i++) { const a = b[i * 4 + 3]; if (!a) continue; let r = b[i * 4], g = b[i * 4 + 1], bl = b[i * 4 + 2];
      if (T) { const y = Math.round(0.299 * r + 0.587 * g + 0.114 * bl); r = T[y * 3]; g = T[y * 3 + 1]; bl = T[y * 3 + 2]; }
      const af = a / 255, ia = 1 - af; outB[i * 4] = r * af + outB[i * 4] * ia; outB[i * 4 + 1] = g * af + outB[i * 4 + 1] * ia; outB[i * 4 + 2] = bl * af + outB[i * 4 + 2] * ia; outB[i * 4 + 3] = Math.min(255, a + outB[i * 4 + 3] * ia); } }
  let img = sharp(outB, { raw: { width: W, height: H, channels: 4 } });
  if (ov) { const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${ov.replace(/<!--[\s\S]*?-->/g, "").replace(/\{\{NAME\}\}/g, "").replace(/\{\{NAMESIZE\}\}/g, "7").replace(/\{\{RANK\}\}/g, spec.rank ?? "EMS")}</svg>`; img = sharp(await img.png().toBuffer()).composite([{ input: Buffer.from(svg) }]); }
  const w = spec.width ?? W; let p = sharp(await img.png().toBuffer()); if (w !== W) p = p.resize(w, Math.round((w * H) / W), { kernel: "lanczos3" });
  return (spec.format ?? "webp") === "png" ? p.png({ compressionLevel: 9 }).toBuffer() : p.webp({ quality: spec.quality ?? 90, alphaQuality: 95, effort: 5 }).toBuffer();
}

// palette grid -> combinations (all, or a seeded random sample)
const P = spec.palettes ?? {}; const keys = Object.keys(P);
const total = dirs.length * keys.reduce((n, k) => n * P[k].length, 1);
let rs = spec.mode?.seed ?? 1; const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
const jobs = [];
if (spec.mode?.random) for (let j = 0; j < spec.mode.random; j++) { const [root, id] = dirs[Math.floor(rnd() * dirs.length)]; jobs.push([root, id, Object.fromEntries(keys.map((k) => [k, P[k][Math.floor(rnd() * P[k].length)]]))]); }
else { const rec = (i, acc) => { if (i === keys.length) { for (const [root, id] of dirs) jobs.push([root, id, { ...acc }]); return; } for (const v of P[keys[i]]) rec(i + 1, { ...acc, [keys[i]]: v }); }; rec(0, {}); }
console.log(`${jobs.length} images (${total} possible) from ${dirs.length} drawn combinations -> ${out}`);
const index = []; const t0 = Date.now();
for (const [n, [root, id, colours]] of jobs.entries()) {
  const name = `${id}__${keys.map((k) => colours[k].slice(1)).join("_")}.${spec.format ?? "webp"}`;
  fs.writeFileSync(path.join(out, name), await render(root, id, colours));
  const m = layerCache.get(root + id).m; index.push({ file: name, member: id, hairStyle: m.hairStyle, outfit: m.outfitKind ?? "uniform", glasses: m.glasses !== false, colours });
  if (n % 25 === 24) process.stdout.write(`\r${n + 1}/${jobs.length}  ${(((Date.now() - t0) / (n + 1)) | 0)} ms/image`);
}
fs.writeFileSync(path.join(out, "index.json"), JSON.stringify(index, null, 1));
console.log(`\ndone: ${jobs.length} images in ${((Date.now() - t0) / 1000).toFixed(1)} s (${((Date.now() - t0) / Math.max(1, jobs.length)).toFixed(0)} ms each)`);
