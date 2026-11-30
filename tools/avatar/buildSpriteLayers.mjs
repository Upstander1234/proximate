// Splits an illustrated character into recolourable material layers for the sprite avatar renderer.
//
//   node tools/avatar/buildSpriteLayers.mjs <config.json> [debug.png]
//
// The config (see src/assets/avatar-src/medic.config.json) names the source image, the output folder, and a few
// SEED POINTS per material ("hair is here, the shirt is here"). Nothing is tuned to a particular colour scheme, so
// any character, outfit or palette works: a pixel joins the material whose seed colours it is closest to, compared
// mostly on chroma (hue and saturation) so a material's shadows and highlights stay in that material.
//
// Pixels darker than `inkMaxV` that match no material closely are LINEWORK ("ink"); pixels far from every material
// are FIXED (patches, tags, accessories, glints) and are never recoloured. Stacking the layers unmodified reproduces
// the source exactly. manifest.json carries each layer's base colour and base lightness for the renderer, plus the
// config's binding (which appearance colour drives which layer), draw order, framing and overlay.
//
// Runs in headless Chromium for canvas pixel access, so it needs no image libraries.
import { chromium } from "playwright";
import sharp from "sharp";
import { readdirSync, unlinkSync } from "fs";
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, existsSync } from "fs";
import { resolve, extname, dirname } from "path";

const [cfgPath, debug] = process.argv.slice(2);
if (!cfgPath) { console.error("usage: buildSpriteLayers.mjs <config.json> [debug.png]"); process.exit(1); }
const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
const outDir = resolve(cfg.out); mkdirSync(outDir, { recursive: true });
const mime = extname(cfg.source).toLowerCase() === ".png" ? "image/png" : "image/jpeg";
const dataUrl = `data:${mime};base64,${readFileSync(cfg.source).toString("base64")}`;

