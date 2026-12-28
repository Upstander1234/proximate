// countMedEd.mjs: how many Medical Education cases play through on the shared call (the 2D controls
// under the 3D view): load, dispatch, arrive, run on scene to the end of the call, debrief.
// The 3D view is left out, so all cases run in a few minutes. Needs the dev server (PROXIMATE_URL).
// ONLY=a,b limits the cases; JOBS=n runs n at once.
import { chromium } from "playwright";
import { CASES } from "../../src/sim3d/call/scenario3d.js";

const URL = process.env.PROXIMATE_URL ?? "http://127.0.0.1:5391";
const keys = process.env.ONLY ? process.env.ONLY.split(",") : CASES;
const b = await chromium.launch({ headless: true, executablePath: process.env.PROXIMATE_CHROMIUM || undefined, args: ["--no-sandbox"] });
const results = [];
const SLOW = Number(process.env.SLOW ?? 1);
let next = 0;

async function one(pg, errs, key) {
  errs.length = 0;
  await pg.evaluate((k) => {
    document.querySelector("iframe")?.remove();
    const f = document.createElement("iframe");
    f.style.cssText = "width:1000px;height:700px";
    f.src = `${location.pathname}?embed=call&scen=${k}&level=paramedic`;
    document.body.append(f);
  }, key);
  // Each wait names the step it was for, so a failure says where the call stopped.
  const bridge = (expr, timeout, step) => pg.waitForFunction(expr, null, { timeout }).catch(async () => {
    const at = await pg.evaluate(() => { const s = document.querySelector("iframe").contentWindow.__proximateCall?.state();
      return s ? `${s.phase} ${Math.round(s.t - (s.onSceneAt ?? s.t))}s on scene${s.confirmDeath ? ", asking to confirm a death" : ""}${s.micnOpen ? ", base radio open" : ""}${s.loadOpen ? ", loading screen open" : ""}` : "not loaded"; });
    throw new Error(`stopped before ${step}: ${at}`);
  });
  const call = "document.querySelector('iframe').contentWindow";
  await bridge(`${call}.__proximateCall?.ready()`, 30000 * SLOW, "it was ready");
  await pg.evaluate(() => document.querySelector("iframe").contentWindow.__proximateCall.arrive());
  await bridge(`${call}.__proximateCall.state().phase !== 'approach'`, 30000 * SLOW, "arriving");
  // Two minutes on scene with the crew and the engine running, then the call's own time limit is brought
  // forward so it closes itself (the same path a call that runs out takes).
  await pg.evaluate(() => document.querySelector("iframe").contentWindow.__proximateTestSetState({ speed: 100 }));
  await bridge(`(() => { const s = ${call}.__proximateCall.state(); return s.phase !== 'scene' || s.t - s.onSceneAt >= 120; })()`, 90000 * SLOW, "two minutes on scene");
  await pg.evaluate(() => document.querySelector("iframe").contentWindow.__proximateTestSetState((s) => (s.phase === "scene" ? { onSceneAt: s.t - 1e6 } : {})));
  await bridge(`${call}.__proximateCall.state().phase === 'debrief'`, 90000 * SLOW, "the debrief");
  await pg.waitForTimeout(300);
  const text = await pg.evaluate(() => document.querySelector("iframe").contentDocument.body.innerText.length);
  if (text < 200) throw new Error("the debrief is blank");
  if (errs.length) throw new Error(errs[0].slice(0, 200));
}

async function worker() {
  let pg, errs;
  const fresh = async () => {
    await pg?.close();
    pg = await b.newPage(); errs = [];
    pg.on("pageerror", (e) => errs.push(e.message));
    pg.on("console", (m) => { if (m.type() === "error" && /Physiology engine error|Error:/.test(m.text())) errs.push(m.text()); });
    await pg.goto(URL, { waitUntil: "load" });
  };
  await fresh();
  while (next < keys.length) {
    const key = keys[next++];
    try { await one(pg, errs, key); results.push([key, null]); }
    catch (e) { results.push([key, (errs[0] ?? e.message).split("\n")[0].slice(0, 220)]); await fresh(); }
    const [, why] = results[results.length - 1];
    console.log(`${results.length}/${keys.length} ${why ? `FAIL ${key}: ${why}` : `ok ${key}`}`);
  }
}
await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, worker));
const failed = results.filter(([, why]) => why);
for (const [k, why] of failed) console.log(`FAIL ${k}: ${why}`);
console.log(`${results.length - failed.length} of ${results.length} cases play through to the debrief`);
await b.close();
process.exit(failed.length ? 1 : 0);
