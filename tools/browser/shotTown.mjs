// Opens the Go out town map and saves tools/browser/tmp/town.png.
import fs from "fs";
import { launch, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5421", OUT = "tools/browser/tmp/phone";
fs.mkdirSync(OUT, { recursive: true });
const { browser, page } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 720 });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto(URL); await page.evaluate(() => { localStorage.clear(); localStorage.setItem("proximate.localAiEnabled", "0"); }); await page.reload(); await page.waitForTimeout(800);
await toTitleScreen(page);
await page.evaluate(async () => {
  const m = await import("/src/campaign/life.js");
  const life = { ...m.newLife("university"), storyPending: null, seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true }, location: "home", hour: 12, day: 70 };
  window.__proximateTestSetState({ phase: "life", money: 400, life });
});
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/hub.png` });
await page.locator("button", { hasText: "Go out" }).first().click();
await page.waitForTimeout(600);
const box = await page.evaluate(() => { const el = document.querySelector('svg [role="button"][aria-label^="Corner Diner"]'); if (!el) return null; const r = el.querySelector('circle:not([fill="none"])').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
console.log("pinbox", JSON.stringify(box));
if (box) { await page.mouse.move(box.x - 3, box.y - 3); await page.mouse.move(box.x, box.y, { steps: 5 }); console.log("top", await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + " " + (e.getAttribute("aria-label") || e.parentElement?.getAttribute("aria-label") || "") : null; }, [box.x, box.y])); }
await page.waitForTimeout(300);
console.log("route paths", await page.evaluate(() => document.querySelectorAll("svg path[stroke=\"#f5a623\"], svg g[pointer-events=none] path").length), await page.evaluate(() => document.body.innerText.includes("Fatigue") || document.body.innerText.includes(" h")));
await page.screenshot({ path: "tools/browser/tmp/town_route.png" });
await page.mouse.move(600, 400);
await page.mouse.wheel(0, -500);
await page.waitForTimeout(300);
await page.screenshot({ path: "tools/browser/tmp/town_zoom.png" });
await page.screenshot({ path: "tools/browser/tmp/town.png" });
await page.getByRole("button", { name: "Metro area" }).click().catch((e) => console.log("TABFAIL"));
await page.waitForTimeout(1200);
await page.screenshot({ path: "tools/browser/tmp/town_metro.png" });
await browser.close();
