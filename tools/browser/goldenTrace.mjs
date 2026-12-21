// tools/browser/goldenTrace.mjs — golden traces for the call runtime
// extraction (docs/design/3d_transition_proposal.md, Phase 1).
//
// Records the REAL 2D call loop (App.jsx's tick effect, command handlers,
// crew tasks, physio()) under a scripted action list, so each extraction
// slice can prove it reproduces the same behavior. Determinism comes from
// two fakes installed before the page loads:
//   - Math.random is replaced by a seeded mulberry32 (addInitScript);
//   - Playwright's clock fakes Date, setTimeout, setInterval and rAF, and the
//     script advances it one 100 ms tick at a time, letting React flush
//     (MessageChannel, which is NOT faked) between ticks, exactly as a real
//     browser would between two interval callbacks.
//
//   node tools/browser/goldenTrace.mjs record [--only=name] [--url=...]
//   node tools/browser/goldenTrace.mjs check  [--only=name] [--url=...]
//   node tools/browser/goldenTrace.mjs selftest   (records twice, must be identical)
//
// Needs a dev server (the test hooks are DEV-only). Use tools/browser/goldenServer.sh
// (a frozen snapshot on :5392, no watch, no HMR); a watching server hot-reloads
// mid-run when anything edits src/, which drops ticks.
// Traces live in tools/browser/golden/traces/<name>.json. A check reports the
// first divergence per script (time, path, recorded value, new value).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, setState, getState } from "./driver.mjs";
import { SCRIPTS } from "./golden/scripts.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TRACE_DIR = path.join(HERE, "golden", "traces");
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const MODE = process.argv[2] || "check";
const URL = args.url || "http://localhost:5392/";   // tools/browser/goldenServer.sh
const TICK_MS = 100;

// ---- capture -------------------------------------------------------------
// Everything the extraction must preserve: the clock and phase, what the
// player can see (measured vitals, devices, log), what was given, and the
// patient's full scalar state (the engine's own output, so a change in the
// order physio() runs relative to the handlers shows up here).
const SCALAR = (v) => v === null || ["number", "string", "boolean"].includes(typeof v);
const round = (v) => (typeof v === "number" ? (Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : String(v)) : v);

function snapshot(s) {
  const pat = {};
  for (const [k, v] of Object.entries(s.patient || {})) if (SCALAR(v)) pat[k] = round(v);
  const pick = (o) => JSON.parse(JSON.stringify(o ?? null, (k, v) => round(v)));
  return {
    t: round(s.t), phase: s.phase,
    // The tick effect's dependency list (App.jsx): a change here tears the
    // interval down and rebuilds it, so these are part of the behavior.
    gate: ["scen", "speed", "micnOpen", "newUnit", "settingsOpen", "loadOpen", "confirmDeath", "achievementsOpen",
      "relationshipsOpen", "ch1TutorialActive", "accessMinigame"].map((k) => (s[k] && typeof s[k] === "object" ? "obj" : s[k] ?? null)),
    vitals: pick(s.vitals), devices: pick(s.devices),
    doses: pick((s.doses || []).map((d) => ({ id: d.id, t: d.t, amount: d.amount, route: d.route }))),
    busy: s.busy ? { id: s.busy.id ?? null, left: round(s.busy.left) } : null,
    cBusy: pick(Object.fromEntries(Object.entries(s.cBusy || {}).map(([k, b]) => [k, { id: b?.id ?? null, left: b?.left }]))),
    log: (s.log || []).map((l) => (typeof l === "string" ? l : `${round(l.t)}|${l.text}`)),
    patient: pat,
  };
}

// ---- deterministic page --------------------------------------------------
async function openDeterministic(seed) {
  const { browser, page, consoleErrors } = await launch({ headless: true });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.addInitScript((sd) => {
    let a = sd >>> 0;
    Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    try { localStorage.clear(); } catch { /* storage may be unavailable */ }
  }, seed);
  // install() alone leaves the fake clock flowing in real time; pauseAt()
  // stops it, so only runFor() moves time and every run ticks identically.
  const T0 = new Date("2026-06-01T08:00:00Z");
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0);
  await page.goto(URL);
  return { browser, page, consoleErrors };
}

// React renders on MessageChannel tasks (not faked), so round trips through
// a MessageChannel let the render and its passive effects commit. Under CPU
// load one render can span several hops, so keep hopping until the state
// signature has been stable for 3 consecutive hops (minimum 3, maximum 60).
async function flush(page) {
  await page.evaluate(async () => {
    const hop = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
    const sig = () => { const s = window.__proximateTestGetState?.(); return s ? `${s.t}|${s.phase}|${(s.log || []).length}|${s.newUnit ? 1 : 0}` : ""; };
    let last = sig(), stable = 0;
    for (let i = 0; i < 60 && (i < 3 || stable < 3); i++) {
      await hop();
      const now = sig();
      stable = now === last ? stable + 1 : 0;
      last = now;
    }
  });
}
async function tick(page, ms = TICK_MS) { await page.clock.runFor(ms); await flush(page); }

