// Quick look: render the engine for a few appearances into one PNG.  node tools/avatar/renderEngine.mjs [out.png]
import { openHarness } from "./harness.mjs";
import fs from "node:fs";
const out = process.argv[2] || "tools/avatar/compare-out/engine.png";
const { page, errors, close } = await openHarness();
const looks = [
  { hair: { style: "layeredlongwisp", color: "#ed9ea3", length: 100 }, skin: { hex: "#fadac8", freckles: 1 }, face: { eyeColor: "#65735d", eyeShape: "almond", jaw: "heart", glasses: "rect", glassesColor: "#1e1317" }, outfit: [{ id: "uniformshort", main: "#444a64" }, { id: "cargo", main: "#424149" }, { id: "combat", main: "#1c1d21" }, { id: "belt", main: "#2a2a2e" }] },
  { body: { base: "masculine", height: 3, build: 3, shoulders: 2 }, hair: { style: "short", color: "#2b2320", length: 10 }, skin: { hex: "#8d5a3f" }, face: { eyeColor: "#4a3020" }, outfit: [{ id: "polo", main: "#b03030", trim: "#ffffff" }, { id: "chinos", main: "#8a7d5c" }, { id: "sneakers2", main: "#e8e8e8" }] },
  { hair: { style: "ponytail", color: "#e8c46a", length: 80 }, skin: { hex: "#f3c9a8" }, face: { eyeColor: "#3a6fb0", eyeShape: "round" }, outfit: [{ id: "scrubs", main: "#2f5f7a" }, { id: "sneakers2", main: "#ffffff" }] },
  { body: { bust: 1, hips: 3 }, hair: { style: "bob", color: "#3a2a4a", length: 40 }, skin: { hex: "#c68a62" }, face: { eyeColor: "#2a8a5a", jaw: "round" }, outfit: [{ id: "tee", main: "#5b7fc0" }, { id: "jeansskinny", main: "#34435e" }, { id: "sneakers2", main: "#e8e8e8" }, { id: "bomber", main: "#3a4a3a" }] },
];
const urls = await page.evaluate((looks) => looks.map((l) => { const a = { ...window.DEFAULT_APPEARANCE, ...l, body: { ...window.DEFAULT_APPEARANCE.body, ...(l.body || {}) }, face: { ...window.DEFAULT_APPEARANCE.face, ...(l.face || {}) }, skin: { ...window.DEFAULT_APPEARANCE.skin, ...(l.skin || {}) } }; return window.engineRender(a, {}); }), looks);
console.log("ms:", urls.map((u) => u.ms.toFixed(0)).join(", "), "errors:", errors.length, errors.slice(0, 3));
await page.setContent(`<body style="margin:0;background:#e6e6e6;display:flex">${urls.map((u) => `<img src="${u.url}" style="width:300px;height:550px">`).join("")}</body>`);
await page.waitForTimeout(300); await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1200, height: 560 } });
fs.writeFileSync(out.replace(".png", ".json"), JSON.stringify(urls.map((u) => ({ ms: u.ms, landmarks: u.landmarks })), null, 1));
await close(); console.log(out);
