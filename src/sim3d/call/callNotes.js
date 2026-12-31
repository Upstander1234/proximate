// callNotes.js: the caller's words for the cab MDT, as plain data. No Babylon and no DOM,
// so src/scripts/verifyCabNotes.mjs can measure the timing under node.
//
// The lines come from the scenario's own dispatch and update lists (the same text the
// dispatch radio and the 2D call already carry). The first line is on screen as the call
// drops; each further line follows while the crew drive, and the update lines follow once
// the caller has given the first account.

export const CALL_NOTE_GAP_S = 4;
export const CALL_UPDATE_LEAD_S = 4;
export const CALL_UPDATE_GAP_S = 14;

const clean = (text) => String(text ?? "").replace(/\s*\u2014\s*/g, ", ").replace(/\s+/g, " ").trim();

/** One schedule of caller lines: [{ text, at, kind }], at in seconds from dispatch. */
export function callerNotePlan(scenario = {}) {
  const dispatch = (Array.isArray(scenario?.dispatch) ? scenario.dispatch : []).map(clean).filter(Boolean);
  const seen = new Set(dispatch);
  const updates = (Array.isArray(scenario?.update) ? scenario.update : []).map(clean).filter((text) => {
    if (!text || seen.has(text)) return false;
    seen.add(text);
    return true;
  });
  const plan = dispatch.map((text, i) => ({ text, at: i * CALL_NOTE_GAP_S, kind: "dispatch" }));
  const updateStart = dispatch.length ? (dispatch.length - 1) * CALL_NOTE_GAP_S + CALL_UPDATE_LEAD_S : 0;
  updates.forEach((text, i) => plan.push({ text, at: updateStart + i * CALL_UPDATE_GAP_S, kind: "update" }));
  return plan;
}

/** The lines due by `elapsedS` seconds after dispatch, oldest first. */
export function callerLinesSoFar(plan, elapsedS) {
  const t = Number.isFinite(elapsedS) ? elapsedS : 0;
  return (plan ?? []).filter((n) => n.at <= t + 1e-9).map((n) => n.text);
}

/** Break one line into rows for the MDT card. */
export function wrapNote(text, maxChars = 33) {
  const rows = [];
  let line = "";
  for (const word of String(text ?? "").split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) { rows.push(line); line = word; } else line = next;
  }
  if (line) rows.push(line);
  return rows;
}
