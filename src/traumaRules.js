// Pure decision rules for the trauma, compression, transport and roster
// defects from the physician clickthrough. No React, no DOM: importable by
// plain node (src/scripts/verifyZth2Trauma.mjs). App.jsx, orderGates.js and
// the CPR minigame call these; nothing here writes state.
import { LIM } from "./scope.js";

const NO_PULSE_RHYTHMS = ["VF", "asystole", "PEA", "torsades"];
const notAwake = (v) => v?._cons !== "awake" && v?._cons !== "confused";

// Truly pulseless: nothing to feel at the carotid, or an arrest rhythm.
export const hasNoPulse = (v) =>
  !v || (v.hr ?? 0) <= 0 || (v.sbp ?? 0) < LIM.sbpCarotid || NO_PULSE_RHYTHMS.includes(v.rhythm);

// Pediatric: under 13 (the same line the obstetric rows use for "adult").
const CHILD_UNDER = 13;

// null when compressions are indicated, else a short reason. The reason says
// nothing about what the pulse actually is.
export function cprBlockReason({ v, conditionIsFbao = false, ageYears = null, ordered = false, compressing = false } = {}) {
  // Compressions already running raise the reported pressure, so a short pause
  // or a hand-off must not be refused on that number.
  if (ordered || compressing || hasNoPulse(v)) return null;
  if (conditionIsFbao && notAwake(v)) return null;
  if (ageYears != null && ageYears < CHILD_UNDER && v.hr < 60 && notAwake(v)) return null;
  return "Compressions are for a patient without a pulse.";
}

// ── CPR rate and depth ────────────────────────────────────────────────────
const RATE_PRESSES = 10, RATE_MIN_PRESSES = 6, RATE_WINDOW_MS = 6000;
// A gap this long is a pause, not a slow rhythm (it would be under 30/min).
const PAUSE_MS = 2000;

export function compressionRate(pressTimesMs, nowMs) {
  let w = pressTimesMs.slice(-RATE_PRESSES).filter((t) => nowMs - t <= RATE_WINDOW_MS);
  for (let i = w.length - 1; i > 0; i--) if (w[i] - w[i - 1] > PAUSE_MS) { w = w.slice(i); break; }
  if (w.length < RATE_MIN_PRESSES) return null;
  return Math.round(60000 / ((w[w.length - 1] - w[0]) / (w.length - 1)));
}

// How long the chest is held down stands in for how far it is pushed. No
// clinical anchor for this mapping: it is an input device convention, chosen so
// that about half of a 100 to 120/min cycle (250 to 300 ms) lands at 5 to 6 cm.
export const depthFromHold = (holdMs, fatigueMultiplier = 1) =>
  Math.min(7, Math.max(0, holdMs) / 50) * fatigueMultiplier;

// ── Hand off ──────────────────────────────────────────────────────────────
export function handoffBlockReason(cid, crew) {
  if (!cid) return "Choose who takes over first.";
  if (!(crew || []).some((c) => c.id === cid)) return "That person is no longer here. Choose someone else.";
  return null;
}

// ── Chest seal and needle decompression ───────────────────────────────────
// Things the player can observe or has measured. Never pat.ptx.
export function tensionSigns({ v, measuredSpo2 = null, measuredSbp = null } = {}) {
  const rr = v?.rr ?? 16;
  return rr >= 24 || rr <= 8 || (measuredSpo2 != null && measuredSpo2 < 92)
    || (measuredSbp != null && measuredSbp < 90) || (v != null && hasNoPulse(v));
}
export const CHEST_KIT = ["chestSeal", "needleD"];
export function chestKitOffered({ actionId, exposed, woundType, v, measuredSpo2, measuredSbp }) {
  if (!CHEST_KIT.includes(actionId) || !exposed) return false;
  return woundType === "puncture" || tensionSigns({ v, measuredSpo2, measuredSbp });
}
// why() reasons that leave the button visible but disabled; anything else
// (scope, a forced order) keeps the normal hide rule.
export const keepVisibleReason = (why, done) =>
  why ? (/is in the truck$/.test(why) || /^out of /.test(why) ? why : null) : (done ? "already done" : null);

// ── Wound label ───────────────────────────────────────────────────────────
// `ptx` is the live pat.ptx, or the pneumothorax the condition declared (so a
// decompressed chest does not read "minor" again). Display only.
export function woundDisplay(wound, region, ptx) {
  if (!wound) return null;
  if (region === "torso" && wound.type === "puncture" && (ptx === "ptx" || ptx === "tptx"))
    return { label: "Open chest wound", severity: "serious", color: "red",
      desc: "Open penetrating wound to the chest, actively bleeding." };
  return null;
}

// ── AMA ───────────────────────────────────────────────────────────────────
export const amaAllowed = (cons) => !["drowsy", "unconscious", "coma"].includes(cons);

// ── Load and go ───────────────────────────────────────────────────────────
export function transportNeedsConfirm({ v, sao2 = null, vitalsRecorded = 0, assessmentsDone = 0 } = {}) {
  if (vitalsRecorded > 0 || assessmentsDone > 0 || !v) return false;
  return hasNoPulse(v) || notAwake(v) || v.rr >= 30 || v.rr <= 8 || v.sbp < 90
    || (v.spo2 != null && v.spo2 < 90) || (sao2 != null && sao2 < 90);
}

// ── Obstetric and newborn crew rows ───────────────────────────────────────
export const isObstetricTask = (t) => !!t && (!!t.neoAction || t.id === "leftTilt" || t.id === "fundalMassage");
const OBSTETRIC_KEY = /pregnan|partum|birth|deliver|eclampsia|placenta|abruption|previa|ectopic|labor/i;
export const isObstetricCondition = (condKey) =>
  [].concat(condKey || []).some((k) => OBSTETRIC_KEY.test(k));
export function obstetricTaskAllowed(task, { sex, ageYears = null, pregnancy = false } = {}) {
  if (!isObstetricTask(task) || pregnancy) return true;
  return !(sex === "male" && ageYears != null && ageYears >= 13);
}

// ── Unit roster ───────────────────────────────────────────────────────────
// fleet.js draws unit numbers at random, and a high-acuity call can send two
// squads, so two different units could both be "Squad 3". Renumber the later
// one; no unit is dropped. `taken` = names already on the call.
export function uniqueUnitNames(units, taken = []) {
  const seen = new Set(taken);
  return (units || []).map((u) => {
    let name = u.name;
    const m = /^(.*?)(\d+)$/.exec(name || "");
    for (let n = m ? +m[2] : 1; seen.has(name); ) name = m ? `${m[1]}${++n}` : `${u.name} ${++n}`;
    seen.add(name);
    return name === u.name ? u : { ...u, name };
  });
}
