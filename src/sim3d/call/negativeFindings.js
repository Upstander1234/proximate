// negativeFindings.js: record a check that came back clear, separate from positive findings.
//
// The rule is pure and reads the result an existing assessment step already returns. It adds
// no clinical content and changes no scoring: a negative is only a plain record of a completed
// check whose own result was routine.

/** Results with these kinds already say something is wrong. */
const ABNORMAL_KIND = new Set(["warn", "crit"]);

/** A check that could not be done, or a measurement with nothing to judge, is not a clear check. */
const NOT_DONE = /\b(?:not on sustained|no room-air baseline|nothing to compare|no comparison yet|not pregnant|no fetus|already been delivered|cannot assess|not responsive enough)\b|^\s*no response\.?\s*$/i;

/** Words the existing routine results use. Matched only after the abnormal checks above. */
const CLEAR_WORD = /\b(?:no|none|not|without|clear|unremarkable|normal|soft|present|equal|symmetr\w*|brisk|regular|intact|negative|denies|non-tender|patent|supple|dry)\b/i;

/**
 * Whether one existing assessment result is a clear check. `out` is the object the action's
 * run already returns: { say, find?, kind?, evid? }. An abnormal kind or an evidence line is not
 * a negative; text that says the test could not be done is not a negative either.
 */
export function isClearResult(out = {}) {
  if (!out || typeof out.say !== "string" || !out.say.trim()) return false;
  if (ABNORMAL_KIND.has(out.kind) || out.evid) return false;
  if (NOT_DONE.test(out.say)) return false;
  return CLEAR_WORD.test(out.say);
}

/**
 * The negative-finding record for one completed assessment step, or null when the result was
 * not clear. `step` is the existing assessment step ({ id, label }).
 */
export function negativeFinding(step, out) {
  if (!step?.id || !isClearResult(out)) return null;
  const label = String(step.label ?? step.id).replace(/\s*\([^)]*\)\s*/g, " ").trim() || step.id;
  return { what: `negative:${step.id}`, label, text: out.say.trim() };
}

/** One plain sentence per clear check, for the review after the call. Duplicates are folded. */
export function negativeLines(events = []) {
  const seen = new Set(), out = [];
  for (const e of events) {
    if (e?.kind !== "negative") continue;
    const key = String(e.what ?? e.label ?? e.text ?? "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const label = String(e.label ?? "").trim();
    const text = String(e.text ?? "").trim();
    if (!text) continue;
    out.push(label ? `${label}: ${text}` : text);
  }
  return out;
}
