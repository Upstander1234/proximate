// shiftScore.js: the end-of-shift score for Medical Education Mode (and Co-op, once 3D has it), and the
// written QA review a Zero-To-Hero shift ends with instead. Pure: no scene, no DOM.
//
// A call's result (game/call3d.js callResult) is what the call itself knows when it ends: the true final
// vitals, what a device measured, the impression and the scenario's verdict on it, the handoff, the findings
// and treatments on the record. Each call is rated on the same two axes as the 2D game's sandbox rating
// (App.jsx sandboxRating): how stable the patient was left (the TRUE vitals, so not looking cannot help) and
// how complete the care was (impression, vitals measured, findings behind it, the report handed over).
// The 3D monitor measures pulse, blood pressure and SpO2, so those are the vitals asked for.

// Safe ranges for an adult at handover, as in the 2D rating.
export const BANDS = [
  ["heart rate", (v) => v.hr >= 50 && v.hr <= 110],
  ["blood pressure", (v) => v.sbp >= 90 && v.sbp <= 180],
  ["oxygen saturation", (v) => (v.spo2 ?? 100) >= 92],
  ["breathing rate", (v) => v.rr >= 10 && v.rr <= 24],
];
export const VITALS_ASKED = [["pr", "pulse"], ["bp", "blood pressure"], ["spo2", "oxygen saturation"]];
const ARREST = ["VF", "VT_pulseless", "asystole", "PEA"];
/** What the radio patch is worth on the care axis, out of that axis's 100. */
export const RADIO_WEIGHT = 15;
/**
 * [G] What the chart is worth on the same axis. Documentation is a competency and the chart is the
 * permanent record, read months later by people who were not there, so it belongs in the score; it
 * is written after the call rather than during it, so it belongs on the practice axis and not on
 * stabilizing the patient. It sits below the patch at 15 because the patch reaches a team who are
 * about to receive this patient and the chart reaches a reader who is not. Its points were taken
 * from the other parts rather than added on top, as the patch's were: 5 from the verbal handoff,
 * which is the spoken half of the same documentation, and 5 off the assessment cap, which now
 * fills at the same two findings the gap below already asks for.
 */
export const CHART_WEIGHT = 10;
/**
 * What a needlestick on scene costs the call, and the extra it costs bare-handed. Scene safety is
 * the first thing taught and the score could not see it at all until the flat could stick
 * somebody (call/scenePpe.js). Gloves do not stop a needle, so the smaller penalty is not a
 * reward for being protected: it is the smaller exposure a needle carries through a glove. [G]
 */
export const STICK_COST = 10, BARE_STICK_EXTRA = 6;
/**
 * [G] The other two ways a crew gets hurt here, both under a needlestick. A cut on household glass
 * carries nobody's blood. Vomit in the eyes was avoidable with what is in the pouch, but it is not
 * counted as infectious unless there is blood in it (MMWR 2001;50(RR-11)).
 */
export const CUT_COST = 5, SPLASH_COST = 6;
/**
 * [G] What leaving an exposure alone costs, once a call however many there were. Reporting is worth
 * more than washing because the report is what gets the patient tested and treatment started in time.
 */
export const UNWASHED_COST = 3, UNREPORTED_COST = 5;
/**
 * [G] What each question from the receiving team costs when it gets no answer. The team asks at most
 * two, so the most this takes is 6, under the 7 the handoff is worth: a handoff followed by silence
 * still beats no handoff at all.
 */
export const UNANSWERED_COST = 3;

/**
 * [G] What each road-scene safety miss costs the care axis: the rig not parked to shield the patient,
 * the front wheels not turned away from traffic, and no hi-vis vest on. These come from
 * call/roadShield.js (the parked rig, wheels and vest), and only a road scene is marked down.
 */
export const ROAD_SAFETY_COST = 4;
/** [G] What an untreated consequential scene hazard (a smoker beside oxygen, an engine left
 * running in a closed garage) costs the care axis. A hazard only noticed or missed stays on the
 * record without a score change. Rules are in call/sceneHazards.js. */
