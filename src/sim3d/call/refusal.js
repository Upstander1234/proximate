// refusal.js: a patient who wakes up and will not go. Pure rules (no Babylon, no DOM, no physiology
// writes), so they can be checked in node (scripts/verifyWaking.mjs).
//
// Two separate questions, deliberately kept apart, because confusing them is the actual field error:
//
//   1. CAN he decide? Capacity is the ability to understand the situation, appreciate what it means
//      for him, reason about the options and communicate a choice (Appelbaum PS, Assessment of
//      patients' competence to consent to treatment, N Engl J Med 2007;357:1834-1840). None of those
//      four is a vital sign, so this is a read-out over the fields that bear on them, and the
//      thresholds are the engine's own existing cut points rather than new numbers:
//        - awake at all: anything below that cannot communicate a choice. pat.consciousness already
//          folds in hypoglycemia, hypercapnia and hypoxic obtundation through neuro.js's ladder, so
//          they are not re-tested here.
//        - not still narcotized: pat.sedationDepth below 0.25, the same figure pk.js uses as the
//          line between clear-headed and drowsy.
//        - oxygenated: SpO2 at or above 94, the 2D game's own line for short of oxygen (pose.js).
//        - able to engage: agitation below 0.7. A man thrashing and retching is not weighing
//          anything. Gameplay setting with no anchor.
//      A patient without capacity is not refusing: he is unable to consent, and he goes.
//
//   2. DOES he want to go? Refusal after naloxone is ordinary, and what drives it is how he was
//      woken. Precipitated withdrawal is dysphoric, frightening and humiliating, and a patient
//      brought out of it violently wants away from the people who did it; one titrated to his
//      breathing and talked to usually stays (Kim HK, Nelson LS, Reducing the harm of opioid
//      overdose with the safe use of naloxone, J Med Toxicol 2015;11:500-509). So the drive is built
//      from the withdrawal he was actually put through, and reassurance pulls it back down.
//
// No dice. The same call played the same way reaches the same answer, because the point is that
// what the player did decides it.

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

export const CAPACITY = { sedation: 0.25, spo2: 94, agitation: 0.7 };

/**
 * @returns {{has:boolean, blockers:string[]}} blockers are the words a crew member would use.
 */
export function capacity(v = {}, pat = {}) {
  const blockers = [];
  const cons = v._cons ?? pat.consciousness ?? "awake";
  if (cons !== "awake") blockers.push(cons === "confused" ? "not oriented" : `${cons}, cannot hold a conversation`);
  if ((pat.sedationDepth ?? 0) >= CAPACITY.sedation) blockers.push("still sedated from the opioid");
  if ((v.spo2 ?? 98) < CAPACITY.spo2) blockers.push("hypoxic");
  if (clamp(v.agitation ?? pat.agitation ?? 0) >= CAPACITY.agitation) blockers.push("too agitated to engage");
  return { has: blockers.length === 0, blockers };
}

// How much of the drive the worst moment of withdrawal is worth against how he feels now. Both
// gameplay settings: the memory of being put into withdrawal matters more than the tail of it.
const PEAK_W = 0.65, NOW_W = 0.45;
// What one piece of reassurance that actually lands is worth. Gameplay setting.
const REASSURE_W = 0.4;
// Above this he says he is not going. Gameplay setting, placed so a full nasal reversal of a
// dependent user (measured peak withdrawal 0.60) refuses unless he is talked to, and a titrated
// reversal (measured peak 0.21) does not refuse at all.
export const REFUSE_AT = 0.45;

/**
 * `track` is the running record of what this patient has been through, kept by createRefusal below.
 */
export function leaveDrive({ peakWithdrawal = 0, withdrawal = 0, reassured = 0 } = {}) {
  return clamp(PEAK_W * clamp(peakWithdrawal) + NOW_W * clamp(withdrawal) - REASSURE_W * clamp(reassured));
}

/**
 * The patient's own running state about going or staying. Reads the engine every tick and nothing
 * else; `reassure()` is called when the player actually says something that lands.
 */
export function createRefusal({ openness = 0 } = {}) {
  const track = { peakWithdrawal: 0, reassured: 0, refusedAt: null, consentedAt: null };
  // W170: patients who know the crew are more open to care and refuse less; a poor standing
  // makes a refusal a little more likely. Default 0 keeps every existing call unchanged.
  const refuseAt = Math.max(0.2, Math.min(0.85, REFUSE_AT + Math.max(-1, Math.min(1, Number(openness) || 0)) * 0.15));

  /**
   * @param {object} v   published vitals
   * @param {object} pat engine patient
   * @param {number} t   call clock, seconds
   * @returns {{state:"quiet"|"refusing"|"consented", changed:boolean, capacity:object, drive:number}}
   */
  function update(v, pat, t) {
    const wd = clamp(pat.opioidWithdrawal ?? 0);
    track.peakWithdrawal = Math.max(track.peakWithdrawal, wd);
    const cap = capacity(v, pat);
    const drive = leaveDrive({ peakWithdrawal: track.peakWithdrawal, withdrawal: wd, reassured: track.reassured });
    let state = "quiet", changed = false;
    if (!cap.has) {
      // He cannot decide, so whatever he was saying a moment ago does not stand. A refusal is not
      // a latch: a patient who refuses and then goes back under is a patient who is going.
      if (track.refusedAt != null) { track.refusedAt = null; changed = true; }
    } else if (drive > refuseAt) {
      state = "refusing";
      if (track.refusedAt == null) { track.refusedAt = t; changed = true; }
    } else if (track.refusedAt != null) {
      // Talked round: he was refusing and now he is not.
      state = "consented";
      track.refusedAt = null; track.consentedAt = t; changed = true;
    }
    return { state, changed, capacity: cap, drive };
  }

  /** The player said something that landed. Returns whether it changed anything. */
  function reassure(weight = 1) {
    const was = track.reassured;
    track.reassured = clamp(track.reassured + weight);
    return track.reassured !== was;
  }

  return { update, reassure, track, get refusing() { return track.refusedAt != null; } };
}

// WHAT THE PLAYER HAS TO SAY. Recognized from the crew's own typed or spoken words to the patient:
// no prompt, no button, no hint that any of it is wanted. These are the three things that actually
// work on a man who has just been put into withdrawal — that nobody is taking him anywhere he does
// not agree to, that nobody has called the police on him, and plainly saying what happened — and
// the patterns are a gameplay setting, not a parser.
const REASSURE_PATIENTS = [
  /\bno(body|-?one)?\b.{0,24}\b(police|cops?|arrest|trouble|jail)\b/i,
  /\byou('?re| are)? not\b.{0,20}\b(in trouble|under arrest|being arrested)\b/i,
  /\b(we|i)('?re| are| am|'?ll| will)?\s*(not|n'?t)\b.{0,24}\b(make|force|take)\b.{0,16}\b(you|him)\b/i,
  /\byou (overdosed|stopped breathing|weren'?t breathing)\b/i,
  /\bwe (gave|had to give) you (some )?(naloxone|narcan)\b/i,
  /\b(you'?re safe|we'?re here to help|we just want to help)\b/i,
];

/** Does this line, said to the patient, reassure him? */
export function reassuresPatient(text = "") {
  return REASSURE_PATIENTS.some((re) => re.test(text));
}
