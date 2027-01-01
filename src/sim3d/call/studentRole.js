// studentRole.js: the player riding along as a student. A student watches and carries bags and
// may not touch a patient until the crew lets them in: after carrying a bag and watching one full
// call, or as soon as their partner says yes. Pure state, text and the action gate. No physiology.
export const STUDENT_TOUCH_REASON = "Your partner has not cleared you to touch a patient yet. Carry the bags and watch a call, or ask your partner.";

/** The student part of a shift setup, made whole. */
export function studentState(setup = {}) {
  const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
  return { riding: !!setup.student, bags: n(setup.studentBags), calls: n(setup.studentCalls), cleared: !!setup.studentCleared };
}

/** True when the student may touch a patient: the partner cleared them, or a bag and a watched call. */
export function studentAllowed(state) {
  if (!state?.riding) return true;
  return !!state.cleared || (state.bags > 0 && state.calls > 0);
}

/** Why the student may not touch a patient right now, or null when they may. */
export function studentRefusal(state) {
  return studentAllowed(state) ? null : STUDENT_TOUCH_REASON;
}

/** Setup patch when the student picks up another bag. */
export function studentBagPatch(state) {
  return state?.riding ? { studentBags: (state.bags ?? 0) + 1 } : null;
}

/** Setup patch when a call ends with the student present. */
export function studentCallPatch(state) {
  return state?.riding ? { studentCalls: (state.calls ?? 0) + 1 } : null;
}

/** Setup patch when the partner says yes. */
export function studentClearPatch() {
  return { studentCleared: true };
}

/** Setup patch to clear the student progress when the player picks a role at the lockers. */
export function studentResetPatch(riding) {
  return { student: riding ? true : undefined, studentBags: undefined, studentCalls: undefined, studentCleared: undefined };
}

/** A tree of patient-touch actions, all greyed out with the same clear reason. */
export function gateStudentActions(actions, refusal = STUDENT_TOUCH_REASON) {
  if (!Array.isArray(actions)) return actions;
  return actions.map((a) => ({
    id: a.id,
    ...(a.label != null ? { label: a.label } : { label: a.id }),
    disabled: true,
    reason: refusal,
  }));
}

/** A short plain line for the ring showing where the student stands. */
export function studentStatus(state) {
  if (!state?.riding) return null;
  if (studentAllowed(state)) return "Cleared for patient contact.";
  if (state.cleared) return "Cleared by your partner.";
  return `Watch and carry bags. Bags carried: ${state.bags}. Calls watched: ${state.calls}.`;
}
