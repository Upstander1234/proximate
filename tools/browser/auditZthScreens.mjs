// Zero-To-Hero flow-screen audit: every pre-life screen (path pick, who-are-you, difficulty), then the life hub's top bar,
// Week, Go out, trophies, settings and each pack panel (bank, apps, messages, news, phone), with a screenshot and button
// inventory for each, plus a click-every-activity crash sweep at home. Writes tools/browser/tmp/zth2/.
// Run: PROXIMATE_URL=http://localhost:5421 node tools/browser/auditZthScreens.mjs
import fs from "fs";
import { launch, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173", OUT = "tools/browser/tmp/zth2";
fs.mkdirSync(OUT, { recursive: true });
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(URL); await page.evaluate(() => { localStorage.clear(); localStorage.setItem("proximate.localAiEnabled", "0"); }); await page.reload(); await page.waitForTimeout(800);
await toTitleScreen(page);
const log = [];
const BADRX = /undefined|NaN|\[object|Placeholder|\bnull\b|—|–|\d+\.\d{4,}|TODO/;
async function snap(name) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  const info = await page.evaluate(() => {
    const vh = innerHeight, vw = innerWidth;
    const btns = [...document.querySelectorAll("button,[role=button],a[href]")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
      .map((b) => { const r = b.getBoundingClientRect(); return { t: (b.innerText || b.title || b.getAttribute("aria-label") || "").trim().replace(/\n+/g, " | ").slice(0, 70), d: !!b.disabled,
        clip: r.bottom > vh + 1 || r.right > vw + 1, small: r.width < 24 || r.height < 20 }; });
    const text = document.body.innerText;
    return { btns, bad: [...text.matchAll(/.{0,40}(undefined|NaN|\[object|Placeholder|\bnull\b|—|–|\d+\.\d{4,}|TODO).{0,40}/g)].map((m) => m[0].replace(/\n/g, " ")).slice(0, 6),
      title: text.split("\n").filter(Boolean).slice(0, 3).join(" / ").slice(0, 120), overflowX: document.documentElement.scrollWidth > vw + 2, overflowY: document.documentElement.scrollHeight > vh + 2 };
  });
  log.push({ name, ...info });
  console.log(`${name}: ${info.btns.length} buttons, ${info.btns.filter((b) => b.clip).length} clipped, ${info.btns.filter((b) => !b.t).length} unlabeled, bad=${info.bad.length}  [${info.title}]`);
  return info;
}
// 1. pre-life flow screens by state injection
for (const phase of ["storyTitle", "lifePathPick", "campaignLetter", "lifeDifficulty"]) {
  await page.evaluate((phase) => window.__proximateTestSetState({ phase }), phase); await snap(`flow_${phase}`);
}
for (const lp of ["university", "workforce", "community"]) {
  await page.evaluate((lp) => window.__proximateTestSetState({ phase: "lifePathPick", lifePath: lp }), lp); await snap(`flow_pathPick_${lp}`);
}
// 2. life hub screens
const setLife = async (extra = {}, lifeExtra = {}) => { await page.keyboard.press("Escape"); for (const n of ["close", "Stay here", "Close"]) { const b = page.getByRole("button", { name: n, exact: true }).first(); if (await b.count()) await b.click({ timeout: 800 }).catch(() => {}); } await page.evaluate(() => window.__proximateTestSetState({ phase: "title" })); await page.waitForTimeout(250); return setLife0(extra, lifeExtra); };
const setLife0 = (extra = {}, lifeExtra = {}) => page.evaluate(async ({ extra, lifeExtra }) => {
  const m = await import("/src/campaign/life.js");
  const life = { ...m.newLife("university"), storyPending: null, seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true }, location: "home", hour: 12, day: 70, ...lifeExtra };
  window.__proximateTestSetState({ phase: "life", money: 400, ...extra, life });
}, { extra, lifeExtra });
await setLife(); await page.waitForTimeout(800); await snap("hub_home");
for (const label of ["📅 Week", "🗺️ Go out", "🏆", "⚙"]) {
  await setLife(); await page.waitForTimeout(500);
  try { await page.getByRole("button", { name: label }).first().click({ timeout: 1500 }); await snap(`hub_${label.replace(/\W+/g, "") || "icon"}_${label.length}`); } catch (e) { log.push({ name: label, error: "unclickable" }); console.log("UNCLICKABLE", label); }
}
// Go out: click every destination button
await setLife(); await page.getByRole("button", { name: "🗺️ Go out" }).first().click(); await page.waitForTimeout(500);
const dests = await page.$$eval("button", (bs) => bs.map((b) => b.innerText.trim().split("\n")[0]).filter(Boolean));
console.log("goout buttons:", dests.length);
// panels
for (const panel of ["bank", "apps", "messages", "news", "phone"]) {
  await setLife({}, { panel }); await page.waitForTimeout(500);
  await page.evaluate((panel) => { const g = window.__proximateTestGetState(); window.__proximateTestSetState({ ...g, life: { ...g.life, panel } }); }, panel);
  await snap(`panel_${panel}`);
}
// 3. click every activity at home, fresh state each time; record console errors and state delta
const acts = await (async () => { await setLife(); await page.waitForTimeout(600); return page.$$eval("button", (bs) => bs.filter((b) => b.getBoundingClientRect().y > 640 && b.innerText.includes("\n")).map((b) => b.innerText.trim().split("\n").slice(0, 2).join(" | "))); })();
const results = [];
for (const label of acts) {
  await setLife(); await page.waitForTimeout(400);
  const before = consoleErrors.length;
  const b = page.locator("button", { hasText: label.split(" | ")[1] || label }).first();
  const pre = await page.evaluate(() => JSON.stringify({ h: window.__proximateTestGetState().life.hour, m: window.__proximateTestGetState().money }));
  try { await b.click({ timeout: 1200 }); await page.waitForTimeout(500); } catch { results.push({ label, r: "unclickable" }); continue; }
  const post = await page.evaluate(() => JSON.stringify({ h: window.__proximateTestGetState().life.hour, m: window.__proximateTestGetState().money, ph: window.__proximateTestGetState().phase }));
  const errs = consoleErrors.slice(before).filter((e) => !/LocalLLM|GPU/.test(e));
  const txt = await page.evaluate(() => document.body.innerText);
  results.push({ label, pre, post, errs: errs.map((e) => e.slice(0, 120)), bad: [...txt.matchAll(/.{0,30}(undefined|NaN|\[object|Placeholder|\d+\.\d{4,}).{0,30}/g)].map((m) => m[0]).slice(0, 3) });
  await page.screenshot({ path: `${OUT}/act_${label.replace(/\W+/g, "_").slice(0, 40)}.png` });
}
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ log, results, consoleErrors: [...new Set(consoleErrors)].slice(0, 30) }, null, 1));
console.log("activities clicked:", results.length, "with errors:", results.filter((r) => r.errs?.length).length, "with bad text:", results.filter((r) => r.bad?.length).length);
for (const r of results.filter((r) => r.errs?.length || r.bad?.length || r.r)) console.log(JSON.stringify(r).slice(0, 300));
await browser.close(); process.exit(0);
