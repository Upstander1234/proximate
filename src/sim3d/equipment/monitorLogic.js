// monitorLogic.js: what the portable monitor/defibrillator knows, with no Babylon and no audio in
// it, so src/scripts/verifyMonitorLogic.mjs can run it in Node. The device only knows what its own
// sensors pick up: an SpO2 probe, an automatic (oscillometric) cuff and ECG electrodes. Nothing it
// shows or sounds is read from the physiology unless the matching sensor is on and has acquired.
//
// The engine vitals it reads (`v`, the patient runtime's `vitals`): spo2, hr, sbp, dbp, rhythm,
// qrsWidth. It never writes to them. Alarm limits and silence rules are the 2D game's own
// (monitorAlarms.js); the probe's per-attachment offset is the same one the finger oximeter uses
// (call/measurement/biases.js).
import { monitorAlarms, alarmAudible, keepSilenced, silenceAlarms } from "../../monitorAlarms.js";
import { oximeterOffset, oximeterReading } from "../../call/measurement/biases.js";

/** Seconds from probe on to the first number: the same as the finger oximeter (sceneUi.js). */
export const SPO2_ACQUIRE_S = 6;
/** Seconds from electrodes on to a trace with a counted rate: [A] no anchor, a few beats to lock. */
export const ECG_ACQUIRE_S = 3;
/** One oscillometric adult cycle, inflate and step down: [A] typical adult cycle 20 to 40 s. */
export const NIBP_CYCLE_S = 30;
/** Audio pause on the silence key: [A] two minutes is the common default on transport monitors. */
export const SILENCE_S = 120;
/** Seconds from the capnography line on to a waveform: [A] the sidestream delay, a few seconds. */
export const CAPNO_ACQUIRE_S = 3;
/**
 * A pulse oximeter and an oscillometric cuff both need pulsatile flow. Below this systolic pressure
 * the probe finds no pleth and the cuff fails its cycle. [approximation] no engine threshold exists;
 * oximeters typically lose signal at very low perfusion.
 */
export const PERFUSION_MIN_SBP = 50;
/** Rhythms with no mechanical output, whatever the engine's hr field says. */
const PULSELESS = new Set(["VF", "vf", "vfib", "asystole", "pea", "torsades"]);
const DISORGANIZED = new Set(["VF", "vf", "vfib"]);

export const SENSORS = ["ecg", "spo2", "nibp", "pads", "capno"];

/** True when the patient's own heart is moving blood (what a probe or cuff can detect). */
export function hasPulse(v) {
  if (!v || PULSELESS.has(v.rhythm)) return false;
  return (v.hr ?? 0) > 0 && (v.sbp ?? 0) >= PERFUSION_MIN_SBP;
}

/**
 * Pitch of the per-pulse tone. Falls a half step for each 2 percent of saturation below 100
 * [gameplay]: monitors lower the pitch with saturation so a falling number is heard without looking.
 */
export function beepHz(spo2) {
  const s = Math.max(50, Math.min(100, spo2 ?? 100));
  return 880 * Math.pow(2, -(100 - s) / 24);
}

