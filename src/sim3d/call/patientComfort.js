// patientComfort.js: two sets of pure patient rules, driven only by the state and case data the
// call already has. No Babylon, no DOM, no physiology writes, no new physiology values.
//
// Position: the position a patient takes and holds on their own (a sore belly, a hurt arm, back
// pain, or a patient who will not lie flat). Asking them to lie flat is an action the player can
// take and can be refused; working around the position is the other answer and improves
// cooperation through the existing cooperation and relationship settings. Ignoring it leaves the
// position on the call record, where the existing care-point rule sees it (shiftScore.js).
//
// Privacy: a private answer (drug use, pregnancy, an injury at home) is given only once the
// bystander or family are out of the room or have been asked to step away. Until then the patient
// defers, and the question can be asked again once the player has moved them out or stepped them away.
//
// Comfort: a patient who has had clothing opened wants cover, and a patient who is cold or exposed
// or simply awake and able to swallow asks for a blanket or water. The protocol's own rule order is
// read first for its warming step; no new clinical rule is invented here. Unanswered comfort needs
// stay on the record and cost care points. Handled ones clear and raise cooperation through the
// existing patientCooperation frightened/reassured scale.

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
    /\bleft\b[^.,;]{0,20}\b(leg|knee|ankle|calf|thigh|foot)\b|\b(leg|knee|ankle|calf|thigh|shin|foot)\b[^.,;]{0,10}\bleft\b/,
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

export const PRIVATE_TOPICS = Object.freeze([
  { id: "drugs", label: "drug use",
    test: /\b(?:recreational|street|illegal)\s+drugs?\b|\bdrug use\b|\bsubstance use\b|\b(?:do|did) you (?:take|use) (?:any )?(?:anything|drugs?)\b|\bwhat (?:drug|substance)s? (?:did|do) you (?:take|use)\b|\b(?:heroin|cocaine|methamphetamine|meth|fentanyl|marijuana)\b|\boverdose\b/i,
    deferred: "Not with them here. Can we talk alone?" },
  { id: "pregnancy", label: "pregnancy",
    test: /\bpregnan(?:t|cy)\b|\bexpecting\b|\bobstetric\b|\blast (?:menstrual )?period\b/i,
    deferred: "Not in front of them. I can tell you when we're alone." },
  { id: "injuryAtHome", label: "an injury at home",
    test: /\b(?:injur(?:y|ed) at home|hurt at home|how did you get (?:hurt|injured)|who (?:did this|hurt you|hit you)|did someone (?:hurt|hit|push) you|domestic|abuse|fell at home)\b/i,
    deferred: "Not with them listening. Please." },
]);

/** The private topic a question asks about, or null. */
export function privateTopic(text = "") {
  const q = String(text ?? "");
  for (const t of PRIVATE_TOPICS) if (t.test.test(q)) return t.id;
  return null;
}

/** The short line a patient gives instead of a private answer while somebody else is in the room. */
export function deferredLine(topic) {
  return PRIVATE_TOPICS.find((t) => t.id === topic)?.deferred ?? "Not right now.";
}

/**
 * Whether the patient can give a private answer now. `bystanderPresent` is whether a bystander or
 * family member is with the patient; `away` is them out of the room; `steppedBack` is them told
 * to step away. No bystander present always means the patient can answer.
 */
export function privateGate({ topic = null, bystanderPresent = true, away = false, steppedBack = false } = {}) {
  if (!topic) return { topic: null, private: true, blocked: false, reason: null };
  const privateNow = !bystanderPresent || away || steppedBack;
  return {
    topic,
    private: privateNow,
    blocked: !privateNow,
    reason: privateNow ? null : "Somebody else is in the room.",
  };
}

// What each comfort need is called as a ring action and what the patient says. No em dashes.
export const COMFORT_ACTION = Object.freeze({
  cover: "Cover the patient",
  blanket: "Give the patient a blanket",
  water: "Give the patient water",
});

