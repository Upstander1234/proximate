// Composes a parts kit from the registered medic images: any hairstyle x any outfit x glasses on/off.
//   node tools/avatar/composeKit.mjs [--validate]
// All source images share one registration (measured: 0 px offset between every pair), so layers line up pixel for
// pixel. For each combination:
//   body/outfit layers come from the outfit source O (every layer except its hair, its hair-outline ink and glasses);
//   hair comes from the hair source H (its hair layer plus the ink within 3 px of it, outside the eye band);
//   hair that sat over BACKGROUND in H (behind the body) is dropped where O's body occupies that pixel;
//   pixels O's old hair covered that the new hair does not are filled with skin inside the head, transparent outside;
//   glasses come from the uniform messy-bun image (the only isolated glasses layer) when requested.
// Output: public/avatars/kit/<id>/ (WebP layers + manifest) and public/avatars/kit/index.json; loaded lazily at runtime.
// --validate rebuilds each uniform hair variant from (its hair, bun-uniform body) and reports the error against the real
// variant, to measure what compositing costs.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const SP = "src/avatar/sprites", OUT = "public/avatars/kit";
const W = 479, H = 1024, N = W * H;
const HAIRS = { halfup: "medic", ponytail: "medic_ponytail", braid: "medic_braid", odango: "medic_odango", twinbraids: "medic_twinbraids", twintails: "medic_twintails", messybun: "medic_bun", shaggy: "medic_shaggy", highpony: "medic_highpony", longstraight: "medic_longstraight", frenchbraid: "medic_frenchbraid", wildlong: "medic_wildlong", ponylocks: "medic_ponylocks", bob: "medic_bob", pixie: "medic_pixie", curlybun: "medic_curlybun", minitails: "medic_minitails", spacebuns: "medic_spacebuns", longwavy: "medic_longwavy", longpony: "medic_longpony" };
const OUTFITS = { uniform: "medic_bunnoglasses", dress: "medic_bun_dress", crop: "medic_bun_crop", police: "medic_bun_police", fire: "medic_bun_fire", security: "medic_bun_security", ranger: "medic_bun_ranger" };
// bases painted from the uniform by deriveOutfits.mjs live outside the bundle
const DERIVED = "tools/avatar/derived";
const dirOf = (id) => (fs.existsSync(path.join(SP, id)) ? SP : DERIVED);
// garments transferred from other art by tools/avatar/transfer/transfer.py register themselves (folder medic_bun_x_<key>)
// Outfits that failed the automatic quality gate (tools/avatar/transfer/qc.py, stored as manifest.qc) stay out of the
// player library and are listed for review; AVATAR_INCLUDE_QC_FAIL=1 builds them anyway for a manual look.
const qcReview = [];
if (fs.existsSync(DERIVED)) for (const d of fs.readdirSync(DERIVED)) {
  const mp = path.join(DERIVED, d, "manifest.json");
  if (!d.startsWith("medic_bun_x_") || !fs.existsSync(mp)) continue;
  const qc = JSON.parse(fs.readFileSync(mp, "utf8")).qc;
  if (qc && !qc.pass && !process.env.AVATAR_INCLUDE_QC_FAIL) { qcReview.push(`${d}: ${qc.failed.join(", ")}`); continue; }
  OUTFITS[d.slice("medic_bun_x_".length)] = d;
}
if (qcReview.length) console.log(`QC review queue (not in the library):\n  ${qcReview.join("\n  ")}`);
const GLASSES_SRC = "medic_bun";
const EYE_BOX = [140, 150, 300, 225]; // eyes, lashes, brows: never take or remove ink here
const HEAD = { cx: 222, cy: 168, rx: 92, ry: 112 };

