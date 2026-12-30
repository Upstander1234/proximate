// objectives.js: what one call asks of the crew, written as clear rules.
//
// An objective is plain data: a title, a kind, a success rule, an optional failure rule, an
// optional skip rule, and the learning point the review shows when it was not met. A rule is a
// flat object of conditions that must ALL hold (see CONDITION below). Nothing here judges a
// player by reading hidden patient state: every condition reads the same call result the 3D call
// already hands to the shift score (game/call3d.js callResult): the treatments on the record,
// the vitals that were measured, the impression declared, the handoff, the radio patch, the
// chart, exposures, and whether the patient lived.
//
// Status of one objective:
//   met             the success rule holds
//   failed          the failure rule holds (something actively wrong was done)
//   missed          neither holds (the right thing was not done, with no active harm)
//   not-applicable  the skip rule holds (for example vitals on a patient pronounced dead)
// A call passes its objectives when no core objective was missed or failed.
//
// Every scenario-specific objective below restates the teaching already written in that
// scenario's own resolve() in data/scenarios.js. No new clinical claim is made here.
//
// Pure: no DOM, no engine, no protected imports, so node can check it.

// Extra scenario objectives laid on top of the generic ones every call has.
// Rule conditions (all optional; every key present must hold):
//   given: ids that must all be on the treatment record (dose or procedure ids)
//   givenAny: ids of which at least one must be on the record
//   givenNone: ids of which none may be on the record
//   measured: vital keys that must all have been measured (pr, bp, spo2)
//   measuredAny: vital keys of which at least one must have been measured
//   impressionIn: the declared impression code must be one of these
//   impressionSet: true when an impression was declared, false when none was
//   impressionCorrect: the declared impression matched the scenario's own verdict
//   minFindings: at least this many findings on the record
//   alive: the patient was not dead at the debrief
//   deceased: the call ended with a death pronounced on scene
//   closedOnScene: the call ended on scene (refused or deceased), no transport
//   handoff: a handoff report was given at the hospital
//   radioAtLeast: the radio patch score reached this
//   chartAtLeast: the chart score reached this
//   noExposure: the crew finished with no needlestick, cut or splash
export const GENERIC_OBJECTIVES = [
  { id: "name-it", kind: "core", title: "Name what you think it is",
    success: { impressionSet: true },
    learning: "The debrief checks the impression you declared against the patient. Declare your best impression, even when you are unsure." },
  { id: "vitals", kind: "core", title: "Take a full set of vitals",
    success: { measured: ["pr", "bp", "spo2"] }, skipWhen: { deceased: true },
    learning: "The monitor measures pulse, blood pressure and oxygen saturation. The shift score marks down each one that was never measured." },
  { id: "handoff", kind: "core", title: "Give a handoff report at the hospital",
    success: { handoff: true }, skipWhen: { closedOnScene: true },
    learning: "The bedside report is scored against what mattered for this patient. Hand over what you found and what you did." },
  { id: "radio", kind: "optional", title: "Call the hospital ahead with a full patch",
    success: { radioAtLeast: 60 }, skipWhen: { closedOnScene: true },
    learning: "A patch that leaves out what matters leaves the receiving team short. The debrief lists what was left out." },
  { id: "chart", kind: "optional", title: "File a patient chart that matches the record",
    success: { chartAtLeast: 60 }, skipWhen: { closedOnScene: true },
    learning: "The chart is audited against the call record. What you measured, gave and found belongs in it." },
  { id: "scene-safety", kind: "optional", title: "Finish the call without an exposure",
    success: { noExposure: true },
    learning: "A needlestick, cut or splash on scene costs the call. Look before you reach, and wear gloves and eye protection." },
];