export const COMFORT_LINE = Object.freeze({
  cover: "Can you cover me up?",
  blanket: "Can I get a blanket?",
  water: "Can I have some water?",
});

export const COMFORT_TEXT = Object.freeze({
  cover: "The patient pulls the open clothing closed and looks around.",
  blanket: "The patient shivers and asks for a blanket.",
  water: "The patient asks for water.",
});

export const COMFORT_HANDLED = Object.freeze({
  cover: "You cover the patient up.",
  blanket: "You put a blanket over the patient.",
  water: "You give the patient a small sip of water.",
});

export const COMFORT_WINDOW_S = 30;
export const COMFORT_COOPERATION_GAIN = 0.25;

/** Which protocol task, if any, the protocol's own route order calls for right now at the top. */
export function protocolComfortTask(rules = [], ctx = null) {
  if (!Array.isArray(rules) || !ctx) return null;
  for (const r of rules) {
    try {
      if (typeof r?.when !== "function" || !r.when(ctx)) continue;
      if (r.task === "warmBlanket") return "blanket";
      if (r.task === "askThirst") return "water";
      if (["bvm", "airwayKit", "suction"].includes(r.task)) return "nilByMouth";
    } catch { /* a rule that cannot read this patient is skipped */ }
  }
  return null;
}

/**
 * Which comfort needs the patient has now, in a fixed order. Reads the patient's own state
 * (vitals, signs, exposed clothing) and the existing protocol order; never writes anything.
 * `done` holds needs already handled this call, so they do not come back.
 */
export function comfortNeeds({ v = {}, signs = {}, pat = {}, exposed = false, covered = false,
  protocolRules = [], protocolCtx = null, done = {} } = {}) {
  const cons = v._cons ?? signs.cons ?? signs.consciousness;
  const awake = cons ? cons === "awake" : signs.awake === true;
  if (!awake) return [];
  const out = [];
  const task = protocolComfortTask(protocolRules, protocolCtx);
  const cold = (Number(v.temp) > 0 && Number(v.temp) < 35) || Number(pat.temp) > 0 && Number(pat.temp) < 35;
  const exposedNow = !!exposed && !covered;
  if (exposedNow && !done.cover && !done.blanket) out.push("cover");
  if ((cold || task === "blanket") && !done.blanket) out.push("blanket");
  const vomiting = Number(signs.vomits ?? 0) > 0 || !!pat.vomiting;
  const seizing = !!pat.seizing;
  const arrested = Number(v.hr) === 0 || signs.breathing === "none";
  if (!vomiting && !seizing && !arrested && task !== "nilByMouth" && !done.water) out.push("water");
  return out;
}

/**
 * Running record for one call. It covers both the patient's own held position (apply, askFlat,
 * workWith) and the comfort needs they ask for (step, handle, finish).
 * step(input, t) returns [{ need, phase: "start" | "ignored" }]; handle(need, t) clears an active
 * need and raises cooperation; finish(t) marks anything still active as ignored at call end.
 * A position the player ignored stays unresolved and is counted by shiftScore.js.
 */
