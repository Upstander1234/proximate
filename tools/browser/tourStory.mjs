// tools/browser/tourStory.mjs: real-click walk through Story Mode with a screenshot of every new screen.
// New Story -> disclaimer -> character -> life hub, then it plays: dialogue lines/choices are advanced, and in the life
// hub it visits every town location ("Go out") and runs activities with a seeded random pick, so the walk reaches events,
// shifts and story beats instead of stalling on the first hub screen. At each new screen it flags broken images and
// render junk (undefined/NaN/[object Object]). Output: $OUT/NNN_phase[_place].png + report.json (+ coverage printed).
//   node tools/browser/tourStory.mjs [maxSteps] [seed]     (needs a dev server at $PROXIMATE_URL)
import fs from "fs";
import { launch, clickText, waitForPhase, getState, toTitleScreen } from "./driver.mjs";
const BASE_URL = process.env.PROXIMATE_URL || "http://localhost:5173";
const OUT = process.env.OUT || "tools/browser/tmp/story";
const MAX = Number(process.argv[2] || 400);
let seed = Number(process.argv[3] || 7);
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);   // seeded: a failing walk can be replayed
const MAX_SHOTS = 220;
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/\.png$/.test(f)) fs.unlinkSync(`${OUT}/${f}`);

const { browser, page, consoleErrors } = await launch({ headless: true });
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(BASE_URL);
await page.evaluate(() => { try { localStorage.clear(); } catch {} });
await page.reload(); await page.waitForTimeout(600);
await toTitleScreen(page);
await clickText(page, "Story Mode"); await waitForPhase(page, "storyTitle");
await clickText(page, "New Story"); await page.waitForTimeout(800);

const places = await page.evaluate(async () => { const m = await import("/src/campaign/life.js"); return Object.entries(m.LOCATIONS).map(([id, l]) => [id, l.name]); });
const visited = new Set(), phasesSeen = new Set(), report = [], shotKeys = new Set();
const BANNED = /^back|refresh|settings|^←|^✕|skip|quit|^⚙|^🏆|^💞|close|dev|local ai|delete|reset|abandon|retire|^new save/i;
let lastSig = "", same = 0, goOutDue = 4, prevGoOut = false;

const read = () => page.evaluate(() => ({
  imgs: [...document.images].filter((im) => im.offsetWidth > 0).map((im) => ({ src: im.getAttribute("src"), ok: im.complete && im.naturalWidth > 0 })),
  text: document.body.innerText,
  buttons: [...document.querySelectorAll("button")].filter((b) => b.offsetWidth > 0 && !b.disabled).map((b) => b.innerText.trim().slice(0, 70)),
}));
const DEBUG = !!process.env.DEBUG;
const clickButton = (label) => (DEBUG && console.log("click", JSON.stringify(label.slice(0, 50))), 0) || page.locator("button", { hasText: label.split("\n")[0].slice(0, 40) }).first().click({ timeout: 2500 }).then(() => true, () => false);