export function createMonitorLogic({ rng = Math.random } = {}) {
  const st = {
    on: false,
    attached: { ecg: null, spo2: null, nibp: null }, // time attached, or null
    spo2Offset: 0,
    nibp: { running: null, every: 0, last: null, reading: null },
    readings: {},     // measured record in the 2D format: key -> { value, at }
    silenced: [], silencedAt: null,
    beat: 0, atrial: 0, // phases 0..1 for the trace and tone
    // Capnography breaths: the phase of the patient's own breath, or the bag's last squeezes.
    breath: 0, bag: { squeezing: false, exhaleAt: null, starts: [] },
  };

  function attach(id, t) {
    if (!SENSORS.includes(id) || st.attached[id] != null) return false;
    st.attached[id] = t;
    if (id === "spo2") st.spo2Offset = oximeterOffset(rng);
    return true;
  }
  function detach(id) {
    if (st.attached[id] == null) return false;
    st.attached[id] = null;
    if (id === "nibp") st.nibp = { running: null, every: 0, last: null, reading: null };
    // A sensor taken off stops reporting; its stale number is cleared from the screen.
    // HR stays while either the electrodes or the pads are still picking the rhythm up.
    const keys = { ecg: st.attached.pads != null ? [] : ["HR"], pads: st.attached.ecg != null ? [] : ["HR"],
      spo2: ["SpO₂", "PR"], nibp: ["BP (R)"], capno: ["EtCO₂", "RR"] }[id];
    for (const k of keys) delete st.readings[k];
    return true;
  }
  const acquired = (id, t, need) => st.on && st.attached[id] != null && t - st.attached[id] >= need;

  /** Start one cuff cycle now. Returns a refusal string or null. */
  function startNibp(t) {
    if (!st.on) return "The screen is dark.";
    if (st.attached.nibp == null) return "No cuff is connected.";
    if (st.nibp.running != null) return null;
    st.nibp.running = t;
    return null;
  }
  function setCycle(min) { st.nibp.every = min; }
  function silence(t, alarms) { st.silenced = silenceAlarms(alarms); st.silencedAt = t; }
  function power(on) {
    st.on = on;
    if (!on) { st.readings = {}; st.nibp.running = null; st.silenced = []; st.silencedAt = null; }
  }

  /**
   * Advance by dt seconds at time t with the engine's vitals v. Returns the frame:
   * { beats: [{ kind: "pulse"|"qrs", hz }], alarms, audible, screen }.
   */
  /**
   * `bag` is { squeezing } while somebody is bagging, else null: the capnograph then follows the
   * squeezes, since those are the breaths passing the sensor.
   */
  function tick(t, dt, v, { bag = null } = {}) {
    const out = { beats: [], alarms: [], audible: false };
    if (!st.on) { out.screen = screen(t, v); return out; }
    const pulse = hasPulse(v);
    const hr = Math.max(0, v?.hr ?? 0);
    // The heart's own phase, so trace and tone stay on the same beat.
    const prev = st.beat;
    st.beat = (st.beat + dt * hr / 60) % 1;
    const beatNow = hr > 0 && (st.beat < prev || dt * hr / 60 >= 1);
    st.atrial = (st.atrial + dt * 80 / 60) % 1; // complete heart block: atria at their own rate

    const ecgOk = acquired("ecg", t, ECG_ACQUIRE_S) || acquired("pads", t, ECG_ACQUIRE_S);
    const spo2Ok = acquired("spo2", t, SPO2_ACQUIRE_S);
    if (ecgOk) {
      const rate = DISORGANIZED.has(v?.rhythm) ? "---" : v?.rhythm === "asystole" ? "0" : `${Math.round(hr)}`;
      st.readings.HR = { value: rate, at: t };
    }
    if (spo2Ok && pulse && v?.spo2 != null) {
      st.readings["SpO₂"] = { value: `${oximeterReading(v.spo2, st.spo2Offset)}`, at: t };
      st.readings.PR = { value: `${Math.round(hr)}`, at: t };
    } else if (spo2Ok) {
      // Searching: the probe is on but finds no pulsatile signal. The old number goes.
      delete st.readings["SpO₂"]; delete st.readings.PR;
    }
    if (beatNow && !DISORGANIZED.has(v?.rhythm) && v?.rhythm !== "asystole") {
      if (spo2Ok && pulse) out.beats.push({ kind: "pulse", hz: beepHz(oximeterReading(v.spo2, st.spo2Offset)) });
      else if (ecgOk) out.beats.push({ kind: "qrs", hz: 880 });
    }
    // Capnography: breaths past the line, from the bag if somebody is bagging, else the patient's own.
    const rr = Math.max(0, v?.rr ?? 0), b = st.bag;
    st.breath = (st.breath + dt * rr / 60) % 1;
    if (bag) {
      if (b.squeezing && !bag.squeezing) { b.exhaleAt = t; b.starts = [...b.starts, t].slice(-5); }
      b.squeezing = !!bag.squeezing;
    } else { b.squeezing = false; b.exhaleAt = null; b.starts = []; }
    const capnoOk = acquired("capno", t, CAPNO_ACQUIRE_S);
    if (capnoOk) {
      const last = b.starts[b.starts.length - 1];
      const bagRr = b.starts.length > 1 && t - last < 15
        ? Math.round(60 * (b.starts.length - 1) / (last - b.starts[0])) : b.starts.length && t - last < 15 ? null : 0;
      const shownRr = bag ? bagRr : Math.round(rr);
      const co2 = shownRr === 0 ? 0 : Math.round(v?.etco2 ?? 0);
      st.readings.RR = { value: shownRr == null ? "--" : `${shownRr}`, at: t };
      st.readings["EtCO₂"] = { value: `${co2}`, at: t };
    }
    // The cuff.
    const n = st.nibp;
    if (st.attached.nibp != null) {
      if (n.running == null && n.every > 0 && (n.last == null || t - n.last >= n.every * 60)) n.running = t;
      if (n.running != null && t - n.running >= NIBP_CYCLE_S) {
        n.last = t; n.running = null;
        if (pulse && v?.sbp != null) {
          const sys = Math.round(v.sbp), dia = Math.round(v.dbp ?? v.sbp * 0.6);
          n.reading = { sys, dia, map: Math.round(dia + (sys - dia) / 3), at: t };
          st.readings["BP (R)"] = { value: `${sys}/${dia}`, at: t };
        } else {
          n.reading = { failed: true, at: t };
          delete st.readings["BP (R)"];
        }
      }
    }
    const devices = { leads: ecgOk ? 1 : 0, pulseox: spo2Ok ? 1 : 0, bpcuff: st.attached.nibp != null ? 1 : 0, capno: capnoOk ? 1 : 0 };
    // A cuff reading is held until the next cycle, so it never goes stale on the monitor's own terms.
    out.alarms = monitorAlarms(st.readings, devices, t, 1e9);
    if (st.silencedAt != null && t - st.silencedAt >= SILENCE_S) { st.silenced = []; st.silencedAt = null; }
    st.silenced = keepSilenced(st.silenced, out.alarms);
    out.audible = alarmAudible(out.alarms, st.silenced);
    out.screen = screen(t, v, out.alarms);
    return out;
  }

  /** What the screen draws: only channels with a sensor on, numbers only once acquired. */
  function screen(t, v, alarms = []) {
    if (!st.on) return { on: false };
    const r = st.readings;
    const electrodes = st.attached.ecg != null, pads = st.attached.pads != null;
    const ecg = electrodes || pads ? { live: acquired("ecg", t, ECG_ACQUIRE_S) || acquired("pads", t, ECG_ACQUIRE_S),
      lead: electrodes ? "II" : "PADS", hr: r.HR?.value ?? null } : null;
    const capno = st.attached.capno != null
      ? { live: acquired("capno", t, CAPNO_ACQUIRE_S), etco2: r["EtCO₂"]?.value ?? null, rr: r.RR?.value ?? null } : null;
    const spo2 = st.attached.spo2 != null
      ? { live: acquired("spo2", t, SPO2_ACQUIRE_S) && hasPulse(v), spo2: r["SpO₂"]?.value ?? null, pr: r.PR?.value ?? null } : null;
    const nibp = st.attached.nibp != null
      ? { inflating: st.nibp.running != null, reading: st.nibp.reading, every: st.nibp.every } : null;
    const paused = st.silencedAt != null ? Math.max(0, Math.ceil(SILENCE_S - (t - st.silencedAt))) : null;
    return { on: true, ecg, spo2, nibp, capno, alarms: alarms.map((a) => a.label.replace("₂", "2")), paused };
  }

  return {
    state: st, attach, detach, startNibp, setCycle, silence, power, tick,
    get on() { return st.on; },
    isAttached: (id) => st.attached[id] != null,
    /** Readings in the handoff's keys (sceneUi.heard): spo2, pr, hr, bp. */
    heardRecord() {
      const r = st.readings, out = {};
      if (r["SpO₂"]) out.spo2 = r["SpO₂"].value;
      if (r.PR) out.pr = r.PR.value;
      if (r["BP (R)"]) out.bp = r["BP (R)"].value;
      if (r["EtCO₂"]) out.etco2 = r["EtCO₂"].value;
      return out;
    },
  };
}

