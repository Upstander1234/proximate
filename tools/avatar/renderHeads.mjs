// Head close-ups from the engine at 3x, next to the sprite head.  node tools/avatar/renderHeads.mjs [out.png]
import { openHarness } from "./harness.mjs";
const out = process.argv[2] || "tools/avatar/compare-out/heads.png";
const { page, errors, close } = await openHarness();
const looks = JSON.parse(process.env.LOOKS || "null") || [
  { hair: { style: "layeredlongwisp", color: "#ed9ea3", length: 100 }, skin: { hex: "#fadac8", freckles: 1 }, face: { eyeColor: "#65735d", eyeShape: "almond", jaw: "heart", glasses: "rect", glassesColor: "#1e1317" }, outfit: [{ id: "uniformshort", main: "#444a64" }] },
  { hair: { style: "ponytail", color: "#e8c46a", length: 80 }, skin: { hex: "#f3c9a8" }, face: { eyeColor: "#3a6fb0", eyeShape: "round" }, expression: "happy", outfit: [{ id: "scrubs", main: "#2f5f7a" }] },
  { body: { base: "masculine" }, hair: { style: "short", color: "#2b2320", length: 10 }, skin: { hex: "#8d5a3f" }, face: { eyeColor: "#4a3020" }, outfit: [{ id: "polo", main: "#b03030", trim: "#ffffff" }] },
];
const res = await page.evaluate((looks) => looks.map((l) => { const D = window.DEFAULT_APPEARANCE; const a = { ...D, ...l, body: { ...D.body, ...(l.body || {}) }, face: { ...D.face, ...(l.face || {}) }, skin: { ...D.skin, ...(l.skin || {}) } }; return window.engineRender(a, { width: 1200, expression: l.expression }); }), looks);
const fs = await import("node:fs"); const spr = "data:image/jpeg;base64," + fs.readFileSync("src/assets/avatar-src/medic.jpg").toString("base64");
await page.setContent(`<body style="margin:0;background:#e6e6e6;display:flex;gap:4px">
<div style="width:340px;height:440px;overflow:hidden;position:relative"><img src="${spr}" style="position:absolute;width:${479 * 1.55}px;left:${-110 * 1.55}px;top:${-10 * 1.55}px"></div>
${res.map((r) => `<div style="width:340px;height:440px;overflow:hidden;position:relative"><img src="${r.url}" style="position:absolute;width:1200px;left:-430px;top:-30px"></div>`).join("")}</body>`);
await page.waitForTimeout(400); await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1372, height: 440 } });
console.log("errors", errors.length, errors.slice(0, 2)); await close();
