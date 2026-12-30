// training.js: guided training cases with tutorial prompts and a short self-check.
//
// Each training case walks through one of the game's own written scenarios in data/scenarios.js:
// what to notice first, what to ask, which impression the scenario accepts, what its resolve()
// teaches, and how to hand over. Every prompt and every answer below restates that scenario's
// own text (dispatch, bystanders, probes, extra actions, resolve). Nothing new is taught here.
//
// The tutorial prompts are the point of a training case: on a real call the game gives no
// step-by-step coaching, so these live in the study material and are read before or after a call.
// The self-check gives immediate feedback and points back at the prompts to reread.
//
// Pure: no DOM, no engine, no protected imports, so node can check it.

import { objectivesFor } from "./objectives.js";

export const TRAINING_NOTE = "Training cases walk through the game's own written scenarios. They are study material, not a certification course or medical advice.";

const RAW_CASES = [
  {
    id: "od-first-call",
    scen: "od",
    title: "Unresponsive, slow breathing",
    level: "EMT",
    minutes: 6,
    summary: "A young man on the bathroom floor, breathing slow and shallow, pupils pinpoint. A needle on the tile. His friend is in the hallway.",
    objectives: ["name-it", "vitals", "handoff", "od-naloxone", "od-impression", "scene-safety"],
    prompts: [
      { id: "od-p1", title: "Look at the floor before your hands go down",
        prompt: "The scenario puts an uncapped needle on the tile beside him. Put gloves on and look before you kneel.",
        why: "The scenario's hazard line: \"Uncapped needle on the tile beside him. Sharps risk, watch your hands.\" A needlestick on scene costs the call." },
      { id: "od-p2", title: "Read the breathing and the pupils",
        prompt: "Slow, shallow breathing, pinpoint pupils, unresponsive. Look at his breathing and color, tap and shout, and check the pupils.",
        why: "The scenario's impression: \"On the bathroom floor. Breathing slow and shallow, pupils down to pinpoints.\"" },
      { id: "od-p3", title: "Ask the friend, and settle him first",
        prompt: "He cannot answer questions. His friend called it in and is in the hallway. The friend holds the history back until he is reassured, and he is afraid of two things at once: that his friend may die, and that the police will be involved. Answer both before the history comes.",
        why: "The history is the scenario's own probe text. What the friend holds back, and what settles him, is the scenario's 3D staging (sim3d/call/scenario3d.js, od)." },
      { id: "od-p4", title: "Declare an impression",
        prompt: "Slow breathing with pinpoint pupils is an overdose with respiratory failure. The scenario counts Overdose / Poisoning or Respiratory Arrest / Failure as correct.",
        why: "The scenario's resolve counts ODPO or RARF as correct." },
      { id: "od-p5", title: "Airway, then ventilation, then naloxone",
        prompt: "If he vomits, roll him and clear the airway before bagging. The scenario's order is: roll, suction, adjunct, ventilate. Then give naloxone, titrated to his breathing, not his pupils.",
        why: "The scenario's resolve: \"THE AIRWAY MUST BE CLEAR BEFORE IT CAN BE MANAGED.\" and \"Ventilations first, then naloxone: titrated to his breathing, not his eyes.\"" },
      { id: "od-p6", title: "Hand over at the hospital",
        prompt: "Give the bedside report with what you found, what you gave and how he responded. A full set of vitals means pulse, blood pressure and oxygen saturation. Declare your impression when the review asks for it.",
        why: "The handoff is scored against what mattered for this patient, and the call's objectives ask for vitals, a handoff report, a radio patch and a chart." },
    ],
    check: [
      { id: "od-q1", q: "He vomits while you are getting ready to bag him. What order does the scenario teach?",
        choices: ["Roll him, suction, place an adjunct, then ventilate", "Ventilate first, then suction", "Give naloxone first, then roll him", "Start chest compressions"],
        answer: 0,
        why: "resolve(): \"Roll. Then suction. Then adjunct. Then ventilate. That order is not a preference.\" (Prompt: Airway, then ventilation, then naloxone.)" },
      { id: "od-q2", q: "Which impressions does this scenario accept as correct?",
        choices: ["Overdose / Poisoning or Respiratory Arrest / Failure", "Seizure", "Anaphylaxis", "Airway Obstruction"],
        answer: 0,
        why: "The scenario's resolve counts ODPO or RARF as correct. (Prompt: Declare an impression.)" },
      { id: "od-q3", q: "What does the scenario say naloxone is titrated to?",
        choices: ["His breathing", "His pupils", "His blood pressure", "His heart rate"],
        answer: 0,
        why: "resolve(): \"titrated to his breathing, not his eyes.\" (Prompt: Airway, then ventilation, then naloxone.)" },
    ],
  },
  {
    id: "fbao-restaurant",
    scen: "fbao",
    title: "Choking at a restaurant table",
    level: "EMT",
    minutes: 6,
    summary: "A woman in her fifties choking at a restaurant table. Half the restaurant is standing, and a man who says he is a dentist keeps trying to reach into her mouth.",
    objectives: ["name-it", "vitals", "handoff", "fbao-cpr", "fbao-impression", "scene-safety"],
    prompts: [
      { id: "fbao-p1", title: "Stop the finger sweep",
        prompt: "A man at the table says he is a dentist and keeps reaching into her mouth. Keep hands out of it: the scenario's blind finger sweep is a critical error that drives the object deeper.",
        why: "The scenario's own blind finger sweep action: \"You put a finger in blind and you drive it further down... Never do that again.\"" },
      { id: "fbao-p2", title: "Ask the table what they saw",
        prompt: "Nobody at the table is family. The dentist saw it: mid-bite, laughing, grabbed her throat, no sound, down about a minute ago. Allergies and medicines are unknown, and unknown is not the same as negative.",
        why: "The scenario's OPQRST and SAMPLE probes: a witnessed sudden choking on food, and an unidentified patient with no reliable collateral history." },
      { id: "fbao-p3", title: "Call it an airway obstruction",
        prompt: "Witnessed choking on food with no sound is a complete foreign body airway obstruction. The scenario counts Airway Obstruction as correct.",
        why: "The scenario's resolve counts CHOK as correct. Its impression: clutching her throat, not making a sound." },
      { id: "fbao-p4", title: "When she goes unresponsive, compress the chest",
        prompt: "A completely obstructed patient who goes unconscious gets chest compressions. They raise intrathoracic pressure and are the maneuver that moves the object. You cannot bag air past a lodged object.",
        why: "resolve(): \"when a completely obstructed patient goes unconscious, you START CHEST COMPRESSIONS... they are the only thing that will move that bolus.\"" },
      { id: "fbao-p5", title: "The definitive removal",
        prompt: "Once basic maneuvers fail, the scenario's own paramedic action removes the object under direct vision with laryngoscopy and Magill forceps.",
        why: "The scenario's clearFB action: \"Blade in, you see it, and the forceps take it out whole.\"" },
    ],
    check: [
      { id: "fbao-q1", q: "What does the scenario call a blind finger sweep?",
        choices: ["An error that drives the object deeper", "The first move to try", "A substitute for compressions", "Safe once she is unresponsive"],
        answer: 0,
        why: "The scenario marks a blind finger sweep as a critical error: the object is pushed past the cords. (Prompt: Stop the finger sweep.)" },
      { id: "fbao-q2", q: "She is now unresponsive with a complete obstruction. What does the scenario teach as the maneuver?",
        choices: ["Chest compressions", "A blind finger sweep", "Bagging harder", "Waiting for the object to pass"],
        answer: 0,
        why: "resolve(): compressions are the Heimlich done properly on someone who cannot stand up. (Prompt: When she goes unresponsive, compress the chest.)" },
      { id: "fbao-q3", q: "How is the obstruction definitively removed in this scenario?",
        choices: ["Direct laryngoscopy with Magill forceps", "Back blows", "A blind finger sweep", "Suction alone"],
        answer: 0,
        why: "The scenario's clearFB action removes the visible object with laryngoscopy and forceps. (Prompt: The definitive removal.)" },
    ],
  },
  {
    id: "anaph-party",
    scen: "anaph",
    title: "Anaphylaxis at a party",
    level: "EMT",
    minutes: 6,
    summary: "A woman in her twenties at a party, unable to get a breath after eating something. Her lips are thick, hives across her chest, four friends with her.",
    objectives: ["name-it", "vitals", "handoff", "anaph-epinephrine", "anaph-impression", "scene-safety"],
    prompts: [
      { id: "anaph-p1", title: "Recognise the pattern",
        prompt: "She ate something at a party minutes ago. Her lips and tongue are swollen, she has hives and a diffuse wheeze. That is anaphylaxis with airway involvement.",
        why: "The scenario's probes: angioedema of the lips and tongue, diffuse wheeze, and a known peanut allergy with a reaction right after eating." },
      { id: "anaph-p2", title: "Find the auto-injector",
        prompt: "She points at her bag: she carries an epinephrine auto-injector. One of her friends is holding the handbag and has not thought to look inside it. Ask for it.",
        why: "The SAMPLE probe: \"Peanuts. Allergic. I have... a pen...\" and the scenario's bystanders line about the handbag." },
      { id: "anaph-p3", title: "Epinephrine first",
        prompt: "Epinephrine is the drug of choice in anaphylaxis. Antihistamines and steroids do not treat it. If the base hospital orders diphenhydramine and a steroid, that order is wrong for this patient.",
        why: "resolve(): \"Epinephrine IM is THE DRUG OF CHOICE. Nothing else is.\" and \"DIPHENHYDRAMINE DOES NOT TREAT ANAPHYLAXIS.\"" },
      { id: "anaph-p4", title: "Declare anaphylaxis and hand over",
        prompt: "Choose Anaphylaxis as your impression, then tell the receiving team what you found and what you gave.",
        why: "The scenario's resolve counts ANPH as correct." },
    ],
    check: [
      { id: "anaph-q1", q: "What is the drug of choice for anaphylaxis in this scenario?",
        choices: ["Epinephrine", "Diphenhydramine", "A steroid", "Albuterol alone"],
        answer: 0,
        why: "resolve(): \"Epinephrine IM is THE DRUG OF CHOICE. Nothing else is.\" (Prompt: Epinephrine first.)" },
      { id: "anaph-q2", q: "The base hospital orders diphenhydramine and a steroid. What does the scenario teach?",
        choices: ["That order is wrong here; epinephrine is the drug of choice", "It is the correct first order", "It replaces epinephrine", "It should be given before epinephrine"],
        answer: 0,
        why: "The scenario's medical control order is marked incorrect; resolve() says diphenhydramine does not treat anaphylaxis. (Prompt: Epinephrine first.)" },
      { id: "anaph-q3", q: "Where is her epinephrine?",
        choices: ["In her handbag, which a friend is holding", "On the kitchen counter", "Only in the ambulance", "She does not carry one"],
        answer: 0,
        why: "The SAMPLE probe and the bystanders line: she carries an auto-injector, and her friends are holding her handbag. (Prompt: Find the auto-injector.)" },
    ],
  },
];

