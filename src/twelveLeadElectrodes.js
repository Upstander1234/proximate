// twelveLeadElectrodes.js: where the ten 12-lead electrodes are on a body, and what each printed
// lead records from there. Pure data and arithmetic, no React and no renderer, so any front end
// (the 3D call today, a mod or another platform later) can place electrodes its own way and hand
// the result to twelveLead() as snap.electrodes.
//
// Coordinates on the chest, in meters on an adult:
//   s: distance along the skin from the midline, positive toward the patient's left
//   y: height from the notch at the top of the sternum, positive toward the head
// An electrode is { part, s, y } with part one of "torso", "armR", "armL", "legR", "legL".

export const LIMB_ELECTRODES = ["RA", "LA", "RL", "LL"];
export const CHEST_ELECTRODES = ["V1", "V2", "V3", "V4", "V5", "V6"];
export const ELECTRODES = [...LIMB_ELECTRODES, ...CHEST_ELECTRODES];

// The standard sites: V1/V2 either side of the sternum in the 4th space, V4 in the 5th space at
// the midclavicular line, V3 between V2 and V4, V5 and V6 level with V4 at the anterior and mid
// axillary lines. The distances are those of the drawn adult chest (RIB_Y below).
export const V_SITES = {
  V1: { s: -0.03, y: -0.124 }, V2: { s: 0.03, y: -0.124 }, V3: { s: 0.062, y: -0.153 },
  V4: { s: 0.095, y: -0.182 }, V5: { s: 0.145, y: -0.182 }, V6: { s: 0.19, y: -0.182 },
};

/** Limb electrodes as a correct job leaves them (upper arms and thighs). */
export const STANDARD_LIMBS = {
  RA: { part: "armR", s: -0.235, y: -0.14 }, LA: { part: "armL", s: 0.235, y: -0.14 },
  RL: { part: "legR", s: -0.095, y: -0.68 }, LL: { part: "legL", s: 0.095, y: -0.68 },
};

// ---- the chest under the fingers ------------------------------------------------------------
/** Height of each rib (2nd to 7th) where it meets the sternum. */
export const RIB_Y = [-0.045, -0.078, -0.108, -0.14, -0.167, -0.19];
/** A rib runs down as it leaves the sternum, then levels off toward the side. */
export const ribY = (i, s) => RIB_Y[i] - 0.45 * Math.max(0, Math.min(0.095, Math.abs(s)) - 0.03);
const RIB_HALF = 0.0075;

/** What a free fingertip feels at a point on the torso. It never counts or names a space. */
export function feelAt(s, y) {
  const a = Math.abs(s);
  if (a < 0.022 && y > -0.008 && y < 0.014) return "The notch at the top of the sternum";
  if (a >= 0.022 && a < 0.175 && y > -0.012 + a * 0.05 && y < 0.012 + a * 0.05) return "The collarbone";
  if (a < 0.018 && y <= 0 && y > -0.195) return Math.abs(y - RIB_Y[0]) < 0.006 ? "A ridge across the sternum" : "The sternum";
  if (a < 0.012 && y <= -0.195 && y > -0.225) return "The tip of the sternum";
  if (a < 0.205 && y <= 0 && y > ribY(5, s) - RIB_HALF) {
    for (let i = 0; i < RIB_Y.length; i++) if (Math.abs(y - ribY(i, s)) <= RIB_HALF) return "A rib";
    return "Soft, between two ribs";
  }
  return "Soft tissue";
}

// ---- what each lead records -----------------------------------------------------------------
/** Which corner of Einthoven's triangle an electrode listens from: R arm, L arm or F (a leg). */
export function limbSite(e) {
  if (e.part === "armR") return "R";
  if (e.part === "armL") return "L";
  if (e.part === "legR" || e.part === "legL") return "F";
  if (e.y < -0.3) return "F";
  return e.s < 0 ? "R" : "L";
}

/** The chest site whose tracing an electrode on the torso picks up: the nearest one. */
export function nearestSite(e) {
  let best = null, d = Infinity;
  for (const [name, p] of Object.entries(V_SITES)) {
    const k = Math.hypot(e.s - p.s, e.y - p.y);
    if (k < d) { d = k; best = name; }
  }
  return best;
}