async function until(page, pred, label, maxMs = 20000) {
  for (let el = 0; el <= maxMs; el += 200) {
    if (await page.evaluate(pred).catch(() => false)) return;
    await tick(page, 200);
  }
  throw new Error(`timed out waiting for ${label}`);
}
const phaseIs = (ph) => new Function(`return window.__proximateTestGetState?.()?.phase === ${JSON.stringify(ph)}`);

async function click(page, text, exact = false) {
  await page.getByText(text, { exact }).first().click({ timeout: 10000 });
  await flush(page);
}

// The same real click path verifyOpenBugsDec2026 uses to make a genuine
// character, driven on the fake clock.
async function freshCharacter(page) {
  await until(page, () => !!document.querySelector("button"), "first screen");
  await page.getByRole("button", { name: "Run a call", exact: true }).click(); await tick(page, 300);
  await click(page, "Continue"); await tick(page, 200);
  await click(page, "CONTINUE WITHOUT AI");
  await until(page, () => typeof window.__proximateTestGetState === "function", "test hooks");
  await click(page, "Go on shift"); await until(page, phaseIs("disclaimer"), "disclaimer");
  await click(page, "I understand"); await until(page, phaseIs("saves"), "saves");
  await click(page, "New save");
  // The disclaimer used to show a second time here; it no longer does (fixed 2026-12), so take either path.
  await until(page, () => ["disclaimer", "namesave"].includes(window.__proximateTestGetState?.()?.phase), "disclaimer 2 or namesave");
  if ((await getState(page)).phase === "disclaimer") { await click(page, "I understand"); }
  await until(page, phaseIs("namesave"), "namesave");
  await page.fill('input[placeholder="First"]', "Golden");
  await page.fill('input[placeholder="Last"]', "Trace");
  await click(page, "Start");
  await until(page, phaseIs("gmodePick"), "gmodePick");
}

// ---- one script ----------------------------------------------------------
async function runScript(sc) {
  const { browser, page, consoleErrors } = await openDeterministic(sc.seed);
  try {
    await freshCharacter(page);
    await setState(page, { ...sc.start });
    await flush(page);
    await until(page, phaseIs("scene"), "scene", 600000);
    const t0 = (await getState(page)).t;
    if (args.watch) await page.evaluate(() => {
      const si = window.setInterval, ci = window.clearInterval; window.__ivLog = [];
      let prev = window.__proximateTestGetState();
      window.setInterval = function (fn, ms, ...r) {
        const cur = window.__proximateTestGetState();
        const changed = Object.keys(cur).filter((k) => cur[k] !== prev[k] && k !== "t" && k !== "patient");
        window.__ivLog.push(`SET ${ms} at t=${cur.t} changed=${changed.slice(0, 12).join(",")}`);
        prev = cur; return si.call(window, fn, ms, ...r);
      };
      window.clearInterval = function (id) { window.__ivLog.push(`CLEAR at t=${window.__proximateTestGetState().t}`); return ci.call(window, id); };
    });
    const steps = [...(sc.steps || [])].sort((a, b) => a.at - b.at);
    const samples = [];
    const nTicks = Math.round(sc.seconds * 1000 / TICK_MS);
    const sampleEvery = Math.round(sc.sampleEvery * 1000 / TICK_MS);
    for (let i = 0; i <= nTicks; i++) {
      const el = i * TICK_MS / 1000;
      while (steps.length && steps[0].at <= el + 1e-9) {
        const st = steps.shift();
        if (st.set) await setState(page, st.set);
        if (st.setFn) await page.evaluate(st.setFn);
        if (st.click) await click(page, st.click, !!st.exact);
        if (st.hold) {
          // Press and hold (the drug modal's push bar): pointerdown, let the
          // game run for `ms` on the fake clock, pointerup. The game ticks
          // meanwhile, so those samples are taken inline.
          // The push bar's caption has varied ("Hold to push.", "Hold to push the plunger."): match the stem.
          const btn = page.getByText(st.hold, { exact: false }).first();
          await btn.dispatchEvent("pointerdown");
          for (let h = 0; h < st.ms; h += TICK_MS) { await tick(page); i++; if (i % sampleEvery === 0) samples.push({ el: i * TICK_MS / 1000, ...snapshot(await getState(page)) }); }
          await btn.dispatchEvent("pointerup").catch(() => {});
        }
        if (st.drag) {
          // Drag the plunger (the drug modal's SyringeDrag) from its left end to its right end over `ms` of
          // fake time, one pointer move per tick, so the push speed the game measures is the scripted one.
          const el = page.locator(`[aria-label="${st.drag}"]`).first();
          const bb = await el.boundingBox();
          const y = bb.y + bb.height / 2, x0 = bb.x + bb.width * 0.08, x1 = bb.x + bb.width * 0.92;
          await page.mouse.move(x0, y); await page.mouse.down();
          const n = Math.max(1, Math.round(st.ms / TICK_MS));
          for (let k = 1; k <= n; k++) {
            await page.mouse.move(x0 + ((x1 - x0) * k) / n, y);
            await tick(page); i++;
            if (i % sampleEvery === 0) samples.push({ el: i * TICK_MS / 1000, ...snapshot(await getState(page)) });
          }
          await page.mouse.up();
        }
        if (st.dump || args.dump) console.log(`  [${el}s] buttons: ${(await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.textContent.trim()).filter(Boolean))).join(" | ").slice(0, 1500)}`);
        await flush(page);
      }
      if (i % sampleEvery === 0) {
        const s = await getState(page);
        samples.push({ el, ...snapshot(s) });
      }
      if (i < nTicks) await tick(page);
    }
    if (args.watch) console.log((await page.evaluate(() => window.__ivLog)).join("\n"));
    if (args.buttons) console.log((await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.textContent.trim()).filter(Boolean))).join(" | "));
    const errors = consoleErrors.filter((e) => !/compatible GPU|WebGPU|Failed to load resource/i.test(e));
    return { name: sc.name, scen: sc.start.scen, seed: sc.seed, sceneT0: t0, samples, errors };
  } finally {
    await browser.close();
  }
}

