// injuryRepeat.js: an awake patient with a head injury asks, and later asks again, the
// same short question about what happened and where they are. Pure: no Babylon, no DOM,
// and it reads patient state only. It never writes a vital or any physiology field, so
// src/scripts/verifyInjuryRepeat.mjs can check it under node.

export const REPEAT_LINE = "What happened? Where am I?";
export const FIRST_ASK_S = 8;
export const ASK_EVERY_S = 28;
export const MAX_ASKS = 4;
export const BRAIN_INJURY_MIN = 0.05;

/** Whether the patient's own state carries a head injury. */
export const hasHeadInjury = (patient) => (patient?.brainInjury ?? 0) >= BRAIN_INJURY_MIN;

export function createInjuryRepeat({ line = REPEAT_LINE, firstAfterS = FIRST_ASK_S, repeatEveryS = ASK_EVERY_S, maxAsks = MAX_ASKS } = {}) {
  let asked = 0, nextAt = null, lastAt = null;
  function reset() { asked = 0; nextAt = null; lastAt = null; }
  /**
   * One frame of the patient's own speech. Returns the same patient line when it is due,
   * else null. `quiet` stops it while the patient is refusing, masked or busy talking.
   */
  function update({ now = 0, atSide = false, awake = false, patient = null, quiet = true } = {}) {
    if (!atSide || !awake || !quiet || !hasHeadInjury(patient) || asked >= maxAsks) return null;
    if (nextAt == null) { nextAt = now + firstAfterS; return null; }
    if (now < nextAt) return null;
    asked += 1;
    lastAt = now;
    nextAt = now + repeatEveryS;
    return line;
  }
  return { update, reset, get asked() { return asked; }, get lastAt() { return lastAt; } };
}
