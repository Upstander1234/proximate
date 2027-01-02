// patientComfort.js: the position a patient takes and holds on their own, from the state and case
// data the call already has (a sore belly, a hurt arm, back pain, or a patient who will not lie
// flat). Pure rules: no Babylon, no DOM, no physiology writes, no new physiology values.
//
// The position is the patient's own. Asking them to lie flat is an action the player can take and
// can be refused; working around the position is the other answer and improves cooperation through
// the existing cooperation and relationship settings. Ignoring it leaves the position on the call
// record, where the existing care-point rule sees it (shiftScore.js).

export const COMFORT_POSITIONS = Object.freeze({
  kneesUp: {
    id: "kneesUp", label: "knees drawn up", pose: "kneesUp",
    start: "They draw both knees up and rest a hand over their belly.",
    stayLine: "My belly hurts. Let me keep my knees up.",
    askOk: "They let their legs slide out and lie flat on their back.",
    askNo: "They keep both knees drawn up and shake their head.",
    askNoLine: "I can't straighten out. It hurts.",
    work: "You ease them back where they are and work around the drawn-up knees.",
    workLine: "Thank you.",
  },
  cradleArmR: {
    id: "cradleArmR", label: "cradling their right arm", pose: "cradleArmR",
    start: "They tuck the right arm across their chest and support it with the other hand.",
    stayLine: "Careful with this arm.",
    askOk: "They ease back flat, still holding the right arm across their chest.",
    askNo: "They turn the right shoulder away and keep the arm tucked in.",
    askNoLine: "Not on this arm.",
    work: "You keep clear of the right arm and work around the way they hold it.",
    workLine: "Okay. Thank you.",
  },
  cradleArmL: {
    id: "cradleArmL", label: "cradling their left arm", pose: "cradleArmL",
    start: "They tuck the left arm across their chest and support it with the other hand.",
    stayLine: "Careful with this arm.",
    askOk: "They ease back flat, still holding the left arm across their chest.",
    askNo: "They turn the left shoulder away and keep the arm tucked in.",
    askNoLine: "Not on this arm.",
    work: "You keep clear of the left arm and work around the way they hold it.",
    workLine: "Okay. Thank you.",
  },
  curledSide: {
    id: "curledSide", label: "curled on their side", pose: null, posture: "curledLeft", position: "left",
    start: "They roll onto their side and curl up with their knees toward their chest.",
    stayLine: "My back. Leave me on my side.",
    askOk: "They uncurl slowly and roll onto their back.",
    askNo: "They curl up tighter on their side and shake their head.",
    askNoLine: "It hurts to straighten out.",
    work: "You steady them on their side and work around the curled position.",
    workLine: "That's better.",
  },
  refuseFlat: {
    id: "refuseFlat", label: "refusing to lie flat", pose: null,
    start: "They stay sitting upright and brace a hand on the surface beside them.",
    stayLine: "I can't lie flat.",
    askOk: "They ease down flat on their back.",
    askNo: "They shake their head and stay sitting upright.",
    askNoLine: "No. I can't lie flat.",
    work: "You let them stay sitting and work around the position.",
    workLine: "Thank you.",
  },
});
export const COMFORT_IDS = Object.freeze(Object.keys(COMFORT_POSITIONS));

/** [G] Cooperation needed before they will give up their position, on the existing 0-1 score. */
export const LIE_FLAT_AT = 0.7;

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const LYING = new Set(["supine", "bed", "bedProp", "bedLegUp", "bedLeft", "bedRight", "sofaLie", "curledLeft"]);

/**
 * Areas the case already says hurt, in the plain body areas the exam and procedures use. Reads only
 * staging painAt, the complaint, the scenario title and impression, and existing wound locations.
 */
