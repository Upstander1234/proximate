// Sprite-versus-procedural avatar comparison.
//   node tools/avatar/compare.mjs [outDir] [--label before]
// Renders the illustrated medic sprite and a matched procedural avatar (pink hair, glasses, green eyes, navy
// uniform) at the sprite's own 479x1024 size. The procedural figure is aligned to the sprite by two landmarks
// (chin and crotch: uniform scale plus translation), so the scores measure shape and style, not framing.
// Writes side-by-side, 50/50 overlay and difference PNGs plus metrics.json:
//   silhouette IoU (alpha > 0.5), landmark error (px), mean delta E (Lab, pixels both cover), SSIM (gray, 8x8 windows).
import { createServer } from "vite";
import { chromium } from "playwright";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { metrics as shared } from "./metrics.mjs";
import { preload } from "./preload.mjs";

const outDir = path.resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "tools/avatar/compare-out");
const label = (process.argv.join(" ").match(/--label (\S+)/) || [])[1] || "run";
fs.mkdirSync(outDir, { recursive: true });
const W = 479, H = 1024;

// Hand-placed landmarks on medic.jpg (pixels). Approximate to a few px.
const SPRITE_LM = { crown: [250, 28], eyeL: [182, 186], eyeR: [250, 183], chin: [205, 265], shL: [150, 318], shR: [400, 335], waistL: [145, 575], waistR: [345, 575], crotch: [235, 760] };

const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
const idx = await server.ssrLoadModule("/src/avatar/index.js");
await preload(idx);
const model = await server.ssrLoadModule("/src/avatar/model.ts");
const geomM = await server.ssrLoadModule("/src/avatar/art2/geom.ts");
let styleM = null; try { styleM = await server.ssrLoadModule("/src/avatar/art2/style.ts"); } catch { /* optional */ }

const base = JSON.parse(JSON.stringify(model.DEFAULT_APPEARANCE));
const outfit = [{ id: "uniformshort", main: "#444a64", trim: "#444a64", accent: "#444a64" }, { id: "cargo", main: "#424149", trim: "#424149", accent: "#424149" }, { id: "combat", main: "#1c1d21", trim: "#1c1d21" }, { id: "belt", main: "#2a2a2e", trim: "#2a2a2e" }];
const proc = { ...base, skin: { ...base.skin, hex: "#fadac8", freckles: 1 }, hair: { style: "layeredlongwisp", color: "#ed9ea3", length: 100 }, face: { ...base.face, eyeColor: "#65735d", eyeShape: "almond", jaw: "heart", glasses: "rect", glassesColor: "#1e1317" }, outfit };
const spriteA = { ...proc, sprite: "medic" };

const spriteSvg = idx.avatarSvg(spriteA, { name: "", rank: "EMS" });
const POSE = (process.argv.join(" ").match(/--pose (\S+)/) || [])[1] || "stand";
const procSvg = idx.avatarSvg(proc, { pose: POSE });
const g = geomM.geo(proc, "#fadac8", POSE);
const HK = styleM?.STYLE?.headScale ?? 1.14;
const hy = (y) => g.y.chin - (g.y.chin - y) * HK; // head layers are scaled about the chin
const eyeY = hy(g.top + g.Hh * (styleM?.STYLE?.face?.eyeLine ?? 0.58));
const PROC_LM = { crown: [g.cx, hy(g.top)], eyeL: [g.cx - 24 * HK, eyeY], eyeR: [g.cx + 24 * HK, eyeY], chin: [g.cx, g.y.chin], shL: [g.cx - g.sh, g.y.shoulder], shR: [g.cx + g.sh, g.y.shoulder], waistL: [g.cx - g.tw(g.y.waist), g.y.waist], waistR: [g.cx + g.tw(g.y.waist), g.y.waist], crotch: [g.cx, g.y.crotch] };
// align: chin and crotch
const s = (SPRITE_LM.crotch[1] - SPRITE_LM.chin[1]) / (PROC_LM.crotch[1] - PROC_LM.chin[1]);
const tx = SPRITE_LM.chin[0] - PROC_LM.chin[0] * s, ty = SPRITE_LM.chin[1] - PROC_LM.chin[1] * s;
const map = ([x, y]) => [x * s + tx, y * s + ty];
await server.close();

const browser = await chromium.launch(process.env.PROXIMATE_CHROMIUM ? { executablePath: process.env.PROXIMATE_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: W, height: H } });
async function rasterize(svg, transform) {
  const url = "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
  return Buffer.from(await page.evaluate(async ({ url, W, H, transform }) => {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
    if (transform) { x.setTransform(transform[0], 0, 0, transform[0], transform[1], transform[2]); x.drawImage(img, 0, 0, img.naturalWidth || 600, img.naturalHeight || 1100); }
    else x.drawImage(img, 0, 0, W, H);
    return Array.from(x.getImageData(0, 0, W, H).data);
  }, { url, W, H, transform }));
}
const A = await rasterize(spriteSvg, null);
const B = await rasterize(procSvg, [s, tx, ty]);
await browser.close();

