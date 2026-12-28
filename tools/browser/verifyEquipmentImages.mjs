// tools/browser/verifyEquipmentImages.mjs: opens each procedure minigame in a
// real browser and checks its equipment photo actually loaded (naturalWidth > 0)
// and that no console errors fired. Saves a screenshot of each.
//
// Run: node tools/browser/verifyEquipmentImages.mjs   (needs `npm run dev -- --port 5174`)
import { launch, clickText, waitForPhase } from "./driver.mjs";
const BASE_URL = (process.env.PROXIMATE_URL || "http://localhost:5174") + "?2d";
const SCEN = { phase: "scene", gmode: "sandbox", scen: "chest", level: "paramedic", t: 5, onSceneAt: 0, tab: "procedures" };
const CASES = [
  ["iv", "ivcath", { action: { id: "iv", region: "armR", cost: 15, gerund: "Starting an IV" }, kind: "iv", site: "armR", attempts: 0 }],
  ["ett", "laryngoscope", { action: { id: "ett", region: "head", cost: 30, gerund: "Intubating" }, kind: "ett" }],
  ["laryngoscopy", "laryngoscope", { action: { id: "laryngoscopy", region: "head", cost: 20, gerund: "Laryngoscopy" }, kind: "laryngoscopy" }],
  ["auscultate", "stethoscope", { action: { id: "lungs", region: "torso", cost: 25, gerund: "Listening" }, kind: "auscultate", mode: "lungs", site: "torso" }],
  ["bvm", "bvm", { action: { id: "bvm", region: "head", cost: 20, gerund: "Bagging" }, kind: "bvm", site: "head" }],
  ["bp", "bpcuff", { action: { id: "manualBP", region: "armR", cost: 30, gerund: "Taking BP" }, kind: "bp", site: "armR" }],
  ["gluc", "glucometer", { action: { id: "gluc", region: "armR", cost: 20, gerund: "Glucose" }, kind: "gluc", site: "armR" }],
  ["pulseox", "oximeter", { action: { id: "pulseox", region: "armR", cost: 20, gerund: "Pulse ox" }, kind: "device", site: "armR", deviceId: "pulseox", deviceName: "Pulse oximeter" }],
  ["pads", "aed", { action: { id: "pads", region: "torso", cost: 20, gerund: "Pads" }, kind: "device", site: "torso", deviceId: "pads", deviceName: "Defibrillator pads" }],
];

async function freshCharacter(page) {
  await page.goto(BASE_URL);
  await clickText(page, "Run a call");
  await clickText(page, "Continue");
  await clickText(page, "Continue without AI");
  await clickText(page, "Go on shift"); await waitForPhase(page, "disclaimer", 5000);
  await clickText(page, "I understand"); await waitForPhase(page, "saves", 5000);
  await clickText(page, "New save"); await waitForPhase(page, "disclaimer", 5000);
  await clickText(page, "I understand"); await waitForPhase(page, "namesave", 5000);
  await page.fill('input[placeholder="First"]', "Equip"); await page.fill('input[placeholder="Last"]', "Images");
  await clickText(page, "Start");
  await waitForPhase(page, "loading", 5000).catch(() => {});
  await waitForPhase(page, "gmodePick", 5000);
}

const { browser, page, consoleErrors } = await launch({ headless: true });
await page.goto(BASE_URL);
await page.evaluate(() => { try { localStorage.clear(); } catch {} });
await freshCharacter(page);
let fails = 0;
for (const [label, key, mg] of CASES) {
  await page.evaluate(([s, m]) => window.__proximateTestSetState({ ...s, accessMinigame: m }), [SCEN, mg]);
  await page.waitForTimeout(600);
  const r = await page.evaluate((k) => {
    const imgs = [...document.querySelectorAll("img")].filter(i => i.src.includes(`/minigames/${k}.`));
    return { found: imgs.length, loaded: imgs.some(i => i.complete && i.naturalWidth > 0) };
  }, key);
  await page.screenshot({ path: `tools/browser/screenshots/equip-${label}.png` });
  const ok = r.found > 0 && r.loaded;
  if (!ok) fails++;
  console.log(`${ok ? "PASS" : "FAIL"}: ${label.padEnd(13)} shows ${key}.webp  (found ${r.found}, loaded ${r.loaded})`);
}
if (consoleErrors.length) { console.error("Console errors:", consoleErrors.slice(0, 5)); fails++; }
await browser.close();
console.log(fails ? `\n${fails} FAILED` : "\nALL CHECKS PASSED, zero console errors");
process.exit(fails ? 1 : 0);
