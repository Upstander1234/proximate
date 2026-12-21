// orderGates.js: indication and prerequisite gates for crew-ordered tasks.
//
// Pure module (no React, no DOM), importable by plain node. App.jsx calls
// orderBlockReason() from every path that can start a crew task: the crew
// panel, order() (clicks and voice), the protocol auto-director, units'
// pre-assigned tasks on arrival, and crewFn's completion re-check.
//
// The rules only read what a crew member at the bedside can see or has
// measured: live rate/rhythm on the monitor (only once pads are on, which is
// why every rhythm-dependent electrical therapy requires pads), whether the
// patient is awake, seizing or choking, and the RECORDED pressure/SpO2 (never
// the hidden live value). Nothing here reads a condition id or `v.ptx`, so a
// refusal can never reveal the diagnosis.
//
// Clinically indicated orders must never be blocked. Every protocol rule in
// src/protocols/ that names a gated task was checked against these gates
// (verifyOrderGates.mjs replays each one):
//   - midazolamSeizure is also the protocols' pre-pacing and pre-cardioversion
//     sedation task (bradyMidazolamPrePacing, cardiovertMidazolam,
//     tachySedation, bradyPacingSedation), so it passes for a seizing patient
//     OR a perfusing patient in a pace/cardiovert rhythm.
//   - defibrillate passes for torsades with a pulse (LA County's
//     wctIrregularShock: polymorphic WCT cannot be synchronized).
//   - cardiovertTask passes for torsades with a pulse (national cardiovertNow).
//   - adenosineTask passes for a regular wide tachycardia with a pulse (LA
//     County's wctAdenosine) as well as svt.
//   - amiodaroneRepeat with a pulse is the protocols' stable-VT/torsades
//     amiodarone, which "VF/VT/torsades" already covers.
//   - cpr passes for any pulseless patient regardless of `_cons`, so a lag in
//     the consciousness label cannot hold up compressions.
// When the only thing missing is pads, padsFirst() says so and the
// auto-director and pre-assigned tasks put pads on instead of dropping the
// order (the protocols' own unstablePads rule only fires for hr>150 or
// bradycardia with SBP<90, so without this an unstable afib at 140 would
// never reach its indicated cardioversion).
import { LIM } from "./scope.js";
import { cprBlockReason } from "./traumaRules.js";

// Engine rhythm strings: sinus, flutter, VT, afib, svt, asystole, wideQRS,
// peakedT, chb, PEA, torsades, VF.
const ARREST_RHYTHMS = ["VF", "asystole", "PEA"];
const SHOCK_RHYTHMS = ["VF", "VT", "torsades"];
const CARDIOVERT_RHYTHMS = ["VT", "svt", "afib", "flutter"];
// src/protocols/national.js BRADYCARDIC: hr>0 && hr<60.
const BRADY_HR = 60;
// Agitation thresholds the protocols already use (national.js
// AGITATED_MODERATE >=0.3, AGITATED_SEVERE >=0.65; laCounty.js the same
// numbers inline). Olanzapine ODT is the moderate-tier drug; midazolam and
// ketamine are the severe tier.
export const AGIT_MODERATE = 0.3;
export const AGIT_SEVERE = 0.65;

// Pulseless, mirroring physiology.js arrestWarning(): no rate, no pressure,
// or an arrest rhythm.
export const isPulseless = (v) =>
  !v || (v.hr ?? 0) <= 0 || (v.sbp ?? 0) <= 0 || ARREST_RHYTHMS.includes(v.rhythm);
// "Awake" per neuro.js consciousness labels: awake/confused count;
// drowsy/unconscious/coma do not.
export const isAwake = (v) => !!v && (v._cons === "awake" || v._cons === "confused");
const isUnconscious = (v) => !!v && (v._cons === "unconscious" || v._cons === "coma");
// Airway devices that need the patient out. Player and crew share this.
const NEEDS_UNCONSCIOUS = ["ett", "laryngoscopy", "sga", "cric"];
// Bagging someone who is not out takes breathing that is plainly failing:
// rr 8 or under (as indications.js), a measured SpO2 under 94, or rr 30 and up
// (no anchor for "very labored"; chosen above the plain "labored" line of 24).
const BVM_SLOW_RR = 8, BVM_FAST_RR = 30, BVM_SPO2 = 94;
export function airwayBlockReason(id, { v, measuredSpo2 } = {}) {
  if (isUnconscious(v)) return null;
  if (NEEDS_UNCONSCIOUS.includes(id)) return REASONS.awakeAirway;
  if (id !== "bvm") return null;
  const failing = (v?.rr != null && (v.rr <= BVM_SLOW_RR || v.rr >= BVM_FAST_RR))
    || (measuredSpo2 != null && measuredSpo2 < BVM_SPO2);
  return failing ? null : REASONS.awakeBvm;
}
const bradyOrBlock = (v) => v.rhythm === "chb" || ((v.hr ?? 0) > 0 && v.hr < BRADY_HR);
// Regular narrow tachycardia by the protocols' own rule is rhythm "svt"; LA
// County also gives adenosine for regular monomorphic WCT ("VT" with a pulse).
const adenosineRhythm = (v) => v.rhythm === "svt" || v.rhythm === "VT";
const sedationForElectrical = (v) =>
  !isPulseless(v) && (bradyOrBlock(v) || [...CARDIOVERT_RHYTHMS, "torsades"].includes(v.rhythm));

