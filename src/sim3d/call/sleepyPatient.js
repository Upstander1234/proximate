// sleepyPatient.js: drowsy patients who fade, wake to their name or a touch, and can lose part
// of an answer. Pure rules only: reads the call's existing consciousness state and presentation
// timing, never writes vitals or any physiology field. No em dashes in player-facing text.
export const WAKE_S = 10;
export const LOSS_CHANCE = 0.35;
export const WAKE_TEXT = {
  name: "You say their name in a clear voice. Their eyes open and they look toward you.",
  touch: "You touch their shoulder and give it a small shake. Their eyes open and they look at you.",
};
export const FADE_TEXT = "Their eyes close again and they drift off.";
export const LOST_TEXT = "They start to answer, then their eyes close part way through. You lose the rest of the answer.";
export const RECOVERED_TEXT = "They wake enough to pick up where they left off.";

/** Is this patient in the existing drowsy state? Reads only. */
export function isDrowsy(v = {}) {
  return v._cons === "drowsy";
}

/** The first few words of a spoken line, for an answer lost part way through. */
export function partialOf(say) {
  const m = /^(?:[A-Z][A-Z ]*:\s*)?"([\s\S]*)"\s*$/.exec(String(say ?? "").trim());
  const text = (m ? m[1] : String(say ?? "")).trim();
  if (!text) return "";
  const words = text.split(/\s+/);
  return words.slice(0, Math.min(3, words.length)).join(" ") + (words.length > 3 ? "..." : "");
}

/**
 * Wake, fade, lose part of an answer and recover it. The caller keeps the clock in seconds.
 * `wake` opens a short window; `answer` may lose an answer inside that window; a later wake and
 * answer recovers the full line. The same patient can be woken again and again.
 */
export function createSleepyPatient({ rng = Math.random, wakeS = WAKE_S, lossChance = LOSS_CHANCE } = {}) {
  let awakeUntil = -1, wokeAt = null, wokeBy = null, pending = null;
  let wakes = 0, losses = 0, recoveries = 0, fades = 0;

  function awake(now = 0) {
    return awakeUntil >= 0 && now <= awakeUntil;
  }

  function wake(now = 0, how = "name") {
    if (how !== "name" && how !== "touch") return null;
    const already = awake(now);
    awakeUntil = now + wakeS;
    wokeAt = now;
    wokeBy = how;
    wakes++;
    return { how, already, at: now, note: WAKE_TEXT[how] };
  }

  function fade(now = 0) {
    if (awakeUntil < 0 || now <= awakeUntil) return null;
    awakeUntil = -1;
    fades++;
    return { at: now, note: FADE_TEXT };
  }

  /**
   * The patient tries to answer at `now`. `fullSay` is the whole line they would say.
   * Returns one of:
   *   { status: "needWake" } when the wake window is shut,
   *   { status: "lost", partial, note } when they fade part way through and the full line is kept,
   *   { status: "recovered", say, note } when a kept line is delivered after waking again,
   *   { status: "answered" } when the whole answer is said.
   */
  function answer(now = 0, fullSay = "") {
    if (!awake(now)) return { status: "needWake" };
    if (pending) {
      const saved = pending;
      pending = null;
      recoveries++;
      return { status: "recovered", say: saved.fullSay, partial: saved.partial, note: RECOVERED_TEXT };
    }
    if (lossChance > 0 && rng() < lossChance) {
      const partial = partialOf(fullSay);
      pending = { fullSay, partial, at: now };
      awakeUntil = -1;
      losses++;
      return { status: "lost", partial, note: LOST_TEXT };
    }
    return { status: "answered" };
  }

  return {
    wake, awake, fade, answer,
    get pending() { return pending; },
    get wokeAt() { return wokeAt; },
    get wokeBy() { return wokeBy; },
    get wakeCount() { return wakes; },
    get lossCount() { return losses; },
    get recoverCount() { return recoveries; },
    get fadeCount() { return fades; },
  };
}
