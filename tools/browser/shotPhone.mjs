// Opens the Life hub phone and each app screen, saving screenshots to tools/browser/tmp/phone/.
import fs from "fs";
import { launch, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5421", OUT = "tools/browser/tmp/phone";
fs.mkdirSync(OUT, { recursive: true });
const { browser, page } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 720 });
await page.goto(URL); await page.evaluate(() => { localStorage.clear(); localStorage.setItem("proximate.localAiEnabled", "0"); }); await page.reload(); await page.waitForTimeout(800);
await toTitleScreen(page);
await page.evaluate(async () => {
  const m = await import("/src/campaign/life.js");
  const life = { ...m.newLife("university"), storyPending: null, seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true }, location: "home", hour: 12, day: 70 };
  window.__proximateTestSetState({ phase: "life", money: 400, life });
});
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/hub.png` });
await page.locator("button", { hasText: "Phone" }).first().click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/home.png` });
for (const name of ["Messages", "App Store", "Settings", "Phone"]) {
  await page.getByRole("button", { name, exact: true }).first().click({ timeout: 1500 }).catch((e) => console.log(name, String(e.message).split("\n")[0]));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${name.replace(/\W+/g, "_")}.png` });
  await page.getByRole("button", { name: "Home", exact: true }).first().click({ timeout: 800 }).catch(() => {});
}
await browser.close();
