// tools/browser/verifyAnkiExport.mjs — clicks both Anki export buttons on the
// Progress tab (with seeded guest progress) and saves the .apkg files.
// Usage: npm run dev -- --port 5174, then node tools/browser/verifyAnkiExport.mjs <outDir>
import { launch, clickText } from "./driver.mjs";
const APP_URL = process.env.PROXIMATE_URL || "http://localhost:5174";
const out = process.argv[2] || ".";
const DAY = 86400000;
const { browser, page, consoleErrors } = await launch();
await page.goto(APP_URL);
await clickText(page, "Open the question bank");
await page.waitForTimeout(1500);
// Seed three studied cards for the guest: a review card, a learning card, a lapsed relearning card.
await page.evaluate((DAY) => {
  const gid = Object.values(localStorage).find((v) => /^guest-/.test(v));
  const key = "nremt_progress_" + gid;
  const now = Date.now();
  const card = (o) => ({ phase: "new", step: 0, priorInterval: 0, easeFactor: 2.5, interval: 0, due: 0, repetition: 0, lapses: 0, leech: false, seen: 0, correct: 0, wrong: 0, answered: 0, answeredCorrect: 0, ...o });
  localStorage.setItem(key, JSON.stringify({
    "emr-airway-001": card({ phase: "review", interval: 12, easeFactor: 2.65, due: now + 5 * DAY, seen: 4, answered: 4, answeredCorrect: 4, repetition: 4 }),
    "emr-airway-002": card({ phase: "new", step: 1, interval: 1, due: now + DAY, seen: 1, answered: 1 }),
    "emr-airway-003": card({ phase: "relearning", priorInterval: 20, easeFactor: 2.3, interval: 10 / 1440, due: now + 600000, seen: 6, lapses: 1, answered: 6 }),
  }));
  window.__seedKey = key;
}, DAY);
console.log("progress key:", await page.evaluate(() => window.__seedKey));
await page.reload();
await clickText(page, "Open the question bank");
await page.waitForTimeout(1500);
await page.getByRole("button", { name: "Progress", exact: true }).click();
await page.getByText("Export to Anki").waitFor({ timeout: 15000 });
for (const label of ["Download all questions", "Download with my progress"]) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.getByRole("button", { name: label }).click()]);
  const path = `${out}/${dl.suggestedFilename()}`;
  await dl.saveAs(path);
  console.log("saved", path);
}
await page.screenshot({ path: `${out}/progress-tab.png`, fullPage: true });
console.log("console errors:", consoleErrors.length, consoleErrors.slice(0, 3));
await browser.close();
