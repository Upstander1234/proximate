// tools/browser/verifyLifePaths.mjs — the Zero-To-Hero life-path choice (university / community college /
// working) and what each one does to the open week: start job, classes, tuition, job clashes.
// Usage: npm run dev -- --port 5174, then node tools/browser/verifyLifePaths.mjs [screenshotDir]
import { launch, setState, getState, toTitleScreen } from "./driver.mjs";

const APP_URL = process.env.PROXIMATE_URL || "http://localhost:5174";
const out = process.argv[2] || new URL("./screenshots", import.meta.url).pathname;
const { browser, page, consoleErrors } = await launch();
await page.setViewportSize({ width: 1280, height: 900 });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };
const btn = (name) => page.getByRole("button", { name: new RegExp(name) }).first();
const clearStoryScenes = async () => {
  await page.waitForTimeout(300);
  for (let i = 0; i < 20; i++) {
    const next = page.getByRole("button", { name: /^(Next|Continue)/ });
    const choice = page.locator('div[style*="z-index: 40"] button');
    if (await next.count()) await next.first().click();
    else if (await choice.count()) await choice.first().click();
    else break;
    await page.waitForTimeout(300);
  }
};

await page.goto(APP_URL);
await page.evaluate(() => localStorage.clear());
await page.reload();
await toTitleScreen(page);

// Picking Zero-To-Hero leads to the path choice first.
await setState(page, { phase: "learningMode" });
await page.getByText("Zero-To-Hero").first().click();
await page.getByText("AFTER HIGH SCHOOL").waitFor();
await page.screenshot({ path: `${out}/life-paths.png`, fullPage: true });
ok(await btn("Go to Northwood University").isVisible() && await btn("Go to community college").isVisible() && await btn("Skip college").isVisible(),
  "path screen offers university, community college and working");

// University keeps the campus prologue.
await btn("Go to Northwood University").click();
let st = await getState(page);
ok(st.lifePath === "university" && st.phase === "campaignCustomize", "university continues into the campus prologue");

// Community college: character creation, then straight into the week.
await setState(page, { phase: "lifePathPick" });
await btn("Go to community college").click();
st = await getState(page);
ok(st.lifePath === "community" && st.phase === "campaignCustomize" && st.myVeh?.kind === "volunteer", "community college goes to character creation, volunteer unit");
await setState(page, { playerGender: "Male", phase: "campaignStatsReveal" });
await btn("Continue").click();
await page.waitForTimeout(300);
await clearStoryScenes();
st = await getState(page);
ok(st.phase === "life" && st.life.path === "community" && st.life.jobs.length === 0 && st.money >= 300,
  `community college starts in the week without a job and with $${st.money}`);
await btn("Week").click();
await clearStoryScenes();
ok(await page.getByText("Next class: Tuesday at 18:00").isVisible(), "week panel shows the next evening class");
await btn("Week").click();

// Evening class on Tuesday.
await setState(page, { life: { ...st.life, day: 2, hour: 17.25, location: "college" } });
await clearStoryScenes();
await page.evaluate(() => window.__proximateTestSetState((s) => ({ ...s, life: { ...s.life, day: 2, hour: 17.25, location: "college" } })));
await btn("Go to evening classes").click();
await clearStoryScenes();
st = await getState(page);
ok(st.life.hour === 21 && st.life.school.attended === 1, `attended class until 21:00 (${st.life.hour})`);
await page.screenshot({ path: `${out}/life-class.png` });

// Job board: the Tue/Thu CPR aide job clashes with evening classes.
await setState(page, { knowledge: 14, life: { ...st.life, hour: 10, location: "home", certs: ["firstaid"] } });
await clearStoryScenes();
await page.evaluate(() => window.__proximateTestSetState((s) => ({ ...s, life: { ...s.life, hour: 10, location: "home" } })));
await btn("Check the EMS job board").click();
await clearStoryScenes();
ok(await page.getByText("Clashes with your evening classes").isVisible(), "CPR aide job clashes with evening classes");
ok(await page.getByText("Only for university students").isVisible(), "PATROL is shown as university-only");

// Working: no classes, no tuition, no starting job.
await setState(page, { phase: "lifePathPick" });
await btn("Skip college").click();
await setState(page, { phase: "campaignStatsReveal", money: 0, life: null });
await btn("Continue").click();
await page.waitForTimeout(300);
await clearStoryScenes();
st = await getState(page);
ok(st.life.path === "workforce" && st.life.jobs.length === 0 && !st.life.school && st.money === 500, "working: no job yet, no classes, $500 savings");
await btn("Week").click();
await clearStoryScenes();
ok(await page.getByText("No shifts scheduled. Check the job board.").isVisible(), "week panel points a new worker to the job board");

console.log(`\n${pass} passed, ${fail} failed; console errors: ${consoleErrors.length}`);
consoleErrors.slice(0, 3).forEach((e) => console.log("  " + e.slice(0, 240)));
await browser.close();
process.exit(fail || consoleErrors.length ? 1 : 0);