export const SCENE_HAZARD_COST = 4;
const SCENE_HAZARD_GAP = {
  smoking_oxygen: "a smoker was left beside the oxygen",
  running_car: "a running car was left in the closed garage",
  running_generator: "a running generator was left in the closed garage",
};
const ROAD_SAFETY_GAP = {
  position: "the parked rig did not shield the patient on the road",
  wheels: "the front wheels were not turned away from traffic",
  vest: "no hi-vis vest on at the road scene",
};

/**
 * [G] What each radio habit fault costs the care axis (call/radioHabits.js): a long or unclear
 * transmission, talking over dispatch, and missing arrival, report or sign-off on the radio.
 */
export const RADIO_HABIT_COST = 3;
/**
 * [G] What starting a call with used linen or a low truck stock costs the care axis
 * (shift/rigSupply.js). Each fault is named in the gaps.
 */
export const RIG_SUPPLY_COST = 3;
/** [G] Pronouncing somebody who still has a pulse is the worst thing a crew can write down. */
export const ALIVE_COST = 40;
/** [G] What each physical action by the patient that was not answered costs the care axis. */
export const PATIENT_ACTION_COST = 4;
/** [G] What each comfort need the patient asked for and never got costs the care axis. */
export const COMFORT_COST = 4;

/** [G] What each medicine preparation fault costs the care axis: a draw with a regular needle
 * from an ampule, or giving an unlabelled syringe (call/medicinePrep.js). */
export const MED_PREP_COST = 6;

/** What the bedside handoff is worth, scaled by how much of what mattered it held (call/handoffScore.js). */
export const HANDOFF_WEIGHT = 7;

