// ─── Northwood EMS Treatment Protocols ─────────────────────────────────────
// The one protocol set for the fictional city of Northwood. It is an
// amalgamation of the National Model EMS Clinical Guidelines and the two county
// sets the game used to carry (LA County and San Diego County), with a few
// Northwood house rules. It is a game, not medical direction.
//
// HOW TO EDIT
//   One rule per line: { id, from, when, task, note }.
//   from  where the step came from (documentation only).
//   when  the patient state that calls for it.
//   task  a crew task id from src/gear.js (TASKS).
//   note  the short line the player sees in the log.
//   Order is priority: the crew takes rules from top to bottom.
//   Delete a line to drop a step. Change the number after doseCount(...) to
//   change how many times it can be given. Thresholds are the named tests
//   just below. National page numbers are in the section headings.
//
// WHERE THE SOURCES DISAGREED, AND WHAT WAS PICKED
//   Stable AF or flutter: national gives diltiazem or metoprolol, neither
//     county does on standing orders. Picked: no automatic rate control.
//   Adenosine: national up to 3 doses, both counties 2. Picked: 2.
//   Severe pain: national morphine, both counties fentanyl. Picked: fentanyl.
//   Unstable torsades: national synchronizes, San Diego says nothing, LA
//     shocks unsynchronized. Picked: LA.
//   Stable wide-complex fast rhythm: LA adenosine, national and San Diego
//     amiodarone. Picked: amiodarone.
//   Unstable AF or flutter: San Diego cardioverts only at 180 or faster.
//     Picked: any rate (national).
//   Very slow heart: LA paces at once at 40 or under. Picked: atropine first.
//   Amiodarone in arrest: national after epinephrine, counties after 3 shocks.
//     Picked: 3 shocks, repeat after 5 (LA).
//   Shock not answering fluid: national norepinephrine, counties push-dose
//     epinephrine. Picked: push-dose epinephrine.
//   Bleeding trauma: national up to 2 L, LA 250 mL boluses. Picked: LA, except
//     pregnancy and head injury.
//   Naloxone: national and San Diego also fire on a low oxygen reading alone.
//     Picked: slow breathing (RR under 12) only. None in cardiac arrest (LA
//     gives it).
//   CPAP: only LA requires an awake patient with a pressure. Picked: LA.
//   High glucose fluid: national 250 with symptoms, San Diego 350, LA 400.
//     Picked: national.
//   Seizure midazolam: LA up to 4 doses, the others 2. Picked: 2.
//   Arrest epinephrine: LA up to 3 doses, the others 4. Picked: 4.
//   Eclamptic seizure: LA gives midazolam at once. Picked: magnesium first.
//   Fundal massage: LA after every delivery. Picked: only with low pressure.
//   Needle decompression: San Diego waits for low pressure. Picked: no wait.
//   Also left out: LA fluid in every arrest, and LA calcium for slow heart
//     with low pressure before atropine has been tried.

import {
  pulseless, apnoeic, hypoxic, lowSpo2, soiledAir,
  noVitals, notMonitored, noLeads, altered, hypoxicHypovent,
} from "./engine.js";
const SHOCK = (ctx) => ctx.v.sbp > 0 && ctx.v.sbp < 90;
const HAS_IV = (ctx) => (ctx.s.ivSites || []).length > 0;
const doseCount = (ctx, id) => (ctx.s.doses || []).filter((d) => d.id === id).length;
const gaveDose = (ctx, id) => doseCount(ctx, id) > 0;
function activePat(ctx) {
  const roster = ctx.s._roster;
  if (!roster || !roster.length) return null;
  return (roster.find((e) => e.id === ctx.s.activePatientId) || roster[0]).patient || null;
}
function newbornPat(ctx) {
  return ctx.s._roster?.find((e) => e.id === "newborn")?.patient || null;
}
const PATIENT_AGE = (ctx) => activePat(ctx)?.ageProfile?.age;
const PATIENT_WEIGHT = (ctx) => activePat(ctx)?.ageProfile?.weight;
const PEDIATRIC = (ctx) => {
  const age = PATIENT_AGE(ctx);
  const wt = PATIENT_WEIGHT(ctx);
  return (age != null && age < 14) || (wt != null && wt < 40);
};
const ADULT = (ctx) => !PEDIATRIC(ctx);
const SHOCKABLE = (ctx) => pulseless(ctx) && ["VF", "VT", "torsades"].includes(ctx.v.rhythm);
const NONSHOCKABLE_ARREST = (ctx) => pulseless(ctx) && !SHOCKABLE(ctx);

