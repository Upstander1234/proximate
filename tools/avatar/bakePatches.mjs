// Bakes the hand-drawn corrections (src/campaign/scenePatches.js) into the scene paintings themselves, so every screen
// that shows a painting shows it corrected. Until 2026-12-01 the patches were an SVG overlay drawn only by the life
// hub, so the campaign's own scenes (BACKGROUNDS.patrolStation) still showed the garbled roster and bin labels.
//   node tools/avatar/bakePatches.mjs
// Source: tools/avatar/scenes/raw/<file> (the unpatched painting, kept so a patch can be redrawn); output:
// public/assets/backgrounds/life/<file>. Rendered in Chromium, the same engine and font fallback the game uses.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { SCENE_PATCHES } from "../../src/campaign/scenePatches.js";

const FILES = { station: "patrol_station.jpg", ems4: "ems_station.jpg", coffee: "coffee.jpg", library: "library.jpg" };   // scene id (LifeHub location) -> painting file
const RAW = "tools/avatar/scenes/raw", OUT = "public/assets/backgrounds/life";
const browser = await chromium.launch({ executablePath: process.env.PROXIMATE_CHROMIUM || undefined });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
for (const [id, file] of Object.entries(FILES)) {
  const raw = path.join(RAW, file);
  if (!fs.existsSync(raw)) throw new Error(`missing unpatched source ${raw}`);
  const data = `data:image/jpeg;base64,${fs.readFileSync(raw).toString("base64")}`;
  await page.setContent(`<body style="margin:0"><div style="position:relative;width:1920px;height:1080px">
    <img src="${data}" style="position:absolute;inset:0;width:1920px;height:1080px">
    <svg viewBox="0 0 1920 1080" width="1920" height="1080" style="position:absolute;inset:0">${SCENE_PATCHES[id]()}</svg></div></body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 92, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
  console.log(`baked ${id} -> ${path.join(OUT, file)}`);
}
await browser.close();
