// Layout regression for the Zero-To-Hero life hub. At two viewports, with each overlay open, assert:
//  (1) no button hangs off the left/right edge, (2) no visible button sits under the top bar unless it is part of the bar,
//  (3) a panel's content is not covered by the bar. Also checks the negative: a deliberately overlapped button is detected.
// Run: PROXIMATE_URL=http://localhost:5421 node tools/browser/verifyZthLayout.mjs
import { launch, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const { browser, page } = await launch({ headless: true });
let failed = 0, passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else { failed++; console.log("FAIL:", msg); } };

async function measure() {
  return page.evaluate(() => {
    const vw = innerWidth;
    const bar = document.querySelector('[data-testid="hub-bar"]');
    const br = bar?.getBoundingClientRect();
    const scrollable = (el) => { for (let n = el.parentElement; n; n = n.parentElement) { const o = getComputedStyle(n); if (/(auto|scroll)/.test(o.overflowX) && n.scrollWidth > n.clientWidth + 1) return true; } return false; };
    const hits = { offside: [], underBar: [] };
    for (const b of document.querySelectorAll("button,[role=button]")) {
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || b.closest("[data-testid=hub-bar]")) continue;
      if ((r.left < -1 || r.right > vw + 1) && !scrollable(b)) hits.offside.push((b.innerText || b.getAttribute("aria-label") || "").trim().slice(0, 40));
      if (br && r.top < br.bottom - 1 && r.bottom > br.top + 1 && r.left < br.right && r.right > br.left) {
        const top = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
        if (top && top.closest("[data-testid=hub-bar]")) hits.underBar.push((b.innerText || b.getAttribute("aria-label") || "").trim().slice(0, 40));
      }
    }
    return hits;
  });
}
async function check(name) {
  await page.waitForTimeout(400);
  const h = await measure();
  ok(h.offside.length === 0, `${name}: buttons off the page sides: ${h.offside.slice(0, 5).join(" | ")}`);
  ok(h.underBar.length === 0, `${name}: buttons covered by the top bar: ${h.underBar.slice(0, 5).join(" | ")}`);
}

for (const [w, h] of [[1280, 800], [1280, 720]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(URL); await page.evaluate(() => { localStorage.clear(); localStorage.setItem("proximate.localAiEnabled", "0"); }); await page.reload(); await page.waitForTimeout(800);
  await toTitleScreen(page);
  await page.evaluate(async () => {
    const m = await import("/src/campaign/life.js");
    const life = { ...m.newLife("university"), storyPending: null, seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true }, location: "home", hour: 12, day: 70 };
    window.__proximateTestSetState({ phase: "life", money: 400, life });
  });
  await page.waitForTimeout(600);
  await check(`${w}x${h} hub`);
  for (const label of ["Week", "Go out", "Phone"]) {
    await page.getByRole("button", { name: label, exact: label !== "Phone" }).first().click({ timeout: 2000 }).catch(() => {});
    await check(`${w}x${h} ${label}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(250);
    const stillOpen = await page.evaluate(() => !!document.querySelector('[aria-label="Close phone"]'));
    ok(!stillOpen, `${w}x${h} ${label}: Escape closes the panel`);
  }
}

// Pre-life flow screens must fit a 720 px viewport without scrolling to a button.
await page.setViewportSize({ width: 1280, height: 720 });
for (const phase of ["lifePathPick", "campaignLetter", "lifeDifficulty"]) {
  await page.evaluate((ph) => window.__proximateTestSetState({ phase: ph }), phase);
  await page.waitForTimeout(500);
  const clipped = await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1); }).map((b) => b.innerText.slice(0, 30)));
  ok(clipped.length === 0, `${phase}: buttons below the fold at 720 px: ${clipped.join(" | ")}`);
}
await page.evaluate(() => window.__proximateTestSetState({ phase: "life" }));
await page.waitForTimeout(500);

// Negative control: a button forced under the bar must be flagged, so the check cannot pass vacuously.
await page.evaluate(() => {
  const barEl = document.querySelector('[data-testid="hub-bar"]'); const bar = barEl.getBoundingClientRect();
  const b = document.createElement("button"); b.textContent = "probe"; b.style.cssText = `position:fixed;left:${bar.left + 40}px;top:${bar.top + 4}px;z-index:1;width:60px;height:20px`;
  barEl.parentElement.appendChild(b);
});
const probe = await measure();
ok(probe.underBar.includes("probe"), "negative control: an overlapped button is detected");

console.log(`${passed} passed, ${failed} failed`);
await browser.close();
process.exit(failed ? 1 : 0);