// Short crew speech. Neutral wording (no pronouns), no diagnosis names, no em dashes.
export const REASONS = {
  noPads: "No pads on. Get the pads on first.",
  noMonitor: "Nothing on the patient shows me a rhythm. Pads or leads first.",
  hasPulseNoShock: "There's a pulse. That rhythm does not get shocked.",
  notShockable: "That rhythm is not shockable.",
  noPulse: "No pulse. That is not what this is for.",
  hasPulse: "There's a pulse. That is not what this is for.",
  rhythmWrong: "The monitor does not show a rhythm that calls for that.",
  awakeNoCpr: "The patient is awake and has a pulse. No compressions.",
  notChoking: "The airway is not obstructed.",
  awakeMagill: "The patient is awake. Not putting a blade in an awake airway.",
  noCompromise: "Breathing and pressure look okay. I'm not putting a needle in that chest.",
  noPressure: "We don't have a pressure. Take a pressure first.",
  pressureOk: "The pressure doesn't call for a pressor.",
  notAgitated: "The patient is not agitated enough for that.",
  unconscious: "The patient is already out. No sedation.",
  notSeizing: "The patient is not seizing.",
  awakeAirway: "The patient is awake and fighting it. Not into an awake airway.",
  awakeBvm: "The patient pushes the mask away.",
};

// Every task id this module gates (verifyOrderGates.mjs asserts each exists in TASKS).
export const GATED_TASKS = [
  "defibrillate", "cardiovertTask", "pacingTask", "adenosineTask", "cpr", "lucas",
  "epiArrest", "amiodarone", "amiodaroneRepeat", "fbaoClearBls", "fbaoMagillClear",
  "needleDecompTask", "norepiTask", "midazolamAgitation", "ketamineSedation",
  "olanzapineOdt", "midazolamSeizure", "bvm",
];
// Tasks whose rhythm read needs pads on. Pads plug into the monitor
// (DEVICES.pads is monitorReq, bag:"monitor"), so pads on implies the monitor
// is there; no second equipment rule.
export const PADS_TASKS = ["defibrillate", "cardiovertTask", "pacingTask", "amiodarone", "amiodaroneRepeat"];

// returns null if the order is allowed, else a short player-facing reason
// ctx: { v, padsOn, leadsOn, seizing, choking, measuredSbp, measuredSpo2 }
//   v = live physio vitals: hr, sbp, rr, rhythm, _cons, agitation
//   measuredSbp / measuredSpo2 = the recorded measurement, or null if never measured
export function orderBlockReason(taskId, ctx = {}) {
  const v = ctx.v || {};
  const padsOn = !!ctx.padsOn;
  const pulseless = isPulseless(v);
  const r = v.rhythm || "";
  const airway = airwayBlockReason(taskId, ctx);
  if (airway) return airway;
  switch (taskId) {
    case "defibrillate":
      if (!padsOn) return REASONS.noPads;
      if (r === "VF" || r === "torsades") return null;
      if (r === "VT") return pulseless ? null : REASONS.hasPulseNoShock;
      return pulseless ? REASONS.notShockable : REASONS.hasPulseNoShock;
    case "cardiovertTask":
      if (!padsOn) return REASONS.noPads;
      if (pulseless) return REASONS.noPulse;
      // torsades with a pulse: the national protocol's cardiovertNow names it
      // (TORSADES && UNSTABLE), so it is allowed here as well as for defib.
      return CARDIOVERT_RHYTHMS.includes(r) || r === "torsades" ? null : REASONS.rhythmWrong;
    case "pacingTask":
      if (!padsOn) return REASONS.noPads;
      if (pulseless) return REASONS.noPulse;
      return bradyOrBlock(v) ? null : REASONS.rhythmWrong;
    case "adenosineTask":
      if (!padsOn && !ctx.leadsOn) return REASONS.noMonitor;
      if (pulseless) return REASONS.noPulse;
      return adenosineRhythm(v) ? null : REASONS.rhythmWrong;
    case "cpr":
    case "lucas":
      // Same rule as the player's own compressions (traumaRules.js).
      return cprBlockReason({ v: ctx.v, conditionIsFbao: ctx.choking, ageYears: ctx.ageYears, compressing: ctx.compressing })
        ? (isAwake(v) ? REASONS.awakeNoCpr : REASONS.hasPulse) : null;
    case "epiArrest":
      return pulseless ? null : REASONS.hasPulse;
    case "amiodarone":
    case "amiodaroneRepeat":
      if (!padsOn) return REASONS.noPads;
      return SHOCK_RHYTHMS.includes(r) ? null : REASONS.rhythmWrong;
    case "fbaoClearBls":
      return ctx.choking ? null : REASONS.notChoking;
    case "fbaoMagillClear":
      if (!ctx.choking) return REASONS.notChoking;
      return isAwake(v) ? REASONS.awakeMagill : null;
    case "needleDecompTask": {
      const rr = v.rr ?? 0;
      const compromise = rr >= 24 || rr <= 8 || pulseless
        || (ctx.measuredSpo2 != null && ctx.measuredSpo2 < 92)
        || (ctx.measuredSbp != null && ctx.measuredSbp < 90);
      return compromise ? null : REASONS.noCompromise;
    }
    case "norepiTask":
      if (ctx.measuredSbp == null) return REASONS.noPressure;
      return ctx.measuredSbp < LIM.sbpShock ? null : REASONS.pressureOk;
    case "olanzapineOdt":
      if (isUnconscious(v)) return REASONS.unconscious;
      return (v.agitation ?? 0) >= AGIT_MODERATE ? null : REASONS.notAgitated;
    case "midazolamAgitation":
    case "ketamineSedation":
      if (isUnconscious(v)) return REASONS.unconscious;
      return (v.agitation ?? 0) >= AGIT_SEVERE ? null : REASONS.notAgitated;
    case "midazolamSeizure":
      return ctx.seizing || sedationForElectrical(v) ? null : REASONS.notSeizing;
    default:
      return null;
  }
}