const man = (id) => JSON.parse(fs.readFileSync(path.join(dirOf(id), id, "manifest.json"), "utf8"));
const cache = new Map();
async function layer(id, name) {
  const k = id + "/" + name; if (cache.has(k)) return cache.get(k);
  const m = man(id); const L = m.layers.find((l) => l.name === name); let buf = null;
  if (L) buf = await sharp(path.join(dirOf(id), id, L.file)).ensureAlpha().resize(W, H).raw().toBuffer();
  cache.set(k, buf); return buf;
}
const alphaMask = (buf) => { const m = new Uint8Array(N); if (buf) for (let i = 0; i < N; i++) m[i] = buf[i * 4 + 3] > 40 ? 1 : 0; return m; };
function dilate(m, r) { let cur = m; for (let k = 0; k < r; k++) { const o = new Uint8Array(N); for (let i = 0; i < N; i++) if (cur[i]) { o[i] = 1; const x = i % W; if (x > 0) o[i - 1] = 1; if (x < W - 1) o[i + 1] = 1; if (i >= W) o[i - W] = 1; if (i < N - W) o[i + W] = 1; } cur = o; } return cur; }
const inBox = (i, [x0, y0, x1, y1]) => { const x = i % W, y = (i / W) | 0; return x >= x0 && x <= x1 && y >= y0 && y <= y1; };
const inHead = (i) => { const x = i % W, y = (i / W) | 0; const dx = (x - HEAD.cx) / HEAD.rx, dy = (y - HEAD.cy) / HEAD.ry; return dx * dx + dy * dy <= 1; };

async function bodyMask(id) { const m = man(id); const out = new Uint8Array(N); for (const L of m.layers) { if (L.name === "hair") continue; const a = alphaMask(await layer(id, L.name)); for (let i = 0; i < N; i++) if (a[i]) out[i] = 1; } return out; }