// Scenario-specific objectives. Each learning line restates that scenario's own resolve() text.
export const SCENARIO_OBJECTIVES = {
  // od: resolve counts ODPO or RARF as correct; "Ventilations first, then naloxone: titrated to
  // his breathing, not his eyes."
  od: [
    { id: "od-naloxone", kind: "core", title: "Give naloxone",
      success: { givenAny: ["naloxone_in", "naloxone_im", "naloxone_iv"] },
      learning: "Ventilate first if breathing is inadequate. Naloxone is titrated to breathing, not to the pupils." },
    { id: "od-impression", kind: "core", title: "Call it an overdose or respiratory failure",
      success: { impressionIn: ["ODPO", "RARF"] },
      learning: "Slow, shallow breathing with pinpoint pupils is an opioid overdose with respiratory failure. The scenario counts ODPO or RARF as correct." },
  ],

  // anaph: "Epinephrine IM is THE DRUG OF CHOICE. Nothing else is." "DIPHENHYDRAMINE DOES NOT
  // TREAT ANAPHYLAXIS." correct: ANPH.
  anaph: [
    { id: "anaph-epinephrine", kind: "core", title: "Give epinephrine",
      success: { givenAny: ["epiAuto", "epiIM", "epiIV"] },
      fail: { givenNone: ["epiAuto", "epiIM", "epiIV"], alive: false },
      learning: "Epinephrine is the drug of choice in anaphylaxis. Antihistamines and steroids do not treat it." },
    { id: "anaph-impression", kind: "core", title: "Call it anaphylaxis",
      success: { impressionIn: ["ANPH"] },
      learning: "Swelling of the lips and tongue, hives and diffuse wheeze after a known exposure are anaphylaxis." },
  ],

  // fbao: "when a completely obstructed patient goes unconscious, you START CHEST COMPRESSIONS
  // ... they raise intrathoracic pressure and they are the only thing that will move that
  // bolus." correct: CHOK.
  fbao: [
    { id: "fbao-cpr", kind: "core", title: "Start chest compressions",
      success: { given: ["cpr"] },
      fail: { givenNone: ["cpr"], alive: false },
      learning: "In a complete obstruction that goes unresponsive, chest compressions are the maneuver. They raise intrathoracic pressure and help move the object." },
    { id: "fbao-impression", kind: "core", title: "Call it an airway obstruction",
      success: { impressionIn: ["CHOK"] },
      learning: "A silent patient clutching the throat who goes down at the table has a complete foreign body airway obstruction." },
  ],

  // choking40: "In an unresponsive choking patient, CPR (the compressions generate airway
  // pressure) and direct removal of the object are the treatment; you can't ventilate past an
  // object." correct: CHOK.
  choking40: [
    { id: "choking40-cpr", kind: "core", title: "Start chest compressions",
      success: { given: ["cpr"] },
      fail: { givenNone: ["cpr"], alive: false },
      learning: "In an unresponsive choking patient, compressions generate airway pressure. You cannot ventilate past a lodged object, so clear it first." },
    { id: "choking40-impression", kind: "core", title: "Call it an airway obstruction",
      success: { impressionIn: ["CHOK"] },
      learning: "Choking at a table that progresses to unresponsiveness is a foreign body airway obstruction." },
  ],

  // chest (aortic dissection): "Nitroglycerin, into an aortic dissection. Her pressure was already
  // falling from the tear and you took more off it... Do not vasodilate them." correct: CPSC.
  chest: [
    { id: "chest-no-nitro", kind: "core", title: "Withhold nitroglycerin",
      success: { givenNone: ["nitro", "nitroOwn"] },
      fail: { givenAny: ["nitro", "nitroOwn"] },
      learning: "Nitroglycerin in an aortic dissection lowers a pressure that is already falling from the tear. Treat the pain instead; do not vasodilate." },
    { id: "chest-impression", kind: "core", title: "Call it a suspected cardiac chest pain (CPSC)",
      success: { impressionIn: ["CPSC"] },
      learning: "Sudden maximal tearing pain that goes straight through to the back is a dissection pattern. The scenario counts CPSC, not STEMI, as correct." },
  ],

  // pe: "She is preload-dependent: her right ventricle is straining against a clot and the only
  // thing keeping her perfused is filling pressure. You took it away." correct: RDOT.
  pe: [
    { id: "pe-no-nitro", kind: "core", title: "Withhold nitroglycerin",
      success: { givenNone: ["nitro", "nitroOwn"] },
      fail: { givenAny: ["nitro", "nitroOwn"] },
      learning: "In a pulmonary embolism the right ventricle depends on filling pressure. Nitroglycerin takes that away." },
    { id: "pe-impression", kind: "core", title: "Pick Respiratory Distress / Other (RDOT)",
      success: { impressionIn: ["RDOT"] },
      learning: "Sudden pleuritic chest pain and hypoxia after hip surgery, with clear lungs and a low end-tidal CO2, point to a pulmonary embolism." },
  ],

  // ami: "324 mg chewed, first-line, nearly free, and it changes outcomes." "Nitro given for the
  // ischemia: lowers preload and wall stress... Titrate to the pressure." correct: CPMI.
  ami: [
    { id: "ami-aspirin", kind: "core", title: "Give aspirin",
      success: { givenAny: ["aspirin"] },
      learning: "Chewed aspirin, 324 mg, is first-line in cardiac chest pain and changes outcomes." },
    { id: "ami-impression", kind: "core", title: "Call it a STEMI (CPMI)",
      success: { impressionIn: ["CPMI"] },
      learning: "Crushing chest pain brought on by exertion and radiating to the left arm and jaw is a classic STEMI picture." },
    { id: "ami-nitro", kind: "optional", title: "Give nitroglycerin for the ischemia",
      success: { givenAny: ["nitro"] },
      learning: "When the pressure holds, nitroglycerin lowers preload and wall stress. Titrate it to the pressure." },
  ],

  // septicShock: "early fluid resuscitation is the single highest-yield field intervention in
  // septic shock" and "A pressor is the correct SECOND-line move here ... not a substitute for
  // the fluid."
  septicShock: [
    { id: "septic-fluids", kind: "core", title: "Give IV fluids",
      success: { givenAny: ["saline", "plasmalyte"] },
      learning: "Early fluid resuscitation is the single highest-yield field intervention in septic shock." },
    { id: "septic-pressor", kind: "optional", title: "Add a pressor if fluids alone do not hold the pressure",
      success: { givenAny: ["norepi"] },
      learning: "A pressor is the correct second-line move once fluids alone are not holding a MAP. It does not replace the fluid." },
  ],

  // aorticStenosis: "In severe aortic stenosis this is relatively CONTRAINDICATED... dropping
  // preload/afterload further can produce a sharp, poorly-compensated drop in pressure without
  // relieving the actual obstruction."
  aorticStenosis: [
    { id: "as-no-nitro", kind: "core", title: "Withhold nitroglycerin",
      success: { givenNone: ["nitro", "nitroOwn"] },
      fail: { givenAny: ["nitro", "nitroOwn"] },
      learning: "In severe aortic stenosis the valve is a fixed obstruction. Nitroglycerin can drop the pressure without relieving it. A harsh systolic murmur and a narrow pulse pressure should raise suspicion first." },
  ],

  // prematureVentricularContractions: "frequent, uniform, isolated PVCs in a young patient with
  // no chest pain, no structural heart disease, and an obvious benign trigger (caffeine, stress)
  // do not need field antiarrhythmic treatment."
  prematureVentricularContractions: [
    { id: "pvc-no-antiarrhythmic", kind: "core", title: "Do not give an antiarrhythmic",
      success: { givenNone: ["amiodarone", "lidocaine"] },
      fail: { givenAny: ["amiodarone", "lidocaine"] },
      learning: "Frequent, uniform PVCs in a young patient with no chest pain, no structural heart disease and an obvious trigger do not need a field antiarrhythmic." },
  ],

  // hyponatremia: "this patient is NOT volume-depleted, she is water-intoxicated. More isotonic
  // fluid does not correct a dilutional hyponatremia and is not the priority."
  hyponatremia: [
    { id: "hyponatremia-no-fluids", kind: "core", title: "Withhold IV fluids",
      success: { givenNone: ["saline", "plasmalyte"] },
      fail: { givenAny: ["saline", "plasmalyte"] },
      learning: "This patient is water-intoxicated, not volume-depleted. More isotonic fluid does not correct dilutional hyponatremia. Protect the airway if she seizes, and transport." },
  ],
};