// True when the order is blocked ONLY because pads are not on yet.
export function padsFirst(taskId, ctx = {}) {
  if (!PADS_TASKS.includes(taskId) || ctx.padsOn) return false;
  return orderBlockReason(taskId, ctx) != null && orderBlockReason(taskId, { ...ctx, padsOn: true }) == null;
}

// First number out of a charted vital record ({value:"118/72"} / {value:"94%"}), or null.
export function measuredNumber(rec) {
  const m = rec && rec.value != null ? String(rec.value).match(/\d+/) : null;
  return m ? +m[0] : null;
}

// Gate context from game state `s`, live vitals `v`, and whether the call is
// an FBAO (App.jsx resolves that with conditionHas(scenOf(s).condition,"fbao"),
// the same check crewFn's clearance path uses). Choking = an FBAO not yet
// cleared (still obstructed if it was pushed deeper). The measured pressure is
// the most recently charted arm.
export function orderGateCtx(s, v, fbao = false, ageYears = null) {
  const vit = s?.vitals || {};
  const bp = [vit["BP (R)"], vit["BP (L)"]].filter(Boolean).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0];
  return {
    v,
    ageYears,
    compressing: (s?.patient?.cprActive || 0) > 0.05,
    padsOn: !!(s?.padsOn || s?.devices?.pads),
    leadsOn: !!(s?.leadsOn || s?.devices?.leads),
    seizing: !!s?.patient?.seizing,
    choking: !!(fbao && !s?.cleared),
    measuredSbp: measuredNumber(bp),
    measuredSpo2: measuredNumber(vit["SpO₂"]),
  };
}

// ── Pre-arrival unit tasks ────────────────────────────────────────────────
const lc = (x) => (Array.isArray(x) ? x.join(" ") : String(x || "")).toLowerCase();

// Boolean, from what the player has been told only (title, dispatch, update).
// Never reads SC.condition or patient state.
export function arrestDispatch(SC) {
  if (!SC) return false;
  const text = [lc(SC.title), lc(SC.dispatch), lc(SC.update)].join(" | ")
    // "resuscitated from cardiac arrest" is a perfusing patient
    .replace(/resuscitated from (a )?cardiac arrest/g, "");
  return /not breathing|no pulse|pulseless|cardiac arrest/.test(text);
}

// Arrest calls: the CPR/airway/pads set first.
export const ARREST_ORDER = ["cpr", "applyPads", "bvm", "mouthMask", "lucas", "suction", "airwayKit",
  "assessBreathing", "fetch", "crowd"];
// Everything else: neutral arrival tasks that need no finding.
export const NEUTRAL_ORDER = ["vitals", "attachPulseOx", "attachBpCuff", "leads", "assessLoc", "assessBreathing",
  "attachThermo", "assessSkin", "glucoseCheck", "fetch", "airwayKit", "o2", "crowd"];
// Never offered pre-arrival on a non-arrest call (belt and braces over NEUTRAL_ORDER).
export const NON_ARREST_EXCLUDED = new Set(["cpr", "lucas", "bvm", "mouthMask", "applyPads", "defibrillate",
  "epiArrest", "amiodarone", "amiodaroneRepeat", "naloxoneArrest", "calciumChloride", "sodiumBicarb",
  ...GATED_TASKS]);

// returns the up-to-7 tasks to offer a unit before arrival
export function preArrivalTasks(tasks, SC, topLevel) {
  const arrest = arrestDispatch(SC);
  const order = arrest ? ARREST_ORDER : NEUTRAL_ORDER;
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const out = [];
  for (const id of order) {
    const t = byId.get(id);
    if (!t || t.lvl > topLevel) continue;
    if (!arrest && NON_ARREST_EXCLUDED.has(id)) continue;
    out.push(t);
    if (out.length >= 7) break;
  }
  return out;
}
