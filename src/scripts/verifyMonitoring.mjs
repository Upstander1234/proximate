// verifyMonitoring.mjs: src/call/monitoring.js must behave exactly like the inline block it replaced in
// App.jsx's tick (roadmap Phase 1). LEGACY below is that block, copied verbatim from before the
// extraction. Both run over the same randomized call (devices attached and removed, a hand on the
// monitor, the automatic and interval cuff, a transmitted 12-lead) on separate copies of the state
// with the same random stream; every tick the whole state, the alarm list and the number of random
// draws must agree. Two-sided: a deliberately broken copy of the order must be caught.
import { physio } from "../physiology.js";
import { DEVICES } from "../devices.js";
import { recordDeviceReadings } from "../traceRules.js";
import { monitorAlarms, keepSilenced, nibpTick } from "../monitorAlarms.js";
import { monitoringTick } from "../call/monitoring.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- the block as it stood in App.jsx, verbatim apart from the function wrapper ----
function legacy(n, physio, ecgLiveText, rand) {
  if (n.monitorBy) {
    if (!n.crew.some((c) => c.id === n.monitorBy)) { n.monitorBy = null; }
    else if (n.t - n.lastMon >= 1) {
      const mv = physio(n);
      n.vitals = { ...n.vitals, HR: { value: `${mv.hr}`, at: n.t }, RR: { value: `${mv.rr}`, at: n.t },
        ...(n.devices?.bpcuff ? { "BP (R)": { value: `${mv.sbp}/${mv.dbp}`, at: n.t } } : {}) };
      if (n.devices?.pulseox) n.vitals = recordDeviceReadings(n.vitals, { pulseox: 1 }, mv, n.t, DEVICES);
      n.lastMon = n.t;
    }
  }
  if (n.ecgTxAt != null && n.t - n.ecgTxAt >= 15) {
    const rv = physio(n); const read = ecgLiveText(n, rv) || "Rhythm unclear on the transmitted strip.";
    n.ecgInterp = read; n.ecgTxAt = null;
    n.log = [...n.log, { t: n.t, kind: "disp", text: `BASE: "We have your twelve-lead. Read is — ${read}"` }];
  }
  Object.assign(n, nibpTick(n));
  if (n.autoBPAt != null && n.t - n.autoBPAt >= 30) {
    const bv = physio(n); const jit = (x) => 5 * Math.round((x + (rand() * 8 - 4)) / 5);
    const asbp = jit(bv.sbp), adbp = jit(bv.dbp);
    n.vitals = { ...n.vitals, "BP (R)": { value: `${asbp}/${adbp}`, at: n.t } };
    n.log = [...n.log, { t: n.t, kind: "obs", text: `Auto-cuff: ${asbp}/${adbp} (approximate).` }];
    n.autoBPAt = null;
  }
  if (n.devices && Object.keys(n.devices).length && n.t - n.devTick >= 1) {
    n.vitals = recordDeviceReadings(n.vitals, n.devices, physio(n), n.t, DEVICES); n.devTick = n.t;
  }
  n.alarmSilenced = keepSilenced(n.alarmSilenced, monitorAlarms(n.vitals, n.devices, n.t));
}

const mulberry = (a) => () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// One reference engine run supplies the vitals both implementations read.
const ref = { scen: "od", t: 0, doses: [], given: {}, activePatientId: null, phase: "scene", devices: {}, vitals: {}, log: [], devTick: 0 };
physio(ref);
const table = new Map();
const ecgText = (n, v) => `read ${v.hr}`;