// ---- ECG trace -----------------------------------------------------------------------------
const g = (x, mu, sd) => Math.exp(-((x - mu) * (x - mu)) / (2 * sd * sd));

/**
 * One sample of lead II in millivolts. `phase` is the ventricular beat phase (0..1, QRS near 0.1),
 * `atrial` the free-running atrial phase (complete heart block), `t` seconds (for fibrillation),
 * `hr` beats a minute, `qrs` QRS width in seconds. Shapes are drawn from the rhythm the engine
 * reports; the device does not name it. `gains` scales the P, QRS and T waves when the limb wires
 * are on the wrong limbs (twelveLeadElectrodes.js monitorGains).
 */
export function ecgSample(rhythm, { phase = 0, atrial = 0, t = 0, hr = 75, qrs = 0.08, noise = 0, gains = null } = {}) {
  const { p: kp, qrs: kq, t: kt } = gains ?? { p: 1, qrs: 1, t: 1 };
  const rr = 60 / Math.max(hr, 1);           // seconds per beat
  const s = phase * rr;                       // seconds into this beat
  const w = Math.max(0.06, qrs);
  const complex = (amp = 1) => kq * amp * (-0.12 * g(s, 0.16 - w * 0.35, w * 0.12) + 1.1 * g(s, 0.16, w * 0.16) - 0.25 * g(s, 0.16 + w * 0.4, w * 0.14))
    + kt * 0.3 * g(s, 0.16 + 0.12 + w * 2.2, 0.045);
  const pWave = (at) => kp * 0.14 * g(s, at, 0.022);
  const wander = 0.03 * Math.sin(t * 1.7) + noise;
  switch (rhythm) {
    case "asystole": return wander * 0.6;
    case "VF": case "vf": case "vfib":
      return kq * (0.35 * Math.sin(t * 31) + 0.22 * Math.sin(t * 23.7 + 1) + 0.12 * Math.sin(t * 41.3 + 2) * (0.6 + 0.4 * Math.sin(t * 2.1))) + wander;
    case "VT": return kq * Math.sin(phase * Math.PI * 2 - 1) * (0.7 + 0.3 * Math.cos(phase * Math.PI * 2)) + wander;
    case "torsades": return kq * Math.sin(phase * Math.PI * 2) * (0.25 + 0.75 * Math.abs(Math.sin(t * 0.9))) + wander;
    case "afib": return complex() + kp * (0.05 * Math.sin(t * 38) + 0.04 * Math.sin(t * 51 + 1)) + wander;
    case "flutter": return complex() + kp * 0.12 * (((t * 5) % 1) * 2 - 1) + wander;
    case "svt": case "junctional": return complex() + wander;
    case "chb": {
      const pa = atrial * 0.75; // seconds into the atrial cycle at 80 a minute
      return complex() + kp * 0.14 * g(pa, 0.05, 0.022) + wander;
    }
    default: return complex() + pWave(0.16 - 0.14) + wander; // P about 140 ms ahead of the QRS
  }
}

