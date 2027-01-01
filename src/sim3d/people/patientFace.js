// patientFace.js: the patient's expression and eye direction, read from what the call already
// knows and from short presentation events (a hurt part touched, a mask or sudden move, a
// helping hand). Pure: no Babylon, no DOM, no physiology. Writes nothing except its own timers.
export const EXPRESSIONS = Object.freeze(["neutral", "pain", "fear", "confusion", "relief"]);
export const FACE_HOLD_S = Object.freeze({ pain: 1.4, fear: 1.6, confusion: 2.2, relief: 2.6 });
export const PAIN_VITAL = 5;

/** Expression by priority: a hurt touch wins, then fear, then relief, then confusion. */
export function expressionFrom({ cons = "awake", signs = {}, vitals = {}, hurt = false, fear = false, relief = false, confused = false } = {}) {
  if (cons !== "awake" && cons !== "drowsy" && cons !== "confused") return "neutral";
  if (hurt) return "pain";
  if (fear) return "fear";
  if (relief) return "relief";
  if (cons === "confused" || signs.altered === true || confused) return "confusion";
  if (cons === "awake" && (Number(vitals.pain) || 0) >= PAIN_VITAL) return "pain";
  return "neutral";
}

/** A short-lived presentation timer for each expression, driven by call events. */
export function createPatientFace() {
  const until = { pain: -1, fear: -1, confusion: -1, relief: -1 };

  function trigger(kind, now = 0, holdS = FACE_HOLD_S[kind]) {
    if (!(kind in until)) return false;
    until[kind] = Math.max(until[kind], now + (holdS ?? 1));
    return true;
  }

  function at({ now = 0, cons = "awake", signs = {}, vitals = {} } = {}) {
    if (cons !== "awake" && cons !== "drowsy" && cons !== "confused") return "neutral";
    return expressionFrom({
      cons, signs, vitals,
      hurt: now < until.pain,
      fear: now < until.fear,
      relief: now < until.relief,
      confused: now < until.confusion,
    });
  }

  return { trigger, at, until };
}

/**
 * Eye direction in the face plane, from a direction vector in the head frame (+x right, +y up,
 * +z forward). Returns -1..1 on each axis, or zero when the responder is not visible. Pure.
 */
export function eyeGaze(d, visible = true) {
  if (!visible || !d) return { x: 0, y: 0, visible: false };
  const len = Math.hypot(d.x ?? 0, d.y ?? 0, d.z ?? 0);
  if (len < 1e-6 || (d.z ?? 0) <= 0) return { x: 0, y: 0, visible: false };
  const x = Math.max(-1, Math.min(1, (d.x ?? 0) / len * 1.6));
  const y = Math.max(-1, Math.min(1, (d.y ?? 0) / len * 1.6));
  return { x, y, visible: true };
}
