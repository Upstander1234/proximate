// Display and log rules: pure functions, no React. App.jsx and the minigame
// components decide what to show through these, and
// src/scripts/verifyZth2Display.mjs exercises them.
import { STALE } from "./scope.js";

const DASH = "-";

/** The strip chips, from the MEASURED record (g.vitals, entries {value, at}) only. */
export function measuredChips(vitals, now, staleSec = STALE) {
  const chip = (key, label, alarmIf) => {
    const e = vitals?.[key];
    if (!e) return { key, label, value: DASH, stale: false, alarm: false };
    const stale = now - e.at > staleSec;
    const n = parseFloat(e.value);
    return { key, label, value: String(e.value), stale,
      alarm: !stale && !!alarmIf && Number.isFinite(n) && alarmIf(n) };
  };
  const chips = [
    chip("SpO₂", "SpO₂", (n) => n < 90),
    chip("HR", "HR", (n) => n < 50 || n > 130),
    chip("RR", "RR", (n) => n < 8 || n > 30),
  ];
  // The oximeter's pulse rate is shown as its own chip, never as HR.
  if (vitals?.PR) chips.splice(2, 0, chip("PR", "PR (pulse ox)", (n) => n < 50 || n > 130));
  return chips;
}

/** BP and SpO2 for the 12-lead header: the newest measured cuff reading, or null. */
export function printoutVitals(vitals) {
  const bp = [vitals?.["BP (R)"], vitals?.["BP (L)"]].filter(Boolean).sort((a, b) => b.at - a.at)[0];
  return { bp: bp ? String(bp.value) : null, spo2: vitals?.["SpO₂"] ? String(vitals["SpO₂"].value) : null };
}

/** Header SpO2 text. Accepts a measured "97%" or a bare number from an older save. */
export function printoutSpo2Text(spo2) {
  return spo2 == null || spo2 === "" ? DASH : `${String(spo2).replace(/%$/, "")}%`;
}

export function vitalRowLabel(key) {
  return key === "PR" ? "PR (pulse ox)" : key;
}

/** Text for a vitals-panel row with no reading. */
export function missingVitalText(key, vitals, leadsAttached) {
  return key === "HR" && vitals?.PR && !leadsAttached ? "no ECG leads" : "– – –";
}

/** Monitor tab header count and, when there is no trace to draw, the body text. */
export function monitorStatus(deviceIds, DEVICES) {
  const ids = deviceIds.filter((id) => DEVICES[id]);
  const header = ids.length ? `${ids.length} ATTACHED` : "NOTHING ATTACHED";
  if (!ids.length) {
    return { header, emptyText: "Nothing is on the patient." };
  }
  const names = ids.map((id) => DEVICES[id].name).join(", ");
  const emptyText = ids.some((id) => DEVICES[id].wave)
    ? `${names} attached. No waveform yet.`
    : `${names} attached. No waveform from ${ids.length === 1 ? "this device" : "these devices"}.`;
  return { header, emptyText };
}

/** The one log line for a failed minigame attempt. */
export function missLine(kind, label, detail) {
  if (detail) return detail;
  if (kind === "iv") return "IV attempt missed.";
  if (kind === "io") return "IO attempt missed.";
  return `${label || "That attempt"} did not succeed.`;
}

/** Result line for a shock that was actually delivered; null for anything else.
 *  Says nothing about whether the rhythm converted. */
export function shockResultLine(procId, energyJ) {
  const at = energyJ ? ` at ${energyJ} J` : "";
  if (procId === "aedShock") return "AED shock delivered. Resume compressions immediately.";
  if (procId === "defib") return `Shock delivered${at}. Everyone clear, resume compressions immediately.`;
  if (procId === "cardiovert") return `Synchronized shock delivered${at}.`;
  return null;
}

// Every phase from dispatch (the kit screen) through the debrief.
export const CALL_PHASES = ["kit", "response", "approach", "scene", "transport", "arrived", "debrief"];
export const callInProgress = (phase) => CALL_PHASES.includes(phase);
