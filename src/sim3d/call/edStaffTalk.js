// edStaffTalk.js: what the receiving team says when the report lands. The bay already decides who
// is standing there (edBay.js bayStaff) and the report already knows what it left out and what it
// claimed (radioReport.js reportGaps); this turns those two into the one or two things a nurse or a
// physician actually asks while the patient is being moved across.
//
// The player may answer each one (transportUi.js asks them one at a time). The answer is kept in the
// player's own words and one that never came is counted. Nothing here reads an answer for truth.
//
// Boundaries:
//   - it reads, it never writes. Nothing here changes the record, the audit, the score or the
//     patient. A question is a question: whether to answer it is the player's own business.
//   - no physiology and no judgement of the call. The team asks about what the handoff left out,
//     not about whether the care was right.
//   - nobody asks about what they can see. The patient's age and sex are in front of them and the
//     ETA is moot once the doors are open, so those gaps produce nothing at the bedside even
//     though the radio patch is marked down for them.

import { applyPron, pron } from "../../pronouns.js";

/** Who asks about what. A role asks what that role is about to need. */
export const WHO_ASKS = {
  // The nurse is about to chart it and give the next one, so the drugs and the line are hers.
  naloxoneGiven: "nurse", access: "nurse", vitals: "nurse",
  // The airway and the breathing belong to whoever is taking them over at the head of the bed.
  airway: "physician", ventilating: "physician", oxygen: "physician", arrest: "physician",
  // What was taken and how long they were down both decide what the physician does next, so both
  // are theirs. The pupil check is an assessment the nurse is about to chart.
  "what they took": "physician", "when they were last seen": "physician", pupils: "nurse",
  "their treatment at home": "physician",
};

/** What each one says. Short, because they are saying it while they move the patient across. The
 *  braces are the patient's pronouns (pronouns.js applyPron), filled in by bayQuestions. */
export const QUESTIONS = {
  naloxoneGiven: "Did {subj} get any naloxone? How much, and when?",
  access: "Have you got a line in {obj}?",
  vitals: "What were {poss} numbers on the way in?",
  airway: "What have you got in {poss} airway?",
  ventilating: "Did {subj} breathe without help on the way in?",
  oxygen: "Have you got {obj} on anything?",
  arrest: "Did {subj} arrest on you?",
  "what they took": "Any idea what {subj} took? Did you find anything in the apartment?",
  "when they were last seen": "When {was} {subj} last seen up and talking?",
  pupils: "What were {poss} pupils doing?",
  "their treatment at home": "What {is} {subj} on at home for this, and when was the last time?",
};

/**
 * Gaps the reader raises that nobody in the bay asks about, and why. All of these are real gaps in
 * the radio patch, where the team cannot see the patient and is deciding what to have ready. In the
 * bay they are not: the ETA is answered by the crew standing there, and the age and the sex are on
 * the trolley in front of them, which is this file's own rule at the top. Written as a named set
 * rather than left to the QUESTIONS lookup quietly falling through, so a gap with no words anywhere
 * is a defect and a deliberate silence is a decision somebody can read.
 *
 * Age and sex were briefly given words here and the bay's own check caught it, which is what that
 * check is for.
 */
export const BAY_SILENT = new Set(["eta", "age", "sex", "the whole report"]);

/** And what they say when the handoff claimed something the record does not hold. */
export const CHALLENGES = {
  naloxoneGiven: "You said naloxone. I have nothing on the run sheet for it.",
  access: "You said a line. I am not seeing one.",
  ventilating: "You said you were ventilating {obj}. From here it looks like {subj} {has} been breathing.",
  oxygen: "You said oxygen. There is nothing on {obj}.",
  airway: "You said an airway. {Poss} mouth is empty.",
  arrest: "You said {subj} arrested. Nothing on the strip says so.",
  vitals: "Those numbers, where did they come from? Nothing is written down.",
  // No challenge for the substance on purpose: it can be learned from the family, and nothing
  // writes an interview to the record, so a named drug with no bottle found is not a claim out of
  // nothing. Pupils are only knowable by looking, and looking is on the record.
  pupils: "You told me {poss} pupils. There is no pupil check on the sheet.",
};

/** [G] How many of them speak. A receiving team asks one or two things, not a list. */
export const MAX_QUESTIONS = 2;

/** [G] Below this the move went badly enough that whoever is lifting says so. */
export const HARD_MOVE_EASE = 1;

/** Who is in the bay to say it, by role, falling back to the one nurse who is always there. */
export function speaker(staff = [], role = "nurse") {
  if (staff.some((p) => p.role === role)) return role;
  return staff.some((p) => p.role === "nurse") ? "nurse" : (staff[0]?.role ?? "nurse");
}

/**
 * What the team says, worst first: a claim the record does not hold before a gap in it, because one
 * is a correction and the other is a question. Each line is { role, line, about } so a screen can
 * show who said it without holding a second copy of the reasoning.
 *
 * `ease` is the bed transfer's own margin (edBay.js moveEase), passed when there is one: a move
 * that went badly is the one thing the team remarks on that the handoff has nothing to do with.
 */
export function bayQuestions({ gaps = {}, staff = [], ease = null, pr = pron({ pronouns: "he" }) } = {}) {
  const out = [];
  const add = (about, line, role) => {
    if (out.length >= MAX_QUESTIONS || out.some((q) => q.about === about)) return;
    out.push({ role: speaker(staff, role ?? WHO_ASKS[about] ?? "nurse"), line: applyPron(line, pr), about });
  };
  for (const tag of gaps.unsupported ?? []) if (CHALLENGES[tag]) add(tag, CHALLENGES[tag]);
  for (const tag of gaps.missed ?? []) if (QUESTIONS[tag]) add(tag, QUESTIONS[tag]);
  // Said last and counted separately, because it is about the move and not about the report. The
  // technician is the one with their hands on the sheet.
  if (ease != null && ease < HARD_MOVE_EASE) {
    out.push({ role: speaker(staff, "technician"), about: "move",
      line: "Let us get more hands on that next time.", move: true });
  }
  return out;
}

/** The ones that want an answer. The remark about the move is said and left there. */
export function answerable(questions = []) { return questions.filter((q) => !q.move); }

/** The same, as lines a screen can print, each with who said it. */
export function bayVoiceLines(questions = []) {
  return questions.map((q) => `${q.role === "physician" ? "Doctor" : q.role === "technician" ? "Tech" : "Nurse"}: ${q.line}`);
}
