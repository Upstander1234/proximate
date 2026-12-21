// tools/browser/verifyDifficultyPick.mjs: the opening-week start asks for a difficulty once, applies it, and the lock holds.
// PROXIMATE_URL=http://localhost:5311 node tools/browser/verifyDifficultyPick.mjs   (fresh server; --nowatch serves stale modules)
import { launch, toTitleScreen, getState, setState, clickText } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173";
let failed = 0;
const ok = (c, m) => { console.log(c ? "PASS:" : "FAIL:", m); if (!c) failed++; };
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
await page.evaluate(async () => {
  const m = await import("/src/campaign/life.js");
  window.__proximateTestSetState({ phase: "lifeDifficulty", learningMode: "zth", gmode: "career", level: "emt", money: 300, life: m.newLife("university") });
});
await page.waitForTimeout(800);
ok(await page.getByText("Choose Difficulty").first().isVisible().catch(() => false), "the difficulty screen shows before the first day");
ok(!(await getState(page)).life.difficulty, "nothing is chosen until the player picks");
await clickText(page, "Hard");
await page.waitForTimeout(600);
const st = await getState(page);
ok(st.phase === "life", "picking continues into the open week");
ok(st.life.difficulty?.id === "hard" && st.life.difficulty.picked === true, "the pick is stored on the life");
const again = await page.evaluate(async () => {
  const d = await import("/src/campaign/content/difficulty.js");
  const g = window.__proximateTestGetState();
  const later = { ...g, life: { ...g.life, day: g.life.day + 1 } };
  return d.setDifficulty(later, "easy").life.difficulty.id;
});
ok(again === "hard", "a later attempt cannot change it");
ok(consoleErrors.length === 0, `no console errors (${consoleErrors.length})`);
console.log(failed + " failed");
await browser.close();
process.exit(failed ? 1 : 0);