export const missingLimbs = (electrodes) => LIMB_ELECTRODES.filter((id) => !electrodes?.[id]);

const BIPOLAR = { RL: ["I", 1], LR: ["I", -1], RF: ["II", 1], FR: ["II", -1], LF: ["III", 1], FL: ["III", -1] };
const AUG = { R: "aVR", L: "aVL", F: "aVF" };
const bipolar = (neg, pos) => (neg === pos ? [] : [BIPOLAR[neg + pos]]);
function augmented(site, a, b) {
  if (new Set([site, a, b]).size === 3) return [[AUG[site], 1]];
  // Two electrodes on one limb: the lead is that corner against the mean of the other two
  // (a unipolar limb potential is 2/3 of its augmented lead).
  return [[AUG[site], 2 / 3], [AUG[a], -1 / 3], [AUG[b], -1 / 3]];
}

// Lead angles in the frontal plane, for where the machine would put an axis on swapped limbs.
const ANGLE = { I: 0, II: 60, III: 120 };
const NORMAL_AXES = [50, 60, 40]; // P, QRS, T: what twelveLead() prints for a correct job
function axesFor(leads) {
  const of = (terms, axis) => terms.reduce((n, [lead, k]) => n + k * Math.cos(((axis - ANGLE[lead]) * Math.PI) / 180), 0);
  return NORMAL_AXES.map((axis) => {
    const one = of(leads.I, axis), foot = (of(leads.II, axis) + of(leads.III, axis)) / Math.sqrt(3);
    return Math.abs(one) < 1e-9 && Math.abs(foot) < 1e-9 ? "-" : Math.round((Math.atan2(foot, one) * 180) / Math.PI);
  }).join(" / ");
}

/**
 * How much of each wave of a correct lead II the monitor's own lead II shows with the limb wires
 * where they are: { p, qrs, t } as multipliers (negative is upside down, 0 is flat). null when
 * lead II is as it should be, or a limb electrode is off (the monitor has no ECG then).
 */
export function monitorGains(electrodes) {
  if (missingLimbs(electrodes).length) return null;
  const terms = electrodeRecipe(electrodes).leads.II;
  if (terms.length === 1 && terms[0][0] === "II" && terms[0][1] === 1) return null;
  const at = (axis) => terms.reduce((n, [lead, k]) => n + k * Math.cos(((axis - ANGLE[lead]) * Math.PI) / 180), 0)
    / Math.cos(((axis - ANGLE.II) * Math.PI) / 180);
  const [p, qrs, t] = NORMAL_AXES.map(at);
  return { p, qrs, t };
}

/**
 * For each printed lead, the mix of true leads it records: { leads: { name: [[lead, k]] }, axes }.
 * An empty list is a flat line. axes is null when the limb electrodes are where they belong.
 */
export function electrodeRecipe(electrodes) {
  const leads = {};
  let axes = null;
  if (!missingLimbs(electrodes).length) {
    const R = limbSite(electrodes.RA), L = limbSite(electrodes.LA), F = limbSite(electrodes.LL);
    leads.I = bipolar(R, L); leads.II = bipolar(R, F); leads.III = bipolar(L, F);
    leads.aVR = augmented(R, L, F); leads.aVL = augmented(L, R, F); leads.aVF = augmented(F, R, L);
    if (R !== "R" || L !== "L" || F !== "F") axes = axesFor(leads);
  } else {
    for (const n of ["I", "II", "III", "aVR", "aVL", "aVF"]) leads[n] = [];
  }
  for (const id of CHEST_ELECTRODES) {
    const e = electrodes?.[id];
    if (!e || missingLimbs(electrodes).length) leads[id] = [];
    else if (e.part !== "torso" || e.y < -0.3) leads[id] = [[AUG[limbSite(e)], 2 / 3]];
    else leads[id] = [[nearestSite(e), 1]];
  }
  return { leads, axes };
}
