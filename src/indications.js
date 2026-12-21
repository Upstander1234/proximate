// Which Medical Menu actions have an indication the player can see or has
// measured. Pure: no React, no DOM, nothing written. App.jsx renders the
// indicated actions and puts the rest behind a "More" toggle; nothing is
// removed, so every action that is available today stays reachable.
//
// The context is built by buildIndicationCtx() from what the player can
// observe or has recorded ONLY: consciousness and breathing as seen, visible
// seizing/choking/gurgling/vomit, exposed regions and the wounds on them (the
// body-map rule), done actions, devices, charted readings, the monitor rhythm
// only while pads or leads are on, a pulse the player checked and found
// absent, age/sex, a visible pregnancy, and what dispatch said. It never
// copies true hr/sbp, pat.ptx or condition ids (except the existing FBAO
// resolution App.jsx passes in as `fbao`), so the split cannot leak hidden
// state. src/scripts/verifyZth2Menu.mjs pins that.
import { chestKitOffered, hasNoPulse, isObstetricCondition, obstetricTaskAllowed } from "./traumaRules.js";
import { orderBlockReason, orderGateCtx, measuredNumber, arrestDispatch } from "./orderGates.js";

const lc = (x) => String(x || "").toLowerCase();
const toldText = (SC) => [SC?.title, SC?.dispatch, SC?.update].map(lc).join(" | ");

// What dispatch told the player. Regexes over the told text only.
const TRAUMA_TOLD = /\b(fall|fell|fallen|crash|collision|mvc|mva|vehicle|car|struck|stab|stabbed|gunshot|shot|assault|ejected|motorcycle|pedestrian|crush|pinned|girder|trauma|injur|wound|hit by|thrown|rollover|ladder|roof)/;
const COLD_TOLD = /\b(cold|hypotherm|snow|ice|icy|freez|frozen|submer|drown|river|lake|overnight outside|exposure)/;
const HEAT_TOLD = /\b(heat|hot|sun|exertion|exertional|marathon|sauna|hypertherm)/;
const ICD_TOLD = /\b(defibrillator|icd|aicd)\b/;

// Charted temperature ("34.2°C") or null.
const measuredTemp = (rec) => {
  const m = rec && rec.value != null ? String(rec.value).match(/-?\d+(\.\d+)?/) : null;
  return m ? +m[0] : null;
};

// The latest carotid check found nothing: the "No central pulse." evidence
// line exists and no heart rate was charted since that check started.
function pulseCheckedAbsent(s) {
  if (!(s?.evidence || []).includes("No central pulse.")) return false;
  const checkedAt = s?.done?.carotid?.at;
  const hrAt = s?.vitals?.HR?.at;
  return !(hrAt != null && checkedAt != null && hrAt >= checkedAt);
}

const failedAttempt = (attempts, kinds) =>
  Object.entries(attempts || {}).some(([k, n]) => n > 0 && kinds.includes(k.split("@")[0]));

