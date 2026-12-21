// Click-through of the life sim: every location's hub screen (its painting, any scene patch and the player sprite over it),
// at morning and at night, for an art review. Screenshots only; reports places whose painting failed to load.
// Run: PROXIMATE_URL=http://localhost:5199 node tools/browser/tourLife.mjs [place...]
import fs from "fs";
import { launch, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173", OUT = process.env.OUT || "tools/browser/tmp/life";
fs.mkdirSync(OUT, { recursive: true });
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
const places = process.argv.slice(2).length ? process.argv.slice(2)
  : await page.evaluate(async () => Object.keys((await import("/src/campaign/life.js")).LOCATIONS));
let bad = 0;
for (const place of places) for (const hour of [9, 21]) {
  await page.evaluate(() => window.__proximateTestSetState({ phase: "title" })); await page.waitForTimeout(250);
  await page.evaluate(async ({ place, hour }) => {
    const m = await import("/src/campaign/life.js");
    const seen = { arrival: true, opening: true, diner_collapse: true };
    const life = { ...m.newLife("university"), storyPending: null, seen, flags: { openingDone: true }, location: place, hour, day: 3 };
    window.__proximateTestSetState({ phase: "life", money: 200, life });
  }, { place, hour });
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => {
    const urls = [...document.querySelectorAll("*")].map((e) => getComputedStyle(e).backgroundImage).filter((b) => b.includes("backgrounds/life/"));
    return { bg: urls[0]?.match(/life\/([^")]+)/)?.[1] ?? null, story: !!document.querySelector("img[src^='/assets/characters/']") };
  });
  if (!info.bg) bad++;
  console.log(`${info.bg ? "bg  " : "NOBG"} ${place}@${hour} ${info.bg ?? ""}${info.story ? " (story scene open)" : ""}`);
  await page.screenshot({ path: `${OUT}/${place}_${hour}.png` });
}
console.log(`console errors: ${consoleErrors.length}`, consoleErrors.slice(0, 3));
await browser.close(); process.exit(0);