export const gradeOf = (score) => (score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F");

/** One call's rating: { stab, practice, overall, grade, line, gaps, unstable, outOfRange }. */
export function rateCall(r) {
  const v = r.vitals ?? {};
  const bands = BANDS.map(([name, ok]) => [name, !!ok(v)]);
  const inBand = bands.filter(([, ok]) => ok).length;
  const arrested = v.hr === 0 || ARREST.includes(v.rhythm);
  let stab;
  if (r.died) stab = 6;
  else { stab = Math.round(50 + 50 * (inBand / bands.length)); if (arrested) stab = Math.min(stab, 40); }

  const measured = new Set(r.measured ?? []);
  // Nobody takes vital signs off a body.
  const missing = r.disposition === "deceased" ? [] : VITALS_ASKED.filter(([k]) => !measured.has(k)).map(([, name]) => name);
  const findings = r.findings ?? 0;
  const lucky = !r.died && findings < 2 && r.correct;
  // The radio patch to the receiving hospital, graded against a reference for that call (the
  // in-browser model where there is one, the deterministic rule otherwise: call/radioGrade.js).
  // It is part of the care given, so it sits on this axis rather than beside it, and the points
  // below were taken from the other parts rather than added on top. A call with no transport has
  // nobody to patch, so it is credited like the handoff is.
  const radioGrade = r.kind === "patrol" ? 100 : (r.radio?.score ?? null);
  const radioPts = radioGrade == null ? 0 : Math.round(RADIO_WEIGHT * (radioGrade / 100));
  // The patient care report, audited against the record (call/careReport.js). A patrol call files
  // no chart and has nobody to file it to, so it is credited the way the handoff and the patch are.
  const chartGrade = r.kind === "patrol" ? 100 : (r.chart?.score ?? null);
  const chartPts = chartGrade == null ? 0 : Math.round(CHART_WEIGHT * (chartGrade / 100));
  // A result with no handoff score (an old save) gets the full points. Any report at all is worth at
  // least one, and silence at the bay cannot take the last of them, so it still beats no handoff.
  const handoffGrade = r.kind === "patrol" ? 100 : (r.handoffScore?.score ?? 100);
  const handoffPts = r.handoff || r.kind === "patrol" ? Math.max(1, Math.round(HANDOFF_WEIGHT * (handoffGrade / 100))) : 0;
  // A call that ended on scene has nobody to radio or hand over to: the form that closed it is
  // worth what those two were.
  const closed = r.disposition === "refused" || r.disposition === "deceased";
  const formPts = closed ? Math.round((HANDOFF_WEIGHT + RADIO_WEIGHT) * ((r.sceneForm?.score ?? 0) / 100)) : 0;
  const dead = r.disposition === "deceased";
  let practice = formPts + (r.impression ? 16 : 0) + (r.correct ? 24 : 0) + Math.max(0, 18 - missing.length * 6)
    + (closed ? 0 : handoffPts + radioPts) + Math.min(10, findings * 5) + chartPts;
  if (lucky) practice -= 15;
  const unanswered = r.bayAsked?.unanswered ?? 0;
  practice -= handoffPts && !closed ? Math.min(UNANSWERED_COST * unanswered, handoffPts - 1) : UNANSWERED_COST * unanswered;
  const sticks = r.stuck ?? [];
  const needles = sticks.filter((st) => !["cut", "splash"].includes(st.what));
  const cut = sticks.some((st) => st.what === "cut"), splash = sticks.some((st) => st.what === "splash");
  for (const st of sticks) {
    practice -= st.what === "cut" ? CUT_COST : st.what === "splash" ? SPLASH_COST
      : STICK_COST + (st.gloved ? 0 : BARE_STICK_EXTRA);
  }
  // Only a call that kept track says false; a result with nothing either way is not marked down.
  const unwashed = sticks.some((st) => st.washed === false), unreported = sticks.some((st) => st.reported === false);
  practice -= (unwashed ? UNWASHED_COST : 0) + (unreported ? UNREPORTED_COST : 0);
  // Road scene safety: a parked rig that shields the scene, wheels turned away and a hi-vis vest.
  // Only a road call carries the review; anything else, or an old result, is not marked down.
  const roadSafety = r.sceneSafety?.applies ? r.sceneSafety : null;
  const roadMissed = roadSafety ? (roadSafety.missing ?? []).map((m) => (typeof m === "string" ? m : m.id)) : [];
  practice -= roadMissed.length * ROAD_SAFETY_COST;
  practice -= (r.sceneHazards?.consequentialMissed?.length ?? 0) * SCENE_HAZARD_COST;
  // W313: radio habits, scored on the same care axis. Each fault is one gap line.
  const habitFaults = (r.radioHabits?.faults ?? []).map((f) => (typeof f === "string" ? f : f.gap ?? f.id)).filter(Boolean);
  practice -= habitFaults.length * RADIO_HABIT_COST;
  // W327: used linen or a low stock at the start of the call.
  const supplyGaps = (r.rigSupply?.gaps ?? r.rigSupplyFaults?.gaps ?? []).filter(Boolean);
  practice -= supplyGaps.length * RIG_SUPPLY_COST;
  // Medicine preparation faults: a regular needle from an ampule, or an unlabelled syringe given.
  const medFaults = r.medFaults ?? [];
  practice -= medFaults.length * MED_PREP_COST;
  if (dead && r.sceneForm?.alive) practice -= ALIVE_COST;
  const abandoned = r.abandoned === true || r.disposition === "abandoned";
  // Every unanswered patient signal costs the same care points under one cap: an unanswered
  // physical action (patientActions), a position of their own that was never worked with
  // (patientComfort) and a fear of the needle or mask left unanswered (patientFear).
  const patientUnresolved = Math.max(0, r.patientBehavior?.unresolved ?? 0);
  // `unresolved` alone is accepted for a position record that predates the split fields.
  const positionUnresolved = Math.max(0, r.patientComfort?.positionUnresolved
    ?? (r.patientComfort?.ignored == null ? r.patientComfort?.unresolved ?? 0 : 0));
  const comfortUnresolved = Math.max(0, r.patientComfort?.ignored ?? 0);
  const fearUnresolved = Math.max(0, r.patientFear?.unresolved ?? 0);
  practice -= Math.min(12, (patientUnresolved + positionUnresolved + fearUnresolved) * PATIENT_ACTION_COST);
  practice -= Math.min(12, comfortUnresolved * COMFORT_COST);
  if (abandoned) practice = 0;
  practice = Math.max(0, Math.min(100, practice));

  const overall = Math.round(0.55 * stab + 0.45 * practice);
  const grade = gradeOf(overall);
  const gaps = [];
  if (abandoned) gaps.push("left the scene before the call was closed");
  if (patientUnresolved) gaps.push("a patient pulled at equipment or tried to leave the cot");
  if (positionUnresolved) gaps.push("the patient's own position was not worked with");
  if (comfortUnresolved) gaps.push("a patient asked for cover or water and it was not given");
  if (fearUnresolved) gaps.push("a fear of the needle or mask was left unanswered");
  for (const f of new Set(medFaults)) gaps.push(`a medicine preparation fault: ${f}`);
  if (!r.impression) gaps.push("no impression declared");
  else if (!r.correct) gaps.push("impression did not match the patient");
  for (const m of missing) gaps.push(`${m} not measured`);
  if (findings < 2) gaps.push("little assessment on the record");
  if (closed) {
    if (dead && r.sceneForm?.alive) gaps.push("a death pronounced on a patient who was alive");
    else if ((r.sceneForm?.score ?? 0) < 60) gaps.push(dead ? "the death was not documented properly" : "the refusal was not documented properly");
  }
  else if (!r.handoff && r.kind !== "patrol") gaps.push("no handoff report");
  else if (handoffGrade < 60) gaps.push("the handoff left out what mattered for that patient");
  if (unanswered) gaps.push("a question from the receiving team went unanswered");
  if (needles.length) {
    gaps.push(needles.some((st) => !st.gloved)
      ? "a needlestick on scene, bare-handed" : "a needlestick on scene");
  }
  if (cut) gaps.push("a cut on broken glass on scene");
  if (splash) gaps.push("a splash to the eyes with no eye protection on");
  if (unwashed) gaps.push("an exposure or injury was not washed");
  if (unreported) gaps.push("an exposure or injury was not reported");
  for (const id of roadMissed) gaps.push(ROAD_SAFETY_GAP[id] ?? "the road scene was not made safe");
  const hazardMissed = r.sceneHazards?.consequentialMissed ?? [];
  for (const id of hazardMissed) gaps.push(SCENE_HAZARD_GAP[id] ?? "a consequential scene hazard was left untreated");
  for (const gp of habitFaults) gaps.push(gp);
  for (const gp of supplyGaps) gaps.push(gp);
  if (closed || abandoned) { /* no patient on the way in */ }
  else if (radioGrade == null) gaps.push("no radio report to the hospital");
  else if (radioGrade < 60) gaps.push("the radio report left the hospital short");
  if (chartGrade == null) gaps.push("no patient care report filed");
  else if (chartGrade < 60) gaps.push("the chart does not match the record");
  const line = r.died ? "The patient died. Stabilizing the patient comes first, and it was not done."
    : overall >= 85 ? "Strong call: a stable patient and complete care."
      : overall >= 70 ? "Solid, with room to tighten up."
        : overall >= 55 ? "Shaky. Go back through what was left undone."
          : "Rough call. Work the fundamentals.";
  return { stab, practice, overall, grade, line, gaps, radio: radioGrade, radioHabits: r.radioHabits?.score ?? null, chart: chartGrade,
    unstable: inBand < bands.length,
    // What the player is told. The saturation band reads the true value, so it is named only if the
    // oximeter gave a reading, as in the 2D debrief. stab and unstable still count it.
    outOfRange: bands.filter(([n, ok]) => !ok && (n !== "oxygen saturation" || measured.has("spo2"))).map(([n]) => n) };
}

/**
 * The shift's score from its calls' results, in the order run. { calls, overall, grade, survived, correct,
 * best, worst, workOn, line }. workOn: the gaps that came up most, with how many calls had each.
 */
export function shiftScore(results) {
  const calls = results.map((r) => ({ ...r, rating: rateCall(r) }));
  const n = calls.length;
  if (!n) return { calls, overall: null, grade: null, survived: 0, correct: 0, best: null, worst: null, workOn: [], line: "No calls were finished this shift." };
  const overall = Math.round(calls.reduce((a, c) => a + c.rating.overall, 0) / n);
  const counts = new Map();
  for (const c of calls) for (const gp of c.rating.gaps) counts.set(gp, (counts.get(gp) ?? 0) + 1);
  const workOn = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([gap, count]) => ({ gap, count }));
  const byScore = [...calls].sort((a, b) => b.rating.overall - a.rating.overall);
  const grade = gradeOf(overall);
  const line = grade === "A" ? "An excellent shift." : grade === "B" ? "A good shift." : grade === "C" ? "A fair shift with clear things to work on."
    : "A hard shift. Review the calls below before the next one.";
  return { calls, overall, grade, survived: calls.filter((c) => !c.died).length, correct: calls.filter((c) => c.correct).length,
    best: byScore[0], worst: byScore[n - 1], workOn, line };
}

