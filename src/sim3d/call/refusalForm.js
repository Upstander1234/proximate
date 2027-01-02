// refusalForm.js: the refusal of care form (pure rules: no DOM, no Babylon, no physiology writes).
// The crew fills it in on scene. Nothing on it is prompted or checked while they write; the audit
// reads it after it is filed, against what was actually asked, measured and true at the signature.

/** The four things orientation is assessed on, and how a crew member asks each one. */
export const ORIENTATION = [
  { id: "person", label: "Oriented to person", ask: /\b(what('?s| is)? ?your (full )?name|who are you|(tell|give) me your name|can you tell me your name)\b/i },
  { id: "place", label: "Oriented to place", ask: /\b(where (are (you|we)|do you think (you are|we are))|(know|tell me) where you are|where is this)\b/i },
  { id: "time", label: "Oriented to time", ask: /\b(what (day|date|month|year|time)( of the week)? is (it|today)|what('?s| is) (the|today'?s) (date|day|month|year|time)|what (day|year) do you think it is)\b/i },
  { id: "event", label: "Oriented to event", ask: /\b(what happened|(know|remember|tell me) what happened|why (are we|am i) here|why we'?re here)\b/i },
];

/** Which orientation questions a line asks. */
export const orientationAsked = (text = "") => ORIENTATION.filter((o) => o.ask.test(text)).map((o) => o.id);

const partOfDay = (hour) => (hour < 5 ? "night" : hour < 12 ? "morning" : hour < 17 ? "afternoon" : hour < 21 ? "evening" : "night");

/** What an awake patient says to each. Names come from the history rules, so person is not here. */
export function orientationAnswer(id, { name = "", hour = 12 } = {}) {
  if (id === "person") return `"It's ${name}."`;
  if (id === "place") return `"My place. I'm at home."`;
  if (id === "time") return `"It's Monday. ${partOfDay(hour)[0].toUpperCase()}${partOfDay(hour).slice(1)}, right?"`;
  if (id === "event") return `"I don't know. I guess I passed out."`;
  return null;
}

/** An empty form. */
export const blankRefusal = () => ({
  name: "", person: false, place: false, time: false, event: false, understands: false,
  risks: "", alternatives: "", signed: false, wouldNotSign: false, witness: "", crew: "",
});

/** The line for the patient's signature can be left one of two ways: signed, or would not sign. */
export const canFile = (form) => !!(form?.signed || form?.wouldNotSign);

/**
 * Hand the patient the pen. They sign only if they are refusing and can follow what they are
 * signing; otherwise they say why not.
 */
export function offerPen({ capacity = { has: false }, refusing = false } = {}) {
  if (!capacity.has) return { signed: false, say: "The patient cannot follow this well enough to sign." };
  if (!refusing) return { signed: false, say: 'PATIENT: "I never said I was not going."' };
  return { signed: true, say: 'PATIENT: "Fine. Give it here."' };
}

const BREATHING = /\b(stop(ped|s|ping)? breathing|not breathing|quit breathing|overdos|wear(s|ing)? off|come back|happen again|go (back )?under|pass(ing)? out again)/i;
const DEATH = /\b(die|dies|dying|death|dead|kill)/i;
const CALL_BACK = /\b(911|call (us |me |back|again)|call back)/i;

/** What each fault costs out of 100. [G] */
export const REFUSAL_FAULT_COST = 12;

/**
 * Audit the filed form.
 * record: { patientName, asked: orientation ids the crew asked, capacity: {has, blockers} at the
 * signature, measured: vital keys on the record, naloxone: whether it was given }.
 * Returns { faults: [string], score }.
 */
export function reviewRefusal(form = blankRefusal(), record = {}) {
  const faults = [];
  const asked = new Set(record.asked ?? []);
  const name = String(form.name ?? "").trim().toLowerCase();
  if (!name) faults.push("The patient's name is not on the form.");
  else if (record.patientName && !String(record.patientName).toLowerCase().split(/\s+/).some((p) => name.split(/\s+/).includes(p))) {
    faults.push(`The name on the form is not the patient's (${record.patientName}).`);
  }
  if (record.capacity && !record.capacity.has) faults.push(`Signed while the patient was ${(record.capacity.blockers ?? []).join(", ") || "not able to decide"}.`);
  const ticked = ORIENTATION.filter((o) => form[o.id]);
  const unasked = ticked.filter((o) => !asked.has(o.id)).map((o) => o.id);
  if (unasked.length) faults.push(`Marked oriented to ${unasked.join(", ")} without having asked.`);
  const left = ORIENTATION.filter((o) => !form[o.id]).map((o) => o.id);
  if (left.length) faults.push(`Orientation not recorded for ${left.join(", ")}.`);
  if (!form.understands) faults.push("Nothing says the patient understood the risks.");
  if (!String(form.alternatives ?? "").trim()) faults.push("No alternatives to transport were offered.");
  const risks = String(form.risks ?? "");
  if (!risks.trim()) faults.push("No risks were written down.");
  else {
    if (record.naloxone && !BREATHING.test(risks)) faults.push("The risk of the overdose coming back is not written down.");
    if (!DEATH.test(risks)) faults.push("The risk of dying is not written down.");
    if (!CALL_BACK.test(risks)) faults.push("Nothing says to call 911 again.");
  }
  if (!(record.measured ?? []).length) faults.push("No vital signs were taken before the refusal.");
  if (!form.signed && !form.wouldNotSign) faults.push("The patient's signature line is blank.");
  if (!String(form.witness ?? "").trim()) faults.push("No witness is named.");
  if (!String(form.crew ?? "").trim()) faults.push("You did not sign the form.");
  return { faults, score: Math.max(0, 100 - REFUSAL_FAULT_COST * faults.length) };
}

/** The review as lines a screen can print. */
export const refusalLines = (review) => (review.faults.length
  ? [`Refusal form: ${review.score} of 100`, ...review.faults.map((f) => `  ${f}`)]
  : [`Refusal form: ${review.score} of 100. Nothing is missing.`]);
