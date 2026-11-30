// Engine vs sprite vs classic (art2), same appearance (the medic look), aligned by chin and crotch landmarks.
//   node tools/avatar/compareEngine.mjs [outDir] [--label X]
// Writes side-by-side (sprite | engine | classic), overlay and diff PNGs, and metrics for the full figure and the head.
import { openHarness } from "./harness.mjs";
import { metrics } from "./metrics.mjs";
import sharp from "sharp"; import fs from "node:fs"; import path from "node:path";
const outDir = path.resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "tools/avatar/compare-out");
const label = (process.argv.join(" ").match(/--label (\S+)/) || [])[1] || "engine";
const W = 479, H = 1024;
const SPRITE_LM = { chin: [205, 265], crotch: [235, 760], eyeL: [182, 186], eyeR: [250, 183], crown: [250, 28] };
const look = { hair: { style: "layeredlongwisp", color: "#ed9ea3", length: 100 }, skin: { hex: "#fadac8", freckles: 1 }, face: { eyeColor: "#65735d", eyeShape: "almond", jaw: "heart", glasses: "rect", glassesColor: "#1e1317" }, outfit: [{ id: "uniformshort", main: "#444a64", trim: "#444a64" }, { id: "cargo", main: "#424149" }, { id: "combat", main: "#1c1d21" }, { id: "belt", main: "#2a2a2e" }] };
const { page, errors, close } = await openHarness();
const r = await page.evaluate(async ({ look, W, H, SPRITE_LM }) => {
  const D = window.DEFAULT_APPEARANCE; const a = { ...D, ...look, body: { ...D.body }, face: { ...D.face, ...look.face }, skin: { ...D.skin, ...look.skin } };
  const eng = window.engineRender(a, {}); const spriteSvg = window.svgRender({ ...a, sprite: "medic" }, { rank: "EMS", name: "" }); const classicSvg = window.svgRender(a, {});
  const load = async (src) => { const im = new Image(); im.src = src; await im.decode(); return im; };
  const draw = (im, t) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); if (t) { x.setTransform(t[0], 0, 0, t[0], t[1], t[2]); x.drawImage(im, 0, 0, 600, 1100); } else x.drawImage(im, 0, 0, W, H); return Array.from(x.getImageData(0, 0, W, H).data); };
  const L = eng.landmarks; const s = (SPRITE_LM.crotch[1] - SPRITE_LM.chin[1]) / (L.crotch[1] - L.chin[1]); const tx = SPRITE_LM.chin[0] - L.chin[0] * s, ty = SPRITE_LM.chin[1] - L.chin[1] * s;
  const sp = draw(await load("data:image/svg+xml;charset=utf-8," + encodeURIComponent(spriteSvg)));
  const en = draw(await load(eng.url), [s, tx, ty]);
  const map = (p) => [p[0] * s + tx, p[1] * s + ty];
  const lmErr = Object.fromEntries(["eyeL", "eyeR", "crown"].map((k) => [k, Math.round(Math.hypot(map(L[k])[0] - SPRITE_LM[k][0], map(L[k])[1] - SPRITE_LM[k][1]))]));
  return { sp, en, lmErr, ms: eng.ms, classic: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(classicSvg), engUrl: eng.url };
}, { look, W, H, SPRITE_LM });
const A = Uint8Array.from(r.sp), B = Uint8Array.from(r.en);
const full = metrics(A, B, W, H), headBox = metrics(A, B, W, H, [100, 0, 400, 330]);
const out = { label, full, head: headBox, landmarkErrorPx: r.lmErr, renderMs: +r.ms.toFixed(1), consoleErrors: errors.length };
const bg = (src) => { const o = Buffer.alloc(W * H * 4); for (let i = 0; i < W * H; i++) { const al = src[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) o[i * 4 + c] = Math.round(src[i * 4 + c] * al + 236 * (1 - al)); o[i * 4 + 3] = 255; } return o; };
const oA = bg(A), oB = bg(B); const mix = Buffer.alloc(W * H * 4), diff = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H * 4; i++) { mix[i] = (oA[i] + oB[i]) >> 1; diff[i] = i % 4 === 3 ? 255 : Math.min(255, Math.abs(oA[i] - oB[i]) * 2); }
const raw = (b) => sharp(b, { raw: { width: W, height: H, channels: 4 } }).png();
const classicPng = await sharp(Buffer.from(decodeURIComponent(r.classic.split(",")[1]))).resize(W, H, { fit: "contain", background: "#ececec" }).png().toBuffer();
await sharp({ create: { width: W * 3, height: H, channels: 4, background: "#ececec" } }).composite([{ input: await raw(oA).toBuffer(), left: 0, top: 0 }, { input: await raw(oB).toBuffer(), left: W, top: 0 }, { input: classicPng, left: W * 2, top: 0 }]).png().toFile(path.join(outDir, `${label}-side.png`));
await raw(mix).toFile(path.join(outDir, `${label}-overlay.png`)); await raw(diff).toFile(path.join(outDir, `${label}-diff.png`));
fs.writeFileSync(path.join(outDir, `${label}-metrics.json`), JSON.stringify(out, null, 2)); console.log(JSON.stringify(out));
await close();
