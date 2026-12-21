// Regression: every hairstyle the character creator offers must draw a DIFFERENT figure. Before 2026-12-02 the picker
// listed 60 feminine styles but only ~20 had a wardrobe-capable (underwear) sprite, so ~40 of them silently drew the
// default half-up hair. Also: the bald style draws no hair pixels (a red patch used to show on the scalp).
// Run: PROXIMATE_URL=http://localhost:5199 node tools/browser/verifyHairPickerDistinct.mjs
import crypto from "crypto";
import { launch, clickText, waitForPhase, toTitleScreen } from "./driver.mjs";
const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const { browser, page } = await launch({ headless: true });
await page.setViewportSize({ width: 1600, height: 1000 });
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
await page.goto(BASE_URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page); await clickText(page, "Story Mode"); await waitForPhase(page, "storyTitle"); await clickText(page, "New Story"); await page.waitForTimeout(600);
await page.evaluate(() => window.__proximateTestSetState({ phase: "campaignCustomize" })); await page.waitForTimeout(1500);
const hair = () => page.locator("select").nth(3);
const clip = { x: 410, y: 424, width: 240, height: 486 };
const hashes = new Map();
const names = await hair().evaluate((s) => [...s.options].map((o) => o.value));
ok(names.length >= 10, `feminine picker lists ${names.length} styles`);
for (const v of names) { await hair().selectOption(v); await page.waitForTimeout(400);
  const h = crypto.createHash("md5").update(await page.screenshot({ clip })).digest("hex"); (hashes.get(h) ?? hashes.set(h, []).get(h)).push(v); }
const dupes = [...hashes.values()].filter((g) => g.length > 1);
ok(dupes.length === 0, `every feminine style draws a distinct figure${dupes.length ? " (duplicates: " + dupes.map((g) => g.join("=")).join("; ") + ")" : ""}`);
await page.locator("select").nth(1).selectOption("masculine"); await page.waitForTimeout(800);
await hair().selectOption("bald"); await page.waitForTimeout(400);
const head = await page.screenshot({ clip: { x: 450, y: 424, width: 160, height: 90 } });
const reds = await page.evaluate(async (b64) => { const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 70 && d[i + 2] < 90) n++; return n; }, head.toString("base64"));
ok(reds < 15, `bald draws no hair-colored pixels on the scalp (${reds} red px)`);
await browser.close(); process.exitCode = fails ? 1 : 0;