function resolveCase(raw) {
  const known = new Map(objectivesFor(raw.scen).map((o) => [o.id, o]));
  const objectives = raw.objectives.map((id) => {
    const o = known.get(id);
    if (!o) throw new Error(`training case ${raw.id}: no objective ${id} for scenario ${raw.scen}`);
    return o;
  });
  return { ...raw, objectives };
}

/** Every training case, with its objectives resolved to the live objective definitions. */
export const TRAINING_CASES = RAW_CASES.map(resolveCase);

/** One training case by id, or null. */
export function trainingCase(id) {
  return TRAINING_CASES.find((c) => c.id === id) ?? null;
}

/** Score a training case's self-check. `answers` is the picked choice index per question (-1 or missing = skipped). */
export function scoreTraining(id, answers = []) {
  const c = trainingCase(id);
  if (!c) throw new Error(`no such training case: ${id}`);
  const results = c.check.map((q, i) => {
    const picked = Number.isInteger(answers[i]) && answers[i] >= 0 && answers[i] < q.choices.length ? answers[i] : -1;
    return { id: q.id, picked, answer: q.answer, ok: picked === q.answer, why: q.why };
  });
  const wrong = results.filter((r) => !r.ok);
  return {
    id: c.id,
    correct: results.length - wrong.length,
    total: results.length,
    results,
    // The prompts to reread, taken from each wrong answer's own hint.
    review: wrong.map((r) => ({ id: r.id, answer: c.check.find((q) => q.id === r.id).choices[r.answer], why: r.why })),
  };
}
