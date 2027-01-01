// liftCount.js: a spoken count before every lift, carry, stair chair move and cot roll, and a
// partner who waits for it. Pure rules, so src/scripts/verifyLiftCount.mjs runs it in Node.
//
// A count is one of two spoken lines:
//   "Ready, set, lift"    (lift, cot)
//   "On three: one, two, three" (carry, stair chair)
// Lifting or moving before the count wobbles the load: the action stops for a moment, the count
// is asked for again, and nothing permanent is lost. The partner does not take the weight until
// the count has been said.

export const COUNT_S = 2.4;
export const WINDOW_S = 20;
export const STYLES = ["lift", "three"];
export const PHRASES = {
  lift: { label: "Ready, set, lift", words: ["Ready...", "Set...", "Lift."], short: "ready, set, lift" },
  three: { label: "On three", words: ["On three.", "One...", "Two...", "Three."], short: "on three" },
};
export const WOB_KEYS = ["lift", "carry", "chair", "cot"];

/**
 * createLiftCount({ now, note, record, partnerName })
 * note(text): a line for the call feed. record(kind, extra): the call's own record.
 */
export function createLiftCount({ now = () => 0, note = () => {}, record = () => {}, partnerName = "Partner" } = {}) {
  const state = { pending: null, armed: {}, style: null, phrase: null, lastAt: null, wobbles: 0 };
  const name = String(partnerName || "Partner").toUpperCase();

  function waitingLine() { return `${name}: "Waiting on your count."`; }

  /** The action needs a count. The partner says they are waiting, without taking the weight. */
  function request(need = "lift", t = now()) {
    state.pending = need; state.lastAt = t;
    note(waitingLine());
    record("liftCount", { id: need, state: "waiting" });
    return true;
  }

  /** Say the count. Need defaults to whatever the last action asked for, or "lift". */
  function speak(style = "lift", need = state.pending ?? "lift", t = now()) {
    if (!STYLES.includes(style)) style = "lift";
    const phrase = PHRASES[style];
    state.style = style; state.phrase = phrase.label; state.lastAt = t;
    state.armed[need] = t + WINDOW_S;
    state.pending = null;
    note(`You say: "${phrase.label}."`);
    record("liftCount", { id: need, style, phrase: phrase.label, state: "spoken" });
    return { ok: true, need, style, phrase: phrase.label };
  }

  function isArmed(need, t = now()) { return (state.armed[need] ?? -Infinity) >= t; }
  function consume(need, t = now()) {
    const ok = isArmed(need, t);
    if (ok) delete state.armed[need];
    return ok;
  }
  function disarm(need) { if (need) delete state.armed[need]; else state.armed = {}; }

  /**
   * The load moved without a count. It wobbles: no injury, no fail, only a lost moment and a
   * fresh prompt. Returns the line that was spoken.
   */
  function wobble(need = "lift", t = now()) {
    delete state.armed[need]; state.lastAt = t;
    state.pending = need; state.wobbles += 1;
    const line = `The load wobbles. You did not have the count.`;
    note(`${line} ${waitingLine()}`);
    record("liftCount", { id: need, state: "wobble", wobbles: state.wobbles });
    return line;
  }

  return { state, request, speak, isArmed, consume, disarm, wobble,
    get pending() { return state.pending; }, get phrase() { return state.phrase; },
    get wobbles() { return state.wobbles; } };
}