// s: game state; v: live vitals (only _cons and rr are read: both are seen by
// looking); SC: the scenario (title/dispatch/update and the obvious-injury list
// the general impression reveals); wounds: { region: {type,...} } as
// woundsFor() returns; fbao: App.jsx's conditionHas(cond,"fbao").
export function buildIndicationCtx({ s, v, SC, wounds = {}, fbao = false, ageYears = null } = {}) {
  const gate = orderGateCtx(s, null, fbao, ageYears);
  const exposed = { ...(s?.exposed || {}) };
  const visibleWounds = {};
  for (const [region, w] of Object.entries(wounds || {})) if (w && exposed[region]) visibleWounds[region] = w.type || "wound";
  // General impression reveals obvious injuries through clothing.
  if (s?.done?.genImp) for (const region of SC?.injuries || []) visibleWounds[region] = visibleWounds[region] || "obvious";
  const monitorOn = gate.padsOn || gate.leadsOn;
  const preg = s?.patient?._pregnancy;
  const text = toldText(SC);
  const fluid = s?.patient?.airwayFluid || 0;
  return {
    cons: v?._cons ?? "awake",
    rr: v?.rr ?? null,
    seizing: gate.seizing,
    choking: gate.choking,
    gurgling: fluid >= 0.4,
    vomit: !!(s?.vomited && !s?.rolled),
    exposed,
    wounds: visibleWounds,
    done: { ...(s?.done || {}) },
    padsOn: gate.padsOn,
    leadsOn: gate.leadsOn,
    monitorRhythm: monitorOn ? (v?.rhythm ?? null) : null,
    lastAnalysis: s?.lastAnalysis ? { shockable: !!s.lastAnalysis.shockable } : null,
    pulseAbsent: pulseCheckedAbsent(s),
    measuredHr: measuredNumber(s?.vitals?.HR) ?? measuredNumber(s?.vitals?.PR),
    measuredSbp: gate.measuredSbp,
    measuredSpo2: gate.measuredSpo2,
    measuredTemp: measuredTemp(s?.vitals?.Temp),
    obviousDeath: (s?.evidence || []).some((e) => /obvious death/i.test(e)),
    ageYears,
    sex: s?.patient?.sex ?? null,
    obstetric: (preg && ((preg.gestation ?? 0) >= 20 || preg.delivered)) || isObstetricCondition([SC?.title, SC?.dispatch, SC?.update].filter(Boolean)),
    failedIv: failedAttempt(s?.accessAttempts, ["iv"]),
    failedAirway: failedAttempt(s?.accessAttempts, ["ett", "sga", "laryngoscopy"]),
    arrestTold: arrestDispatch(SC),
    traumaTold: TRAUMA_TOLD.test(text),
    coldTold: COLD_TOLD.test(text),
    heatTold: HEAT_TOLD.test(text),
    icdTold: ICD_TOLD.test(text),
  };
}

// Vitals as the player knows them. Without a charted value hr/sbp are
// Infinity, "nothing known says otherwise", so the shared rules in
// orderGates.js/traumaRules.js read rhythm and rate from the monitor only.
function observedVitals(ctx) {
  return {
    _cons: ctx.cons,
    rr: ctx.rr ?? 16,
    rhythm: ctx.monitorRhythm,
    hr: ctx.pulseAbsent ? 0 : (ctx.measuredHr ?? Infinity),
    sbp: ctx.pulseAbsent ? 0 : (ctx.measuredSbp ?? Infinity),
  };
}

const unresponsive = (c) => c.cons === "unconscious" || c.cons === "coma";
const reducedLoc = (c) => unresponsive(c) || c.cons === "drowsy";
const notBreathingWell = (c) => c.rr != null && c.rr <= 8;   // apneic or agonal, as seen
const labored = (c) => c.rr != null && c.rr >= 24;
const monitorOn = (c) => c.padsOn || c.leadsOn;
const monitorArrest = (c) => monitorOn(c) && c.monitorRhythm != null
  && hasNoPulse({ hr: 1, sbp: Infinity, rhythm: c.monitorRhythm });
const arrestSigns = (c) => (unresponsive(c) && notBreathingWell(c)) || c.pulseAbsent || monitorArrest(c)
  || !!c.lastAnalysis || (c.arrestTold && unresponsive(c));
const rhythmRule = (taskId, c) => monitorOn(c) && c.monitorRhythm != null
  && orderBlockReason(taskId, { v: observedVitals(c), padsOn: true, leadsOn: true }) == null;
const traumaSeen = (c) => c.traumaTold || Object.keys(c.wounds).length > 0;
const airwayConcern = (c) => reducedLoc(c) || notBreathingWell(c) || c.gurgling || c.vomit || c.choking || c.seizing;
const distress = (c) => labored(c) || notBreathingWell(c) || (c.measuredSpo2 != null && c.measuredSpo2 < 94);
const lowPressure = (c) => c.measuredSbp != null && c.measuredSbp < 90;

const ALWAYS_PREFIX = /^(undress_|rollup_|shears_|shoe_|tqRemove_|remove_|ice_|stop)/;

