// verifyMonitorLogic.mjs: the 3D monitor/defibrillator's device logic (sim3d/equipment/monitorLogic.js),
// two-sided: each channel shows and sounds only with its sensor on and acquired, and is silent otherwise.
//   node src/scripts/verifyMonitorLogic.mjs
import { createMonitorLogic, hasPulse, beepHz, ecgSample, plethSample, SPO2_ACQUIRE_S, ECG_ACQUIRE_S, NIBP_CYCLE_S, SILENCE_S } from "../sim3d/equipment/monitorLogic.js";
import { createPartner, PARTNER_TASKS } from "../call/partner.js";

let failed = 0, passed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${extra}`); if (ok) passed++; else failed++; };
const zero = () => 1; // u = 1 makes the Box-Muller draw zero: no probe offset
const healthy = { hr: 72, spo2: 97, sbp: 124, dbp: 78, rhythm: "sinus", qrsWidth: 0.08 };
const run = (m, v, from, to, dt = 0.05) => { let f, beats = 0; for (let t = from; t < to - 1e-9; t += dt) { f = m.tick(t + dt, dt, v); beats += f.beats.length; } return { f, beats }; };

// Off: nothing at all, even with every sensor on.
{
  const m = createMonitorLogic({ rng: zero });
  m.attach("ecg", 0); m.attach("spo2", 0); m.attach("nibp", 0);
  const { f, beats } = run(m, healthy, 0, 20);
  check("powered off: dark screen, no tones", f.screen.on === false && beats === 0 && !f.audible);
}
// On with nothing attached: no channels, no numbers, no tones.
{
  const m = createMonitorLogic({ rng: zero }); m.power(true);
  const { f, beats } = run(m, healthy, 0, 20);
  check("no sensors: no channel drawn", !f.screen.ecg && !f.screen.spo2 && !f.screen.nibp && beats === 0 && f.alarms.length === 0);
  check("no sensors: nothing for the handoff", Object.keys(m.heardRecord()).length === 0);
}
// SpO2 probe: dashes until acquired, then the reading, tone per pulse.
{
  const m = createMonitorLogic({ rng: zero }); m.power(true); m.attach("spo2", 0);
  const early = run(m, healthy, 0, SPO2_ACQUIRE_S - 1);
  check("SpO2 before acquiring shows no number", early.f.screen.spo2 && early.f.screen.spo2.spo2 == null && early.beats === 0);
  const later = run(m, healthy, SPO2_ACQUIRE_S - 1, 60);
  check("SpO2 acquired shows the reading", later.f.screen.spo2.spo2 === "97" && later.f.screen.spo2.pr === "72");
  const expect = Math.round(72 * (60 - SPO2_ACQUIRE_S) / 60);
  check("one tone per pulse", Math.abs(later.beats - expect) <= 2, `${later.beats} vs ${expect}`);
  check("no ECG channel without electrodes", !later.f.screen.ecg && m.heardRecord().bp == null);
  check("pitch falls with saturation", beepHz(85) < beepHz(92) && beepHz(92) < beepHz(100));
  m.detach("spo2");
  const off = run(m, healthy, 60, 70);
  check("probe off: channel and tones gone", !off.f.screen.spo2 && off.beats === 0 && m.heardRecord().spo2 == null);
}
// SpO2 in arrest: no pleth, no number, no tone.
{
  const m = createMonitorLogic({ rng: zero }); m.power(true); m.attach("spo2", 0);
  const { f, beats } = run(m, { ...healthy, rhythm: "VF", hr: 0, sbp: 10, dbp: 5 }, 0, 30);
  check("pulseless: probe finds nothing", f.screen.spo2.spo2 == null && !f.screen.spo2.live && beats === 0);
  check("hasPulse two-sided", hasPulse(healthy) && !hasPulse({ ...healthy, rhythm: "asystole" }) && !hasPulse({ ...healthy, sbp: 30 }));
}
// ECG: rate appears after acquiring; asystole reads 0, VF reads dashes; QRS tone with no probe.
{
  const m = createMonitorLogic({ rng: zero }); m.power(true); m.attach("ecg", 0);
  const a = run(m, healthy, 0, ECG_ACQUIRE_S - 0.5);
  check("ECG settling: no rate yet", a.f.screen.ecg.hr == null && !a.f.screen.ecg.live);
  const b = run(m, healthy, ECG_ACQUIRE_S - 0.5, 30);
  check("ECG locked: rate shown, QRS tone", b.f.screen.ecg.hr === "72" && b.beats > 20);
  const c = run(m, { ...healthy, rhythm: "asystole", hr: 0, sbp: 0 }, 30, 40);
  check("asystole: rate 0, low-rate alarm, no tone", c.f.screen.ecg.hr === "0" && c.beats === 0 && c.f.alarms.some((x) => x.type === "hrLow") && c.f.audible);
  const d = run(m, { ...healthy, rhythm: "VF", hr: 0, sbp: 0 }, 40, 50);
  check("VF: rate not counted", d.f.screen.ecg.hr === "---" && d.beats === 0);
  check("screen never names a rhythm", !JSON.stringify(d.f.screen).match(/VF|fibril|asystole|sinus/i));
}
// Cuff: nothing until started, a reading after one cycle, failed cycle when pulseless, interval cycling.
{
  const m = createMonitorLogic({ rng: zero }); m.power(true);
  check("start with no cuff is refused", m.startNibp(0) != null);
  m.attach("nibp", 0);
  run(m, healthy, 0, 40);
  check("cuff on but never started: no pressure", m.state.nibp.reading == null && m.heardRecord().bp == null);
  m.startNibp(40);
  const mid = run(m, healthy, 40, 40 + NIBP_CYCLE_S - 1);
  check("inflating shows no number", mid.f.screen.nibp.inflating && mid.f.screen.nibp.reading == null);
  run(m, healthy, 40 + NIBP_CYCLE_S - 1, 40 + NIBP_CYCLE_S + 1);
  check("cycle lands the pressure", m.state.nibp.reading?.sys === 124 && m.heardRecord().bp === "124/78");
  m.startNibp(80);
  run(m, { ...healthy, sbp: 20, dbp: 10 }, 80, 80 + NIBP_CYCLE_S + 1);
  check("no pulse: the cycle fails", m.state.nibp.reading?.failed === true && m.heardRecord().bp == null);
  m.setCycle(5);
  run(m, healthy, 120, 120 + 5 * 60 + NIBP_CYCLE_S + 2, 0.5);
  check("interval cycles on its own", m.state.nibp.reading?.sys === 124);
}
// Alarms and silence: silenced for the pause, sounds again after it, and a cleared alarm resets.
{
  const m = createMonitorLogic({ rng: zero }); m.power(true); m.attach("spo2", 0);
  const low = { ...healthy, spo2: 82 };
  const a = run(m, low, 0, 10);
  check("low SpO2 alarms", a.f.alarms.some((x) => x.type === "spo2Low") && a.f.audible);
  m.silence(10, a.f.alarms);
  const b = run(m, low, 10, 20);
  check("silenced: alarm shown, not sounded", b.f.alarms.length > 0 && !b.f.audible && b.f.screen.paused > 0);
  const c = run(m, low, 20, 10 + SILENCE_S + 1, 0.5);
  check("audio pause runs out", c.f.audible);
  const d = run(m, healthy, 140, 150);
  check("normal reading: no alarm", d.f.alarms.length === 0 && !d.f.audible);
}
// Waveforms: finite, flat in asystole, chaotic in VF.
{
  const s = (r) => Array.from({ length: 200 }, (_, i) => ecgSample(r, { phase: (i / 200), t: i * 0.004, hr: 72 }));
  const range = (a) => Math.max(...a) - Math.min(...a);
  check("waveforms finite", [..."x"].every(() => ["sinus", "VF", "VT", "asystole", "afib", "flutter", "chb", "torsades", "svt"].every((r) => s(r).every(Number.isFinite))));
  check("asystole is nearly flat, sinus has a QRS", range(s("asystole")) < 0.1 && range(s("sinus")) > 0.8);
  check("pleth in 0..1", Array.from({ length: 50 }, (_, i) => plethSample(i / 50)).every((x) => x >= 0 && x <= 1.2));
}
// The partner fetch task: ordered, busy while out, finished only by the scene.
{
  const state = { doses: [], devices: {}, vitals: {} };
  const p = createPartner({ state, rng: () => 0.99 });
  check("fetch task is listed", PARTNER_TASKS.some((t) => t.id === "fetchMonitor" && t.fetch));
  const r = p.order("fetchMonitor");
  check("fetch accepted", /monitor/i.test(r.say) && p.job?.task.fetch);
  check("busy while fetching", /busy/i.test(p.refusal("assessPupils") ?? ""));
  check("time alone does not finish it", p.tick(1e6, true) === null && !!p.job);
  const done = p.fetched();
  check("scene finishes it", /here/i.test(done?.say ?? "") && !p.job && p.fetched() === null);
}
// No em dashes in what the player reads.
{
  const src = (await import("node:fs")).readFileSync(new URL("../sim3d/equipment/monitor.js", import.meta.url), "utf8")
    + (await import("node:fs")).readFileSync(new URL("../sim3d/equipment/monitorLogic.js", import.meta.url), "utf8");
  const strings = src.match(/"[^"\n]*"|`[^`\n]*`/g) ?? [];
  check("no em dashes in strings", !strings.some((x) => x.includes("\u2014")));
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
