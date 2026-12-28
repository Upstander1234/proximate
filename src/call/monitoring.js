// monitoring.js: the device and monitor refresh of one call tick, with no framework around it.
// Extracted from App.jsx's tick effect (roadmap Phase 1, first slice) so the 2D game and the 3D
// call runtime (callRuntime.js) refresh readings through the SAME code: what a monitor shows,
// how an interval or automatic cuff lands a pressure, and when an alarm stays silenced are one
// set of rules, not two copies that drift.
//
// It mutates `n`, the tick's working copy of the call state, exactly as the code it replaced did,
// and returns the alarm list. Order matters and is the 2D game's: a hand on the monitor, the
// transmitted 12-lead's reply, the interval cuff, the automatic cuff, the attached devices, then
// the silence bookkeeping. `physioFn(n)` advances the patient to n.t and returns the engine's
// vitals; it is only called on a tick that needs a reading, as before.
import { DEVICES } from "../devices.js";
import { TRANSMIT_READ_S } from "../ecg.js";
import { recordDeviceReadings } from "../traceRules.js";
import { monitorAlarms, keepSilenced, nibpTick } from "../monitorAlarms.js";

/**
 * @param {object} n         working copy of the call state
 * @param {Function} physioFn (n) => engine vitals at n.t
 * @param {object} [opt]
 * @param {Function} [opt.rng]      0..1, for the automatic cuff's jitter
 * @param {Function} [opt.ecgText]  (n, vitals) => the written read of a transmitted 12-lead
 * @param {object}   [opt.acquire]  seconds a device needs after attaching before its first reading
 */
export function monitoringTick(n, physioFn, { rng = Math.random, ecgText = null, acquire = null } = {}) {
  /* Continuous monitoring: a hand on the monitor keeps the numbers live in real time. */
  if (n.monitorBy) {
    if (!n.crew.some((c) => c.id === n.monitorBy)) { n.monitorBy = null; }   // that hand left the scene
    else if (n.t - n.lastMon >= 1) {
      const mv = physioFn(n);
      // Same equipment gate as the crew "Full set of vitals" task: a live monitor can only refresh the
      // readings a device is attached for. BP cycles automatically once the cuff is on (real NIBP
      // behavior); a continuous SpO2 trace needs the pulse oximeter specifically.
      n.vitals = { ...n.vitals, HR: { value: `${mv.hr}`, at: n.t }, RR: { value: `${mv.rr}`, at: n.t },
        ...(n.devices?.bpcuff ? { "BP (R)": { value: `${mv.sbp}/${mv.dbp}`, at: n.t } } : {}) };
      if (n.devices?.pulseox) n.vitals = recordDeviceReadings(n.vitals, { pulseox: 1 }, mv, n.t, DEVICES);
      n.lastMon = n.t;
    }
  }

  /* A transmitted 12-lead comes back read by the base physician after a short delay: how a
     sub-paramedic provider legally gets an interpretation. It lands on the Monitor tab. */
  if (n.ecgTxAt != null && n.t - n.ecgTxAt >= TRANSMIT_READ_S) {
    const rv = physioFn(n);
    const read = (ecgText && ecgText(n, rv)) || "Rhythm unclear on the transmitted strip.";
    n.ecgInterp = read; n.ecgTxAt = null;
    n.log = [...n.log, { t: n.t, kind: "disp", text: `BASE: "We have your twelve-lead. Read is: ${read}"` }];
  }

  /* Interval NIBP: starts the same cycle the manual "Cycle the NIBP cuff" action does, and stops with the cuff. */
  Object.assign(n, nibpTick(n));

  /* Automated cuff cycling in the background: after about 30 s it lands an APPROXIMATE pressure
     (rounded, slight jitter) without tying up the player's hands. Manual BP is the exact number
     but you have to stand there for the full cycle. */
  if (n.autoBPAt != null && n.t - n.autoBPAt >= 30) {
    const bv = physioFn(n);
    const jit = (x) => 5 * Math.round((x + (rng() * 8 - 4)) / 5);
    const asbp = jit(bv.sbp), adbp = jit(bv.dbp);
    n.vitals = { ...n.vitals, "BP (R)": { value: `${asbp}/${adbp}`, at: n.t } };
    n.log = [...n.log, { t: n.t, kind: "obs", text: `Auto-cuff: ${asbp}/${adbp} (approximate).` }];
    n.autoBPAt = null;
  }

  /* Attached devices report their own readings once a second, independent of anyone holding the
     monitor. Removing a device stops its updates. A device that needs time to acquire (the pulse
     oximeter averaging pulses) is left out until it has. */
  if (n.devices && Object.keys(n.devices).length && n.t - n.devTick >= 1) {
    let ready = n.devices;
    if (acquire) {
      ready = {};
      for (const id of Object.keys(n.devices)) if (n.t - n.devices[id].at >= (acquire[id] ?? 0)) ready[id] = 1;
    }
    n.vitals = recordDeviceReadings(n.vitals, ready, physioFn(n), n.t, DEVICES);
    n.devTick = n.t;
  }

  const alarms = monitorAlarms(n.vitals, n.devices, n.t);
  n.alarmSilenced = keepSilenced(n.alarmSilenced, alarms);
  return alarms;
}
