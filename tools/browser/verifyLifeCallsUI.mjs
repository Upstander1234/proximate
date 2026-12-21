// tools/browser/verifyLifeCallsUI.mjs: a paged shift's call pops up from the open week, runs the real call loop,
// and a locked place is not on the town list. Dev hooks needed: run against `npx vite --config vite.nowatch.config.mjs`.
// PROXIMATE_URL=http://localhost:5199 PROXIMATE_CHROMIUM=... node tools/browser/verifyLifeCallsUI.mjs
import { launch, toTitleScreen, getState, setState, clickText } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173";
let failed = 0;
const ok = (c, m) => { console.log(c ? "PASS:" : "FAIL:", m); if (!c) failed++; };
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);

// A university-path player holding the 911 EMT job, standing at EMS 4 at 07:00 on a shift day (JOBS.ems911: days 2 and 6).
const setup = (extra = {}) => page.evaluate(async (extra) => {
  const m = await import("/src/campaign/life.js");
  const base = m.newLife("university");
  const life = { ...base, storyPending: null, seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true },
    jobs: ["ems911"], location: "ems4", hour: 7, day: 3, certs: ["firstaid", "emr", "emt"], ...extra };
  window.__proximateTestSetState({ phase: "life", learningMode: "zth", gmode: "career", level: "emt", money: 300, reputation: 20, knowledge: 30, life });
}, extra);

await setup(); await page.waitForTimeout(1200);
ok(await page.getByText("Start your", { exact: false }).first().isVisible().catch(() => false), "start-shift button shows at the workplace");
await clickText(page, "Start your");
await page.waitForTimeout(500);
ok(await page.getByText("On shift:", { exact: false }).first().isVisible().catch(() => false), "hub shows the on-shift panel (no travel button)");
ok(!(await page.getByText("Go out").first().isVisible().catch(() => false)), "travel is hidden while on shift");
await clickText(page, "Wait for a call"); await page.waitForTimeout(500);
ok(await page.getByText("DISPATCH").first().isVisible().catch(() => false), "a call pops up at its page time");
let st = await getState(page);
ok(st.phase === "life" && !!st.life.pendingCall, "the pending call is in the life state, phase still life");
console.log("pending:", JSON.stringify(st.life.pendingCall));
await clickText(page, "Respond"); await page.waitForTimeout(1500);
st = await getState(page);
if (!st) { console.log("state null; errors:", consoleErrors.slice(0, 4)); console.log((await page.evaluate(() => document.body.innerText)).slice(0, 400)); }
ok(st && st.phase === "kit" && st.lifeCallActive === 1, "Respond enters the real call loop (phase kit)");
ok(st.career?.queue?.length === 1 && st.lifeJob === "ems911", "the call is the paged scenario, shift job kept");
ok(!Object.keys(st.life.worked || {}).includes("undefined"), "no bogus worked entry");

// Return path: finish the call by landing on the shift summary with a recorded result, then "Back to your day".
const before = await getState(page);
const t0 = before.life.day * 24 + before.life.hour;
await setState(page, { phase: "shiftSummary", career: { queue: [before.scen], idx: 1, results: [{ title: "t", correct: true, died: false, secs: 1800, pay: 0 }] } });
await page.waitForTimeout(800);
await clickText(page, "Back to your day"); await page.waitForTimeout(1000);
st = await getState(page);
ok(st.phase === "life" && !st.life.pendingCall && !st.lifeCallActive, "after the call the player is back in the week with no pending call");
ok(st.life.day * 24 + st.life.hour > t0 + 0.49, "the week clock advanced by the call (30 min plus turnover)");
ok(st.life.onShift && st.life.onShift.pages.filter((p) => p.done).length === 1, "the call is recorded on the shift");
ok(st.lifeUnitSaved == null && st.lifeJob == null, "the saved unit and job are restored and cleared");

// Bystander path: the diner collapse is the day 1 evening event; use a pendingCall directly.
await setup({ jobs: [], location: "home", pendingCall: { scen: "fbao", source: "bystander", t: 3 * 24 + 7, loc: "home" } });
await page.waitForTimeout(1200);
ok(await page.getByText("EMERGENCY").first().isVisible().catch(() => false), "a bystander emergency pops up");
ok(await page.getByText("Let someone else handle it").first().isVisible().catch(() => false), "a bystander call can be declined");
await clickText(page, "Respond"); await page.waitForTimeout(1500);
st = await getState(page);
ok(st.phase === "kit" && st.lifeJob === "bystander" && st.department === "Off duty", "bystander call runs off duty on foot");
ok(st.myVeh?.kind === "none", "no vehicle on a bystander call");

// Locked place: a workforce player never sees the lecture halls on the town list.
await page.evaluate(async () => {
  const m = await import("/src/campaign/life.js");
  window.__proximateTestSetState({ phase: "life", life: { ...m.newLife("workforce"), storyPending: null, seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true }, location: "home", hour: 9, day: 3 } });
});
await page.waitForTimeout(1000);
await clickText(page, "Go out"); await page.waitForTimeout(500);
ok(!(await page.getByText("Lecture", { exact: false }).first().isVisible().catch(() => false)), "workforce player: lecture halls are not on the map list");
ok(consoleErrors.filter((e) => !/favicon|WebGPU|webllm/i.test(e)).length === 0, `no console errors (${consoleErrors.length})`);
if (consoleErrors.length) console.log("console errors:", consoleErrors.slice(0, 3).map((e) => String(e).slice(0, 300)));
console.log(`${failed} failed`);
await browser.close(); process.exit(failed ? 1 : 0);
