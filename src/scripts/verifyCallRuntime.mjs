// verifyCallRuntime.mjs: the framework-free call runtime (src/call/callRuntime.js).
// Covers the device acquire delay, the measured record aging and going stale, the
// auto cuff, phase continuity, a two-sided naloxone check, and the rule that the
// handoff can only contain what was measured.
//   node src/scripts/verifyCallRuntime.mjs
import { createCallRuntime, ACQUIRE_S } from "../call/callRuntime.js";
import { activePatient } from "../physiology.js";
import { STALE } from "../scope.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

function mulberry32(a) {
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const make = (seed = 1, scen = "od") => createCallRuntime({ scen, rng: mulberry32(seed) });
const run = (rt, sec, dt = 0.1) => { for (let i = 0; i < Math.round(sec / dt); i++) rt.step(dt); };
const copy = (o) => JSON.stringify(o);

// 1. Nothing attached: nothing is measured, and nothing alarms.
{
  const rt = make();
  run(rt, 30);
  check("nothing attached measures nothing", Object.keys(rt.observed()).length === 0 && rt.alarms().length === 0,
    `keys ${Object.keys(rt.observed()).length}, alarms ${rt.alarms().length}`);
}

// 2. The oximeter needs its acquire time before it reads.
{
  const rt = make();
  rt.attach("pulseox");
  run(rt, ACQUIRE_S.pulseox - 2);
  const early = rt.observed()["SpO₂"];
  run(rt, 4);
  const o = rt.observed()["SpO₂"];
  const shown = o ? parseInt(o.value, 10) : null;
  check("oximeter shows nothing while acquiring", !early, `after ${ACQUIRE_S.pulseox - 2} s: ${early?.value ?? "none"}`);
  check("oximeter reads the engine saturation once acquired",
    !!o && Math.abs(shown - rt.vitals.spo2) <= 1 && o.ageSec <= 1, `${o?.value} vs engine ${rt.vitals.spo2}%, age ${o?.ageSec}`);
}

// 3. Detaching stops the updates; the last reading ages and goes stale.
{
  const rt = make();
  rt.attach("pulseox");
  run(rt, 10);
  rt.detach("pulseox");
  run(rt, 10);
  const aged = rt.observed()["SpO₂"];
  run(rt, STALE);
  const old = rt.observed()["SpO₂"];
  check("a detached device's reading stays and ages", !!aged && aged.ageSec >= 9 && !aged.stale, `age ${aged?.ageSec}`);
  check("an old reading is marked stale", !!old && old.stale === true, `age ${old?.ageSec} s, limit ${STALE}`);
}

// 4. Naloxone, two sided: the engine's respiratory rate recovers when it is given
//    and does not when it is not. Repeated trials, because patient traits are drawn.
{
  let better = 0; const trials = 5; const rrs = [];
  let quietOk = true; const quiet = [];
  for (let seed = 1; seed <= trials; seed++) {
    const ctrl = make(seed), tx = make(seed);
    run(ctrl, 60); run(tx, 60);
    tx.give("naloxone_in", 4);
    run(ctrl, 240); run(tx, 240);
    rrs.push(`${ctrl.vitals.spo2}->${tx.vitals.spo2}`);
    // Measured, 2026-12-15: 4 mg intranasal naloxone on `od` took the engine's respiratory RATE
    // from 11.0 to 13.0 by 240 s, every seed, and the rate was what this checked.
    //
    // Re-measured 2026-12-22, after airway patency became continuous state (physio/
    // airwayPatency.js): the rate is no longer the sign of recovery on this patient, because the
    // UNTREATED one is now tachypneic in his own right. His pharynx falls shut as he goes under,
    // he hypoventilates by VOLUME, and his own CO2 drives his rate up to the same 13 the reversed
    // patient reaches — so rate separates the two arms by nothing. What the reversal is worth
    // shows where the hypoventilation was: saturation 82-86% untreated against 98% reversed, every
    // seed. Same two-sided question, measured where the engine now answers it.
    if (tx.vitals.spo2 >= ctrl.vitals.spo2 + 6) better++;
    quiet.push(String(ctrl.vitals.spo2));
    if (!(ctrl.vitals.spo2 < 95)) quietOk = false;
  }
  check("naloxone brings the saturation back up", better >= 4, `${better}/${trials}  ${rrs.join(" ")}`);
  check("without naloxone it stays down", quietOk, `control SpO2 ${quiet.join(" ")}`);
}

// 5. A phase change keeps the same patient and the same clock.
{
  const rt = make();
  run(rt, 5);
  const p = activePatient(rt.s), t = rt.s.t;
  rt.setPhase("transport");
  run(rt, 1);
  check("phase change does not restart the patient or the clock",
    activePatient(rt.s) === p && Math.abs(rt.s.t - (t + 1)) < 1e-6, `t ${t} -> ${rt.s.t}`);
}

// 6. The automated cuff cycles and logs an approximate pressure.
{
  const rt = make();
  rt.attach("bpcuff");
  rt.s.autoBPEvery = 1;
  run(rt, 31);
  const bp = rt.s.vitals["BP (R)"];
  const line = rt.s.log.find((l) => l.text.startsWith("Auto-cuff:"));
  check("the auto cuff lands a pressure", !!bp && /^\d+\/\d+$/.test(bp.value), bp?.value ?? "none");
  check("the auto cuff says it is approximate", !!line, line?.text ?? "no log line");
}

// 7. The handoff carries measurements and findings, and nothing else.
{
  const rt = make();
  rt.attach("pulseox");
  run(rt, 20);
  rt.note("pupils", "Pupils pinpoint, equal, sluggish to light.");
  rt.give("naloxone_in", 4);
  const { text } = rt.handoff();
  const empty = make().handoff().text;
  check("handoff reports what was measured", text.includes("SpO₂") && text.includes("Pupils pinpoint"), text.replace(/\n/g, " | "));
  check("handoff reports the dose", /Gave naloxone_in 4 mg at \d+:\d\d/.test(text));
  check("handoff claims no reading from a device that was never on", !/\bHR\b/.test(text), text.replace(/\n/g, " | "));
  check("handoff with nothing measured says so", empty.includes("No vitals measured."), empty);
  check("no em dash in the handoff", !text.includes("—") && !empty.includes("—"));
}

// 8. The debrief carries the events and the engine's own outcome view.
{
  const rt = make();
  rt.attach("pulseox");
  run(rt, 12);
  rt.give("naloxone_in", 4);
  const d = rt.debrief();
  check("debrief lists the events", d.events.length >= 2 && d.events.every((e) => typeof e.t === "number"), `${d.events.length} events`);
  check("debrief counts what was measured", d.measured >= 1, `${d.measured} readings`);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
