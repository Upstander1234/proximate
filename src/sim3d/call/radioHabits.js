// radioHabits.js: how the player uses the handheld radio and the dispatch channel (W313).
// Pure rules: no Babylon, no DOM, no physiology. Reads the transmissions the call already records
// from the handheld gear (gear/gearKit.js radio) and the dispatch radio (dispatch/radio/callRadio.js).
//
// Habits scored: a proper arrival call, a clear patient report, a request for a resource with a
// reason, and a clear sign-off from the scene. Faults penalised: a long transmission, an unclear
// transmission, talking over dispatch, and leaving the scene without a sign-off. The result is a
// new score line on the existing shift score axes (shift/shiftScore.js), not a new score system.

export const HABITS = Object.freeze({
  arrival: { id: "arrival", label: "Arrival call", line: "Arrival call", gap: "no arrival call on the radio" },
  report: { id: "report", label: "Patient report", line: "Clear patient report", gap: "no clear patient report on the radio" },
  resource: { id: "resource", label: "Resource request with a reason", line: "Resource request with a reason", gap: "no resource request with a reason" },
  signOff: { id: "signOff", label: "Sign-off from the scene", line: "Sign-off from the scene", gap: "left the scene without a radio sign-off" },
});

export const HABIT_FAULTS = Object.freeze({
  long: { id: "long", gap: "a long radio transmission" },
  unclear: { id: "unclear", gap: "an unclear radio transmission" },
  talkOver: { id: "talkOver", gap: "talked over dispatch on the radio" },
  noSignOff: { id: "noSignOff", gap: "left the scene without a radio sign-off" },
  noArrival: { id: "noArrival", gap: "no arrival call on the radio" },
  noReport: { id: "noReport", gap: "no clear patient report on the radio" },
  noReason: { id: "noReason", gap: "a resource request without a reason" },
});

/** [G] A transmission longer than this is rambling on the air. */
export const MAX_CLEAR_LENGTH = 140;
/** [G] Keying the radio this soon after dispatch spoke is talking over them. */
export const TALK_OVER_S = 3;
/** [G] What each habit is worth in the habit score, and what each fault costs. */
export const HABIT_POINTS = 25;
export const FAULT_COST = 10;
/** [G] What each radio habit fault costs the care axis in shift/shiftScore.js. */
export const RADIO_HABIT_COST = 3;

// Short, plain canned lines for the partner and dispatch answers. The action comes first, the
// line second (the call shows the action, then speaks the line).
export const HABIT_LINES = Object.freeze({
  arrival: { partner: "They know we're here.", dispatch: "Copy, on scene." },
  report: { partner: "That's what they need to hear.", dispatch: "Copy your report." },
  resource: { partner: "Good, ask for it early.", dispatch: "Copy, we'll send them." },
  signOff: { partner: "Clear.", dispatch: "Copy, clear of the scene." },
});

const ON_SCENE_WORDS = /(on scene|arrived|arrival|responding|on scene at)/i;
const REPORT_WORDS = /(patient|conscious|breathing|stable|vitals|report)/i;
const RESOURCE_WORDS = /(request|additional unit|another unit|engine|ambulance|police|lift assist|backup|back-up|medic)/i;
const REASON_WORDS = /(lift assist|needs?|because|for|heavy|stairs|second pair of hands|two-person|bariatric|safety|a reason)/i;
const SIGN_OFF_WORDS = /(clear of|clear and|returning|available|sign(ing)? off|leaving the scene|cleared)/i;

/** Classify one recorded transmission into a habit id or null. */
export function classifyTransmission(rec = {}) {
  const kind = String(rec.kind ?? ""), choice = String(rec.choice ?? ""), text = String(rec.text ?? "");
  if (rec.source === "gear") {
    if (kind === "status" && (choice === "onScene" || choice === "arrival")) return "arrival";
    if (kind === "report" && ["patientReport", "patientFound", "stable", "report"].includes(choice)) return "report";
    if (choice === "resourceRequest" || choice === "resource") return "resource";
    if (kind === "status" && (choice === "signOff" || choice === "available")) return "signOff";
    return null;
  }
  if (rec.source === "dispatchRadio") {
    if (choice === "onscene" || choice === "copy") return "arrival";
    if (["contact", "transporting", "atHospital"].includes(choice)) return "report";
    if (["police", "ambulance", "engine"].includes(choice)) return "resource";
    if (choice === "clear") return "signOff";
  }
  if (ON_SCENE_WORDS.test(text)) return "arrival";
  if (SIGN_OFF_WORDS.test(text)) return "signOff";
  if (RESOURCE_WORDS.test(text)) return "resource";
  if (REPORT_WORDS.test(text)) return "report";
  return null;
}

