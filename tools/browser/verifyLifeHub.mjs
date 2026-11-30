// tools/browser/verifyLifeHub.mjs — drives the Zero-To-Hero open week (LifeHub) and the avatar maker in a
// real browser: character creation, activities, travel, the EMS job board, a worked shift, a call shift on
// the job's own unit, heading out afterwards, and missing a shift.
// Usage: npm run dev -- --port 5174, then node tools/browser/verifyLifeHub.mjs [screenshotDir]
import { launch, setState, getState, toTitleScreen } from "./driver.mjs";

const APP_URL = process.env.PROXIMATE_URL || "http://localhost:5174";
const out = process.argv[2] || new URL("./screenshots", import.meta.url).pathname;
const { browser, page, consoleErrors } = await launch();
await page.setViewportSize({ width: 1280, height: 900 });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };
const btn = (name) => page.getByRole("button", { name: new RegExp(name) }).first();
const newLife = (o = {}) => ({ day: 1, hour: 6.5, location: "home", satiety: 70, mood: 60, rentDueDay: 7, rentLate: 0,
  jobs: ["patrol"], worked: {}, missesThisWeek: {}, shiftsMissed: 0, career: {}, storyPending: null, log: [], ...o });

await page.goto(APP_URL);
await page.evaluate(() => localStorage.clear());
await page.reload();
await toTitleScreen(page);

// Character creation: the avatar maker renders a live doll and edits it.
await setState(page, { learningMode: "zth", phase: "campaignCustomize", playerGender: "Female" });
await page.getByText("Off-duty clothes").waitFor();
ok(await page.locator('[aria-label="Your character"] svg').count() === 1, "avatar maker draws the character");
await page.getByLabel("Hair colour").selectOption("red");
let st = await getState(page);
ok(st.avatar?.hair?.color === "red", "changing hair colour updates the saved avatar");
await page.screenshot({ path: `${out}/avatar-maker.png`, fullPage: true });
await btn("Confirm").click();
st = await getState(page);
ok(st.phase === "campaignWelcome" && st.avatar, "confirm keeps the avatar and moves on");

// The week.
await setState(page, { gmode: "career", level: "layperson", money: 250, fatigue: 10, fitness: 10, knowledge: 14,
  confidence: 10, reputation: 0, life: newLife(), phase: "life" });
await page.getByText("Apartment").first().waitFor();
ok(await page.getByText("06:30").isVisible(), "hub shows the clock");
ok(await page.locator('img[alt="You"]').count() === 1, "hub shows the player's avatar");

await btn("Cook and eat").click();
st = await getState(page);
ok(st.life.hour === 7.5 && st.money === 244, `cooking: 1 h, -$6 (${st.life.hour}, $${st.money})`);

await btn("Check the EMS job board").click();
await page.getByRole("heading", { name: "EMS job board" }).waitFor();
ok(await page.getByText("Needs EMT certification").first().isVisible(), "job board shows certification requirements");
await page.screenshot({ path: `${out}/life-jobboard.png`, fullPage: true });
await page.getByRole("button", { name: "Apply" }).first().click();
st = await getState(page);
ok(st.life.jobs.includes("cprAide"), "applied: hired as a CPR instructor aide");
await btn("Close").click();

// PATROL shift at the station runs Chapter 1's arrival prompt.
await btn("Go out").click();
await btn("PATROL Station").click();
await page.screenshot({ path: `${out}/life-station.png` });
await btn("Start your PATROL volunteer shift").click();
await page.waitForTimeout(300);
st = await getState(page);
ok(st.phase === "campaignArrivalPrompt" && st.lifeJob === "patrol", `PATROL shift opens the arrival prompt (phase ${st.phase})`);

// A worked shift: CPR aide on Tuesday evening.
await setState(page, { phase: "life", lifeJob: null, lifeShiftReady: 0, life: newLife({ day: 2, hour: 17.5, location: "gym", jobs: ["patrol", "cprAide"] }) });
await btn("Start your CPR instructor aide shift").click();
st = await getState(page);
ok(st.life.hour === 21 && st.money === 244 + 48, `CPR aide shift: 3 h, +$48 (${st.life.hour}, $${st.money})`);

// A call shift: IFT EMT runs real calls on a BLS ambulance.
await setState(page, { level: "emt", life: newLife({ day: 2, hour: 7.5, location: "crosswind", jobs: ["patrol", "ift"] }) });
await btn("Start your IFT EMT shift").click();
await page.waitForTimeout(300);
st = await getState(page);
ok(st.phase === "station" && st.career?.queue?.length === 2 && st.myVeh?.kind === "ambBLS", `IFT shift: 2 calls on a BLS ambulance (${st.phase}, ${st.myVeh?.kind})`);
ok(st.lifeUnitSaved && st.lifeJob === "ift", "PATROL unit saved for after the shift");

// Head out after the calls: wage paid, unit restored, back in the week at 18:00.
const money = st.money;
await setState(page, { phase: "shiftSummary", career: { ...st.career, idx: 2, results: [{ scen: st.career.queue[0], correct: true }] } });
await btn("Head out").click();
await page.waitForTimeout(300);
st = await getState(page);
ok(st.phase === "life" && st.life.hour === 18 && st.money === money + 190 && st.myVeh?.kind !== "ambBLS",
  `after the IFT shift: 18:00, +$190, own unit back (${st.life.hour}, +$${st.money - money}, ${st.myVeh?.kind})`);

// Missing a shift.
await setState(page, { phase: "life", life: newLife({ hour: 8 }) });
for (let i = 0; i < 3; i++) await btn("Wait 1 h").click();
st = await getState(page);
ok(st.life.shiftsMissed === 1 && st.reputation < 0, `waiting through the shift counts as missed (rep ${st.reputation})`);
ok(await page.getByText("You missed your PATROL volunteer shift").first().isVisible(), "missed shift pops up as a notice");

console.log(`\n${pass} passed, ${fail} failed; console errors: ${consoleErrors.length}`);
consoleErrors.slice(0, 3).forEach((e) => console.log("  " + e.slice(0, 240)));
await browser.close();
process.exit(fail || consoleErrors.length ? 1 : 0);