export function actionIndicated(action, ctx) {
  const { id, region, tab } = action || {};
  const c = ctx || {};
  if (!id) return true;
  if (id === "declareDeath") return declareDeathIndicated(c);
  if (ALWAYS_PREFIX.test(id)) return true;
  if (tab === "general") return true;
  if (tab === "assess") {
    if (id === "fetalHeartTones") return !!c.obstetric;
    return true;
  }
  if (id.startsWith("attach_")) {
    const dev = id.slice(7);
    if (dev === "pads") return arrestSigns(c) || (monitorOn(c) && (rhythmRule("cardiovertTask", c) || rhythmRule("pacingTask", c)
      || rhythmRule("defibrillate", c))) || c.icdTold;
    if (dev === "artline") return lowPressure(c);
    return true;
  }
  switch (id) {
    // Airway
    case "headTilt": case "jawThrust": case "opa": case "npa": case "sga": case "ett": case "laryngoscopy":
    case "bvm": case "mouthMask": case "mouthMouth": case "vent": case "suction": case "recovery":
      return airwayConcern(c) || arrestSigns(c);
    case "abdThrust": return !!c.choking;
    case "cric": return c.failedAirway || c.choking;
    case "o2nc": case "o2nrb": return distress(c) || reducedLoc(c) || c.seizing || arrestSigns(c);
    case "cpap": return distress(c);
    case "cspine": case "cCollar": case "pelvicBinder": return traumaSeen(c);
    // Arrest and rhythm
    // Compressions also follow cprBlockReason's two non-arrest cases, read from
    // what is seen: an obstructed airway in a patient who is not awake, and a
    // child under 13 with a charted rate under 60 who is not awake.
    case "cpr": case "lucas":
      return arrestSigns(c) || (c.choking && reducedLoc(c))
        || (c.ageYears != null && c.ageYears < 13 && c.measuredHr != null && c.measuredHr < 60 && reducedLoc(c));
    case "aedAnalyze": case "aedShock": return arrestSigns(c);
    case "defib": return arrestSigns(c) || rhythmRule("defibrillate", c);
    case "cardiovert": return rhythmRule("cardiovertTask", c);
    case "pacing": return rhythmRule("pacingTask", c);
    case "valsalva": return rhythmRule("adenosineTask", c);
    case "icdMagnet": return c.icdTold;
    // Chest
    case "chestSeal": case "needleD": case "chestTube":
      return chestKitOffered({ actionId: id === "chestTube" ? "needleD" : id, exposed: !!c.exposed?.torso,
        woundType: c.wounds?.torso, v: observedVitals(c), measuredSpo2: c.measuredSpo2, measuredSbp: c.measuredSbp });
    case "ultrasound": return traumaSeen(c) || lowPressure(c) || arrestSigns(c);
    case "paCath": case "artLine": return lowPressure(c);
    case "reboa": return traumaSeen(c) && lowPressure(c);
    // Bleeding and limbs
    case "tq": case "pack": case "directPressure": return !!c.wounds?.[region];
    case "splint": case "traction": return !!c.wounds?.[region];
    // Temperature and position
    case "warm": return c.coldTold || (c.measuredTemp != null && c.measuredTemp < 35.5);
    case "moveToShade": case "activeCooling": return c.heatTold || (c.measuredTemp != null && c.measuredTemp >= 38.5);
    case "headElevate": return reducedLoc(c) || !!c.wounds?.head;
    case "fundalMassage":
      return !!c.obstetric && obstetricTaskAllowed({ id }, { sex: c.sex, ageYears: c.ageYears, pregnancy: true });
    // Access: IV stays; IO for an arrest, an unresponsive patient or a failed IV.
    case "io": return unresponsive(c) || arrestSigns(c) || c.failedIv;
    default: return true;   // IV, meds, ecgAcquire, scenario extras: listed as today
  }
}

// Order preserved; every action lands in exactly one list.
export function splitByIndication(actions, ctx) {
  const shown = [], more = [];
  for (const a of actions || []) (actionIndicated(a, ctx) ? shown : more).push(a);
  return { shown, more };
}

// Unresponsive with a pulse found absent or an arrest rhythm on the monitor,
// or visible obvious death. The button keeps its scope rule and its confirm.
export function declareDeathIndicated(ctx) {
  const c = ctx || {};
  if (c.obviousDeath) return true;
  return unresponsive(c) && (!!c.pulseAbsent || monitorArrest(c));
}