const b = await chromium.launch(); const p = await b.newPage();
const res = await p.evaluate(async ({ dataUrl, cfg }) => {
  const im = new Image(); im.src = dataUrl; await im.decode();
  const W = im.naturalWidth, H = im.naturalHeight, N = W * H;
  const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, W, H).data;
  // sRGB -> CIE Lab
  const lin = (v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
  const fx = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const labOf = (r, g, bb) => { const R = lin(r), G = lin(g), B = lin(bb); const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883; const fX = fx(X), fY = fx(Y), fZ = fx(Z); return [116 * fY - 16, 500 * (fX - fY), 200 * (fY - fZ)]; };
  const LAB = new Float32Array(N * 3); const V = new Float32Array(N); const Sat = new Float32Array(N);
  for (let n = 0; n < N; n++) { const r = d[n * 4], g = d[n * 4 + 1], bb = d[n * 4 + 2]; LAB.set(labOf(r, g, bb), n * 3); const mx = Math.max(r, g, bb), mn = Math.min(r, g, bb); V[n] = mx / 255; Sat[n] = mx ? (mx - mn) / mx : 0; }
  // material palettes: every pixel in a 5x5 window around each seed
  const mats = Object.keys(cfg.seeds);
  const pal = mats.map((name) => { const out = []; for (const [sx, sy, sr = 2] of cfg.seeds[name]) for (let dy = -sr; dy <= sr; dy++) for (let dx = -sr; dx <= sr; dx++) { const X = sx + dx, Y = sy + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) { const n = Y * W + X; out.push([LAB[n * 3], LAB[n * 3 + 1], LAB[n * 3 + 2]]); } } return out; });
  const dist = (n, q) => { const dL = LAB[n * 3] - q[0], da = LAB[n * 3 + 1] - q[1], db = LAB[n * 3 + 2] - q[2]; return Math.sqrt(0.3 * dL * dL + da * da + db * db); };
  const BG = 255, INK = 254, FIXED = 253; const lab = new Uint8Array(N);
  // 1. background: low-saturation light pixels flood-filled from the border
  const bgLike = (n) => Sat[n] < (cfg.bgMaxSat ?? 0.1) && V[n] > (cfg.bgMinV ?? 0.5);
  const q = []; for (let i = 0; i < W; i++) q.push(i, (H - 1) * W + i); for (let j = 0; j < H; j++) q.push(j * W, j * W + W - 1);
  while (q.length) { const n = q.pop(); if (lab[n] === BG || !bgLike(n)) continue; lab[n] = BG; const xx = n % W, yy = (n / W) | 0; if (xx > 0) q.push(n - 1); if (xx < W - 1) q.push(n + 1); if (yy > 0) q.push(n - W); if (yy < H - 1) q.push(n + W); }
  // 2. nearest material by chroma-weighted Lab distance; dark unmatched pixels are ink, far pixels are fixed
  const MATCH = cfg.matchMax ?? 14;
  // optional vertical bands per material (cfg.bands: { shirt: [0, 640] }): two similar darks (a navy shirt over
  // charcoal trousers) are told apart by where they are, not only by colour
  const bands = mats.map((m) => cfg.bands?.[m]);
  for (let n = 0; n < N; n++) {
    if (lab[n] === BG) continue; let bi = -1, bd = 1e9;
    const yN = (n / W) | 0; for (let k = 0; k < mats.length; k++) { const band = bands[k]; if (band && (yN < band[0] || yN > band[1])) continue; for (const qq of pal[k]) { const e = dist(n, qq); if (e < bd) { bd = e; bi = k; } } }
    const chroma = Math.hypot(LAB[n * 3 + 1], LAB[n * 3 + 2]);
    // cfg.noInk rects: dark garments (a black top) whose shading would otherwise read as line ink
    const noInk = (cfg.noInk ?? []).some(([x0, y0, x1, y1]) => { const xx = n % W; return xx >= x0 && xx <= x1 && yN >= y0 && yN <= y1; });
    if (noInk && bi >= 0) lab[n] = bi;
    else if (V[n] < (cfg.inkMaxV ?? 0.2) && (chroma < (cfg.inkMaxChroma ?? 10) || bd > MATCH * 0.6)) lab[n] = INK;
    else if (bd > MATCH) lab[n] = V[n] < 0.3 ? INK : FIXED;
    else lab[n] = bi;
  }
  // 2b. fixed regions: badges, tags and patches drawn on a garment keep their own colours. Only pixels that matched
  //     one of the listed materials become fixed, so hair or an arm crossing the rectangle is untouched.
  const inPoly = (px, py, P) => { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };
  const polyOf = (fr) => fr.poly ?? (([rx, ry, rw, rh]) => [[rx, ry], [rx + rw, ry], [rx + rw, ry + rh], [rx, ry + rh]])(fr.rect);
  const fixedMask = new Uint8Array(N);
  for (const fr of cfg.fixedRegions ?? []) { const P = polyOf(fr); const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); const from = new Set((fr.from ?? mats).map((m) => mats.indexOf(m))); for (let yy = Math.floor(Math.min(...ys)); yy <= Math.ceil(Math.max(...ys)); yy++) for (let xx = Math.floor(Math.min(...xs)); xx <= Math.ceil(Math.max(...xs)); xx++) { if (!inPoly(xx + 0.5, yy + 0.5, P)) continue; const n = yy * W + xx; fixedMask[n] = 1; if (from.has(lab[n])) lab[n] = FIXED; } }
  // 2c. enclosed background: light grey pockets the border flood could not reach (between an arm and the body, between
  //     hair tails) are background too, when large (bgPocketMin px) and outside every fixed region. Eye whites and
  //     glints are far smaller than the threshold.
  // the backdrop is a vertical gradient: a pocket pixel must match the border background's colour on its own row
  const rowBg = new Float32Array(H * 3); { const cnt = new Float32Array(H); for (let n = 0; n < N; n++) if (lab[n] === BG) { const yy = (n / W) | 0; rowBg[yy * 3] += LAB[n * 3]; rowBg[yy * 3 + 1] += LAB[n * 3 + 1]; rowBg[yy * 3 + 2] += LAB[n * 3 + 2]; cnt[yy]++; }
    let last = [90, 0, 2]; for (let yy = 0; yy < H; yy++) { if (cnt[yy]) last = [rowBg[yy * 3] / cnt[yy], rowBg[yy * 3 + 1] / cnt[yy], rowBg[yy * 3 + 2] / cnt[yy]]; rowBg.set(last, yy * 3); } }
  const nearBg = (n) => { const yy = (n / W) | 0; const dL = LAB[n * 3] - rowBg[yy * 3], da = LAB[n * 3 + 1] - rowBg[yy * 3 + 1], db = LAB[n * 3 + 2] - rowBg[yy * 3 + 2]; return Math.sqrt(dL * dL + da * da + db * db) < (cfg.bgPocketDE ?? 6); };
  { const vis = new Uint8Array(N); const MIN = cfg.bgPocketMin ?? 400;
    for (let n0 = 0; n0 < N; n0++) { if (vis[n0] || lab[n0] === BG || !bgLike(n0) || !nearBg(n0) || fixedMask[n0]) continue; const comp = []; const st = [n0]; vis[n0] = 1;
      while (st.length) { const n = st.pop(); comp.push(n); const xx = n % W, yy = (n / W) | 0; for (const m of [xx > 0 ? n - 1 : -1, xx < W - 1 ? n + 1 : -1, yy > 0 ? n - W : -1, yy < H - 1 ? n + W : -1]) if (m >= 0 && !vis[m] && lab[m] !== BG && bgLike(m) && nearBg(m) && !fixedMask[m]) { vis[m] = 1; st.push(m); } }
      if (comp.length >= MIN) for (const n of comp) lab[n] = BG; } }
  // 2d. floating specks (background sparkles): small non-background islands entirely surrounded by background
  { const vis = new Uint8Array(N);
    for (let n0 = 0; n0 < N; n0++) { if (vis[n0] || lab[n0] === BG) continue; const comp = []; const st = [n0]; vis[n0] = 1;
      while (st.length) { const n = st.pop(); comp.push(n); const xx = n % W, yy = (n / W) | 0; for (const m of [xx > 0 ? n - 1 : -1, xx < W - 1 ? n + 1 : -1, yy > 0 ? n - W : -1, yy < H - 1 ? n + W : -1]) if (m >= 0 && !vis[m] && lab[m] !== BG) { vis[m] = 1; st.push(m); } }
      if (comp.length < 500) for (const n of comp) if (!fixedMask[n]) lab[n] = BG; } }
  // 3. small fragments (stray fixed bits, specks of one material inside another) join their neighbourhood;
  //    large fixed regions (patches, tags, glasses) stay. Prevents recolour speckles.
  const seen = new Uint8Array(N);
  for (let n0 = 0; n0 < N; n0++) {
    if (seen[n0] || lab[n0] === BG || lab[n0] === INK) continue; const L0 = lab[n0]; const comp = [], st = [n0]; seen[n0] = 1;
    while (st.length) { const n = st.pop(); comp.push(n); const xx = n % W, yy = (n / W) | 0; for (const m of [xx > 0 ? n - 1 : -1, xx < W - 1 ? n + 1 : -1, yy > 0 ? n - W : -1, yy < H - 1 ? n + W : -1]) if (m >= 0 && !seen[m] && lab[m] === L0) { seen[m] = 1; st.push(m); } }
    if (comp.length >= (L0 === FIXED ? 60 : 25)) continue;
    if (L0 === FIXED && fixedMask[comp[0]]) continue;
    const votes = {}; for (const n of comp) { const xx = n % W, yy = (n / W) | 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = xx + dx, Y = yy + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const m = lab[Y * W + X]; if (m !== L0 && m !== BG && m !== INK && m !== FIXED) votes[m] = (votes[m] ?? 0) + 1; } }
    const best = Object.entries(votes).sort((a, bb) => bb[1] - a[1])[0]; if (best) for (const n of comp) lab[n] = +best[0];
  }
  // 4. edge alpha: pixels touching the background are partly background colour
  const alpha = new Uint8Array(N).fill(255);
  for (let n = 0; n < N; n++) { if (lab[n] === BG) continue; let k = 0; for (const m of [n - 1, n + 1, n - W, n + W]) if (m >= 0 && m < N && lab[m] === BG) k++; if (k) alpha[n] = k >= 2 ? 110 : 180; }
  const names = [...mats.map((nm, k) => [k, nm]), [INK, "ink"], [FIXED, "fixed"]];
  const lum = (n) => (0.299 * d[n * 4] + 0.587 * d[n * 4 + 1] + 0.114 * d[n * 4 + 2]) / 255;
  const out = {};
  for (const [k, name] of names) {
    const id = x.createImageData(W, H); const Ls = []; for (let n = 0; n < N; n++) { if (lab[n] !== k) continue; id.data.set([d[n * 4], d[n * 4 + 1], d[n * 4 + 2], alpha[n]], n * 4); Ls.push(lum(n)); }
    Ls.sort((a, bb) => a - bb); const Lb = Ls.length ? Ls[(Ls.length * 0.6) | 0] : 0.5;
    let rs = 0, gs = 0, bs = 0, m = 0; for (let n = 0; n < N; n++) if (lab[n] === k && Math.abs(lum(n) - Lb) < 0.025) { rs += d[n * 4]; gs += d[n * 4 + 1]; bs += d[n * 4 + 2]; m++; }
    m = m || 1; const cc = document.createElement("canvas"); cc.width = W; cc.height = H; cc.getContext("2d").putImageData(id, 0, 0);
    out[name] = { png: cc.toDataURL("image/png"), count: Ls.length, base: [rs / m, gs / m, bs / m].map(Math.round), Lb: +Lb.toFixed(3) };
  }
  // debug false-colour map: one hue per material, black ink, yellow fixed, dark background
  const dv = x.createImageData(W, H); for (let n = 0; n < N; n++) { const L = lab[n]; const col = L === BG ? [40, 40, 40] : L === INK ? [0, 0, 0] : L === FIXED ? [255, 230, 0] : [[255, 120, 160], [255, 205, 165], [60, 200, 90], [50, 70, 210], [130, 130, 130], [0, 200, 220], [200, 90, 255], [255, 140, 0]][L % 8]; dv.data.set([...col, 255], n * 4); }
  const dc = document.createElement("canvas"); dc.width = W * 2; dc.height = H; const dxx = dc.getContext("2d"); dxx.drawImage(im, 0, 0); const t = document.createElement("canvas"); t.width = W; t.height = H; t.getContext("2d").putImageData(dv, 0, 0); dxx.drawImage(t, W, 0);
  return { W, H, out, debug: dc.toDataURL("image/png") };
}, { dataUrl, cfg });
await b.close();

