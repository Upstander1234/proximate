// tools/browser/tourScreens.mjs: screenshot every g.phase the game can render, for a visual review pass.
// Real clicks to a fresh character (title -> namesave -> gmodePick), then each phase is reached with the dev-only
// state hook, restoring the same base state before every screen so one broken screen cannot cascade.
// Writes PNGs + report.json to $OUT (default tools/browser/tmp/tour). Needs a dev server ($PROXIMATE_URL).
//   node tools/browser/tourScreens.mjs [phase ...]
import fs from "fs";
import { launch, clickText, waitForPhase, setState, getState, toTitleScreen } from "./driver.mjs";
const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const OUT = process.env.OUT || "tools/browser/tmp/tour";
fs.mkdirSync(OUT, { recursive: true });
const src = fs.readFileSync("src/App.jsx", "utf8");
const all = [...new Set([...src.matchAll(/if\s*\(\s*g\.phase\s*===\s*"([a-zA-Z0-9]+)"/g)].map((m) => m[1]))];
const phases = process.argv.slice(2).length ? process.argv.slice(2) : all;
// screens inside a call need a running scenario
const CALL = { scen: "abdPain", gmode: "sandbox", level: "paramedic", t: 5, onSceneAt: 0, tab: "assess", region: "torso" };
const CARDS = JSON.parse(fs.readFileSync("src/assets/placeholderArt.json", "utf8"));
const IN_CALL = new Set(["kit", "response", "approach", "arrived", "scene", "transport", "debrief", "cat"]);

const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
async function fresh(shot) {   // real clicks from an empty browser to a new character at gmodePick
  await page.goto(BASE_URL);
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.reload(); await page.waitForTimeout(600);
  await toTitleScreen(page);
  if (shot) await page.screenshot({ path: `${OUT}/_title_real.png` });
  await clickText(page, "Go on shift"); await waitForPhase(page, "disclaimer");
  await clickText(page, "I understand"); await waitForPhase(page, "saves");
  await clickText(page, "New save"); await waitForPhase(page, "disclaimer");
  await clickText(page, "I understand"); await waitForPhase(page, "namesave");
  await page.fill('input[placeholder="First"]', "Tour"); await page.fill('input[placeholder="Last"]', "Guide");
  await clickText(page, "Start"); await waitForPhase(page, "gmodePick", 8000);
}
await fresh(true);
const base = await getState(page);
const recover = () => fresh(false);   // a screen crashed the app (hook gone): start over from an empty browser
const report = [];
for (const ph of phases) {
  consoleErrors.length = 0;
  if (!(await page.evaluate(() => typeof window.__proximateTestSetState === "function"))) await recover().catch((e) => console.log("recover failed", String(e).slice(0, 80)));
  consoleErrors.length = 0;
  try {
    await setState(page, { ...base, phase: ph, ...(IN_CALL.has(ph) ? CALL : {}) });
    await page.waitForTimeout(700);
    if (!(await page.evaluate(() => typeof window.__proximateTestGetState === "function"))) {
      await page.screenshot({ path: `${OUT}/${ph}.png` });
      report.push({ phase: ph, crash: true, errors: [...consoleErrors].slice(0, 3) });
      console.log("CRASH", ph, (consoleErrors.find((e) => e.startsWith("pageerror")) || consoleErrors[0] || "").slice(0, 160)); continue;
    }
    const info = await page.evaluate((cards) => {
      // art mistakes on screen (2026-12-01): a visible placeholder card, the old missing-portrait fallback, or an
      // image that failed to load
      const rel = (u) => (u || "").replace(/^url\("?|"?\)$/g, "").replace(/^.*?\/assets\//, "");
      const shown = [...document.querySelectorAll("img")].filter((i) => i.getBoundingClientRect().width > 4 && getComputedStyle(i).display !== "none");
      const bgs = [...document.querySelectorAll("*")].map((e) => getComputedStyle(e).backgroundImage).filter((b) => b.includes("/assets/")).flatMap((b) => b.match(/url\([^)]*\)/g) || []);
      const bad = [...shown.map((i) => i.getAttribute("src")), ...bgs].map(rel).filter((p) => cards.includes(p) || /missing_portrait/.test(p));
      // broken images hide themselves (assets.js onImgError), so look at every <img>, shown or not
      const broken = [...document.querySelectorAll("img")].filter((i) => i.getAttribute("src") && i.complete && i.naturalWidth === 0).map((i) => rel(i.getAttribute("src")));
      const imgs = [...document.querySelectorAll("img")].filter((i) => i.getBoundingClientRect().width > window.innerWidth * 0.6);
      const bgEls = [...document.querySelectorAll("*")].filter((e) => getComputedStyle(e).backgroundImage.includes("url(") && e.getBoundingClientRect().width > window.innerWidth * 0.6);
      return { text: document.body.innerText.slice(0, 160).replace(/\s+/g, " "), bigImg: imgs.length + bgEls.length, phase: window.__proximateTestGetState()?.phase, bad: [...new Set([...bad, ...broken])] };
    }, CARDS);
    if (info.bad.length) console.log(`ART  ${ph}: ${info.bad.join(", ")}`);
    await page.screenshot({ path: `${OUT}/${ph}.png` });
    report.push({ phase: ph, landed: info.phase, backdrop: info.bigImg > 0, errors: [...consoleErrors].slice(0, 3), text: info.text });
    console.log(`${info.bigImg > 0 ? "bg  " : "NOBG"} ${ph}${info.phase !== ph ? " -> " + info.phase : ""}${consoleErrors.length ? "  ERR " + consoleErrors[0].slice(0, 100) : ""}`);
  } catch (e) { report.push({ phase: ph, fail: String(e).slice(0, 200) }); console.log("FAIL", ph, String(e).slice(0, 120)); }
}
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
await browser.close();
