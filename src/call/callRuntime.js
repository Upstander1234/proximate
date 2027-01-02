// callRuntime.js: the call loop with no framework around it, for the 3D mode
// (proposal 6.1). It runs the same physiology engine on the same fixed 0.1 s step
// as the 2D game, and measures vitals through the 2D game's own device table and
// monitor rules, so both modes report the same numbers from the same patient.
//
// What it is not: it holds no scene, no DOM and no React state. The host loop
// calls step(dt) and the player's actions; everything the player can see comes
// back through observed(), alarms() and the event list.
import { physio, activePatient, giveDose, outcomeReport } from "../physiology.js";
import { DEVICES } from "../devices.js";
import { monitoringTick } from "./monitoring.js";
import { STALE } from "../scope.js";
import { STEP_S, runFixedSteps } from "./gameLoop.js";

/**
 * How long a device takes before its first reading, in seconds.
 * Approximation: a pulse oximeter averages several pulses before it will show a
 * saturation, about 5 to 10 s on common units. There is no single published
 * anchor for 6 s. Every other device here reads as soon as it is attached.
 */
export const ACQUIRE_S = { pulseox: 6 };

const fmt = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function createCallRuntime({ scen, t0 = 0, rng = Math.random } = {}) {
  const s = {
    scen, t: t0, doses: [], given: {}, activePatientId: null, phase: "scene",
    devices: {}, vitals: {}, log: [], devTick: t0,
    autoBPEvery: 0, autoBPAt: null, autoBPLast: null, alarmSilenced: [],
  };
  let v = physio(s);          // builds the roster and the patient
  let acc = 0;
  let alarms = [];
  const events = [];
  const event = (e) => { events.push({ t: s.t, ...e }); return e; };

  function tick() {
    s.t = Number((s.t + STEP_S).toFixed(3));
    v = physio(s);

    // The same monitor and device refresh as the 2D game (monitoring.js); the pulse oximeter
    // averages a few pulses before its first reading, so it is left out until it has acquired.
    alarms = monitoringTick(s, () => v, { rng, acquire: ACQUIRE_S });
  }

  return {
    s,
    get events() { return events; },
    /** True engine vitals. For the body's presentation only: never a reading. */
    get vitals() { return v; },
    get patient() { return activePatient(s); },

    step(dt) {
      acc = runFixedSteps(acc + dt, STEP_S, tick);
    },

    attach(id) {
      if (!DEVICES[id]) throw new Error(`unknown device: ${id}`);
      s.devices = { ...s.devices, [id]: { at: s.t } };
      return event({ kind: "attach", id });
    },

    detach(id) {
      const next = { ...s.devices };
      delete next[id];
      s.devices = next;
      return event({ kind: "detach", id });
    },

    give(id, amount) {
      const d = giveDose(s, { id, at: s.t, ...(amount != null ? { amount } : {}) });
      s.given[id] = (s.given[id] ?? 0) + 1;
      event({ kind: "dose", id, amount: amount ?? null });
      return d;
    },

    /** Something the player observed, in their own words from the exam. */
    note(what, text) { return event({ kind: "finding", what, text }); },

    /** Phase changes never restart the clock or the patient (proposal 6.3). */
    setPhase(phase) { s.phase = phase; return event({ kind: "phase", phase }); },

    /** Every reading on the monitor record, with its age. */
    observed() {
      const out = {};
      for (const [k, e] of Object.entries(s.vitals)) {
        const age = s.t - e.at;
        out[k] = { value: e.value, at: e.at, ageSec: Math.round(age * 10) / 10, stale: age > STALE };
      }
      return out;
    },

    alarms() { return alarms; },
    silence() { s.alarmSilenced = alarms.map((a) => a.type); return s.alarmSilenced; },

    /**
     * The handoff report. Built only from what was measured, what was given and
     * what the player observed: it must never read the engine, because a report
     * can only contain what somebody actually found.
     */
    handoff() {
      const lines = [];
      const obs = this.observed();
      const keys = Object.keys(obs);
      if (!keys.length) lines.push("No vitals measured.");
      for (const k of keys) {
        const o = obs[k];
        lines.push(`${k} ${o.value} (${Math.round(o.ageSec)} s ago)${o.stale ? " STALE" : ""}`);
      }
      for (const e of events.filter((x) => x.kind === "dose")) {
        lines.push(`Gave ${e.id}${e.amount != null ? ` ${e.amount} mg` : ""} at ${fmt(e.t)}`);
      }
      const latest = new Map();
      for (const e of events.filter((x) => x.kind === "finding")) latest.set(e.what, e);
      for (const e of latest.values()) lines.push(e.text);
      return { lines, text: lines.join("\n") };
    },

    debrief() {
      return { events: events.map((e) => ({ ...e })), outcome: outcomeReport(s), measured: Object.keys(s.vitals).length };
    },
  };
}
