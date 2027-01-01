// radioScene.js: the scene evidence a 3D call makes available when a crew member reports over the
// radio. Plain numbers and references to existing state; reads only, changes nothing clinical.

const lastFinding = (events, what) => [...(events ?? [])].reverse()
  .find((e) => e && e.kind === "finding" && e.what === what);

/**
 * Build the radio claim scene from the call's existing runtime and scene-ui state:
 * { conscious, breathing, bleeding, pulse, observed, findings, signs, vitals, state }.
 * `pulse` is the current pulse presence, measured or felt; `signs` and `vitals` are read-only.
 */
export function radioScene({ events = [], observed = {}, signs = null, vitals = {}, state = null, pulse = null } = {}) {
  const v = vitals ?? {};
  const cons = v._cons ?? (signs?.awake === false ? "unconscious" : signs?.awake === true ? "awake" : "awake");
  const conscious = ["awake", "confused", "drowsy"].includes(cons) ? "yes" : "no";
  const pulseSeen = pulse != null ? !!pulse : (() => {
    const f = lastFinding(events, "pulse");
    return f ? !!f.present : (v.hr ?? 0) > 0;
  })();
  const rr = v.rr;
  const breathSign = signs?.breathing, rateSign = signs?.rate;
  const breathing = breathSign === "none" || rr === 0 ? "none"
    : (["shallow", "laboured", "labored", "agonal"].includes(breathSign)
      || ["slow", "fast"].includes(rateSign) || (rr != null && (rr < 10 || rr > 28))) ? "abnormal"
      : "normal";
  const bleedFinding = lastFinding(events, "bleeding");
  const bleeding = bleedFinding ? !!bleedFinding.present : undefined;
  return {
    conscious, breathing, pulse: pulseSeen, ...(bleeding !== undefined ? { bleeding } : {}),
    observed, findings: events, events, signs, vitals: v, state,
  };
}