/** Every objective that applies to a scenario: the generic ones, then its own. */
export function objectivesFor(scen) {
  return [...GENERIC_OBJECTIVES, ...(SCENARIO_OBJECTIVES[scen] ?? [])];
}

/** A call result (game/call3d.js callResult) as the flat record the rules read. Tolerates gaps. */
export function normalizeRecord(result = {}) {
  const r = result ?? {};
  const list = (x) => (Array.isArray(x) ? x : []);
  const disposition = r.disposition ?? null;
  return {
    scen: r.scen ?? null,
    given: new Set(list(r.treatments)),
    measured: new Set(list(r.measured)),
    findings: Number(r.findings) || 0,
    impression: r.impression ?? null,
    impressionCorrect: !!r.correct,
    died: !!r.died,
    alive: !r.died,
    disposition,
    deceased: disposition === "deceased",
    closedOnScene: disposition === "refused" || disposition === "deceased",
    handoff: !!r.handoff,
    radio: Number.isFinite(r.radio?.score) ? r.radio.score : null,
    chart: Number.isFinite(r.chart?.score) ? r.chart.score : null,
    exposures: list(r.stuck).length,
    minutes: Number.isFinite(r.minutes) ? r.minutes : null,
    truth: r.truth ?? null,
  };
}

/** Whether every condition in `rule` holds on the normalized record. Throws on an unknown key. */
export function ruleHolds(rule, rec) {
  if (!rule) return true;
  for (const [key, want] of Object.entries(rule)) {
    switch (key) {
      case "given": if (![].concat(want).every((id) => rec.given.has(id))) return false; break;
      case "givenAny": if (![].concat(want).some((id) => rec.given.has(id))) return false; break;
      case "givenNone": if ([].concat(want).some((id) => rec.given.has(id))) return false; break;
      case "measured": if (![].concat(want).every((k) => rec.measured.has(k))) return false; break;
      case "measuredAny": if (![].concat(want).some((k) => rec.measured.has(k))) return false; break;
      case "impressionIn": if (![].concat(want).includes(rec.impression)) return false; break;
      case "impressionSet": if (!!rec.impression !== !!want) return false; break;
      case "impressionCorrect": if (rec.impressionCorrect !== !!want) return false; break;
      case "minFindings": if (rec.findings < want) return false; break;
      case "alive": if (rec.alive !== !!want) return false; break;
      case "deceased": if (rec.deceased !== !!want) return false; break;
      case "closedOnScene": if (rec.closedOnScene !== !!want) return false; break;
      case "handoff": if (rec.handoff !== !!want) return false; break;
      case "radioAtLeast": if (rec.radio == null || rec.radio < want) return false; break;
      case "chartAtLeast": if (rec.chart == null || rec.chart < want) return false; break;
      case "noExposure": if ((rec.exposures === 0) !== !!want) return false; break;
      default: throw new Error(`unknown objective condition: ${key}`);
    }
  }
  return true;
}

