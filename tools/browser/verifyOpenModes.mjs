// The tester password gate and the Master of Your Scope mode were removed on 2026-12-01. Real clicks from an empty
// browser (no unlock flag in localStorage):
//   1. the main menu's Story Mode button and the mode picker carry no lock and no "TESTERS ONLY" tag;
//   2. Career Mode starts Zero-To-Hero directly (no learning-mode picker, no password);
//   3. Co-op opens its setup directly;
//   4. Story Mode's New Story starts directly (the disclaimer, not a password screen);
//   5. "Master of Your Scope" is offered nowhere on these screens.
// Run: PROXIMATE_URL=http://localhost:5173 node tools/browser/verifyOpenModes.mjs
import { launch, clickText, waitForPhase, getState, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173";
let fails = 0; const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) fails++; };
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
const body = () => page.locator("body").innerText();
const fresh = async () => {
  await page.goto(URL); await page.evaluate(() => { try { localStorage.clear(); } catch {} }); await page.reload(); await page.waitForTimeout(600);
  await toTitleScreen(page);
};
const toModePicker = async () => {
  await fresh();
  await clickText(page, "Go on shift"); await waitForPhase(page, "disclaimer");
  await clickText(page, "I understand"); await waitForPhase(page, "saves");
  await clickText(page, "New save"); await waitForPhase(page, "disclaimer");
  await clickText(page, "I understand"); await waitForPhase(page, "namesave");
  await page.fill('input[placeholder="First"]', "Open"); await page.fill('input[placeholder="Last"]', "Modes");
  await clickText(page, "Start"); await waitForPhase(page, "gmodePick", 8000);
};

await fresh();
let t = await body();
ok(/Story Mode/.test(t) && !/🔒/.test(t), "main menu: Story Mode has no lock");

await toModePicker();
t = await body();
ok(!/TESTERS ONLY|🔒/.test(t), "mode picker: no lock or TESTERS ONLY tag");
ok(!/Master of Your Scope/.test(t), "mode picker: no Master of Your Scope");
await clickText(page, "Career Mode"); await page.waitForTimeout(800);
let g = await getState(page);
ok(g.phase === "lifePathPick" && g.learningMode === "zth" && g.gmode === "career", `Career starts Zero-To-Hero directly (phase ${g.phase}, learningMode ${g.learningMode})`);
ok(!/Master of Your Scope|password/i.test(await body()), "no learning-mode picker or password screen on the way");

await toModePicker();
await clickText(page, "Co-op"); await page.waitForTimeout(600);
ok((await getState(page)).phase === "coopSetup", "Co-op opens its setup directly");

await fresh();
await clickText(page, "Story Mode"); await waitForPhase(page, "storyTitle");
await clickText(page, "New Story"); await page.waitForTimeout(800);
g = await getState(page);
ok(g.phase === "disclaimer" && g.learningMode === "zth", `Story Mode's New Story starts directly (phase ${g.phase})`);

ok(consoleErrors.filter((e) => !/WebGPU|compatible GPU|LocalLLM/.test(e)).length === 0, `no console errors (${consoleErrors.slice(0, 2).join(" | ")})`);
await browser.close();
console.log(fails ? `${fails} failed` : "all passed"); process.exit(fails ? 1 : 0);