/** The score as plain lines, for the score screen. */
export function shiftScoreLines(score, title = (c) => [c.title, c.complaint].filter(Boolean).join(", ") || c.scen) {
  if (!score.calls.length) return [score.line];
  const n = score.calls.length;
  const out = [`Shift grade ${score.grade} (${score.overall} of 100). ${score.line}`,
    `Patients alive at handover: ${score.survived} of ${n}. Impressions correct: ${score.correct} of ${n}.`, ""];
  score.calls.forEach((c, i) => {
    const radio = c.abandoned ? "abandoned" : c.disposition === "refused" ? "refusal signed" : c.disposition === "deceased" ? "pronounced on scene" : c.rating.radio == null ? "no patch" : `patch ${c.rating.radio}`;
    out.push(`Call ${i + 1}, ${title(c)}: ${c.rating.grade} (stable ${c.rating.stab}, care ${c.rating.practice}, ${radio}). ${c.rating.line}`);
  });
  if (score.workOn.length) {
    out.push("", "To work on:");
    for (const w of score.workOn) out.push(`- ${w.gap[0].toUpperCase()}${w.gap.slice(1)} (${w.count} of ${n} calls)`);
  }
  return out;
}

// ---- Zero-To-Hero: the QA review -------------------------------------------------------------------
// A real agency's quality review reads as a note from a person: what was done well, what concerns the
// reviewer, what to do about it. It carries no score and no numbers.

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const say = (n) => WORDS[n] ?? "several";
const pick = (list, seed) => list[Math.abs(seed) % list.length];
const hash = (s) => [...String(s)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7);

