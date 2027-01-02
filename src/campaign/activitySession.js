// activitySession.js: long activities in the open week run in real time while
// the player stays on the task, instead of applying their whole duration on a
// single click. A session stores only its progress; the activity's own
// doActivity() still moves the clock and applies the same effects and text.
import { doActivity } from "./life.js";

/** Activities longer than this many hours are worked through in real time. */
export const LONG_ACTIVITY_HOURS = 1;

/** Screens and rest are not hands-on work sessions. */
export function isLongActivity(act) {
  if (!act || !(act.hours > LONG_ACTIVITY_HOURS)) return false;
  if (act.sleep || act.id === "nap" || act.board || act.course || act.dress || act.shop || act.panel) return false;
  return true;
}

/**
 * Real seconds to work a long activity. Longer activities take longer, with a
 * floor for a short task and a ceiling so a full workday stays playable. [G]
 */
export function sessionSeconds(hours) {
  return Math.max(3, Math.min(30, 2 + hours * 3));
}

export function sessionProgress(g) {
  const s = g?.life?.activitySession;
  if (!s || !(s.need > 0)) return 0;
  return Math.min(1, Math.max(0, s.t / s.need));
}

/** Begin working a long activity. The clock and effects wait for completion. */
export function startActivitySession(g, act) {
  if (!act || !isLongActivity(act) || g?.life?.activitySession) return g;
  return { ...g, life: { ...g.life, activitySession: {
    id: act.id, name: act.name, hours: act.hours, t: 0, need: sessionSeconds(act.hours),
  } } };
}

/**
 * Advance a session by real seconds. Without work the progress holds. When the
 * session reaches its full time, it clears and the activity completes through
 * doActivity(), so the scoring, clock and failure text are the campaign's own.
 */
export function tickActivitySession(g, seconds, working = true) {
  const s = g?.life?.activitySession;
  if (!s) return g;
  if (!working || !(seconds > 0)) return g;
  const t = Math.min(s.need, s.t + seconds);
  if (t < s.need) return { ...g, life: { ...g.life, activitySession: { ...s, t } } };
  const cleared = { ...g, life: { ...g.life, activitySession: null } };
  return doActivity(cleared, s.id);
}

export function cancelActivitySession(g) {
  if (!g?.life?.activitySession) return g;
  return { ...g, life: { ...g.life, activitySession: null } };
}