for (let i = 0; i < MAX; i++) {
  const st = await getState(page); if (!st) { await page.waitForTimeout(200); continue; }
  const info = await read();
  const where = st.phase === "life" ? st.life?.location : "";
  phasesSeen.add(st.phase); if (where) visited.add(where);
  const body = info.text.replace(/\d+/g, "#").replace(/\s+/g, " ");
  const sig = st.phase + "|" + where + "|" + body;
  const shotKey = st.phase + "|" + where + "|" + body.slice(0, 180);
  if (sig !== lastSig) {
    lastSig = sig; same = 0;
    if (!shotKeys.has(shotKey) && shotKeys.size < MAX_SHOTS) {
      shotKeys.add(shotKey);
      const n = String(report.length).padStart(3, "0");
      await page.screenshot({ path: `${OUT}/${n}_${st.phase}${where ? "_" + where : ""}.png` });
      report.push({ n, phase: st.phase, place: where || undefined, junk: /undefined|NaN|\[object Object\]/.test(info.text),
        brokenImgs: info.imgs.filter((x) => !x.ok).map((x) => x.src), text: info.text.slice(0, 140).replace(/\s+/g, " ") });
    }
  } else if (++same > 6) {
    // unstick: Escape, then any enabled button at random; give up after a long run of nothing
    await page.keyboard.press("Escape").catch(() => {});
    const closer = info.buttons.find((b) => /^close$|^✕$|^close/i.test(b)); if (closer) await clickButton(closer);
    const ok = info.buttons.filter((b) => b && !BANNED.test(b));
    if (ok.length) await clickButton(ok[Math.floor(rnd() * ok.length)]);
    if (same > 24) { console.log("stuck at", st.phase, where || "", "|", body.slice(0, 300)); break; }
    await page.waitForTimeout(200); continue;
  }

  for (const inp of await page.locator("input[type=text], input:not([type])").all()) {   // name boxes
    if (await inp.isVisible() && !(await inp.inputValue())) await inp.fill((await inp.getAttribute("placeholder")) === "Last" ? "Rivera" : "Alex").catch(() => {});
  }
  const adv = page.locator("text=/▶/").first();
  if ((await adv.count()) > 0) { await adv.click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(150); continue; }

  const ok = info.buttons.filter((b) => b && !BANNED.test(b));
  if (DEBUG && prevGoOut) console.log("after Go out:", JSON.stringify(ok.map((b) => b.replace(/\n/g, " | ")))); prevGoOut = false;
  const find = (re) => ok.find((b) => re.test(b));
  if (st.phase === "life") {
    const nxt = find(/^(Next|Continue|Close|Done) ▸?$|▸$/);   // an open dialogue box blocks the hub: finish it first
    if (nxt && await clickButton(nxt)) { await page.waitForTimeout(200); continue; }
    const unvisited = places.filter(([id]) => !visited.has(id));
    // the town board is open (its cards are buttons named after places): pick one we have not seen
    const card = unvisited.find(([, n]) => ok.some((b) => b.includes(n)));
    if (card) { if (await clickButton(ok.find((b) => b.includes(card[1])))) { await page.waitForTimeout(500); continue; } }
    // every few steps open the town board to travel
    if (--goOutDue <= 0 && find(/Go out/) && unvisited.length) { goOutDue = 5; prevGoOut = true; await clickButton("Go out"); await page.waitForTimeout(400); continue; }
    // otherwise a seeded pick among activities; short buttons without a duration are dialogue choices: answer first
    const acts = ok.filter((b) => !/^📅|Go out|Week$/.test(b) && !/Can't afford|Not enough/i.test(b));
    const dlg = acts.filter((b) => !/\d+\s*(min|h)\b/.test(b) && !/\n/.test(b));
    const pool = dlg.length ? dlg : acts;
    if (pool.length) { await clickButton(pool[Math.floor(rnd() * pool.length)]); await page.waitForTimeout(250); continue; }
  }
  const pick = find(/continue|begin|start|next|▸|confirm|ready|done|accept|understand|lock/i) || find(/^she\/her$/) || ok[ok.length - 1 - (i % 3 === 0 ? 1 : 0)] || ok[0];
  if (!pick) { console.log("no button at", st.phase); break; }
  await clickButton(pick);
  await page.waitForTimeout(250);
}
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify({ report, consoleErrors, visited: [...visited], phasesSeen: [...phasesSeen] }, null, 1));
for (const r of report) if (r.junk || r.brokenImgs.length) console.log("FLAG", r.n, r.phase, r.place || "", r.junk ? "JUNK" : "", r.brokenImgs.join(","));
console.log(`screens ${report.length}; phases ${[...phasesSeen].join(",")}`);
console.log(`places visited ${visited.size}/${places.length}: ${[...visited].join(",")}; not visited: ${places.map((p) => p[0]).filter((p) => !visited.has(p)).join(",")}`);
console.log("console errors:", consoleErrors.filter((e) => !/model load failed|ERR_CONNECTION/.test(e)).length);
await browser.close();
