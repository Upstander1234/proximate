// store.js: the one saved dispatch shift in this browser. The shift itself is made by session.js.
const KEY = "proximate_dispatch_shift";

// Worth keeping once the dispatcher has done something: answered a line, opened a call or keyed up.
const worked = (session) => session.dispatch.incident.log.some((e) => /^dispatch\.(answer|open|radio)$/.test(e.type));

/** The saved shift, or null. */
export function loadShift() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

/** Keep this shift. An untouched one leaves the earlier save alone. False if it could not be stored. */
export function keepShift(session) {
  if (!worked(session)) return true;
  try { localStorage.setItem(KEY, JSON.stringify(session.save())); return true; } catch { return false; }
}

export function dropShift() {
  try { localStorage.removeItem(KEY); } catch { /* storage is blocked: nothing was kept */ }
}
