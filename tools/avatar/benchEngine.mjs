// Engine benchmark: cold first render, warm renders, build vs GPU split, PNG encode, and the test matrix image.
//   node tools/avatar/benchEngine.mjs
import { openHarness } from "./harness.mjs";
import fs from "node:fs";
const { page, errors, close } = await openHarness();
await page.addScriptTag({ type: "module", content: `import * as E from '/src/avatar/engine/index.ts'; window.E = E; window.Eready = true;` });
await page.waitForFunction(() => window.Eready);
const res = await page.evaluate(() => {
  const D = window.DEFAULT_APPEARANCE; const E = window.E;
  const skins = ["#fadac8", "#e8b896", "#c68a62", "#8d5a3f", "#5a3a2a"], hairs = ["#ed9ea3", "#2b2320", "#e8c46a", "#6a3a2a", "#3a2a4a", "#b8b8c0"];
  const styles = ["layeredlongwisp", "short", "bob", "ponytail", "bun", "twintails", "braid", "pixie", "hime", "curlybob"];
  const outfits = [[{ id: "uniformshort", main: "#444a64" }, { id: "cargo", main: "#424149" }, { id: "combat", main: "#1c1d21" }, { id: "belt", main: "#2a2a2e" }], [{ id: "polo", main: "#b03030", trim: "#ffffff" }, { id: "chinos", main: "#8a7d5c" }, { id: "sneakers2", main: "#e8e8e8" }], [{ id: "scrubs", main: "#2f5f7a" }, { id: "sneakers2", main: "#ffffff" }], [{ id: "tee", main: "#5b7fc0" }, { id: "jeansskinny", main: "#34435e" }, { id: "bomber", main: "#3a4a3a" }, { id: "highsneakers", main: "#d0d0d0" }], [{ id: "shirt", main: "#f2f2f0", trim: "#1f2a44" }, { id: "pleatedskirt", main: "#3a3f6a" }, { id: "pumps", main: "#2a1f26" }]];
  const bases = ["standard", "masculine_lean", "masculine", "masculine_broad"]; const eyes = ["round", "almond", "sharp", "doe", "sleepy"]; const ex = ["neutral", "happy", "sad", "surprised", "tired"];
  const looks = []; for (let i = 0; i < 20; i++) { const base = bases[i % 4]; looks.push({ ...D, body: { ...D.body, base, height: i % 5, build: (i * 3) % 6, hips: (i * 2) % 5, bust: base === "standard" ? i % 5 : 0, shoulders: i % 3 }, skin: { ...D.skin, hex: skins[i % 5], freckles: i % 4 === 0 ? 1 : 0 }, hair: { style: styles[i % styles.length], color: hairs[i % 6], length: 20 + ((i * 37) % 80) }, face: { ...D.face, eyeShape: eyes[i % 5], eyeColor: ["#3a6fb0", "#4a3020", "#2a8a5a", "#65735d", "#7a4aa0"][i % 5], jaw: ["oval", "round", "heart", "square", "long"][i % 5], glasses: i % 6 === 0 ? "round" : i % 7 === 0 ? "rect" : "none" }, outfit: outfits[i % 5], expression: ex[i % 5] }); }
  const t0 = performance.now(); const first = E.renderCharacter(looks[0]); const cold = performance.now() - t0; const enc0 = performance.now(); first.dataUrl(); const enc = performance.now() - enc0;
  const warm = [], builds = [], gpus = []; const urls = [];
  for (const l of looks) { const t = performance.now(); const r = E.renderCharacter(l, { expression: l.expression }); warm.push(performance.now() - t); builds.push(E.timing.build); gpus.push(E.timing.gpu); urls.push(r.dataUrl()); }
  const small = []; for (const l of looks.slice(0, 5)) { const t = performance.now(); E.renderCharacter(l, { width: 240 }); small.push(performance.now() - t); }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  return { cold, pngEncode: enc, warmMedian: med(warm), warmMax: Math.max(...warm), buildMedian: med(builds), gpuMedian: med(gpus), small240Median: med(small), parts: E.timing.parts, urls };
});
const { urls, ...stats } = res; for (const k of Object.keys(stats)) stats[k] = +(+stats[k]).toFixed(1);
console.log(JSON.stringify(stats), "errors", errors.length, errors.slice(0, 2));
fs.writeFileSync("tools/avatar/compare-out/bench.json", JSON.stringify(stats, null, 2));
await page.setContent(`<body style="margin:0;background:#e6e6e6;display:grid;grid-template-columns:repeat(10,160px)">${urls.map((u) => `<img src="${u}" style="width:160px">`).join("")}</body>`);
await page.setViewportSize({ width: 1600, height: 600 }); await page.waitForTimeout(400);
await page.screenshot({ path: "tools/avatar/compare-out/matrix.png", fullPage: true }); await close();