/** True when a spoken transmission is unclear: almost no words, or none of the radio vocabulary. */
export function isUnclear(text) {
  const s = String(text ?? "").trim();
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length < 3) return true;
  return !(ON_SCENE_WORDS.test(s) || REPORT_WORDS.test(s) || RESOURCE_WORDS.test(s) || SIGN_OFF_WORDS.test(s));
}

/** True when a resource request gives a reason for it. */
export function hasReason(text) {
  return REASON_WORDS.test(String(text ?? ""));
}

/**
 * reviewHabits({ transmissions, attended }):
 * transmissions: [{ t, source: "gear"|"dispatch", kind, choice, text, habit? }] in any order.
 * attended: the crew reached the scene (so arrival/report/sign-off are expected).
 * Returns { score, met:{arrival,report,resource,signOff}, faults:[{id,gap}], gaps, lines }.
 */
export function reviewHabits({ transmissions = [], attended = false } = {}) {
  const list = [...(transmissions ?? [])].filter(Boolean)
    .map((r, i) => ({ ...r, t: Number.isFinite(Number(r.t)) ? Number(r.t) : i, _i: i }))
    .sort((a, b) => (a.t - b.t) || (a._i - b._i));
  const met = { arrival: false, report: false, resource: false, signOff: false };
  const faults = [];
  const seenFault = new Set();
  const addFault = (id) => { if (!seenFault.has(id)) { seenFault.add(id); faults.push(HABIT_FAULTS[id]); } };
  let lastDispatchT = -Infinity;
  let resourceRequested = false, resourceWithReason = false;

  for (const rec of list) {
    const player = rec.source !== "dispatch";
    if (!player) { if (rec.kind !== "dispatchLine") lastDispatchT = rec.t; else lastDispatchT = rec.t; continue; }
    const text = String(rec.text ?? "");
    const habit = rec.habit ?? classifyTransmission(rec);
    const parts = player && String(rec.source ?? "gear") === "gear" && rec.outcome ? `${text}` : text;
    if (parts.length > MAX_CLEAR_LENGTH) addFault("long");
    if (parts.trim() && isUnclear(parts) && !habit) addFault("unclear");
    if (Number.isFinite(lastDispatchT) && rec.t - lastDispatchT <= TALK_OVER_S && rec.t >= lastDispatchT) addFault("talkOver");
    if (habit === "resource") {
      resourceRequested = true;
      if (hasReason(text)) { resourceWithReason = true; met.resource = true; }
    } else if (habit) met[habit] = true;
  }
  if (resourceRequested && !resourceWithReason) addFault("noReason");
  if (attended) {
    if (!met.arrival) addFault("noArrival");
    if (!met.report) addFault("noReport");
    if (!met.signOff) addFault("noSignOff");
  }
  const unmetRequired = attended ? (met.arrival ? 0 : 0) : 0;
  let score = 0;
  for (const k of Object.keys(HABITS)) if (met[k]) score += HABIT_POINTS;
  score -= faults.length * FAULT_COST;
  score = Math.max(0, Math.min(100, Math.round(score)));
  const lines = Object.keys(HABITS).map((k) => `${HABITS[k].line}: ${met[k] ? "done" : "not done"}`);
  for (const f of faults) lines.push(`Fault: ${f.gap}.`);
  void unmetRequired;
  return { score, met, faults, gaps: faults.map((f) => f.gap), lines };
}

/**
 * createRadioHabits({ now }): records transmissions as they happen and reviews them at call end.
 */
export function createRadioHabits({ now = () => 0 } = {}) {
  const transmissions = [];
  function record(rec = {}) {
    const entry = { t: rec.t ?? now(), source: rec.source ?? "gear", kind: rec.kind ?? "", choice: rec.choice ?? "", text: String(rec.text ?? ""), ...(rec.habit ? { habit: rec.habit } : {}) };
    transmissions.push(entry);
    return entry;
  }
  function review({ attended = false } = {}) {
    return reviewHabits({ transmissions, attended });
  }
  return { record, review, get transmissions() { return transmissions.map((r) => ({ ...r })); } };
}
