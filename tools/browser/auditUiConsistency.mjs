// tools/browser/auditUiConsistency.mjs — walks the home page, Education Mode
// tabs and the simulator's main screens headlessly, screenshots each, and
// records computed fonts / corner radii / font sizes for every visible element.
// Prints, per screen, any value outside the shared scale (fonts: IBM Plex
// Sans/Mono; radii: 0, 2, 4, 6, 8, 50%/circle).
// Usage: npm run dev -- --port 5174, then node tools/browser/auditUiConsistency.mjs

import { launch, clickText, setState, getState, toTitleScreen, waitForPhase } from "./driver.mjs";
import { mkdirSync, writeFileSync } from "fs";

const APP_URL = (process.env.PROXIMATE_URL || "http://localhost:5174") + "?2d";
const OUT = new URL("./screenshots/consistency", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const report = {};

async function audit(page, name) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  report[name] = await page.evaluate(() => {
    const okRadius = new Set(["0px", "2px", "4px", "6px", "8px"]);
    const fonts = {}, radii = {}, sizes = {}, offenders = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const label = (el.tagName + " " + (el.textContent || "").trim().slice(0, 30)).replace(/\s+/g, " ");
      if (hasText) {
        const fam = cs.fontFamily.split(",")[0].replace(/["']/g, "").trim();
        fonts[fam] = (fonts[fam] || 0) + 1;
        sizes[cs.fontSize] = (sizes[cs.fontSize] || 0) + 1;
        if (!/IBM Plex/.test(fam)) offenders.push(`font ${fam}: ${label}`);
      }
      const rad = cs.borderTopLeftRadius;
      if (rad !== "0px") {
        radii[rad] = (radii[rad] || 0) + 1;
        const circle = rad.endsWith("%") || parseFloat(rad) >= Math.min(r.width, r.height) / 2 - 1;
        if (!okRadius.has(rad) && !circle) offenders.push(`radius ${rad}: ${label}`);
      }
    }
    return { fonts, radii, sizes, offenders: [...new Set(offenders)].slice(0, 40) };
  });
}

async function main() {
  const { browser, page, consoleErrors } = await launch();
  await page.setViewportSize({ width: 1280, height: 900 });
  try {
    await page.goto(APP_URL, { waitUntil: "load" });
    await audit(page, "01-home");

    // Education Mode: every tab in the tab bar.
    await clickText(page, "Open the question bank");
    await page.waitForTimeout(1200);
    await audit(page, "02-edu-default");
    const tabs = await page.$$eval("nav button, [role=tab]", (bs) => bs.map((b) => b.textContent.trim()).filter(Boolean));
    for (const [i, t] of tabs.entries()) {
      try { await page.getByRole("button", { name: t, exact: true }).first().click({ timeout: 2000 }); await audit(page, `03-edu-tab-${i}-${t.replace(/\W+/g, "_").slice(0, 24)}`); } catch { /* tab not clickable */ }
    }

    // Simulator.
    await page.goto(APP_URL, { waitUntil: "load" });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "load" });
    await page.getByRole("button", { name: "Run a call", exact: true }).click();
    await page.waitForTimeout(400);
    await audit(page, "10-sim-credits");
    await clickText(page, "Continue");
    await page.waitForTimeout(300);
    await audit(page, "11-sim-boot");
    await clickText(page, "CONTINUE WITHOUT AI");
    await page.waitForTimeout(300);
    await audit(page, "12-sim-title");
    await clickText(page, "Go on shift", { timeout: 5000 });
    await page.waitForTimeout(300); await audit(page, "13-sim-disclaimer");
    await clickText(page, "I understand", { timeout: 3000 });
    await page.waitForTimeout(300); await audit(page, "14-sim-saves");
    await clickText(page, "New save", { timeout: 3000 });
    await clickText(page, "I understand", { timeout: 3000 });
    await clickText(page, "Start", { timeout: 3000 });
    await page.waitForTimeout(1700);
    await audit(page, "15-sim-gmode");
    await clickText(page, "Medical Education Mode", { timeout: 3000 });
    await waitForPhase(page, "level"); await audit(page, "16-sim-level");
    await clickText(page, "Paramedic"); await waitForPhase(page, "scope"); await audit(page, "17-sim-scope");
    await clickText(page, "Continue"); await waitForPhase(page, "protocols"); await audit(page, "18-sim-protocols");
    await clickText(page, "Continue"); await waitForPhase(page, "ready"); await audit(page, "19-sim-ready");
    await clickText(page, "▲ Begin"); await waitForPhase(page, "station"); await audit(page, "20-sim-station");
    await clickText(page, "▲ Get the call"); await waitForPhase(page, "cat"); await audit(page, "21-sim-scenario-picker");
    const select = page.locator("select").filter({ has: page.locator('option[value="abdPain"]') }).first();
    await select.selectOption("abdPain");
    await select.locator("xpath=..").locator("button", { hasText: "Go" }).click();
    await waitForPhase(page, "kit"); await audit(page, "22-sim-kit");
    await clickText(page, "Bring the stretcher", { timeout: 5000 });
    await clickText(page, "Roll", { timeout: 5000 });
    await waitForPhase(page, "response"); await audit(page, "23-sim-response");
    const st = await getState(page);
    await setState(page, { phase: "scene", onSceneAt: st.t, speed: 0 });
    await audit(page, "24-sim-scene");
    for (const tab of ["assess", "airway", "meds", "monitor", "procs"]) {
      await setState(page, { tab });
      await audit(page, `25-sim-scene-${tab}`);
    }
    try { await page.locator("button[title*=Settings], button:has-text('⚙')").first().click({ timeout: 2000 }); await audit(page, "26-sim-settings"); } catch { /* no gear */ }
  } catch (e) {
    console.log("STOPPED:", e.message.split("\n")[0]);
  }
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
  for (const [name, r] of Object.entries(report)) {
    console.log(`\n== ${name}  fonts=${JSON.stringify(r.fonts)}  radii=${JSON.stringify(r.radii)}`);
    r.offenders.slice(0, 12).forEach((o) => console.log("   " + o));
  }
  console.log(`\nconsole errors: ${consoleErrors.length}`);
  consoleErrors.slice(0, 5).forEach((e) => console.log("  " + e.slice(0, 200)));
  await browser.close();
}
main();
