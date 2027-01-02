// tools/browser/verifyIvAngleTouchControls.mjs — real-pointer verification
// that the IV mini-game's insertion angle can be adjusted with a drag, not
// only the keyboard. The rebuilt IV access mini-game uses a pointer-drag
// needle hub (AccessMinigame.jsx's HubHandle, role="slider", aria-label
// "Needle hub"); dragging the hub around the site sets the angle through the
// same pointer events a touch screen sends. This script reaches the insert
// phase through the real current IV flow, then drags the hub to change the
// angle and checks the real bounds (0 to 60 degrees) and aria-valuenow.
//
// Run: node tools/browser/verifyIvAngleTouchControls.mjs   (needs `npm run dev`)

import { launch, clickText, setState, waitForPhase, toTitleScreen } from "./driver.mjs";

const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5174";

async function freshCharacter(page) {
  await page.goto(BASE_URL);
  await toTitleScreen(page);
  await clickText(page, "Go on shift");
  await waitForPhase(page, "disclaimer", 5000);
  await clickText(page, "I understand");
  await waitForPhase(page, "saves", 5000);
  await clickText(page, "New save");
  await waitForPhase(page, "disclaimer", 5000);
  await clickText(page, "I understand");
  await waitForPhase(page, "namesave", 5000);
  await page.fill('input[placeholder="First"]', "Angle");
  await page.fill('input[placeholder="Last"]', "Tap");
  await clickText(page, "Start");
  await waitForPhase(page, "loading", 5000).catch(() => {});
  await waitForPhase(page, "gmodePick", 5000);
}

const ivSvg = 'svg[viewBox="0 0 360 760"]';

async function svgPoint(page, x, y) {
  return page.evaluate(({ selector, x, y }) => {
    const svg = document.querySelector(selector);
    if (!svg) throw new Error("IV limb SVG not found");
    const p = svg.createSVGPoint(); p.x = x; p.y = y;
    const s = p.matrixTransform(svg.getScreenCTM()); return { x: s.x, y: s.y };
  }, { selector: ivSvg, x, y });
}

async function dragFromTo(page, source, to) {
  const b = await source.boundingBox();
  if (!b) throw new Error("IV tool not visible");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();
}

async function reachInsert(page) {
  await setState(page, {
    phase: "scene", gmode: "sandbox", scen: "chest", level: "paramedic",
    t: 5, onSceneAt: 0, tab: "procedures",
    accessMinigame: { action: { id: "iv", region: "armR", cost: 15, gerund: "Starting an IV" }, kind: "iv", site: "armR", attempts: 0 },
  });
  await page.waitForTimeout(300);
  await page.locator('[aria-label="Choose forearm (cephalic)"]').click();
  await page.waitForTimeout(100);
  const site = await svgPoint(page, 180, 405);
  const band = page.getByRole("button", { name: /BAND/ }).first();
  await dragFromTo(page, band, await svgPoint(page, 180, 500));
  const bandFrom = await svgPoint(page, 180, 500), bandTo = await svgPoint(page, 180, 250);
  await page.mouse.move(bandFrom.x, bandFrom.y); await page.mouse.down();
  await page.mouse.move(bandTo.x, bandTo.y, { steps: 14 }); await page.mouse.up();
  const pad = await page.getByRole("button", { name: /PAD/ }).first().boundingBox();
  if (!pad) throw new Error("PAD tool not visible");
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await page.mouse.down();
  await page.mouse.move(site.x, site.y, { steps: 16 });
  for (let i = 0; i < 16; i++) {
    await page.mouse.move(site.x + (i % 2 ? 6 : -6), site.y + (i % 2 ? 5 : -5), { steps: 4 });
    await page.mouse.move(site.x, site.y, { steps: 4 });
  }
  await page.mouse.up();
  await dragFromTo(page, page.getByRole("button", { name: "Drag 20 gauge catheter" }), site);
  await page.waitForTimeout(150);
}

function hub(page) { return page.locator('[role="slider"][aria-label="Needle hub"]').first(); }

async function angleNow(page) {
  const h = hub(page);
  await h.waitFor({ timeout: 5000 });
  const v = await h.getAttribute("aria-valuenow");
  if (v == null) throw new Error("Needle hub has no aria-valuenow");
  return Number(v);
}

async function dragHubToSvg(page, x, y) {
  const h = hub(page);
  const b = await h.boundingBox();
  if (!b) throw new Error("Needle hub not visible");
  const to = await svgPoint(page, x, y);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(100);
}

async function main() {
  const { browser, page, consoleErrors } = await launch({ headless: true });
  await page.goto(BASE_URL);
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await freshCharacter(page);
  await reachInsert(page);

  const initial = await angleNow(page);
  if (initial !== 20) throw new Error(`Expected the IV mini-game's default insertion angle to be 20°, got ${initial}°`);
  console.log(`PASS: insert step opens at the expected default angle (${initial}°)`);

  // Drag the hub right and slightly below the site: dx=60, dy=10 units gives
  // atan2(60, 10) = 80.5°, clamped by angleFromHub to the real 60° ceiling.
  await dragHubToSvg(page, 240, 415);
  const ceiled = await angleNow(page);
  if (ceiled !== 60) throw new Error(`Expected the pointer drag to clamp the angle at 60°, got ${ceiled}°`);
  console.log("PASS: pointer drag clamps the angle at the real ceiling (60°)");

  // Drag the hub straight below the site: dx=0, dy=50 units gives 0°.
  await dragHubToSvg(page, 180, 455);
  const floored = await angleNow(page);
  if (floored !== 0) throw new Error(`Expected the pointer drag to clamp the angle at 0°, got ${floored}°`);
  console.log("PASS: pointer drag clamps the angle at the real floor (0°)");

  // Drag the hub to dx=35, dy=50 units below the site: atan2(35, 50) = 35°.
  await dragHubToSvg(page, 215, 455);
  const settled = await angleNow(page);
  if (settled !== 35) throw new Error(`Expected the pointer drag to set the angle to 35°, got ${settled}°`);
  console.log("PASS: dragging the needle hub sets the angle to 35° with pointer events only");

  if (consoleErrors.length) {
    console.error("Console errors:", consoleErrors);
    process.exitCode = 1;
  } else {
    console.log("\nALL CHECKS PASSED, zero console errors");
  }
  await browser.close();
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exitCode = 1;
});