// Rhythms.
const TACHY_SVT = (ctx) => ctx.v.rhythm === "svt";
const TACHY_AFIB_FLUTTER = (ctx) => ctx.v.rhythm === "afib" || ctx.v.rhythm === "flutter";
const TACHY_WCT_REGULAR = (ctx) => ctx.v.rhythm === "VT";
const TORSADES = (ctx) => ctx.v.rhythm === "torsades";
const UNSTABLE = SHOCK;
const WIDE_QRS = (ctx) => ctx.v.qrsWidth > 0.12;
const SEVERE_HYPERK = (ctx) => ctx.v.k >= 6.0 || WIDE_QRS(ctx);
const HYPOGLYCEMIC = (ctx) => ctx.v.glu > 0 && ctx.v.glu < 60;
const HYPERGLYCEMIC_SYMPTOMATIC = (ctx) => ctx.v.glu >= 250;
const AWAKE = (ctx) => ctx.v._cons === "awake";
const SEVERELY_HYPOTHERMIC = (ctx) => ctx.v.temp > 0 && ctx.v.temp < 30;
const HEAT_STROKE = (ctx) => ctx.v.temp >= 40;
const RALES = (ctx) => ctx.v.edema >= 0.3;
const WHEEZING = (ctx) => ctx.v.bronch >= 0.3;
const BRADYCARDIC = (ctx) => ctx.v.hr > 0 && ctx.v.hr < 60;
const TENSION_PTX = (ctx) => ctx.v.ptx === "tptx";
const OPEN_PTX = (ctx) => ctx.v.ptx === "ptx";
const GENERIC_PAIN = (ctx) => ctx.v.pain >= 4;
const AGITATED_MODERATE = (ctx) => ctx.v.agitation >= 0.3 && ctx.v.agitation < 0.65;
const AGITATED_SEVERE = (ctx) => ctx.v.agitation >= 0.65;
const PREGNANT = (ctx) => !!activePat(ctx)?._pregnancy;
const DELIVERED = (ctx) => !!activePat(ctx)?._pregnancy?.delivered;
const ACTIVE_SEIZURE = (ctx) => !!activePat(ctx)?.seizing;
const SEVERE_PREECLAMPSIA = (ctx) => PREGNANT(ctx) && (ctx.v.sbp >= 160 || ctx.v.dbp >= 110);
const MAG_TOXICITY = (ctx) => (activePat(ctx)?.magToxicity ?? 0) > 0.5;
const SUSPECTED_TBI = (ctx) => (activePat(ctx)?.brainInjury ?? 0) > 0;
const ACTIVE_HEMORRHAGE = (ctx) => (activePat(ctx)?.activeBleedRate ?? 0) > 0;
const SHOCK_INDEX_HIGH = (ctx) => ctx.v.hr > 0 && ctx.v.sbp > 0 && ctx.v.hr >= ctx.v.sbp;
const CO_POISONING = (ctx) => (activePat(ctx)?.cohb ?? 0) > 0.1;
const NEWBORN_UNSTIMULATED = (ctx) => { const nb = newbornPat(ctx); return !!nb && !nb._neo?.stimulated && !nb._neo?.ppv; };
const NEWBORN_NEEDS_PPV = (ctx) => { const nb = newbornPat(ctx); return !!nb && nb.hr > 0 && nb.hr < 100 && !nb._neo?.ppv; };
const NEWBORN_NEEDS_CPR = (ctx) => { const nb = newbornPat(ctx); return !!nb && nb.hr > 0 && nb.hr < 60 && !!nb._neo?.ppv && !nb._neo?.compressions; };
const NERVE_AGENT_SEVERE = (ctx) => apnoeic(ctx) || ACTIVE_SEIZURE(ctx) || (ctx.v.spo2 > 0 && ctx.v.spo2 < 90);
const VITALS_EVERY_CRITICAL = 300;
const VITALS_EVERY_STABLE = 900;
const lastVitalsAt = (ctx) => ctx.s.vitals?.HR?.at ?? -Infinity;
const CRITICAL = (ctx) => SHOCK(ctx) || pulseless(ctx) || hypoxic(ctx) || altered(ctx) || apnoeic(ctx);
const REASSESS_DRUGS = new Set([
  "naloxone_iv", "epiIM", "albuterol", "nebEpi", "nitro", "fentanyl", "atropine",
  "adenosine", "saline", "salineMinor", "d10", "glucagon", "oralGlucose", "midazolam",
  "magnesium", "ondansetron", "diphen", "pushEpi", "calcium", "bicarb", "txa",
]);
const DRUG_SINCE_VITALS = (ctx) => {
  const last = lastVitalsAt(ctx);
  return (ctx.s.doses || []).some((d) => REASSESS_DRUGS.has(d.id) && (d.at ?? 0) > last);
};
const lastDoseAt = (ctx, id) => (ctx.s.doses || []).reduce((m, d) => (d.id === id ? Math.max(m, d.at ?? 0) : m), -Infinity);
const since = (ctx, id, secs) => ctx.s.t - lastDoseAt(ctx, id) >= secs;
const OPIOID_SAFE = (ctx) => !SHOCK(ctx) && ctx.v.rr >= 12 && !(ctx.v.spo2 > 0 && ctx.v.spo2 < 94);
const TQ_PLACED = (ctx) => Object.keys(ctx.s.done || {}).some((k) => k.startsWith("tq@"));
const LOW_GLUCOSE_TREATED = (ctx) => ["d10", "oralGlucose", "glucagon"].some((id) => gaveDose(ctx, id));
const CARDIAC_COMPLAINT = (ctx) => GENERIC_PAIN(ctx) || BRADYCARDIC(ctx) || ctx.v.hr > 100 || ["svt", "afib", "flutter", "VT"].includes(ctx.v.rhythm);

// Tests taken from the county sets.
const POOR_PERFUSION = (ctx) => ctx.v._lactate > 4;
// LA County: airway swelling, or wheeze with low pressure or low oxygen.
const ANAPHYLAXIS = (ctx) => (ctx.v.angioedema ?? 0) >= 0.2 || (WHEEZING(ctx) && (SHOCK(ctx) || lowSpo2(ctx)));
// Active bleeding gets small boluses, unless pregnant or head injured.
const SMALL_BOLUS_ONLY = (ctx) => ACTIVE_HEMORRHAGE(ctx) && !PREGNANT(ctx) && !SUSPECTED_TBI(ctx);
const SLOW_BREATHING = (ctx) => ctx.v.rr > 0 && ctx.v.rr < 12;
// Not breathing at all counts only with opioid signs, so choking does not.
const OPIOID_APNEA = (ctx) => !(ctx.v.rr > 0.5) && (activePat(ctx)?.respDriveSuppression ?? 0) >= 0.3;
const STROKE_SUSPECTED = (ctx) => (activePat(ctx)?.strokeWeakness ?? 0) >= 0.4 || !!activePat(ctx)?.strokeAphasia;
// San Diego's two-sign sepsis screen, here also needing a fever or low temperature.
const SEPSIS = (ctx) => {
  const temp = ctx.v.temp >= 38 || (ctx.v.temp > 0 && ctx.v.temp < 36);
  const signs = [ctx.v.hr >= 90, ctx.v.rr >= 20 || (ctx.v.etco2 > 0 && ctx.v.etco2 < 25), altered(ctx), SHOCK(ctx)];
  return temp && signs.some(Boolean);
};
const NEWBORN_NEEDS_VOLUME = (ctx) => { const nb = newbornPat(ctx); return !!nb && !!nb._neo?.ppv && nb.hr > 0 && nb.hr < 120 && (nb._neo?.volFrac ?? 1) < 0.85 && !nb._neo?.saline; };
// Repeats every 3 minutes while the heart rate stays under 60.
const NEWBORN_NEEDS_EPI = (ctx) => {
  const nb = newbornPat(ctx);
  if (!nb || !(nb.hr > 0 && nb.hr < 60) || !nb._neo?.compressions || nb._neo?.epi) return false;
  const last = (ctx.s.doses || []).filter((d) => d.id === "epiIV" && d.patientId === nb._id).reduce((m, d) => Math.max(m, d.at), -Infinity);
  return ctx.s.t - last >= 180;
};

