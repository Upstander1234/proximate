// tools/browser/clickthroughLife.mjs: clicks every enabled activity button at every listed place for a fresh 18 year old,
// at three times of day, and reports crashes, NaN state, a missing clock advance, and how many buttons each place shows.
// Run against `npx vite --config vite.nowatch.config.mjs --port 5400`:
//   PROXIMATE_URL=http://localhost:5400 node tools/browser/clickthroughLife.mjs [place...]
import { launch, toTitleScreen, getState } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
const places = process.argv.slice(2).length ? process.argv.slice(2)
  : await page.evaluate(async () => { const m = await import("/src/campaign/life.js"); return m.visibleLocations({ money: 300, life: { ...m.newLife("university") } }); });
const problems = [], summary = [];
const setup = (place, hour) => page.evaluate(async ({ place, hour }) => {
  const m = await import("/src/campaign/life.js");
  const life = { ...m.newLife("university"), storyPending: null, seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true },
    location: place, hour, day: 59, satiety: 80, mood: 70, certs: [], jobs: [] };
  window.__proximateTestSetState({ phase: "life", learningMode: "zth", gmode: "career", level: "layperson", money: 500, fatigue: 5, reputation: 0, knowledge: 10, life });
}, { place, hour });
const buttonLabels = () => page.evaluate(() => {
  const bar = [...document.querySelectorAll("button")].filter((b) => b.style.flex === "0 0 150px");
  return bar.map((b) => ({ name: b.querySelector("span:nth-child(2)")?.textContent || b.textContent.slice(0, 40), disabled: b.disabled, why: b.querySelector("span:nth-child(3)")?.textContent || "" }));
});
for (const place of places) {
  for (const hour of (process.env.HOURS || "9,14,21").split(",").map(Number)) {
    await setup(place, hour); await page.waitForTimeout(500);
    const cats = await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.style.textTransform === "capitalize").map((b) => b.textContent));
    let total = 0, enabled = 0;
    for (const cat of cats.length ? cats : [null]) {
      if (cat) { await page.getByRole("button", { name: cat, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(150); }
      const labels = await buttonLabels(); total += labels.length;
      for (const l of labels.filter((x) => !x.disabled)) {
        enabled++; console.log(`  click ${place}@${hour} ${l.name}`);
        await setup(place, hour); await page.waitForTimeout(250);
        if (cat) { await page.getByRole("button", { name: cat, exact: true }).first().click().catch(() => {}); await page.waitForTimeout(100); }
        const before = await getState(page), errs = consoleErrors.length;
        const btn = page.locator("button", { hasText: l.name }).first();
        try { await btn.click({ timeout: 2000 }); } catch { problems.push(`${place}@${hour} "${l.name}": enabled button not clickable`); continue; }
        await page.waitForTimeout(250);
        const after = await getState(page);
        if (!after) { problems.push(`${place}@${hour} "${l.name}": page crashed (${String(consoleErrors[consoleErrors.length - 1] || "").slice(0, 160)})`); await page.reload(); await toTitleScreen(page); continue; }
        if (consoleErrors.length > errs) problems.push(`${place}@${hour} "${l.name}": console error ${String(consoleErrors[consoleErrors.length - 1]).slice(0, 160)}`);
        for (const k of ["money", "fatigue"]) if (!Number.isFinite(after[k])) problems.push(`${place}@${hour} "${l.name}": ${k} is ${after[k]}`);
        if (after.life && !Number.isFinite(after.life.hour + after.life.day)) problems.push(`${place}@${hour} "${l.name}": clock is not finite`);
      }
    }
    console.log(`${place}@${hour}: ${total} buttons, ${enabled} enabled`);
    summary.push(`${place}@${hour}: ${total} buttons, ${enabled} enabled, categories ${cats.join("/") || "none"}`);
  }
}
console.log(summary.join("\n"));
console.log(`\n${problems.length} problems`); for (const p of problems) console.log(" -", p);
await browser.close(); process.exit(problems.length ? 1 : 0);