export function hurtAreas({ painAt = null, complaint = "", title = "", impression = "", wounds = {} } = {}) {
  const areas = new Set();
  const at = String(painAt ?? "").toLowerCase();
  const add = (hour) => hour && areas.add(hour);
  if (/abdo|belly|stomach/.test(at)) add("abdo");
  if (/chest|thorax/.test(at)) add("chest");
  if (/head|face/.test(at)) add("head");
  if (/lowerleg|ankle|leg/.test(at)) add("legR");
  if (/arm|armr|arml/.test(at)) add(at === "arml" ? "armL" : "armR");
  const text = `${complaint} ${title} ${impression}`.toLowerCase();
  if (/\b(abdomen|abdominal|belly|stomach|tummy|groin)\b/.test(text)) add("abdo");
  if (/\b(chest pain|chest tightness|rib|ribs)\b/.test(text)) add("chest");
  if (/\b(head|headache|jaw|face)\b/.test(text)) add("head");
  if (/\bback\b|lower back|spine/.test(text)) add("back");
  const sideLimb = (limb, rightRe, leftRe, anyRe, rKey, lKey) => {
    const r = rightRe.test(text), l = leftRe.test(text);
    if (r) add(rKey);
    if (l) add(lKey);
    if (!r && !l && anyRe.test(text)) { add(rKey); add(lKey); }
  };
  sideLimb("arm",
    /\bright\b[^.,;]{0,20}\b(arm|wrist|forearm|elbow|hand)\b|\b(arm|wrist|forearm|elbow|hand)\b[^.,;]{0,10}\bright\b/,
    /\bleft\b[^.,;]{0,20}\b(arm|wrist|forearm|elbow|hand)\b|\b(arm|wrist|forearm|elbow|hand)\b[^.,;]{0,10}\bleft\b/,
    /\barm\b|\bwrist\b|\bforearm\b|\belbow\b/, "armR", "armL");
  sideLimb("leg",
    /\bright\b[^.,;]{0,20}\b(leg|knee|ankle|calf|thigh|shin|foot)\b|\b(leg|knee|ankle|calf|thigh|shin|foot)\b[^.,;]{0,10}\bright\b/,
    /\bleft\b[^.,;]{0,20}\b(leg|knee|ankle|calf|thigh|shin|foot)\b|\b(leg|knee|ankle|calf|thigh|shin|foot)\b[^.,;]{0,10}\bleft\b/,
    /\bleg\b|\bknee\b|\bankle\b|\bcalf\b|\bthigh\b/, "legR", "legL");
  for (const key of Object.keys(wounds ?? {})) {
    if (["head", "chest", "abdo", "back", "armR", "armL", "legR", "legL"].includes(key)) add(key);
  }
  return [...areas];
}

/**
 * Which position this patient takes and holds on their own, or null. Only an awake or confused
 * patient holds a position; a patient who cannot respond does not. Case data decides what hurts.
 */
export function selfPosition({ painAt = null, complaint = "", title = "", impression = "", posture = null,
  conscious = "awake", wounds = {} } = {}) {
  if (conscious !== "awake" && conscious !== "confused") return null;
  const text = `${complaint} ${title} ${impression}`.toLowerCase();
  const lying = LYING.has(posture);
  // A hurt arm comes first: it is the one position that works sitting or lying and is unmistakable.
  const rightArm = /\bright\b[^.,;]{0,20}\b(arm|wrist|forearm|elbow|hand)\b|\b(arm|wrist|forearm|elbow|hand)\b[^.,;]{0,10}\bright\b/.test(text);
  const leftArm = /\bleft\b[^.,;]{0,20}\b(arm|wrist|forearm|elbow|hand)\b|\b(arm|wrist|forearm|elbow|hand)\b[^.,;]{0,10}\bleft\b/.test(text);
  if (rightArm || wounds?.armR) return "cradleArmR";
  if (leftArm || wounds?.armL) return "cradleArmL";
  if (/\barm\b|\bwrist\b/.test(text) || wounds?.armR || wounds?.armL) return wounds?.armL || leftArm ? "cradleArmL" : "cradleArmR";
  // "Will not lie flat": a patient who is up and says so, or whose back or breathing stops it.
  const cannotFlat = /can'?t lie flat|cannot lie flat|won'?t lie flat|refus\w* to lie|orthopn|only sits|has to sit/.test(text);
  if (cannotFlat && !lying) return "refuseFlat";
  if (/\bback\b|lower back|spine/.test(text) || wounds?.back) {
    return lying ? "curledSide" : "refuseFlat";
  }
  if (/\b(abdomen|abdominal|belly|stomach|tummy|groin)\b/.test(text) || /abdo|belly/.test(String(painAt ?? "").toLowerCase())) {
    return "kneesUp";
  }
  return null;
}