// Who reviews, by the kind of job (campaign/life.js JOBS uniform keys and job ids).
const REVIEWER = {
  patrol: "the PATROL field coordinator", cprInstructor: "the training coordinator", eventMedic: "the event medical lead",
  dispatcher: "the communications supervisor", edTech: "the ED charge nurse", cna: "the charge nurse",
  ift: "the transfer service's QA coordinator", ems911: "the county QA coordinator", medic: "the medical director",
};

/**
 * The review of a Zero-To-Hero shift: { reviewer, paragraphs }. results: the shift's call results;
 * job: { id, name, uniform } from campaign/life.js JOBS.
 */
export function qaReview(results, job = {}) {
  const reviewer = REVIEWER[job.uniform] ?? REVIEWER[job.id] ?? "your field supervisor";
  const calls = results.map((r) => ({ ...r, rating: rateCall(r) }));
  const seed = hash(results.map((r) => r.scen).join("|") + (job.id ?? ""));
  const n = calls.length;
  const what = job.name ? `your ${job.name} shift` : "your shift";
  if (!n) return { reviewer, paragraphs: [`I looked for the calls from ${what} and found none closed out, so there is nothing to review this time.`] };

  const died = calls.filter((c) => c.died), correct = calls.filter((c) => c.correct);
  const noImp = calls.filter((c) => !c.impression), wrongImp = calls.filter((c) => c.impression && !c.correct);
  const thin = calls.filter((c) => (c.findings ?? 0) < 2);
  const noReport = calls.filter((c) => !c.handoff && c.kind !== "patrol" && !c.disposition);
  const missedVital = (vital) => calls.filter((c) => c.rating.gaps.includes(`${vital} not measured`));
  const unstable = calls.filter((c) => !c.died && c.rating.outOfRange.length);
  const name = (c) => (c.title ? `the call for ${c.title}` : "one of the calls");

  const open = pick([
    `I reviewed the charts from ${what}: ${say(n)} call${n === 1 ? "" : "s"}.`,
    `Here is my review of ${what}. I went through ${n === 1 ? "the call" : n === 2 ? "both calls" : `all ${say(n)} calls`} you ran.`,
    `Thanks for picking up ${what}. I read through ${n === 1 ? "the chart" : n === 2 ? "both charts" : `the ${say(n)} charts`} this morning.`,
  ], seed);

  const good = [];
  if (correct.length === n) good.push("Your impressions matched what the patients turned out to have, every time.");
  else if (correct.length) good.push(`You were right about what was going on with ${correct.length === 1 ? name(correct[0]) : `${say(correct.length)} of your patients`}.`);
  if (!died.length && !calls.some((c) => c.rating.unstable) && !calls.some((c) => c.disposition)) good.push("Everyone was handed over stable.");
  if (!noReport.length && calls.some((c) => c.handoff)) good.push("Your handoff reports were given at the bedside, which the receiving staff notice.");
  if (calls.every((c) => !c.rating.gaps.some((gp) => gp.endsWith("not measured")))) good.push("A full set of vitals is on every chart.");
  if (!thin.length) good.push("Your assessments are written up well enough that I could follow your thinking.");
  if (!good.length) good.push(pick(["You showed up and ran the calls, and that counts for something early on.",
    "You stayed with your patients, and nobody was left without care."], seed + 1));

  // Which charts: all of them, the one by name, or how many.
  const which = (list) => (list.length === n && n > 1 ? "every chart" : list.length === 1 ? name(list[0]) : `${say(list.length)} of the charts`);
  const concerns = [];
  for (const c of died) concerns.push(`On ${name(c)}, the patient did not survive. Most of these reviews are routine, but I want to sit down and walk through this one with you.`);
  if (noImp.length) concerns.push(`There is no field impression on ${which(noImp)}. Commit to one, even if you change it later.`);
  if (wrongImp.length) concerns.push(`Your impression on ${which(wrongImp)} did not match the patient. Look again at what the findings were telling you.`);
  for (const [, vital] of VITALS_ASKED) {
    const m = missedVital(vital);
    if (m.length) concerns.push(`I don't see a${/^[aeiou]/.test(vital) ? "n" : ""} ${vital} on ${which(m)}.`);
  }
  if (unstable.length) concerns.push(`On ${which(unstable)} the patient arrived with ${unstable[0].rating.outOfRange.join(" and ")} out of a safe range. What could you have done about that on the way in?`);
  if (thin.length) concerns.push(`The assessment on ${which(thin)} is thin. If it isn't written down, it didn't happen.`);
  if (noReport.length) concerns.push(`There is no handoff report on ${which(noReport)}.`);
  const ignored = calls.filter((c) => (c.bayAsked?.unanswered ?? 0) > 0);
  if (ignored.length) concerns.push(`The receiving team asked you something on ${which(ignored)} and got no answer. Answer them, even if the answer is that you don't know.`);

  const untold = calls.filter((c) => c.rating.gaps.includes("an exposure or injury was not reported"));
  if (untold.length) concerns.push(`You got hurt or exposed on ${which(untold)} and nobody was told. Report it from the scene, so the patient can be tested and you can be looked after in time.`);

  const close = died.length ? "Find me before your next shift. This is about learning from it, not about blame."
    : concerns.length > 2 ? pick(["Pick the two things above that bother you most and focus on them next shift.",
      "None of this is unusual this early. Work on it one call at a time."], seed + 2)
      : concerns.length ? pick(["Small things. Keep doing what you're doing.", "Overall a good shift. Fix the item above and keep going."], seed + 3)
        : pick(["Clean charts. Keep it up.", "Nothing to correct this time. Nice work."], seed + 4);

  const paragraphs = [open, good.join(" ")];
  if (concerns.length) paragraphs.push(concerns.join(" "));
  paragraphs.push(close);
  return { reviewer, paragraphs };
}