async function compose(hairStyle, outfit, glasses) {
  const Hid = HAIRS[hairStyle], Oid = OUTFITS[outfit]; const Om = man(Oid), Hm = man(Hid);
  const Ohair = alphaMask(await layer(Oid, "hair")), Hhair = alphaMask(await layer(Hid, "hair"));
  const uBody = await bodyMask(OUTFITS.uniform), oBody = await bodyMask(Oid);
  const OhairNear = dilate(Ohair, 3), HhairNear = dilate(Hhair, 3);
  const layers = {};
  // new hair: H's hair, minus back hair now hidden behind O's body
  const hair = Buffer.from(await layer(Hid, "hair")); const hairM = new Uint8Array(N);
  for (let i = 0; i < N; i++) { if (!Hhair[i]) { hair[i * 4 + 3] = 0; continue; } if (!uBody[i] && oBody[i] && !Ohair[i]) { hair[i * 4 + 3] = 0; continue; } hairM[i] = 1; }
  // H's glasses (frame layer plus frame pixels classified as ink) interrupt its hair: repaint the hair across them
  const Hg = alphaMask(await layer(Hid, "glasses")); const Hglasses = Hm.glasses !== false && Hg.some((v) => v); const HgInk = await layer(Hid, "ink");
  const HgNear = dilate(Hg, 3); const Hglass = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (Hg[i] || (HgNear[i] && HgInk && HgInk[i * 4 + 3] > 40 && inBox(i, [120, 150, 330, 225]))) Hglass[i] = 1;
  const HglassNear = dilate(Hglass, 1); const hairNear = dilate(Hhair, 4);
  { let pend = []; for (let i = 0; i < N; i++) if (HglassNear[i] && hairNear[i] && !inBox(i, [150, 160, 290, 215]) && !hairM[i]) pend.push(i);
    for (let pass = 0; pass < 30 && pend.length; pass++) { const next = [], fill = [];
      for (const i of pend) { let r = 0, g = 0, b = 0, c = 0; for (const j of [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]) if (j >= 0 && j < N && hairM[j]) { r += hair[j * 4]; g += hair[j * 4 + 1]; b += hair[j * 4 + 2]; c++; } if (c >= 3) fill.push([i, r / c, g / c, b / c]); else next.push(i); }
      for (const [i, r, g, b] of fill) { hair[i * 4] = r; hair[i * 4 + 1] = g; hair[i * 4 + 2] = b; hair[i * 4 + 3] = 255; hairM[i] = 1; } if (!fill.length) break; pend = next; } }
  layers.hair = hair;
  // only fully opaque hair hides what is under it; its anti-aliased edge must keep the clothing/skin beneath (else holes)
  const hairOpaque = new Uint8Array(N); for (let i = 0; i < N; i++) hairOpaque[i] = hairM[i] && hair[i * 4 + 3] >= 250 ? 1 : 0;
  // ink: O's ink minus its hair outlines, plus H's hair outlines
  const Oink = Buffer.from(await layer(Oid, "ink")); const Hink = await layer(Hid, "ink");
  const Obody = new Uint8Array(N); for (const L of Om.layers) { if (L.name === "hair" || L.name === "ink") continue; const a = alphaMask(await layer(Oid, L.name)); for (let i = 0; i < N; i++) if (a[i]) Obody[i] = 1; }
  const ObodyNear = dilate(Obody, 2);
  // body core: skin/clothes pixels that are not thin specks (eroded mask), so bun wisps in other layers can be told apart
  const ObodyCore = (() => { const e = new Uint8Array(N); for (let i = W * 2; i < N - W * 2; i++) { let ok = Obody[i]; for (const j of [i - 2, i + 2, i - 2 * W, i + 2 * W]) ok = ok && Obody[j]; e[i] = ok ? 1 : 0; } return dilate(e, 2); })();
  for (let i = 0; i < N; i++) if (Oink[i * 4 + 3] && OhairNear[i] && !inHead(i) && !ObodyCore[i]) Oink[i * 4 + 3] = 0;
  for (let i = 0; i < N; i++) { if (Oink[i * 4 + 3] && ((OhairNear[i] && !inBox(i, EYE_BOX)) || !ObodyNear[i] || (hairOpaque[i] && !inBox(i, EYE_BOX)))) Oink[i * 4 + 3] = 0;
    if (Hink && Hink[i * 4 + 3] > 40 && HhairNear[i] && !inBox(i, EYE_BOX) && !HglassNear[i] && (!uBody[i] || !oBody[i] || Ohair[i] || hairM[i] || dilate1(hairM, i))) { Oink[i * 4] = Hink[i * 4]; Oink[i * 4 + 1] = Hink[i * 4 + 1]; Oink[i * 4 + 2] = Hink[i * 4 + 2]; Oink[i * 4 + 3] = Hink[i * 4 + 3]; } }
  layers.ink = Oink;
  // other O layers, minus pixels the new hair now covers
  for (const L of Om.layers) { if (L.name === "hair" || L.name === "ink" || L.name === "glasses") continue; const b = Buffer.from(await layer(Oid, L.name)); for (let i = 0; i < N; i++) if (b[i * 4 + 3] && (hairOpaque[i] || (OhairNear[i] && !inHead(i) && !ObodyCore[i]) || (L.name === "fixed" && OhairNear[i] && !inBox(i, EYE_BOX)) || (L.name === "eyes" && !inBox(i, [155, 165, 285, 210])))) b[i * 4 + 3] = 0; layers[L.name] = b; }
  // hair residue: O's darker side-lock strands that the builder labelled skin. Near the old hair and clearly darker
  // than O's typical skin, they are hair; remove them and treat them as holes too.
  const skin = layers.skin; const OhairWide = dilate(Ohair, 6); const resid = new Uint8Array(N);
  { const sb = Om.layers.find((l) => l.name === "skin"); const Lb = (sb?.Lb ?? 0.85) * 255;
    for (let i = 0; i < N; i++) if (skin[i * 4 + 3] && OhairWide[i] && !hairM[i] && !inBox(i, [150, 160, 290, 260])) { /* hue test: the source hair is pink (blue >= green); skin and its shadows are peach (green > blue) */ void Lb; if (skin[i * 4 + 2] >= skin[i * 4 + 1] - 3) { skin[i * 4 + 3] = 0; resid[i] = 1; } } }
  const covered = new Uint8Array(N);
  for (const b of Object.values(layers)) for (let i = 0; i < N; i++) if (b[i * 4 + 3] > 245) covered[i] = 1;
  // first choice: what the hair source H drew at that pixel (its own cheek, ear, neck and their lines are real artwork,
  // registered to the same pixel grid); diffusion from the surrounding skin only where H has nothing either
  const holes = [];
  for (let i = 0; i < N; i++) { if (!(Ohair[i] || resid[i]) || covered[i] || !inHead(i)) continue; let took = false;
    for (const nm of ["skin", "ink"]) { const hb = await layer(Hid, nm); if (nm === "ink" && HglassNear[i]) continue; if (Hglasses && inBox(i, [140, 158, 284, 214])) continue; /* skin seen through a lens is tinted */ if (hb && hb[i * 4 + 3] > 40 && layers[nm]) { for (let c = 0; c < 4; c++) layers[nm][i * 4 + c] = hb[i * 4 + c]; took = true; } }
    if (!took) holes.push(i); }
  const known = new Uint8Array(N); for (let i = 0; i < N; i++) known[i] = skin[i * 4 + 3] > 200 ? 1 : 0;
  let pending = holes; for (let pass = 0; pass < 80 && pending.length; pass++) { const next = []; const fill = [];
    for (const i of pending) { let r = 0, g = 0, b = 0, c = 0; for (const j of [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]) if (j >= 0 && j < N && known[j]) { r += skin[j * 4]; g += skin[j * 4 + 1]; b += skin[j * 4 + 2]; c++; } if (c >= 2) fill.push([i, r / c, g / c, b / c]); else next.push(i); }
    for (const [i, r, g, b] of fill) { skin[i * 4] = r; skin[i * 4 + 1] = g; skin[i * 4 + 2] = b; skin[i * 4 + 3] = 255; known[i] = 1; } pending = next; }
  // guarantee: away from the old hair, the outfit figure never gets holes. Where O was opaque and the composite is not,
  // O's original pixels come back (whatever rule removed them was wrong there).
  { const comp = new Uint8Array(N); for (const b of Object.values(layers)) for (let i = 0; i < N; i++) comp[i] = Math.max(comp[i], b[i * 4 + 3]);
    for (const L of Om.layers) { if (L.name === "hair" || L.name === "glasses") continue; const src = await layer(Oid, L.name); if (!src) continue; const dst = layers[L.name]; if (!dst) continue;
      for (let i = 0; i < N; i++) if (src[i * 4 + 3] > 200 && comp[i] < 200 && !OhairWide[i] && !hairOpaque[i] && !(L.name === "eyes" && !inBox(i, [155, 165, 285, 210]))) { for (let c = 0; c < 4; c++) dst[i * 4 + c] = src[i * 4 + c]; } } }
  // former silhouette edges (soft alpha against the old background) that new hair now surrounds are no longer edges
  { const comp = new Uint8Array(N); for (const b of Object.values(layers)) for (let i = 0; i < N; i++) comp[i] = Math.max(comp[i], b[i * 4 + 3]);
    for (let i = W; i < N - W; i++) { if (comp[i] >= 250 || comp[i] === 0) continue; if (comp[i - 1] > 200 && comp[i + 1] > 200 && comp[i - W] > 200 && comp[i + W] > 200) { let best = null, ba = 0; for (const b of Object.values(layers)) if (b[i * 4 + 3] > ba) { ba = b[i * 4 + 3]; best = b; } if (best) best[i * 4 + 3] = 255; } } }
  // cleanup: keep only connected figure regions (drops background sparkles and detached specks)
  { const any = new Uint8Array(N); for (const b of Object.values(layers)) for (let i = 0; i < N; i++) if (b[i * 4 + 3] > 20) any[i] = 1;
    const lab = new Int32Array(N); let id = 0; const size = [0];
    for (let s0 = 0; s0 < N; s0++) { if (!any[s0] || lab[s0]) continue; id++; let c = 0; const st = [s0]; lab[s0] = id; while (st.length) { const i = st.pop(); c++; const x = i % W; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && any[j] && !lab[j]) { lab[j] = id; st.push(j); } } size.push(c); }
    for (const b of Object.values(layers)) for (let i = 0; i < N; i++) if (lab[i] && size[lab[i]] < 1500) b[i * 4 + 3] = 0; }
  if (glasses) {
    const g = Buffer.from(await layer(GLASSES_SRC, "glasses")); const gInk = await layer(GLASSES_SRC, "ink"); const gNear = dilate(alphaMask(g), 3);
    for (let i = 0; i < N; i++) if (gNear[i] && inBox(i, [130, 150, 320, 220]) && gInk[i * 4 + 3] > 40 && !g[i * 4 + 3]) { for (let c = 0; c < 4; c++) g[i * 4 + c] = gInk[i * 4 + c]; }
    layers.glasses = g;
  }
  const order = [...Om.order.filter((n) => n !== "hair" && n !== "eyes" && n !== "fixed" && n !== "ink" && n !== "glasses"), "hair", "eyes", "fixed", "ink", ...(glasses ? ["glasses"] : [])];
  const bind = { ...Om.bind, hair: "hair" };
  const base = Object.fromEntries([...Om.layers, ...Hm.layers.filter((l) => l.name === "hair"), ...(glasses ? man(GLASSES_SRC).layers.filter((l) => l.name === "glasses") : [])].map((l) => [l.name, l]));
  base.hair = Hm.layers.find((l) => l.name === "hair");
  return { layers, order, bind, base, Om, Hm };
}
function dilate1(m, i) { for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < N && m[j]) return true; return false; }

