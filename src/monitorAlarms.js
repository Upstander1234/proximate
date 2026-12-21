// Monitor alarms and the automated cuff interval: pure functions, no React.
// Alarms read the MEASURED record (g.vitals, entries {value, at}) only, never
// the live physiology. Exercised by src/scripts/verifyZth2Monitor.mjs.
import { STALE } from "./scope.js";

// HR/PR, RR and SpO2 limits match the strip chips (displayRules measuredChips);
// EtCO2 limits match the EtCO2 assessment in App.jsx. Nothing in the game had a
// pressure limit, so systolic uses common adult monitor defaults: 90 and 180.
// HR needs the leads; RR needs the leads (impedance) or capnography.
const LIMITS = [
  { key: "SpO₂", id: "spo2", label: "SpO₂", devices: ["pulseox"], lo: 90 },
  { key: "HR", id: "hr", label: "HR", devices: ["leads"], lo: 50, hi: 130 },
  { key: "PR", id: "pr", label: "PR", devices: ["pulseox"], lo: 50, hi: 130 },
  { key: "RR", id: "rr", label: "RR", devices: ["leads", "capno"], lo: 8, hi: 30 },
  { key: "EtCO₂", id: "etco2", label: "EtCO₂", devices: ["capno"], lo: 25, hi: 50 },
  { key: ["BP (R)", "BP (L)"], id: "sbp", label: "SBP", devices: ["bpcuff", "artline"], lo: 90, hi: 180 },
];

/** Active alarms: [{type, label, value}], type being e.g. "spo2Low" or "hrHigh". */
export function monitorAlarms(vitals, devices, t, staleSec = STALE) {
  const out = [];
  LIMITS.forEach(({ key, id, label, devices: need, lo, hi }) => {
    if (!need.some((d) => devices?.[d])) return;
    const entry = [key].flat().map((k) => vitals?.[k]).filter(Boolean).sort((a, b) => b.at - a.at)[0];
    if (!entry || t - entry.at > staleSec) return;
    const n = parseFloat(entry.value);
    if (!Number.isFinite(n)) return;
    const side = lo != null && n < lo ? "Low" : hi != null && n > hi ? "High" : null;
    if (side) out.push({ type: id + side, label: `${label} ${side.toUpperCase()}`, value: String(entry.value) });
  });
  return out;
}

/** True while some active alarm has not been silenced. */
export function alarmAudible(alarms, silenced) {
  return alarms.some((a) => !(silenced || []).includes(a.type));
}

export function silenceAlarms(alarms) {
  return alarms.map((a) => a.type);
}

/** Drop silences for alarms that have cleared, so a recurrence sounds again. */
export function keepSilenced(silenced, alarms) {
  const active = new Set(alarms.map((a) => a.type));
  const next = (silenced || []).filter((type) => active.has(type));
  return next.length === (silenced || []).length ? silenced || [] : next;
}

/** Automated cuff interval, one tick. autoBPEvery is minutes (0 = off) and
 *  autoBPAt is the start of the running cycle, which App.jsx completes. With
 *  no cuff the interval and any running cycle stop. */
export function nibpTick({ t, devices, autoBPEvery, autoBPAt, autoBPLast }) {
  if (!devices?.bpcuff) return { autoBPEvery: 0, autoBPAt: null, autoBPLast: null };
  const every = autoBPEvery || 0;
  const due = every > 0 && autoBPAt == null && (autoBPLast == null || t - autoBPLast >= every * 60);
  return { autoBPEvery: every, autoBPAt: due ? t : autoBPAt ?? null, autoBPLast: due ? t : autoBPLast ?? null };
}