/** met | failed | missed | not-applicable for one objective against a normalized record. */
export function objectiveStatus(obj, rec) {
  if (obj.skipWhen && ruleHolds(obj.skipWhen, rec)) return "not-applicable";
  if (obj.fail && ruleHolds(obj.fail, rec)) return "failed";
  if (ruleHolds(obj.success, rec)) return "met";
  return "missed";
}

/**
 * Score a call's objectives. `result` is the 3D call result (callResult). Returns:
 *   { scen, passed, coreMet, coreCount, optionalMet, optionalCount, core: [...], optional: [...], items: [...] }
 * Each item is the objective's own fields plus `status`. Counts exclude not-applicable items.
 */
export function evaluateObjectives(scen, result) {
  const rec = normalizeRecord(result);
  const items = objectivesFor(scen ?? rec.scen).map((o) => ({ ...o, status: objectiveStatus(o, rec) }));
  const pick = (kind) => items.filter((o) => o.kind === kind && o.status !== "not-applicable");
  const core = pick("core"), optional = pick("optional");
  return {
    scen: scen ?? rec.scen,
    passed: core.every((o) => o.status === "met"),
    coreMet: core.filter((o) => o.status === "met").length,
    coreCount: core.length,
    optionalMet: optional.filter((o) => o.status === "met").length,
    optionalCount: optional.length,
    core, optional, items,
  };
}

const STATUS_NAMES = { met: "Met", missed: "Missed", failed: "Failed" };

/** The evaluation as plain lines for the review screen. Not-applicable objectives are left out. */
export function objectiveLines(ev) {
  const head = `Objectives: ${ev.coreMet} of ${ev.coreCount} core met`
    + (ev.optionalCount ? `, ${ev.optionalMet} of ${ev.optionalCount} optional` : "")
    + (ev.passed ? "" : ". Some core objectives were not met.");
  const rows = [...ev.core, ...ev.optional].map((o) => `  ${STATUS_NAMES[o.status]}: ${o.title}`);
  return [head, ...rows];
}