// ---- compare -------------------------------------------------------------
function firstDiff(a, b, p = "") {
  if (a === b) return null;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return { path: p, a, b };
  if (Array.isArray(a) !== Array.isArray(b)) return { path: p, a: "array?", b: "array?" };
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const d = firstDiff(a[k], b[k], `${p}.${k}`);
    if (d) return d;
  }
  return null;
}
function compare(rec, now) {
  if (rec.samples.length !== now.samples.length) return { path: ".samples.length", a: rec.samples.length, b: now.samples.length };
  for (let i = 0; i < rec.samples.length; i++) {
    const d = firstDiff(rec.samples[i], now.samples[i]);
    if (d) return { el: rec.samples[i].el, ...d };
  }
  return null;
}

// ---- main ----------------------------------------------------------------
const chosen = SCRIPTS.filter((s) => !args.only || s.name === args.only);
if (!chosen.length) { console.error(`no script named ${args.only}`); process.exit(1); }
fs.mkdirSync(TRACE_DIR, { recursive: true });
let failed = 0;
for (const sc of chosen) {
  const t = Date.now();
  if (MODE === "record") {
    const tr = await runScript(sc);
    fs.writeFileSync(path.join(TRACE_DIR, `${sc.name}.json`), JSON.stringify(tr));
    console.log(`RECORDED ${sc.name} samples=${tr.samples.length} errors=${tr.errors.length} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
    if (tr.errors.length) { failed++; console.log(`  console: ${tr.errors.slice(0, 3).join(" | ")}`); }
  } else if (MODE === "selftest") {
    const a = await runScript(sc), b = await runScript(sc);
    const d = compare(a, b);
    if (d) {
      failed++; console.log(`NONDETERMINISTIC ${sc.name} at ${d.el}s ${d.path}: ${JSON.stringify(d.a)} vs ${JSON.stringify(d.b)}`);
      if (args.verbose) console.log(`  t A: ${a.samples.map((x) => x.t).join(" ")}\n  t B: ${b.samples.map((x) => x.t).join(" ")}`);
    }
    else console.log(`DETERMINISTIC ${sc.name} samples=${a.samples.length} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  } else {
    const file = path.join(TRACE_DIR, `${sc.name}.json`);
    if (!fs.existsSync(file)) { failed++; console.log(`MISSING ${sc.name}: run record first`); continue; }
    const rec = JSON.parse(fs.readFileSync(file, "utf8"));
    const now = await runScript(sc);
    const d = compare(rec, now);
    if (d) { failed++; console.log(`DIVERGED ${sc.name} at ${d.el}s ${d.path}: recorded ${JSON.stringify(d.a)} now ${JSON.stringify(d.b)}`); }
    else console.log(`MATCH ${sc.name} samples=${now.samples.length} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
    if (now.errors.length) { failed++; console.log(`  console: ${now.errors.slice(0, 3).join(" | ")}`); }
  }
}
console.log(`${chosen.length - failed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
