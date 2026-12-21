// tools/browser/verifyCareerSetupWizard.mjs — F4's own still-open item:
// "Career mode's own setup wizard (as opposed to Sandbox's)" had never
// been real-click-tested by any prior breadth pass. This walks the Career Mode setup chain for real
// (an older Master of Your Scope save): gmodePick -> Career -> level -> scope -> protocols -> ready -> station — watching for
// undefined/NaN/[object Object] render text and console errors at every
// step, plus a final sanity check that the resulting station state is
// coherent (level/department/vehicle/mode/scope all actually set).
//
// Run: node tools/browser/verifyCareerSetupWizard.mjs   (needs `npm run dev`)

import { launch, clickText, waitForPhase, getState, toTitleScreen } from "./driver.mjs";

const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5173";

async function main() {
  const { browser, page, consoleErrors } = await launch({ headless: true });
  try {
    await runChecks(page, consoleErrors);
  } finally {
    await browser.close();
  }
}

async function checkBody(page, findings, label) {
  const bodyText = await page.locator("body").innerText();
  if (/undefined|NaN|\[object Object\]/.test(bodyText)) {
    findings.push(`${label}: suspicious render text found`);
  }
}

async function runChecks(page, consoleErrors) {
  await page.goto(BASE_URL);
  await page.evaluate(() => {
    try { localStorage.clear(); } catch {}
  });

  const findings = [];

  await page.reload();
  await page.waitForTimeout(500);
  await toTitleScreen(page);
  await clickText(page, "Go on shift");
  await waitForPhase(page, "disclaimer", 5000);
  await clickText(page, "I understand");
  await waitForPhase(page, "saves", 5000);
  await clickText(page, "New save");
  await waitForPhase(page, "disclaimer", 5000);
  await clickText(page, "I understand");
  await waitForPhase(page, "namesave", 5000);
  await page.fill('input[placeholder="First"]', "Career");
  await page.fill('input[placeholder="Last"]', "Setup");
  await clickText(page, "Start");
  await waitForPhase(page, "loading", 5000).catch(() => {});
  await waitForPhase(page, "gmodePick", 5000);
  await checkBody(page, findings, "gmodePick");

  // Master of Your Scope was removed 2026-12-01; its manual setup wizard still runs for saves that picked it, so
  // the test starts from such a save (learningMode "mos") instead of clicking the removed card.
  await page.evaluate(() => window.__proximateTestSetState((s) => ({ ...s, learningMode: "mos" })));
  await clickText(page, "Career Mode");
  await waitForPhase(page, "level", 5000);
  await checkBody(page, findings, "level");

  // Level pick now applies defaultManualSetup(level) (department, vehicle, crew, mode) and jumps straight to
  // scope; the department/vehicle/partners/mode screens are no longer on this path (they were stale in this
  // script before the mode removal too: the level click already went to "scope" at git HEAD).
  await clickText(page, "Paramedic");
  await waitForPhase(page, "scope", 5000);
  await checkBody(page, findings, "scope");
  const scopeState = await getState(page);
  if (!scopeState.level) findings.push("scope: g.level never got set by the level-pick click");

  // Scope screen's Continue button (its descriptive text also contains other words, so scope to <button>).
  await page.locator("button", { hasText: "Continue" }).first().click();
  await waitForPhase(page, "protocols", 5000);
  await checkBody(page, findings, "protocols");

  await page.locator("button", { hasText: "Continue" }).first().click();
  await waitForPhase(page, "ready", 5000);
  await checkBody(page, findings, "ready");

  await clickText(page, "Begin");
  await waitForPhase(page, "station", 5000);
  await checkBody(page, findings, "station");

  const finalState = await getState(page);
  if (!finalState.level || !finalState.department || !finalState.myVeh || !finalState.mode || !finalState.scopeLocked) {
    findings.push(`station: setup wizard finished with incomplete state: level=${finalState.level}, department=${finalState.department}, myVeh=${!!finalState.myVeh}, mode=${finalState.mode}, scopeLocked=${finalState.scopeLocked}`);
  } else {
    console.log(`PASS: reached station with level=${finalState.level}, department=${finalState.department}, vehicle=${finalState.myVeh?.name}, mode=${finalState.mode}, scopeLocked=${finalState.scopeLocked}`);
  }

  // Both are the same already-documented, expected "no real network/GPU in
  // this environment" F0 noise — LocalLLMProvider (WebGPU) and
  // WasmLLMProvider (its fallback) both log a classified failure on
  // purpose; neither is a regression this script introduced.
  const realErrors = consoleErrors.filter(e =>
    !e.includes("LocalLLMProvider: model load failed") &&
    !e.includes("WasmLLMProvider: model load failed") &&
    !e.includes("net::ERR_CONNECTION_RESET"));
  if (realErrors.length) findings.push(`console errors — ${realErrors.join(" | ")}`);

  console.log("\n--- RESULTS ---");
  if (findings.length) {
    console.log(`${findings.length} FINDING(S):`);
    findings.forEach(f => console.log(" - " + f));
    process.exitCode = 1;
  } else {
    console.log("Full Career Mode setup wizard (Master of Your Scope path) completed clean, zero console errors.");
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exitCode = 1;
});
