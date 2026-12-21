// Zero-To-Hero visual + button audit. For every life place (fresh and "established" profiles) and every hub tab:
// a screenshot, a full button inventory, and layout/text defects (clipped cards, missing icons, NaN/undefined/placeholder text,
// em dashes, long decimals, broken images, console errors). Writes tools/browser/tmp/zth/report.json + report.md.
// Run: PROXIMATE_URL=http://localhost:5421 node tools/browser/auditZthVisuals.mjs [place...]
import fs from "fs";
import { launch, toTitleScreen } from "./driver.mjs";
const URL = process.env.PROXIMATE_URL || "http://localhost:5173", OUT = process.env.OUT || "tools/browser/tmp/zth";
const VIEWS = [{ w: 1280, h: 800 }, { w: 1920, h: 1080 }];
fs.mkdirSync(OUT, { recursive: true });
const { browser, page, consoleErrors } = await launch({ headless: true });
await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(800);
await toTitleScreen(page);
const places = process.argv.slice(2).length ? process.argv.slice(2)
  : await page.evaluate(async () => Object.keys((await import("/src/campaign/life.js")).LOCATIONS));
const PROFILES = {
  fresh: () => ({ money: 200, life: {} }),
  established: () => ({ money: 4000, level: "emt", life: { jobs: ["patrol"], day: 130, flags: { openingDone: true }, certs: ["firstaid"] } }),
};
const BAD = /undefined|NaN|\[object|Placeholder|\bnull\b|—|–|\d+\.\d{4,}|TODO|BACKGROUND|station office/;
const pageErrors = []; page.on("pageerror", (e) => pageErrors.push(`${String(e.message).slice(0, 200)} @ ${(e.stack || "").split("\n")[1]?.slice(0, 120)}`));
const report = { places: {}, issues: [] };
const issue = (where, kind, detail) => { report.issues.push({ where, kind, detail }); };

async function setLife(place, profile, hour = 12) {
  if (!(await page.evaluate(() => typeof window.__proximateTestSetState === "function"))) {
    issue(`${place}|${profile}`, "APP-LOST-HOOK", `app lost its state hook; last page errors: ${pageErrors.slice(-2).join(" || ")}`);
    await page.reload(); await page.waitForTimeout(800); await toTitleScreen(page);
  }
  await page.evaluate(() => window.__proximateTestSetState({ phase: "title" })); await page.waitForTimeout(150);
  await page.evaluate(async ({ place, hour, profile }) => {
    const m = await import("/src/campaign/life.js");
    const p = profile;
    const life = { ...m.newLife("university"), storyPending: null, seen: { arrival: true, opening: true, diner_collapse: true }, flags: { openingDone: true },
      location: place, hour, day: 70, ...p.life };
    window.__proximateTestSetState({ phase: "life", money: p.money, level: p.level || "layperson", life });
  }, { place, hour, profile: PROFILES[profile]() });
  await page.waitForTimeout(700);
}
async function inspect(tag) {
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0"; };
    const btns = [...document.querySelectorAll("button, [role=button]")].filter(vis).map((b) => {
      const r = b.getBoundingClientRect();
      return { t: b.innerText.trim().replace(/\n+/g, " | ").slice(0, 80), d: !!b.disabled, title: b.title || "", x: r.x | 0, y: r.y | 0, w: r.width | 0, h: r.height | 0,
        clippedBottom: r.bottom > vh + 1 && r.top < vh, offRight: r.right > vw + 1 && r.left < vw, iconless: /^[•·\-]\s*\|/.test(b.innerText.trim().replace(/\n+/g, " | ")) };
    });
    const imgs = [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src.slice(-60));
    const bgBroken = [];
    const text = document.body.innerText;
    const bad = [...text.matchAll(/.{0,40}(undefined|NaN|\[object|Placeholder|\bnull\b|—|–|\d+\.\d{4,}|TODO|BACKGROUND|station office).{0,40}/g)].map((m) => m[0].replace(/\n/g, " ")).slice(0, 8);
    const tiny = [...document.querySelectorAll("*")].filter((e) => vis(e) && e.children.length === 0 && e.innerText?.trim() && parseFloat(getComputedStyle(e).fontSize) < 9).map((e) => e.innerText.trim().slice(0, 30)).slice(0, 5);
    const overflowX = document.documentElement.scrollWidth > vw + 2;
    return { btns, imgs, bad, tiny, overflowX, nButtons: btns.length };
  });
}
function note(where, info, seenLabels) {
  for (const i of info.imgs) issue(where, "broken-image", i);
  for (const b of info.bad) issue(where, "bad-text", b);
  for (const t of info.tiny) issue(where, "tiny-text", t);
  if (info.overflowX) issue(where, "page-overflow-x", "document wider than viewport");
  for (const b of info.btns) {
    if (!b.t && !b.title) issue(where, "empty-button", `${b.x},${b.y} ${b.w}x${b.h}`);
    if (b.clippedBottom) issue(where, "clipped-bottom", b.t);
    if (b.iconless) issue(where, "missing-icon", b.t);
    if (b.w < 24 || b.h < 20) issue(where, "tiny-hit-area", `${b.t} ${b.w}x${b.h}`);
  }
}
for (const view of VIEWS) {
  await page.setViewportSize({ width: view.w, height: view.h });
  for (const profile of Object.keys(PROFILES)) for (const place of places) {
    const key = `${place}|${profile}|${view.w}`;
    await setLife(place, profile);
    const onHub = await page.evaluate(() => !!document.querySelector("button"));
    const tabs = await page.$$eval("button", (bs) => bs.filter((b) => { const r = b.getBoundingClientRect(); return r.height > 0 && r.height < 30 && r.width < 110 && /^[A-Z][a-z]+$/.test(b.innerText.trim()); }).map((b) => b.innerText.trim()));
    const first = await inspect();
    report.places[key] = { tabs, buttons: first.btns.map((b) => `${b.d ? "[off] " : ""}${b.t}`) };
    note(key, first);
    await page.screenshot({ path: `${OUT}/${place}_${profile}_${view.w}.png` });
    if (view.w === 1280 && profile === "fresh") for (const tab of tabs) {
      const el = page.locator("button").filter({ hasText: new RegExp("^" + tab + "$") }).first();
      try { await el.click({ timeout: 800 }); await page.waitForTimeout(150); } catch { issue(key, "tab-unclickable", tab); continue; }
      const info = await inspect();
      report.places[key][`tab:${tab}`] = info.btns.map((b) => `${b.d ? "[off] " : ""}${b.t}`);
      note(`${key}#${tab}`, info);
    }
    if (!onHub) issue(key, "no-ui", "no buttons rendered");
  }
}
const uniq = new Map();
for (const i of report.issues) { const k = `${i.kind}|${i.detail}`; if (!uniq.has(k)) uniq.set(k, { ...i, n: 1, whereAll: [i.where] }); else { const u = uniq.get(k); u.n++; if (u.whereAll.length < 4) u.whereAll.push(i.where); } }
report.pageErrors = pageErrors.slice(0, 20); report.consoleErrors = [...new Set(consoleErrors)].slice(0, 30);
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
const by = {}; for (const u of uniq.values()) (by[u.kind] ||= []).push(u);
let md = `# ZTH visual audit\n\nplaces: ${places.length}, views: ${VIEWS.map((v) => v.w).join("/")}, issues: ${report.issues.length} (${uniq.size} unique)\n\n`;
for (const [k, list] of Object.entries(by)) { md += `## ${k} (${list.length})\n`; for (const u of list.slice(0, 40)) md += `- ${u.detail}  x${u.n}  e.g. ${u.whereAll.join(", ")}\n`; md += "\n"; }
md += `## console errors\n${report.consoleErrors.map((e) => `- ${e.slice(0, 200)}`).join("\n")}\n`;
fs.writeFileSync(`${OUT}/report.md`, md);
console.log(md.slice(0, 6000));
await browser.close(); process.exit(0);