/**
 * Key time targets for the call review (W032, W030), in seconds on the call's own clock.
 * The twelve-lead target is the one the ecg12Cardiac rule below already states ("within ten
 * minutes"); the rest are the same set's own aims for a resuscitation and a scene, kept here so
 * the review reads its targets from the protocol file and never hard-codes them. [G] marks a
 * number with no printed source in the protocol set.
 */
export const KEY_TIME_TARGETS = {
  firstBreath: 120,   // [G] first breath given, within 2 minutes of the start
  naloxone: 300,      // [G] naloxone given, within 5 minutes
  firstShock: 180,    // [G] first shock, within 3 minutes
  twelveLead: 600,    // twelve-lead taken, within 10 minutes: ecg12Cardiac's own note
  sceneTime: 600,     // [G] scene time, within 10 minutes
  handsOff: 60,       // [G] total time hands were off the chest, at most 60 seconds
};

export default {
  id: "northwood",
  name: "Northwood EMS Protocols",
  rules: [
    // ── Immediate life threats (p.9-18) ──
    { id: "airway", from: "National", when: soiledAir, task: "suction", note: "clear the soiled airway first" },
    { id: "cpr", from: "National", when: pulseless, task: "cpr", note: "no pulse, compressions" },
    { id: "vent", from: "National", when: apnoeic, task: "bvm", note: "inadequate breathing, bag them" },
    { id: "ventHypoxic", from: "National", when: (ctx) => hypoxicHypovent(ctx) && !apnoeic(ctx), task: "bvm", note: "SpO2 under 90 despite O2, assist ventilations" },
    { id: "o2", from: "National", when: (ctx) => !apnoeic(ctx) && lowSpo2(ctx), task: "o2", note: "hypoxic, high-flow oxygen" },
    { id: "coOxygen", from: "National", when: (ctx) => CO_POISONING(ctx) && !apnoeic(ctx), task: "o2", note: "suspected CO poisoning, high-flow O2 despite a normal-looking pulse ox" },
    { id: "monitor", from: "National", when: notMonitored, task: "monitor", note: "get them on the monitor" },
    { id: "leads", from: "National", when: noLeads, task: "leads", note: "leads on, twelve-lead" },

    // ── Baseline devices and monitoring (p.14-15) ──
    { id: "pulseOx", from: "National", when: (ctx) => !ctx.s.devices?.pulseox, task: "attachPulseOx", note: "continuous pulse oximetry" },
    { id: "bpCuff", from: "National", when: (ctx) => !ctx.s.devices?.bpcuff, task: "attachBpCuff", note: "cuff on, baseline blood pressure" },
    { id: "thermometer", from: "National", when: (ctx) => !ctx.s.devices?.thermometer, task: "attachThermo", note: "baseline temperature" },
    { id: "capnography", from: "National", when: (ctx) => !ctx.s.devices?.capno && (CRITICAL(ctx) || lowSpo2(ctx) || WHEEZING(ctx) || RALES(ctx)), task: "attachCapno", note: "critical or respiratory patient, waveform capnography" },
    { id: "ecg12Cardiac", from: "National", when: (ctx) => CARDIAC_COMPLAINT(ctx) && !ctx.s.done?.ecgAcquire, task: "leads", note: "cardiac complaint, twelve-lead within ten minutes" },
    { id: "unstablePads", from: "National", when: (ctx) => SHOCK(ctx) && (BRADYCARDIC(ctx) || ctx.v.hr > 150) && !ctx.s.done?.pads, task: "applyPads", note: "unstable rhythm, pads on before it worsens" },
    { id: "vitals", from: "National", when: noVitals, task: "vitals", note: "full set of vitals" },

    // ── Repeat vitals (p.14) ──
    { id: "vitalsCritical", from: "National", when: (ctx) => !noVitals(ctx) && CRITICAL(ctx) && ctx.s.t - lastVitalsAt(ctx) >= VITALS_EVERY_CRITICAL, task: "vitals", note: "critical patient, repeat vitals" },
    { id: "vitalsStable", from: "National", when: (ctx) => !noVitals(ctx) && ctx.s.t - lastVitalsAt(ctx) >= VITALS_EVERY_STABLE, task: "vitals", note: "stable, routine repeat vitals" },
    { id: "vitalsAfterDrug", from: "National", when: (ctx) => !noVitals(ctx) && DRUG_SINCE_VITALS(ctx), task: "vitals", note: "reassess after medication" },

    // ── Vascular access ──
    { id: "ivCritical", from: "National", when: (ctx) => !HAS_IV(ctx) && !pulseless(ctx) && (SHOCK(ctx) || ACTIVE_SEIZURE(ctx) || ACTIVE_HEMORRHAGE(ctx) || (GENERIC_PAIN(ctx) && ctx.v.hr > 0) || (BRADYCARDIC(ctx) && SHOCK(ctx)) || TACHY_SVT(ctx) || TACHY_WCT_REGULAR(ctx) || (apnoeic(ctx) && ctx.v.hr > 0)), task: "iv", note: "may need drugs or fluid, vascular access" },

    // ── Blood glucose checks (p.393-394) ──
    { id: "glucoseSeizure", from: "National", when: (ctx) => ACTIVE_SEIZURE(ctx) && !ctx.s.done?.gluc, task: "glucoseCheck", note: "seizing, rule out hypoglycemia" },
    { id: "glucoseRecheck", from: "National", when: (ctx) => LOW_GLUCOSE_TREATED(ctx) && altered(ctx) && ctx.s.t - (ctx.s.vitals?.Glu?.at ?? -Infinity) >= 300, task: "glucoseCheck", note: "still altered after sugar, recheck glucose" },

    // ── Breathing extras, pain and agitation ──
    { id: "bronchospasmIpratropium", from: "National", when: (ctx) => WHEEZING(ctx) && ADULT(ctx) && gaveDose(ctx, "albuterol") && doseCount(ctx, "ipratropium") < 3, task: "ipratropiumNeb", note: "bronchospasm, ipratropium with the albuterol" },
    { id: "bronchospasmDexamethasone", from: "National", when: (ctx) => WHEEZING(ctx) && lowSpo2(ctx) && HAS_IV(ctx) && doseCount(ctx, "dexamethasone") < 1, task: "dexamethasoneTask", note: "bronchospasm, steroid" },
    { id: "painAcetaminophen", from: "National", when: (ctx) => GENERIC_PAIN(ctx) && HAS_IV(ctx) && !SHOCK(ctx) && doseCount(ctx, "acetaminophenIV") < 1, task: "acetaminophenTask", note: "pain, non-opioid adjunct" },
    { id: "painNitrous", from: "National", when: (ctx) => GENERIC_PAIN(ctx) && ADULT(ctx) && !SHOCK(ctx) && ctx.v.ptx !== "tptx" && ctx.v.ptx !== "ptx" && doseCount(ctx, "nitrous") < 2, task: "nitrousTask", note: "pain, nitrous oxide" },
    { id: "painKetorolac", from: "National", when: (ctx) => ctx.v.pain >= 4 && ctx.v.pain < 7 && HAS_IV(ctx) && !SHOCK(ctx) && ctx.v.sbp >= 100 && !ACTIVE_HEMORRHAGE(ctx) && !(ctx.v.coag < 70) && ctx.v.rhythm !== "stemi" && doseCount(ctx, "ketorolac") < 1, task: "ketorolacTask", note: "moderate pain, ketorolac" },
    { id: "painFentanyl", from: "LA County + San Diego drug, National limits", when: (ctx) => ctx.v.pain >= 7 && HAS_IV(ctx) && OPIOID_SAFE(ctx) && ctx.v.rhythm !== "stemi" && doseCount(ctx, "fentanyl") < 3 && since(ctx, "fentanyl", 300), task: "fentanylPain", note: "severe pain, fentanyl" },
    { id: "agitationKetamine", from: "National", when: (ctx) => AGITATED_SEVERE(ctx) && ADULT(ctx) && HAS_IV(ctx) && gaveDose(ctx, "midazolam") && !apnoeic(ctx) && doseCount(ctx, "ketamine") < 1, task: "ketamineSedation", note: "severe agitation despite midazolam, ketamine" },

    // ── Bleeding control, altered mental status, stroke ──
    { id: "tourniquet", from: "National", when: (ctx) => ACTIVE_HEMORRHAGE(ctx) && !TQ_PLACED(ctx), task: "tq", note: "life-threatening bleeding, tourniquet/pressure" },
    { id: "iv", from: "National", when: (ctx) => HYPOGLYCEMIC(ctx) && !HAS_IV(ctx), task: "iv", note: "line for dextrose" },
    { id: "glucoseCheck", from: "National", when: (ctx) => altered(ctx) && !ctx.s.done?.gluc, task: "glucoseCheck", note: "rule out hypoglycemia" },
    { id: "strokeScreen", from: "National", when: (ctx) => altered(ctx) && !HYPOGLYCEMIC(ctx), task: "assessStroke", note: "altered, run a stroke screen" },
    { id: "strokeSaline", from: "San Diego", when: (ctx) => !SMALL_BOLUS_ONLY(ctx) && STROKE_SUSPECTED(ctx) && ctx.v.sbp > 0 && ctx.v.sbp < 120 && !RALES(ctx) && doseCount(ctx, "saline") < 2, task: "salineBolus", note: "suspected stroke, fluid" },

    // ── Chest pain (p.31-34) ──
    { id: "cardiacAspirin", from: "National", when: (ctx) => GENERIC_PAIN(ctx) && doseCount(ctx, "aspirin") < 1, task: "aspirinTask", note: "chest pain of suspected cardiac origin, aspirin" },
    { id: "cardiacNitro", from: "National", when: (ctx) => ctx.v.sbp >= 100 && GENERIC_PAIN(ctx) && doseCount(ctx, "nitro") < 3, task: "nitroTask", note: "SBP >=100, nitroglycerin" },
    { id: "cardiacFentanyl", from: "National", when: (ctx) => GENERIC_PAIN(ctx) && !SHOCK(ctx) && gaveDose(ctx, "nitro") && doseCount(ctx, "fentanyl") < 4, task: "fentanylPain", note: "pain unresponsive to nitrates, fentanyl" },
    { id: "cardiacSaline", from: "San Diego", when: (ctx) => !SMALL_BOLUS_ONLY(ctx) && GENERIC_PAIN(ctx) && SHOCK(ctx) && !RALES(ctx) && doseCount(ctx, "saline") < 1, task: "salineBolus", note: "chest pain with low pressure, fluid" },
    { id: "cardiacPushEpi", from: "San Diego", when: (ctx) => !SMALL_BOLUS_ONLY(ctx) && GENERIC_PAIN(ctx) && SHOCK(ctx) && (gaveDose(ctx, "saline") || RALES(ctx)) && doseCount(ctx, "pushEpi") < 6, task: "pushEpi", note: "cardiac shock, push-dose epinephrine" },

    // ── Slow heart rate, including beta/calcium blocker overdose (p.35-38) ──
    { id: "bradyAtropine", from: "National", when: (ctx) => BRADYCARDIC(ctx) && SHOCK(ctx) && doseCount(ctx, "atropine") < 3, task: "atropineTask", note: "unstable bradycardia, atropine" },
    { id: "bradyCalcium", from: "National", when: (ctx) => BRADYCARDIC(ctx) && SHOCK(ctx) && gaveDose(ctx, "atropine") && doseCount(ctx, "calcium") < 1, task: "calciumChloride", note: "refractory to atropine, calcium" },
    { id: "bradyGlucagon", from: "National", when: (ctx) => BRADYCARDIC(ctx) && SHOCK(ctx) && gaveDose(ctx, "atropine") && doseCount(ctx, "glucagon") < 2, task: "glucagonIM", note: "refractory bradycardia, glucagon" },
    { id: "bradyMidazolamPrePacing", from: "National", when: (ctx) => BRADYCARDIC(ctx) && SHOCK(ctx) && ADULT(ctx) && (gaveDose(ctx, "atropine") || ctx.v.rhythm === "chb") && doseCount(ctx, "midazolam") < 1, task: "midazolamSeizure", note: "pre-pacing sedation" },
    { id: "bradyPacing", from: "National", when: (ctx) => BRADYCARDIC(ctx) && SHOCK(ctx) && (ctx.v.rhythm === "chb" || doseCount(ctx, "atropine") >= 3) && doseCount(ctx, "pacing") < 1, task: "pacingTask", note: "refractory to atropine, transcutaneous pacing" },
    { id: "bradySaline", from: "National", when: (ctx) => !SMALL_BOLUS_ONLY(ctx) && BRADYCARDIC(ctx) && SHOCK(ctx) && (gaveDose(ctx, "atropine") || gaveDose(ctx, "pacing")) && doseCount(ctx, "saline") < 2, task: "salineBolus", note: "still hypotensive, fluid" },
    { id: "bradyPushEpi", from: "National", when: (ctx) => BRADYCARDIC(ctx) && SHOCK(ctx) && (gaveDose(ctx, "atropine") || gaveDose(ctx, "pacing")) && doseCount(ctx, "pushEpi") < 6, task: "pushEpi", note: "still hypotensive, push-dose epinephrine" },

    // ── Fast heart rate with a pulse (p.42-47) ──
    { id: "svtAdenosine", from: "LA County + San Diego (two doses)", when: (ctx) => TACHY_SVT(ctx) && !UNSTABLE(ctx) && doseCount(ctx, "adenosine") < 2, task: "adenosineTask", note: "stable SVT, adenosine" },
    { id: "svtSaline", from: "National", when: (ctx) => TACHY_SVT(ctx) && SHOCK(ctx) && doseCount(ctx, "saline") < 1, task: "salineBolus", note: "SVT with hypotension, fluid" },
    { id: "cardiovertMidazolam", from: "National", when: (ctx) => ((TACHY_SVT(ctx) || TACHY_AFIB_FLUTTER(ctx) || TACHY_WCT_REGULAR(ctx)) && UNSTABLE(ctx)) && doseCount(ctx, "midazolam") < 1, task: "midazolamSeizure", note: "unstable tachycardia, pre-cardioversion sedation" },
    { id: "cardiovertNow", from: "National", when: (ctx) => ((TACHY_SVT(ctx) || TACHY_AFIB_FLUTTER(ctx) || TACHY_WCT_REGULAR(ctx)) && UNSTABLE(ctx)) && doseCount(ctx, "cardiovert") < 3, task: "cardiovertTask", note: "unstable tachycardia, synchronized cardioversion" },
    { id: "torsadesShock", from: "LA County", when: (ctx) => TORSADES(ctx) && !pulseless(ctx) && UNSTABLE(ctx) && doseCount(ctx, "defib") < 3, task: "defibrillate", note: "unstable polymorphic VT, unsynchronized shock" },
    { id: "postCardiovertSaline", from: "National", when: (ctx) => gaveDose(ctx, "cardiovert") && SHOCK(ctx) && doseCount(ctx, "saline") < 2, task: "salineBolus", note: "post-cardioversion, still hypotensive, fluid" },
    { id: "vtStableAmiodarone", from: "National", when: (ctx) => TACHY_WCT_REGULAR(ctx) && !UNSTABLE(ctx) && ADULT(ctx) && doseCount(ctx, "amiodarone2") < 2, task: "amiodaroneRepeat", note: "stable regular wide-complex tachycardia, amiodarone" },
    { id: "vtStableSaline", from: "National", when: (ctx) => TACHY_WCT_REGULAR(ctx) && SHOCK(ctx) && doseCount(ctx, "saline") < 1, task: "salineBolus", note: "wide-complex tachycardia with hypotension, fluid" },
    { id: "torsadesMagnesium", from: "National", when: (ctx) => TORSADES(ctx) && doseCount(ctx, "magnesium") < 1, task: "magnesiumSulfate", note: "torsades, magnesium sulfate" },
    { id: "torsadesAmiodarone", from: "National", when: (ctx) => TORSADES(ctx) && !UNSTABLE(ctx) && ADULT(ctx) && gaveDose(ctx, "magnesium") && doseCount(ctx, "amiodarone2") < 2, task: "amiodaroneRepeat", note: "torsades unresolved by magnesium, amiodarone" },

    // ── Pain crisis ──
    { id: "sickleCellSaline", from: "National", when: (ctx) => !SMALL_BOLUS_ONLY(ctx) && GENERIC_PAIN(ctx) && ctx.v.spo2 > 0 && ctx.v.spo2 < 94 && doseCount(ctx, "saline") < 2, task: "salineBolus", note: "hypoxic pain crisis, fluid" },

    // ── Agitation (p.59-65) ──
    { id: "agitationOlanzapine", from: "National", when: (ctx) => AGITATED_MODERATE(ctx) && ADULT(ctx) && doseCount(ctx, "olanzapine") < 1, task: "olanzapineOdt", note: "moderate agitation, olanzapine" },
    { id: "agitationMidazolam", from: "National", when: (ctx) => AGITATED_SEVERE(ctx) && doseCount(ctx, "midazolam") < 2, task: "midazolamAgitation", note: "severe agitation, midazolam" },
    { id: "agitationSaline", from: "National", when: (ctx) => !SMALL_BOLUS_ONLY(ctx) && (AGITATED_MODERATE(ctx) || AGITATED_SEVERE(ctx)) && SHOCK(ctx) && doseCount(ctx, "saline") < 2, task: "salineBolus", note: "agitation with poor perfusion, fluid" },

    // ── Anaphylaxis and allergy (p.66-70) ──
    { id: "anaphEpi", from: "National, LA County airway swelling sign", when: (ctx) => ANAPHYLAXIS(ctx) && doseCount(ctx, "epiIM") < 3, task: "epiIM", note: "anaphylaxis with respiratory/circulatory compromise, epinephrine IM" },
    { id: "anaphAlbuterol", from: "National", when: (ctx) => WHEEZING(ctx) && doseCount(ctx, "albuterol") < 6, task: "albuterolNeb", note: "respiratory involvement, nebulized albuterol" },
    { id: "anaphDiphen", from: "National, LA County hives sign", when: (ctx) => !gaveDose(ctx, "diphen") && (gaveDose(ctx, "epiIM") || ((ctx.v.urticaria ?? 0) >= 0.15 && !WHEEZING(ctx))), task: "diphenhydramine", note: "urticaria/pruritus after epinephrine, diphenhydramine" },
    { id: "anaphSaline", from: "National", when: (ctx) => WHEEZING(ctx) && SHOCK(ctx) && doseCount(ctx, "saline") < 4, task: "salineBolus", note: "hypoperfusion, fluid" },
    { id: "anaphPushEpi", from: "National", when: (ctx) => WHEEZING(ctx) && SHOCK(ctx) && gaveDose(ctx, "epiIM") && gaveDose(ctx, "saline") && doseCount(ctx, "pushEpi") < 6, task: "pushEpi", note: "cardiovascular collapse despite IM epinephrine and fluid, push-dose epinephrine" },

    // ── High glucose (p.81-83) ──
    { id: "hyperglycemiaSaline", from: "National", when: (ctx) => HYPERGLYCEMIC_SYMPTOMATIC(ctx) && (altered(ctx) || SHOCK(ctx)) && !RALES(ctx) && doseCount(ctx, "saline") < 3, task: "salineBolus", note: "symptomatic hyperglycemia, fluid" },

    // ── Low glucose (p.84-88) ──
    { id: "oralGlucose", from: "National", when: (ctx) => HYPOGLYCEMIC(ctx) && AWAKE(ctx), task: "oralGlucose", note: "glucose <60, awake, oral glucose" },
    { id: "dextrose", from: "National", when: (ctx) => HYPOGLYCEMIC(ctx) && !AWAKE(ctx) && HAS_IV(ctx), task: "dextrose", note: "glucose <60, unconscious, D10 IV" },
    { id: "glucagonHypoglycemia", from: "National", when: (ctx) => HYPOGLYCEMIC(ctx) && !AWAKE(ctx) && !HAS_IV(ctx), task: "glucagonIM", note: "glucose <60, no line, glucagon IM" },

    // ── Nausea and vomiting (p.89-92) ──
    { id: "nauseaOndansetron", from: "National", when: (ctx) => !!ctx.s.vomited && doseCount(ctx, "ondansetron") < 1, task: "ondansetron", note: "vomiting, ondansetron" },

    // ── Seizures (p.101-106) ──
    { id: "seizureMidazolam", from: "National", when: (ctx) => ACTIVE_SEIZURE(ctx) && doseCount(ctx, "midazolam") < 2, task: "midazolamSeizure", note: "active seizure, midazolam" },

    // ── Shock, sepsis and fever (p.107-113) ──
    { id: "shockSaline", from: "National, LA County bleeding limit", when: (ctx) => !pulseless(ctx) && !SMALL_BOLUS_ONLY(ctx) && SHOCK(ctx) && !GENERIC_PAIN(ctx) && !DELIVERED(ctx) && !WHEEZING(ctx) && doseCount(ctx, "saline") < 4, task: "salineBolus", note: "shock, fluid" },
    { id: "shockPushEpi", from: "LA County + San Diego", when: (ctx) => !pulseless(ctx) && SHOCK(ctx) && gaveDose(ctx, "saline") && doseCount(ctx, "pushEpi") < 6, task: "pushEpi", note: "shock not answering fluid, push-dose epinephrine" },
    { id: "warmShock", from: "LA County", when: (ctx) => !pulseless(ctx) && SHOCK(ctx) && doseCount(ctx, "warm") < 1, task: "warmBlanket", note: "shock, keep warm" },
    { id: "poorPerfusionSaline", from: "LA County", when: (ctx) => !pulseless(ctx) && POOR_PERFUSION(ctx) && !ACTIVE_HEMORRHAGE(ctx) && !RALES(ctx) && doseCount(ctx, "saline") < 2, task: "salineBolus", note: "poor perfusion, fluid" },
    { id: "sepsisSaline", from: "San Diego, tightened to need a fever or low temperature", when: (ctx) => !SMALL_BOLUS_ONLY(ctx) && !pulseless(ctx) && SEPSIS(ctx) && !RALES(ctx) && doseCount(ctx, "saline") < 3, task: "salineBolus", note: "suspected sepsis, fluid" },
    { id: "feverCooling", from: "LA County", when: (ctx) => ctx.v.temp >= 38 && ctx.v.temp < 40 && ctx.v.hr <= 100 && !POOR_PERFUSION(ctx) && !altered(ctx) && doseCount(ctx, "passiveCooling") < 1, task: "passiveCoolingTask", note: "fever, passive cooling" },

    // ── Cardiac arrest (p.117-125, p.141-142) ──
    { id: "arrestPads", from: "National", when: (ctx) => SHOCKABLE(ctx) && !ctx.s.done?.pads, task: "applyPads", note: "shockable rhythm, pads on" },
    { id: "arrestDefib", from: "National", when: SHOCKABLE, task: "defibrillate", note: "shockable rhythm, defibrillate" },
    { id: "ivArrest", from: "National", when: (ctx) => pulseless(ctx) && !HAS_IV(ctx), task: "iv", note: "arrest, vascular access" },
    { id: "epiVF", from: "National", when: (ctx) => SHOCKABLE(ctx) && !ACTIVE_HEMORRHAGE(ctx) && doseCount(ctx, "defib") >= 2 && doseCount(ctx, "epiIV") < (SEVERELY_HYPOTHERMIC(ctx) ? 1 : 4), task: "epiArrest", note: "post-shock x2, epinephrine" },
    { id: "epiNonshockable", from: "National", when: (ctx) => NONSHOCKABLE_ARREST(ctx) && !ACTIVE_HEMORRHAGE(ctx) && doseCount(ctx, "epiIV") < (SEVERELY_HYPOTHERMIC(ctx) ? 1 : 4), task: "epiArrest", note: "asystole/PEA, epinephrine" },
    { id: "vfAmiodarone", from: "LA County + San Diego (after 3 shocks)", when: (ctx) => SHOCKABLE(ctx) && doseCount(ctx, "defib") >= 3 && doseCount(ctx, "amiodarone") < 1, task: "amiodarone", note: "refractory VF/VT, amiodarone" },
    { id: "vfAmiodaroneRepeat", from: "LA County (after 5 shocks)", when: (ctx) => SHOCKABLE(ctx) && doseCount(ctx, "defib") >= 5 && gaveDose(ctx, "amiodarone") && doseCount(ctx, "amiodarone2") < 1, task: "amiodaroneRepeat", note: "still refractory, amiodarone repeat" },
    { id: "arrestTorsadesMagnesium", from: "National", when: (ctx) => SHOCKABLE(ctx) && ctx.v.rhythm === "torsades" && doseCount(ctx, "magnesium") < 1, task: "magnesiumSulfate", note: "torsades in arrest, magnesium sulfate" },
    { id: "hyperkCalcium", from: "National", when: (ctx) => SEVERE_HYPERK(ctx) && doseCount(ctx, "calcium") < 2, task: "calciumChloride", note: "suspected hyperkalemia, calcium" },
    { id: "hyperkBicarb", from: "National", when: (ctx) => SEVERE_HYPERK(ctx) && doseCount(ctx, "bicarb") < 2, task: "sodiumBicarb", note: "suspected hyperkalemia / wide QRS (incl. TCA overdose), bicarb" },
    { id: "hyperkAlbuterol", from: "National", when: (ctx) => SEVERE_HYPERK(ctx) && doseCount(ctx, "albuterol") < 6, task: "albuterolNeb", note: "suspected hyperkalemia, continuous albuterol" },
    { id: "arrestHypovolemiaSaline", from: "National", when: (ctx) => NONSHOCKABLE_ARREST(ctx) && !ACTIVE_HEMORRHAGE(ctx) && doseCount(ctx, "saline") < 4, task: "salineBolus", note: "PEA/asystole, suspected hypovolemia, fluid" },
    { id: "traumaticArrestSaline", from: "National", when: (ctx) => pulseless(ctx) && ACTIVE_HEMORRHAGE(ctx) && doseCount(ctx, "saline") < 2, task: "salineBolus", note: "traumatic arrest with hemorrhage, fluid" },
    { id: "traumaticArrestTxa", from: "National", when: (ctx) => pulseless(ctx) && ACTIVE_HEMORRHAGE(ctx) && doseCount(ctx, "txa") < 1, task: "txaTask", note: "traumatic arrest, adjunctive TXA" },
    { id: "traumaticArrestNeedleD", from: "National", when: (ctx) => pulseless(ctx) && TENSION_PTX(ctx) && doseCount(ctx, "needleD") < 2, task: "needleDecompTask", note: "traumatic arrest, bilateral chest decompression" },

    // ── Newborn resuscitation (p.159-164) ──
    { id: "newbornDry", from: "National", when: NEWBORN_UNSTIMULATED, task: "newbornDry", note: "newborn, dry, warm, stimulate" },
    { id: "newbornPpv", from: "National", when: NEWBORN_NEEDS_PPV, task: "newbornPpv", note: "newborn HR <100, bag with BVM" },
    { id: "newbornCpr", from: "National", when: NEWBORN_NEEDS_CPR, task: "newbornCompressions", note: "newborn HR <60 despite PPV, compressions" },
    { id: "newbornEpi", from: "LA County", when: NEWBORN_NEEDS_EPI, task: "newbornEpi", note: "newborn HR under 60 despite compressions, weight-scaled epinephrine" },
    { id: "newbornSaline", from: "LA County", when: NEWBORN_NEEDS_VOLUME, task: "newbornSaline", note: "newborn still poorly perfused, 10 mL/kg saline" },

    // ── Pre-eclampsia and eclampsia (p.171-174) ──
    { id: "leftTilt", from: "National", when: (ctx) => PREGNANT(ctx) && !DELIVERED(ctx), task: "leftTilt", note: "pregnant patient, displace the uterus left" },
    { id: "preeclampsiaMagnesium", from: "National", when: (ctx) => PREGNANT(ctx) && (SEVERE_PREECLAMPSIA(ctx) || ACTIVE_SEIZURE(ctx)) && doseCount(ctx, "magnesium") < 1, task: "magnesiumSulfate", note: "severe pre-eclampsia/eclampsia, magnesium sulfate" },
    { id: "magToxicityCalcium", from: "National", when: (ctx) => MAG_TOXICITY(ctx) && doseCount(ctx, "calcium") < 1, task: "calciumChloride", note: "magnesium toxicity, calcium" },
    { id: "seizureMidazolamMagRefractory", from: "National", when: (ctx) => PREGNANT(ctx) && ACTIVE_SEIZURE(ctx) && gaveDose(ctx, "magnesium") && doseCount(ctx, "midazolam") < 2, task: "midazolamSeizure", note: "eclamptic seizure not responding to magnesium, benzodiazepine" },

    // ── Obstetric bleeding (p.175-177) ──
    { id: "obgynSaline", from: "National", when: (ctx) => PREGNANT(ctx) && !DELIVERED(ctx) && SHOCK(ctx) && doseCount(ctx, "saline") < 4, task: "salineBolus", note: "obstetric hemorrhage/shock, fluid" },
    { id: "postpartumFundalMassage", from: "National", when: (ctx) => DELIVERED(ctx) && SHOCK(ctx), task: "fundalMassage", note: "postpartum hemorrhage, fundal massage" },
    { id: "postpartumSaline", from: "National", when: (ctx) => DELIVERED(ctx) && SHOCK(ctx) && doseCount(ctx, "saline") < 4, task: "salineBolus", note: "postpartum hemorrhage, fluid" },
    { id: "postpartumTxa", from: "National", when: (ctx) => DELIVERED(ctx) && SHOCK(ctx) && doseCount(ctx, "txa") < 1, task: "txaTask", note: "significant postpartum hemorrhage, TXA" },

    // ── Breathing trouble and pulmonary edema (p.190-197) ──
    { id: "bronchospasmAlbuterol", from: "National", when: (ctx) => WHEEZING(ctx) && doseCount(ctx, "albuterol") < 6, task: "albuterolNeb", note: "bronchospasm, albuterol" },
    { id: "bronchospasmMagnesium", from: "National", when: (ctx) => WHEEZING(ctx) && lowSpo2(ctx) && gaveDose(ctx, "albuterol") && doseCount(ctx, "magnesium") < 1, task: "magnesiumSulfate", note: "severe bronchoconstriction, impending failure, magnesium sulfate" },
    { id: "bronchospasmEpi", from: "National", when: (ctx) => WHEEZING(ctx) && lowSpo2(ctx) && gaveDose(ctx, "magnesium") && doseCount(ctx, "epiIM") < 1, task: "epiIM", note: "impending respiratory failure, no improvement with above, epinephrine IM" },
    { id: "asthmaCpap", from: "National, LA County limits", when: (ctx) => WHEEZING(ctx) && lowSpo2(ctx) && !apnoeic(ctx) && AWAKE(ctx) && !SHOCK(ctx) && doseCount(ctx, "cpap") < 1, task: "cpapTask", note: "severe respiratory distress, CPAP" },
    { id: "chfSalineLow", from: "National", when: (ctx) => RALES(ctx) && ctx.v.sbp > 0 && ctx.v.sbp < 100 && doseCount(ctx, "saline") < 1, task: "salineBolus", note: "pulmonary edema with SBP <100, fluid" },
    { id: "chfNitro", from: "National", when: (ctx) => RALES(ctx) && ctx.v.sbp >= 100 && doseCount(ctx, "nitro") < 3, task: "nitroTask", note: "pulmonary edema, SBP >=100, nitroglycerin" },
    { id: "chfCpap", from: "National, LA County limits", when: (ctx) => RALES(ctx) && !apnoeic(ctx) && AWAKE(ctx) && !SHOCK(ctx) && doseCount(ctx, "cpap") < 1, task: "cpapTask", note: "pulmonary edema, CPAP" },

    // ── Trauma (p.208-214) ──
    { id: "traumaSaline", from: "National, LA County bleeding limit", when: (ctx) => !pulseless(ctx) && !SMALL_BOLUS_ONLY(ctx) && (SHOCK(ctx) || SHOCK_INDEX_HIGH(ctx)) && doseCount(ctx, "saline") < 4, task: "salineBolus", note: "trauma, SBP <90 or signs of shock, fluid" },
    { id: "traumaMinorSaline", from: "LA County", when: (ctx) => !pulseless(ctx) && SMALL_BOLUS_ONLY(ctx) && (SHOCK(ctx) || POOR_PERFUSION(ctx)) && doseCount(ctx, "salineMinor") < 4, task: "salineMinorTask", note: "active bleeding, permissive hypotension, 250 mL saline" },
    { id: "traumaTxa", from: "National", when: (ctx) => ACTIVE_HEMORRHAGE(ctx) && (SHOCK(ctx) || SHOCK_INDEX_HIGH(ctx)) && doseCount(ctx, "txa") < 1, task: "txaTask", note: "trauma-associated hemorrhagic shock, TXA within 3h of injury" },
    { id: "traumaNeedleD", from: "National", when: (ctx) => TENSION_PTX(ctx) && doseCount(ctx, "needleD") < 2, task: "needleDecompTask", note: "tension pneumothorax, needle decompression" },
    { id: "traumaChestSeal", from: "National", when: OPEN_PTX, task: "chestSealTask", note: "open chest wound, vented chest seal" },

    // ── Head injury (p.233-237) ──
    { id: "tbiHighFlowO2", from: "National", when: (ctx) => SUSPECTED_TBI(ctx) && !apnoeic(ctx), task: "o2", note: "head injury, high-flow oxygen as a precaution against deterioration" },
    { id: "tbiSaline", from: "National", when: (ctx) => SUSPECTED_TBI(ctx) && ctx.v.sbp < 110 && doseCount(ctx, "saline") < 4, task: "salineBolus", note: "head injury, protect cerebral perfusion pressure (target SBP >=110)" },
    { id: "tbiHeadElevate", from: "LA County", when: (ctx) => SUSPECTED_TBI(ctx) && !gaveDose(ctx, "headElevate"), task: "headElevateTask", note: "head injury, raise the head of the bed" },

    // ── Nerve agent and organophosphate (p.260-270) ──
    { id: "nerveAgentDuodote", from: "National", when: (ctx) => NERVE_AGENT_SEVERE(ctx) && doseCount(ctx, "duodote") < 3, task: "duodoteTask", note: "severe nerve-agent/organophosphate exposure, DuoDote" },

    // ── Opioid overdose (p.303-307) ──
    { id: "opioidNaloxone", from: "Northwood house rule", when: (ctx) => !pulseless(ctx) && (SLOW_BREATHING(ctx) || OPIOID_APNEA(ctx)) && doseCount(ctx, "naloxone_iv") < 4, task: "naloxoneArrest", note: "slow breathing, suspected opioid overdose, naloxone" },

    // ── Heat illness (p.320-325) ──
    { id: "heatActiveCooling", from: "National", when: (ctx) => (HEAT_STROKE(ctx) || (altered(ctx) && ctx.v.temp >= 38)) && doseCount(ctx, "activeCooling") < 1, task: "activeCoolingTask", note: "heat stroke, active cooling" },
    { id: "heatSaline", from: "National", when: (ctx) => HEAT_STROKE(ctx) && doseCount(ctx, "saline") < 2, task: "salineBolus", note: "heat stroke, fluid" },

    // ── Cold exposure (p.326-332) ──
    { id: "coldWarmBlanket", from: "National", when: (ctx) => ctx.v.temp > 0 && ctx.v.temp < 35 && doseCount(ctx, "warm") < 1, task: "warmBlanket", note: "hypothermia, active warming" },
    { id: "coldSaline", from: "National", when: (ctx) => ctx.v.temp > 0 && ctx.v.temp < 32 && SHOCK(ctx) && doseCount(ctx, "saline") < 3, task: "salineBolus", note: "moderate/severe hypothermia with hypotension, warmed fluid" },

    // ── Drowning (p.333-336) ──
    { id: "drowningCpap", from: "National, LA County limits", when: (ctx) => lowSpo2(ctx) && !apnoeic(ctx) && AWAKE(ctx) && !SHOCK(ctx) && doseCount(ctx, "cpap") < 1, task: "cpapTask", note: "drowning with respiratory distress, CPAP" },
  ],
};