/** Plain short line the patient says while holding their position, with the action already shown. */
export const positionLine = (id) => COMFORT_POSITIONS[id]?.stayLine ?? null;
export const positionStart = (id) => COMFORT_POSITIONS[id]?.start ?? "They settle into a position of their own.";

/**
 * Whether the patient will give the position up and lie flat when asked.
 * `cooperation` is the existing patient-cooperation score (patientPersonality.js), `relationship`
 * is the player's standing with patients (runMemory reputation, -1 to 1), `reassured` is the
 * existing reassurance count. No new setting and no new value: pain only moves the same score down.
 */
export function askLieFlat({ position = null, cooperation = 0.5, relationship = 0, reassured = 0, pain = false } = {}) {
  const pos = COMFORT_POSITIONS[position];
  if (!pos) return { ok: true, action: "They lie flat on their back.", line: null };
  const score = clamp(cooperation + 0.25 * clamp(reassured) + 0.1 * clamp(relationship, -1, 1) - (pain ? 0.15 : 0));
  // A patient refusing to lie flat keeps refusing: that is the position. The others may be talked
  // into lying flat once they are cooperating well enough.
  const ok = pos.id !== "refuseFlat" && score >= LIE_FLAT_AT;
  return { ok, score: Math.round(score * 100) / 100, action: ok ? pos.askOk : pos.askNo,
    line: ok ? "All right." : pos.askNoLine };
}

/** The action for working around the position; cooperation rises through the existing reassure path. */
export function workWithPosition(id) {
  const pos = COMFORT_POSITIONS[id];
  return { action: pos?.work ?? "You work around the way they are positioned.", line: pos?.workLine ?? "Thank you.", cooperation: 0.25 };
}

/**
 * Running record for one call. The position starts on the record when the patient takes it; it
 * stays there until the player works around it or the patient gives it up. A position the player
 * ignored stays unresolved, which the existing care-point rule counts (shiftScore.js).
 */
export function createPatientComfort() {
  const st = { id: null, applied: false, workedWith: false, complied: false, refusedAsks: 0, coop: 0, at: null };
  function apply(id, now = 0) {
    if (st.applied || !COMFORT_POSITIONS[id]) return false;
    st.id = id; st.applied = true; st.at = now;
    return true;
  }
  function askFlat(opts = {}, now = 0) {
    if (!st.applied) return null;
    const r = askLieFlat({ position: st.id, ...opts });
    if (r.ok) { st.complied = true; st.workedWith = false; st.coop = Math.max(st.coop, r.score ?? 0); }
    else st.refusedAsks += 1;
    return { ...r, id: st.id, at: now };
  }
  function workWith(now = 0) {
    if (!st.applied) return null;
    st.workedWith = true; st.refusedAsks = 0; st.coop = Math.max(st.coop, 0.25);
    return { ...workWithPosition(st.id), at: now };
  }
  const unmet = () => st.applied && !st.workedWith && !st.complied;
  return {
    apply, askFlat, workWith,
    get id() { return st.id; },
    get applied() { return st.applied; },
    get active() { return unmet(); },
    get workedWith() { return st.workedWith; },
    get complied() { return st.complied; },
    get refusesFlat() { return st.id === "refuseFlat"; },
    get summary() {
      return { position: st.id, applied: st.applied, workedWith: st.workedWith, complied: st.complied,
        refusedAsks: st.refusedAsks, cooperation: Math.round(st.coop * 100) / 100,
        unresolved: unmet() ? 1 : 0 };
    },
  };
}