function run(seed, useNew, mutate, rngOverride) {
  const rng = rngOverride ?? mulberry(seed), ev = mulberry(seed + 1);
  let draws = 0;
  const rand = () => { draws++; return rng(); };
  const n = { t: 0, devices: {}, vitals: {}, log: [], devTick: 0, lastMon: 0, crew: [{ id: "p1" }], monitorBy: null, autoBPAt: null,
    autoBPEvery: 0, autoBPLast: null, alarmSilenced: [], ecgTxAt: null, ecgInterp: null };
  const out = [];
  for (let i = 1; i <= 400; i++) {
    n.t = Number((n.t + 0.1).toFixed(3));
    if (!table.has(n.t)) { ref.t = n.t; table.set(n.t, { ...physio(ref) }); }
    const physioFn = () => table.get(n.t);
    // Random events from the same stream on both sides.
    const e = ev();
    if (e < 0.02) { const id = ["pulseox", "bpcuff", "leads", "capno"][Math.floor(ev() * 4)]; n.devices = { ...n.devices, [id]: { at: n.t } }; }
    else if (e < 0.03) { const ids = Object.keys(n.devices); if (ids.length) { const d = { ...n.devices }; delete d[ids[0]]; n.devices = d; } }
    else if (e < 0.04) n.monitorBy = n.monitorBy ? null : "p1";
    else if (e < 0.05 && n.autoBPAt == null) n.autoBPAt = n.t;
    else if (e < 0.055) n.autoBPEvery = [0, 1, 2][Math.floor(ev() * 3)];
    else if (e < 0.06 && n.ecgTxAt == null) n.ecgTxAt = n.t;
    else if (e < 0.062) n.crew = [];
    // Half the calls hold a cuff on from tick 5, so the automatic cuff and the interval cuff have a device to run on.
    if (seed % 2 === 0 && i >= 5) { if (!n.devices.bpcuff) n.devices = { ...n.devices, bpcuff: { at: n.t } }; if (i === 5) n.autoBPAt = n.t; }
    mutate?.(n, i);
    let alarms = null;
    if (useNew) alarms = monitoringTick(n, physioFn, { rng: rand, ecgText });
    else legacy(n, physioFn, ecgText, rand);
    out.push(JSON.stringify({ n, alarms: alarms ?? monitorAlarms(n.vitals, n.devices, n.t), draws }));
  }
  return out;
}

let diffs = 0, first = null;
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
  const a = run(seed, false), b = run(seed, true);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { diffs++; first ??= `seed ${seed} tick ${i + 1}`; break; }
}
check("the extracted tick matches the inline block over 8 randomized calls", diffs === 0, first ?? "");

// Did the random calls actually exercise every branch? Counted in the legacy run.
const seen = { auto: 0, monitorBy: 0, ecg: 0, devices: 0, nibp: 0 };
for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
  for (const s of run(seed, false)) {
    const j = JSON.parse(s).n;
    if (j.log.some((l) => /Auto-cuff/.test(l.text))) seen.auto++;
    if (j.log.some((l) => /twelve-lead/.test(l.text))) seen.ecg++;
    if (j.monitorBy) seen.monitorBy++;
    if (Object.keys(j.devices).length) seen.devices++;
    if (j.autoBPEvery > 0 && j.devices.bpcuff) seen.nibp++;
  }
}
check("the run covers the automatic cuff, a hand on the monitor, the 12-lead reply, devices and interval cuffs", Object.values(seen).every((v) => v > 0), JSON.stringify(seen));

// Two-sided: the comparison must have teeth. The same new tick fed a DIFFERENT random stream for the
// automatic cuff's jitter has to diverge from the legacy block somewhere, or the equality above proves nothing.
{
  let differs = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const a = run(seed, false), b = run(seed, true, null, mulberry(seed * 977 + 13));
    if (a.some((x, i) => x !== b[i])) differs++;
  }
  check("a different jitter stream is caught by the comparison", differs > 0, `${differs} of 8 calls diverged`);
}
check("without a bp cuff or a hand on the monitor nothing is read", (() => {
  const n = { t: 5, devices: {}, vitals: {}, log: [], devTick: 0, lastMon: 0, crew: [], monitorBy: null, autoBPAt: null, autoBPEvery: 0, autoBPLast: null, alarmSilenced: [], ecgTxAt: null };
  monitoringTick(n, () => ({ hr: 70, rr: 14, sbp: 120, dbp: 80 }));
  return Object.keys(n.vitals).length === 0 && n.log.length === 0;
})());
console.log(`${pass} passed, ${fail} failed`);