// ---- metrics ----
const lab = (r, g2, b) => { const f = (c) => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; }; const R = f(r), G = f(g2), B2 = f(b); let X = (R * 0.4124 + G * 0.3576 + B2 * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B2 * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B2 * 0.9505) / 1.08883; const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116); X = t(X); Y = t(Y); Z = t(Z); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
let inter = 0, uni = 0, dE = 0, nE = 0; const gA = new Float32Array(W * H), gB = new Float32Array(W * H);
for (let i = 0; i < W * H; i++) {
  const a = A[i * 4 + 3] > 127, b = B[i * 4 + 3] > 127; if (a && b) inter++; if (a || b) uni++;
  gA[i] = a ? 0.299 * A[i * 4] + 0.587 * A[i * 4 + 1] + 0.114 * A[i * 4 + 2] : 255;
  gB[i] = b ? 0.299 * B[i * 4] + 0.587 * B[i * 4 + 1] + 0.114 * B[i * 4 + 2] : 255;
  if (a && b) { const p = lab(A[i * 4], A[i * 4 + 1], A[i * 4 + 2]), q = lab(B[i * 4], B[i * 4 + 1], B[i * 4 + 2]); dE += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); nE++; }
}
let ssim = 0, nw = 0; const C1 = 6.5, C2 = 58.5;
for (let y = 0; y + 8 <= H; y += 8) for (let x = 0; x + 8 <= W; x += 8) {
  let ma = 0, mb = 0; for (let j = 0; j < 8; j++) for (let k = 0; k < 8; k++) { ma += gA[(y + j) * W + x + k]; mb += gB[(y + j) * W + x + k]; } ma /= 64; mb /= 64;
  let va = 0, vb = 0, cv = 0; for (let j = 0; j < 8; j++) for (let k = 0; k < 8; k++) { const da = gA[(y + j) * W + x + k] - ma, db = gB[(y + j) * W + x + k] - mb; va += da * da; vb += db * db; cv += da * db; } va /= 63; vb /= 63; cv /= 63;
  ssim += ((2 * ma * mb + C1) * (2 * cv + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); nw++;
}
const lm = {}; let lmSum = 0;
for (const k of Object.keys(SPRITE_LM)) { const p = map(PROC_LM[k]); const e = Math.hypot(p[0] - SPRITE_LM[k][0], p[1] - SPRITE_LM[k][1]); lm[k] = Math.round(e * 10) / 10; if (k !== "chin" && k !== "crotch") lmSum += e; }
const sharedFull = shared(A, B, W, H), sharedHead = shared(A, B, W, H, [100, 0, 400, 330]);
const metrics = { shared: { full: sharedFull, head: sharedHead }, label, silhouetteIoU: +(inter / uni).toFixed(4), landmarkErrorPx: lm, meanLandmarkErrorPx: +(lmSum / 7).toFixed(1), meanDeltaE: +(dE / Math.max(1, nE)).toFixed(2), ssim: +(ssim / nw).toFixed(4), alignScale: +s.toFixed(4) };

// ---- images ----
const bg = Buffer.alloc(W * H * 4); for (let i = 0; i < W * H; i++) { bg[i * 4] = bg[i * 4 + 1] = bg[i * 4 + 2] = 236; bg[i * 4 + 3] = 255; }
const over = (src) => { const o = Buffer.from(bg); for (let i = 0; i < W * H; i++) { const al = src[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) o[i * 4 + c] = Math.round(src[i * 4 + c] * al + o[i * 4 + c] * (1 - al)); } return o; };
const oA = over(A), oB = over(B);
const mix = Buffer.alloc(W * H * 4), diff = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H * 4; i++) { mix[i] = (oA[i] + oB[i]) >> 1; diff[i] = (i % 4 === 3) ? 255 : Math.min(255, Math.abs(oA[i] - oB[i]) * 2); }
// landmark dots on the overlay: sprite red, procedural blue
const dot = (buf, [x, y], rgb) => { for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) { const X = Math.round(x) + k, Y = Math.round(y) + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = (Y * W + X) * 4; buf[i] = rgb[0]; buf[i + 1] = rgb[1]; buf[i + 2] = rgb[2]; } };
for (const k of Object.keys(SPRITE_LM)) { dot(mix, SPRITE_LM[k], [220, 30, 30]); dot(mix, map(PROC_LM[k]), [30, 80, 220]); }
const raw = (b) => sharp(b, { raw: { width: W, height: H, channels: 4 } }).png();
await raw(oA).toFile(path.join(outDir, `${label}-sprite.png`));
await raw(oB).toFile(path.join(outDir, `${label}-procedural.png`));
await raw(mix).toFile(path.join(outDir, `${label}-overlay.png`));
await raw(diff).toFile(path.join(outDir, `${label}-diff.png`));
await sharp({ create: { width: W * 2, height: H, channels: 4, background: "#ececec" } }).composite([{ input: await raw(oA).toBuffer(), left: 0, top: 0 }, { input: await raw(oB).toBuffer(), left: W, top: 0 }]).png().toFile(path.join(outDir, `${label}-side.png`));
fs.writeFileSync(path.join(outDir, `${label}-metrics.json`), JSON.stringify(metrics, null, 2));
console.log(JSON.stringify(metrics, null, 2));
