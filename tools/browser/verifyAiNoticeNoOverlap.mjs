// Regression: the "Local AI is ready" notice (src/components/AiReadyNotice.jsx) used to sit bottom-center and covered the
// visual-novel dialogue text. It must not intersect the dialogue panel, the click-to-continue prompt or the life-hub
// top bar on the screens a player reads. Run: PROXIMATE_URL=http://localhost:5199 node tools/browser/verifyAiNoticeNoOverlap.mjs
import { launch, clickText, waitForPhase, toTitleScreen } from "./driver.mjs";
const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const { browser, page } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
await page.goto(BASE_URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
await clickText(page, "Story Mode"); await waitForPhase(page, "storyTitle");
await clickText(page, "New Story"); await page.waitForTimeout(600);
await page.evaluate(() => window.__proximateTestForceLocalAi({ progress: { progress: 0.5, text: "downloading model" }, cacheState: "not-cached", loading: true }));
await page.waitForTimeout(150);
await page.evaluate(() => window.__proximateTestForceLocalAi({ engineReady: true, loading: false, progress: { progress: 1, text: "ready" } }));
await page.waitForTimeout(200);
const notice = page.locator('[role="status"]', { hasText: "Local AI is ready" });
ok(await notice.count() === 1, "notice shown after a forced downloading -> ready transition");
const nb = await notice.boundingBox();
const hit = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
// every visible text block (p/div leaf with >30 chars) on the disclaimer and reflection screens must be clear of it
for (const ph of ["disclaimer", "campaignReflection", "campaignWelcome"]) {
  await page.evaluate((p) => window.__proximateTestSetState({ phase: p }), ph); await page.waitForTimeout(500);
  const boxes = await page.evaluate(() => [...document.querySelectorAll("div,p,span,button")].filter((e) => e.offsetWidth > 0 && !e.closest('[role="status"]') &&
    ![...e.children].some((c) => c.offsetWidth > 0) && e.innerText.trim().length > 25).map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, t: e.innerText.slice(0, 30) }; }));
  const hits = boxes.filter((b) => hit(nb, b));
  ok(hits.length === 0, `${ph}: notice covers no text (${hits.map((h) => h.t).join(" | ")})`);
}
// seeded failure: the old bottom-center position must be caught by the same check
const old = { x: 1280 / 2 - 200, y: 800 - 16 - 48, width: 400, height: 48 };
await page.evaluate(() => window.__proximateTestSetState({ phase: "campaignReflection" })); await page.waitForTimeout(400);
const seeded = await page.evaluate(() => [...document.querySelectorAll("div,p,span,button")].filter((e) => e.offsetWidth > 0 && ![...e.children].some((c) => c.offsetWidth > 0) && e.innerText.trim().length > 25).map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
ok(seeded.some((b) => hit(old, b)), "detector fires on the old bottom-center position (two-sided)");
// auto-close: still shown at 50 s, gone after 61 s (fresh browser, fake clock installed first; two-sided)
await browser.close();
{
  const b2 = await launch({ headless: true }); const p2 = b2.page;
  await p2.clock.install();
  await p2.goto(BASE_URL); await p2.evaluate(() => localStorage.clear()); await p2.reload(); await p2.waitForTimeout(800);
  await toTitleScreen(p2);
  await p2.evaluate(() => window.__proximateTestForceLocalAi({ progress: { progress: 0.5, text: "downloading model" }, loading: true }));
  await p2.evaluate(() => window.__proximateTestForceLocalAi({ engineReady: true, loading: false, progress: { progress: 1, text: "ready" } }));
  await p2.clock.runFor(2000); await p2.waitForTimeout(300); await p2.clock.runFor(500);
  const shown = async () => (await p2.locator('[role="status"]', { hasText: "Local AI is ready" }).count()) === 1;
  ok(await shown(), "notice shown (fake clock session)");
  await p2.clock.runFor(50000); ok(await shown(), "notice still shown at 50 s");
  await p2.clock.runFor(11000); ok(!(await shown()), "notice auto-closed after 61 s");
  await b2.browser.close();
}
process.exitCode = fails ? 1 : 0;
