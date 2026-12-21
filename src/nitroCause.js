// The debrief cause for a death after nitroglycerin with a low live pressure.
// The outcome is decided on physiology; the words may only quote what the
// player measured. No imports: data/scenarios.js uses this.

/** Newest measured systolic from the record ("112/81" entries), or null. */
export function measuredSystolic(vitals) {
  const bp = [vitals?.["BP (R)"], vitals?.["BP (L)"]].filter(Boolean).sort((a, b) => b.at - a.at)[0];
  const n = parseFloat(bp?.value);
  return Number.isFinite(n) ? n : null;
}

/** lesson: the scenario's teaching line, shown only when a measured low supports it. */
export function nitroCause(s, lesson) {
  const sbp = measuredSystolic(s?.vitals);
  if (sbp != null && sbp < 100) return `Nitroglycerin was given, and the last measured systolic was ${sbp}. ${lesson}`;
  const last = sbp == null ? "No blood pressure was measured." : `The last measured systolic was ${sbp}.`;
  return `Nitroglycerin was given and the patient did not survive. ${last} No measured pressure explains it, so the cause is unknown. Measure a pressure before and after every dose.`;
}