async function write(id, res, meta) {
  const dir = path.join(OUT, id); fs.mkdirSync(dir, { recursive: true });
  const layers = [];
  for (const [name, buf] of Object.entries(res.layers)) { const file = `${name}.webp`; await sharp(buf, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 88, alphaQuality: 90, effort: 6 }).toFile(path.join(dir, file)); const b = res.base[name]; layers.push({ name, file, base: b?.base ?? "#888888", Lb: b?.Lb ?? 0.5 }); }
  const m = { id, width: W, height: H, bind: res.bind, order: res.order.filter((n) => res.layers[n]), framing: res.Om.framing, overlay: meta.outfit === "uniform" ? "overlay.svg" : null, family: "medic", familyLabel: "EMT (illustrated)", ...meta, layers };
  if (m.overlay) fs.copyFileSync(path.join(SP, "medic", "overlay.svg"), path.join(dir, "overlay.svg"));
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(m, null, 1));
  return m;
}

async function flatten(buffers, order) { const out = Buffer.alloc(N * 4); for (const n of order) { const b = buffers[n]; if (!b) continue; for (let i = 0; i < N; i++) { const a = b[i * 4 + 3] / 255; if (!a) continue; for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(b[i * 4 + c] * a + out[i * 4 + c] * (1 - a)); out[i * 4 + 3] = Math.max(out[i * 4 + 3], b[i * 4 + 3]); } } return out; }