/** Pleth: a systolic upstroke with a dicrotic notch, 0..1. */
export function plethSample(phase) {
  const p = (phase + 0.85) % 1;
  return Math.max(0, 0.95 * g(p, 0.22, 0.07) + 0.35 * g(p, 0.42, 0.08) + 0.08 * (1 - p));
}

/**
 * The capnogram, 0..1 of the end-tidal value. A spontaneous breath by its phase (0..1, inspiration
 * first 40%); a bagged one by the seconds since the squeeze was let go (null before the first).
 */
export function capnoSample(phase) {
  if (phase < 0.4) return phase < 0.04 ? 1 - phase / 0.04 : 0;      // fresh gas: back to zero
  const x = (phase - 0.4) / 0.6;
  return x < 0.12 ? (x / 0.12) * 0.88 : 0.88 + 0.12 * ((x - 0.12) / 0.88); // upstroke, plateau
}
export function bagCapnoSample(squeezing, sinceRelease) {
  if (squeezing || sinceRelease == null || sinceRelease > 4) return 0;
  return sinceRelease < 0.25 ? (sinceRelease / 0.25) * 0.88 : Math.min(1, 0.88 + 0.06 * (sinceRelease - 0.25));
}

/**
 * Lead II with the pacer running. `pacePhase` is the pacer's own cycle: a spike at 0.1. When the
 * stimulus captures, a wide complex with an opposite T follows every spike; when it does not, the
 * spikes march over whatever rhythm is there.
 */
export function pacedSample(base, { pacePhase, rate = 70, captured }) {
  const s = pacePhase * (60 / rate);
  const spike = Math.abs(s - 0.1) < 0.008 ? 0.9 : 0;
  if (!captured) return base + spike;
  return spike + 0.95 * g(s, 0.18, 0.04) - 0.4 * g(s, 0.45, 0.07);
}