const manifest = { id: cfg.id, label: cfg.label, width: res.W, height: res.H, bind: cfg.bind ?? {}, order: cfg.order ?? Object.keys(res.out), framing: cfg.framing ?? null, overlay: cfg.overlay ? "overlay.svg" : null, family: cfg.family ?? cfg.id, familyLabel: cfg.familyLabel ?? cfg.label, hairStyle: cfg.hairStyle ?? null, hairLabel: cfg.hairLabel ?? null, glasses: cfg.glasses ?? null, outfitKind: cfg.outfitKind ?? null, outfitLabel: cfg.outfitLabel ?? null, layers: [] };
for (const f of existsSync(outDir) ? readdirSync(outDir) : []) if (/\.(png|webp)$/.test(f)) unlinkSync(resolve(outDir, f));
for (const [name, L] of Object.entries(res.out)) {
  // Lossy WebP: about 7x smaller than PNG (every layer is inlined into the bundle). Recolouring reads only lightness,
  // so compression noise does not show; cfg.lossless keeps PNG for pixel-exact work.
  const raw = Buffer.from(L.png.split(",")[1], "base64"); const file = cfg.lossless ? `${name}.png` : `${name}.webp`;
  writeFileSync(resolve(outDir, file), cfg.lossless ? raw : await sharp(raw).webp({ quality: 88, alphaQuality: 90, effort: 6 }).toBuffer());
  manifest.layers.push({ name, file, base: "#" + L.base.map((v) => v.toString(16).padStart(2, "0")).join(""), Lb: L.Lb, pixels: L.count });
}
if (cfg.overlay) { const src = resolve(dirname(cfgPath), cfg.overlay); if (existsSync(src)) copyFileSync(src, resolve(outDir, "overlay.svg")); }
writeFileSync(resolve(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));
if (debug) writeFileSync(debug, Buffer.from(res.debug.split(",")[1], "base64"));
console.log(JSON.stringify(manifest.layers.map(({ name, base, Lb, pixels }) => ({ name, base, Lb, pixels }))));