if (process.argv.includes("--validate")) {
  const report = {};
  for (const [style, id] of Object.entries(HAIRS)) {
    const res = await compose(style, "uniform", true); const real = man(id); const realBufs = {}; for (const L of real.layers) realBufs[L.name] = await layer(id, L.name);
    const A = await flatten(res.layers, res.order), B = await flatten(realBufs, real.order);
    let s = 0, c = 0, bad = 0; for (let i = 0; i < N; i++) { if (!A[i * 4 + 3] && !B[i * 4 + 3]) continue; const d = (Math.abs(A[i * 4] - B[i * 4]) + Math.abs(A[i * 4 + 1] - B[i * 4 + 1]) + Math.abs(A[i * 4 + 2] - B[i * 4 + 2])) / 3; s += d; c++; if (d > 60) bad++; }
    report[style] = { meanAbsDiff: +(s / c).toFixed(1), pctPixelsOff: +((100 * bad) / c).toFixed(2) };
    await sharp({ create: { width: W * 2, height: H, channels: 4, background: "#ececec" } }).composite([{ input: await sharp(A, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(), left: 0, top: 0 }, { input: await sharp(B, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(), left: W, top: 0 }]).png().toFile(`tools/avatar/compare-out/validate-${style}.png`);
  }
  console.log(JSON.stringify(report, null, 1));
} else {
  // AVATAR_KIT_OUTFITS=a,b rebuilds only those outfits and keeps the rest of the existing index (incremental build)
  const only = process.env.AVATAR_KIT_OUTFITS ? new Set(process.env.AVATAR_KIT_OUTFITS.split(",")) : null;
  fs.mkdirSync(OUT, { recursive: true }); const ixp = path.join(OUT, "index.json");
  const index = only && fs.existsSync(ixp) ? JSON.parse(fs.readFileSync(ixp, "utf8")).members.filter((m) => !only.has(m.outfitKind)) : [];
  for (const style of Object.keys(HAIRS)) for (const outfit of Object.keys(OUTFITS)) for (const glasses of [true, false]) {
    if (only && !only.has(outfit)) continue;
    const id = `kit_${style}_${outfit}_${glasses ? "g" : "n"}`; const res = await compose(style, outfit, glasses);
    const m = await write(id, res, { hairStyle: style, hairLabel: man(HAIRS[style]).hairLabel, outfitKind: outfit, outfitLabel: man(OUTFITS[outfit]).outfitLabel ?? "EMS uniform", glasses, label: `EMT (${style}, ${outfit}${glasses ? ", glasses" : ""})` });
    index.push({ id, hairStyle: m.hairStyle, hairLabel: m.hairLabel, outfitKind: outfit, outfitLabel: m.outfitLabel, glasses }); process.stdout.write(".");
  }
  fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify({ family: "medic", members: index }, null, 1));
  // remove kit folders this build did not produce (dropped outfits, QC failures) so they are not published
  const keep = new Set(index.map((m) => m.id));
  for (const d of fs.readdirSync(OUT)) if (d.startsWith("kit_") && !keep.has(d)) fs.rmSync(path.join(OUT, d), { recursive: true, force: true });
  console.log(`\n${index.length} kit members -> ${OUT}`);
}
