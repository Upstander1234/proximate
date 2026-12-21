// assetBudget.mjs: checks the glTF files under public/models against the 3D budgets in
// docs/design/3d_transition_proposal.md section 8 and the hosting limit in section 11.
//
//   node tools/assetBudget.mjs [--dir=public/models] [--tris=60000]
//
// Per file: size, triangles, materials, and the largest embedded texture. Fails (exit 1) when a file is
// over Cloudflare Pages' 25 MiB per-file limit, a texture is over 2048 px (the hero-device cap), or one
// model is over the triangle cap (a gameplay budget: default 60,000, a single prop or vehicle). The
// whole-folder total is reported against the 60 MB first-load budget; it counts every model on disk, so
// it is an upper bound on what the slice loads.
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const DIR = typeof args.dir === "string" ? args.dir : "public/models";
const TRI_CAP = Number(args.tris ?? 60000);
const FILE_CAP = 25 * 1024 * 1024, TEX_CAP = 2048, TOTAL_BUDGET = 60 * 1024 * 1024;

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

function pngSize(buf) { return buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47 ? [buf.readUInt32BE(16), buf.readUInt32BE(20)] : null; }
function jpgSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < buf.length;) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xc3) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

function inspect(file) {
  const buf = fs.readFileSync(file);
  const out = { file, bytes: buf.length, tris: 0, materials: 0, maxTex: 0, error: null };
  if (buf.readUInt32LE(0) !== 0x46546c67) { out.error = "not a GLB"; return out; }
  const jsonLen = buf.readUInt32LE(12);
  const j = JSON.parse(buf.slice(20, 20 + jsonLen).toString("utf8"));
  const binStart = 20 + jsonLen + 8;
  out.materials = (j.materials ?? []).length;
  for (const m of j.meshes ?? []) for (const p of m.primitives ?? []) {
    const mode = p.mode ?? 4;
    const n = p.indices != null ? j.accessors[p.indices].count : j.accessors[p.attributes.POSITION].count;
    out.tris += mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0;
  }
  for (const im of j.images ?? []) {
    if (im.bufferView == null) continue;
    const bv = j.bufferViews[im.bufferView];
    const data = buf.slice(binStart + (bv.byteOffset ?? 0), binStart + (bv.byteOffset ?? 0) + bv.byteLength);
    const sz = pngSize(data) ?? jpgSize(data);
    if (sz) out.maxTex = Math.max(out.maxTex, ...sz);
  }
  return out;
}

const files = walk(DIR).filter((f) => f.endsWith(".glb")).sort();
let bad = 0, total = 0;
console.log("file".padEnd(58), "size".padStart(9), "tris".padStart(8), "mats".padStart(5), "maxTex".padStart(7));
for (const f of files) {
  const r = inspect(f);
  total += r.bytes;
  const problems = [];
  if (r.error) problems.push(r.error);
  if (r.bytes > FILE_CAP) problems.push("over 25 MiB");
  if (r.maxTex > TEX_CAP) problems.push(`texture ${r.maxTex}px`);
  if (r.tris > TRI_CAP) problems.push(`${Math.round(r.tris)} tris`);
  if (problems.length) bad++;
  console.log(path.relative(DIR, f).padEnd(58), `${(r.bytes / 1024).toFixed(0)} KB`.padStart(9), String(Math.round(r.tris)).padStart(8), String(r.materials).padStart(5), String(r.maxTex || "-").padStart(7), problems.length ? "  <-- " + problems.join(", ") : "");
}
console.log(`\n${files.length} models, ${(total / 1048576).toFixed(1)} MB on disk (first-load budget ${TOTAL_BUDGET / 1048576} MB compressed): ${total <= TOTAL_BUDGET ? "within" : "OVER"} budget`);
console.log(bad ? `${bad} file(s) over a cap` : "no file over a cap");
process.exit(bad || total > TOTAL_BUDGET ? 1 : 0);