export function createPatientComfort({ now = () => 0, windowS = COMFORT_WINDOW_S } = {}) {
  // Position state.
  const posSt = { id: null, applied: false, workedWith: false, complied: false, refusedAsks: 0, coop: 0, at: null };
  function apply(id, at = 0) {
    if (posSt.applied || !COMFORT_POSITIONS[id]) return false;
    posSt.id = id; posSt.applied = true; posSt.at = at;
    return true;
  }
  function askFlat(opts = {}, at = 0) {
    if (!posSt.applied) return null;
    const r = askLieFlat({ position: posSt.id, ...opts });
    if (r.ok) { posSt.complied = true; posSt.workedWith = false; posSt.coop = Math.max(posSt.coop, r.score ?? 0); }
    else posSt.refusedAsks += 1;
    return { ...r, id: posSt.id, at };
  }
  function workWith(at = 0) {
    if (!posSt.applied) return null;
    posSt.workedWith = true; posSt.refusedAsks = 0; posSt.coop = Math.max(posSt.coop, 0.25);
    return { ...workWithPosition(posSt.id), at };
  }
  const unmet = () => posSt.applied && !posSt.workedWith && !posSt.complied;

  // Comfort needs state.
  const active = new Map(); // need -> { since, startedAt }
  const done = {};
  const st = { handled: 0, ignored: 0, cooperation: 0, record: [] };

  function step(input = {}, t = now()) {
    const out = [];
    const needs = comfortNeeds({ ...input, done });
    for (const need of needs) {
      if (active.has(need)) {
        const a = active.get(need);
        if (t - a.since >= windowS) {
          active.delete(need);
          done[need] = "ignored";
          st.ignored += 1;
          st.record.push({ need, at: t, status: "ignored" });
          out.push({ need, phase: "ignored" });
        }
      } else if (!done[need]) {
        active.set(need, { since: t, startedAt: t });
        st.record.push({ need, at: t, status: "asked" });
        out.push({ need, phase: "start" });
      }
    }
    // A need that no longer applies (for example the clothing was covered another way) clears quietly.
    for (const need of [...active.keys()]) {
      if (!needs.includes(need)) { active.delete(need); done[need] = "cleared"; }
    }
    return out;
  }

  function handle(need, t = now()) {
    if (!active.has(need)) return null;
    if (!COMFORT_ACTION[need]) return null;
    active.delete(need);
    done[need] = "handled";
    st.handled += 1;
    st.cooperation = Math.min(1, st.cooperation + COOPERATION_GAIN_FOR(need));
    st.record.push({ need, at: t, status: "handled", cooperation: st.cooperation });
    if (need === "cover") { done.blanket = done.blanket === "ignored" ? "ignored" : "handled"; }
    return { ok: true, need, text: COMFORT_HANDLED[need], cooperation: st.cooperation };
  }

  function finish(t = now()) {
    const out = [];
    for (const need of [...active.keys()]) {
      active.delete(need);
      done[need] = "ignored";
      st.ignored += 1;
      st.record.push({ need, at: t, status: "ignored" });
      out.push({ need, phase: "ignored" });
    }
    return out;
  }

  function canHandle(need) { return active.has(need); }
  const ignoredNeeds = () => st.record.filter((r) => r.status === "ignored").map((r) => r.need);

  return {
    apply, askFlat, workWith, step, handle, finish, canHandle,
    activeNeeds: () => [...active.keys()],
    get id() { return posSt.id; },
    get applied() { return posSt.applied; },
    get active() { return unmet(); },
    get workedWith() { return posSt.workedWith; },
    get complied() { return posSt.complied; },
    get refusesFlat() { return posSt.id === "refuseFlat"; },
    get cooperation() { return st.cooperation; },
    get summary() {
      const positionUnresolved = unmet() ? 1 : 0;
      const ignored = st.ignored;
      return {
        position: posSt.id, applied: posSt.applied, workedWith: posSt.workedWith, complied: posSt.complied,
        refusedAsks: posSt.refusedAsks,
        cooperation: Math.round(Math.max(posSt.coop, st.cooperation) * 100) / 100,
        positionUnresolved,
        unresolved: positionUnresolved + ignored,
        handled: st.handled,
        ignored,
        needs: st.record.map((r) => ({ ...r })),
        ignoredNeeds: ignoredNeeds(),
      };
    },
  };
}

// Cooperation gain per need, using the same 0.25 step as one reassurance on the existing
// patientCooperation scale. Cover and blanket are the same physical act.
function COOPERATION_GAIN_FOR(need) {
  return need === "water" ? 0.2 : COMFORT_COOPERATION_GAIN;
}
