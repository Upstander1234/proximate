// handholdingRules.js: the decisions behind "the screen shows the items, the
// patient and the player doing the work" (CLAUDE.md, "Hand-holding audit
// (2026-12-14)"). Pure: no React, no DOM, importable by plain node, so
// src/scripts/verifyZth2Handholding.mjs can test the real rules.

// ── 1. ECG limb leads ──────────────────────────────────────────────────────
// Landmarks on the EcgTorsoFigure full-body viewBox (moved from
// DeviceMinigame.jsx unchanged).
export const ELECTRODE_KEYS = ["RA", "LA", "RL", "LL"];
export const ELECTRODE_XY = { RA: [62, 145], LA: [138, 145], RL: [82, 293], LL: [118, 293] };
// The placement tolerance from the original torso viewBox, retained for the
// full-body figure so existing lead-quality feedback stays consistent.
export const LEAD_TOL = 32;
// Scrub samples (pointer-move events while the prep pad is down) needed within
// LEAD_TOL of where an electrode ends up for that site to count as prepped.
// No literature anchor: about half a second of rubbing at the move rate the
// IV prep scrub in AccessMinigame.jsx sees, so one deliberate rub is enough
// and a pass that only crosses the site is not.
export const PREP_SCRUB_POINTS = 8;
// An electrode on unprepped skin still sticks, with higher skin impedance and
// more baseline wander. No literature anchor for the size: 0.5 puts a
// perfectly placed, wholly unprepped set (quality 0.5) inside the existing
// middle message band (0.4 to 0.75, "some baseline artifact"), below a
// prepped set (1.0) and above the poorly seated band.
export const UNPREPPED_FACTOR = 0.5;

const dist = (p, xy) => Math.hypot(p.x - xy[0], p.y - xy[1]);

/** True when enough scrub movement happened within tol of the drop point. */
export function leadPrepped(scrubPoints, dropPoint, tol = LEAD_TOL) {
  if (!dropPoint || !Array.isArray(scrubPoints)) return false;
  let n = 0;
  for (const p of scrubPoints) if (p && Math.hypot(p.x - dropPoint.x, p.y - dropPoint.y) <= tol) n++;
  return n >= PREP_SCRUB_POINTS;
}

// The landmark a dropped electrode is read as: its own when within LEAD_TOL,
// else the nearest OTHER landmark (the original DeviceMinigame logic).
function readAs(point, key) {
  if (dist(point, ELECTRODE_XY[key]) <= LEAD_TOL) return key;
  return ELECTRODE_KEYS.filter((k) => k !== key).reduce((best, k) => {
    const d = dist(point, ELECTRODE_XY[k]);
    return d < best.d ? { k, d } : best;
  }, { k: null, d: Infinity }).k;
}

/**
 * place: { RA: {x,y}|null, ... }; prepped: { RA: bool, ... } (or scrubPoints
 * via leadPrepped); connected: the trunk cable is in the monitor port.
 * Returns { status: "pending"|"leadsOff"|"misplaced"|"ok", misplaced, quality }.
 */
export function leadsOutcome({ place = {}, prepped = {}, connected = true } = {}) {
  if (!connected) return { status: "pending", misplaced: [], quality: 0 };
  if (ELECTRODE_KEYS.some((k) => !place[k])) return { status: "leadsOff", misplaced: [], quality: 0 };
  const misplaced = ELECTRODE_KEYS.filter((k) => readAs(place[k], k) !== k);
  if (misplaced.length) return { status: "misplaced", misplaced, quality: 0 };
  const quality = ELECTRODE_KEYS.reduce((sum, k) => {
    const seat = Math.max(0, 1 - dist(place[k], ELECTRODE_XY[k]) / LEAD_TOL);
    return sum + seat * (prepped[k] ? 1 : UNPREPPED_FACTOR);
  }, 0) / ELECTRODE_KEYS.length;
  return { status: "ok", misplaced: [], quality };
}

/** What the monitor shows. Never names an electrode, a limb or a fix. */
export function leadsMessage(outcome) {
  if (!outcome || outcome.status === "pending") return "";
  if (outcome.status === "leadsOff") return "LEADS OFF. The monitor shows a dashed line and no rhythm.";
  if (outcome.status === "misplaced") {
    const swappedArms = outcome.misplaced.includes("RA") && outcome.misplaced.includes("LA");
    return swappedArms
      ? "Leads misplaced. The complexes in lead I are upside down, and the rhythm looks different from a moment ago."
      : "Leads misplaced. The complexes have changed shape and axis, and the rhythm looks different from a moment ago.";
  }
  const q = outcome.quality;
  return q >= 0.75 ? "The trace comes up. Clean trace."
    : q >= 0.4 ? "The trace comes up with some baseline wander and artifact."
      : "The trace comes up with heavy, persistent artifact.";
}

// ── 2. Failed attempt time cost ────────────────────────────────────────────
/**
 * The time a failed minigame attempt still costs, charged as the tail of the
 * attempt the player made (its own gerund), never as an unordered
 * "Repositioning" task. Pure data; App.jsx adds the completion
 * (fn:()=>null, commit:false), since the failure line is already logged once.
 */
export function failedAttemptBusy(action, attempts) {
  const n = Math.max(1, attempts | 0);
  const dur = Math.max(5, Math.round(((action && action.cost) || 15) * 0.3 * Math.min(n, 3)));
  const label = (action && (action.gerund || action.label)) || "Working";
  return { id: "accessMiss", doneKey: null, label, dur, left: dur };
}

// ── 3. Failure text that prescribes the fix or states the target ───────────
export const COACHING_PATTERNS = [
  /\bredo(ne|ing)?\b/i,
  /\btry again\b/i,
  /\bnext time\b/i,
  /\bkeep (massaging|holding|advancing|alternating|passes)\b/i,
  /\bgo (higher|lower)\b/i,
  /\bslow it down\b/i,
  /\bopen it up\b/i,
  /\brun this bag\b/i,
  /\baim\b/i,
  /\buse (a|an|the)\b.*\b(instead|next)\b/i,
  /\buse (a|an|the) (clean|index|other)\b/i,
  /\breposition/i,
  /\breseat/i,
  /\bre-?level/i,
  /\bre-?apply|\breapplied\b/i,
  /\bevery \d+ (to \d+ )?seconds\b/i,
  /\bnormal is\b/i,
  /\bstart again\b/i,
  /\bwithdraw and\b/i,
];

/** The coaching phrases found in a player-facing line (empty when clean). */
export function coachingFindings(text) {
  const s = String(text || "");
  const out = [];
  for (const re of COACHING_PATTERNS) {
    const m = s.match(re);
    if (m) out.push(m[0]);
  }
  return out;
}

// ── 6. Tooltips on in-call action buttons ──────────────────────────────────
/** Drug and procedure buttons carry no indication or scope tooltip. */
export function actionTooltip(action) {
  if (!action) return "";
  if (action.drug || action.proc) return "";
  return action.tip || "";
}

// ── 8. Post-call diagnosis hints ───────────────────────────────────────────
/** Hints are opt-in: only as many as the player asked for, never by misses. */
export function shownDiagnosisHints(queue, hintsRequested) {
  const n = Math.max(0, Math.floor(Number(hintsRequested) || 0));
  return (Array.isArray(queue) ? queue : []).slice(0, n);
}
