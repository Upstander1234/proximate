// deathForm.js: pronouncing death on scene (pure rules: no DOM, no Babylon, no physiology writes).
// The crew records the time and what they found. Nothing is prompted or checked while they write;
// the audit reads it after it is filed, against what was actually checked and what was true.
import { minutesApart, parseHM } from "./callClock.js";

/** What the crew says they found. Each is backed by an examination that goes on the record. */
export const DEATH_SIGNS = [
  { id: "noPulse", label: "No carotid pulse", check: "pulse", missing: "a pulse check" },
  { id: "noBreathing", label: "Not breathing", check: "appearance", missing: "a look at the breathing" },
  { id: "pupilsFixed", label: "Pupils fixed", check: "pupils", missing: "a pupil check" },
];

const lastFinding = (events, what) => [...events].reverse().find((e) => e.kind === "finding" && e.what === what);

/** Death can be pronounced once a pulse check has found none, on somebody who is not awake. */
export function deathIndicated(events = [], consciousness = "awake") {
  if (consciousness === "awake") return false;
  const pulse = lastFinding(events, "pulse");
  return !!pulse && pulse.present === false;
}

export const blankDeath = () => ({ time: "", noPulse: false, noBreathing: false, pupilsFixed: false, crew: "" });

/** A death cannot be recorded without a time for it. */
export const canPronounce = (form) => parseHM(form?.time) != null;

/** How far off the written time may be, in minutes, and what each fault costs. [G] */
export const TIME_TOL_MIN = 2;
export const DEATH_FAULT_COST = 15;

/**
 * record: { events, at: minutes past midnight when it was filed, pulse: whether there was one,
 * breathing: whether they were breathing, reactive: whether the pupils reacted }.
 * Returns { faults, score, alive }.
 */
export function reviewDeath(form = blankDeath(), record = {}) {
  const faults = [];
  const events = record.events ?? [];
  const alive = !!record.pulse;
  if (alive) faults.push("The patient still had a pulse. You pronounced someone who was alive.");
  const time = parseHM(form.time);
  if (time == null) faults.push("No time of death is written.");
  else if (record.at != null && minutesApart(time, record.at) > TIME_TOL_MIN) faults.push("The time of death written does not match the clock.");
  for (const sign of DEATH_SIGNS) {
    if (!form[sign.id]) continue;
    if (!lastFinding(events, sign.check)) faults.push(`"${sign.label}" is marked without ${sign.missing}.`);
  }
  if (form.noBreathing && record.breathing) faults.push('"Not breathing" is marked, and the patient was breathing.');
  if (form.pupilsFixed && record.reactive) faults.push('"Pupils fixed" is marked, and the pupils still reacted.');
  const left = DEATH_SIGNS.filter((s) => !form[s.id]).map((s) => s.label.toLowerCase());
  if (left.length) faults.push(`Not recorded on the form: ${left.join(", ")}.`);
  if (!String(form.crew ?? "").trim()) faults.push("You did not sign the form.");
  const score = alive ? 0 : Math.max(0, 100 - DEATH_FAULT_COST * faults.length);
  return { faults, score, alive };
}

/** The review as lines a screen can print. */
export const deathLines = (review) => (review.faults.length
  ? [`Record of death: ${review.score} of 100`, ...review.faults.map((f) => `  ${f}`)]
  : [`Record of death: ${review.score} of 100. Nothing is missing.`]);
