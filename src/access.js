// Shared physiology-driven difficulty signal for vascular-access and
// airway procedures (IV, IO, laryngoscopy/ETT, cric, SGA). Reuses fields
// the physiology engine already computes every tick — no new physiology
// mechanism is added here, per this project's "identify numbers, do not
// invent new engine state for a front-end feature" discipline.
//
// Coefficients below are a reasoned first-pass estimate, not measured
// against a published difficulty scale the way this project's clinical
// coefficients usually are — there is no such scale to anchor against for
// "how much harder is a vasodilated IV." Stated honestly rather than
// presented as calibrated; worth revisiting once the mini-games are
// playtested and it's clear whether the bands feel right.
//
// STANDING CONSTRAINT (explicit operator instruction, "Procedure Gameplay"):
// everything here is READ-ONLY against the physiology engine. This module
// (and everything downstream of it — AccessMinigame.jsx/AirwayMinigame.jsx/
// SGAMinigame.jsx/CricMinigame.jsx's vein width, landmark tolerance, view
// window, and every other target-band size) must derive ENTIRELY from real
// `pat` fields the engine already computes, with zero independent
// randomization and zero write-back to `pat`. A vein is not "small" because
// a die roll said so — it's small because this patient is vasodilated,
// hypotensive, edematous, or a small child, and the SAME instant would
// re-derive the identical difficulty if asked twice. Do not add
// `Math.random()` (or any other non-physiology input) to a difficulty/
// target-band calculation anywhere in this file or its consumers — if a
// mini-game needs to feel less deterministic, that has to come from a real
// physiology field varying (or a genuinely new physiology mechanism), not
// from a coin flip layered on top.

// kind: "iv" | "io" | "airway"
// pat: a live Patient instance (s.patient, set by physio() as a side
// effect — see App.jsx's own note on this convention).
// opts.gauge (iv only): the catheter gauge the player picked for THIS
// attempt (14-24). Not patient state — it only perturbs the difficulty of
// the attempt being made right now, per Poiseuille's own logic: a larger
// bore is less forgiving of a fragile/small/collapsed vein. At the default
// 18g it is exactly a no-op, so every existing call site (airway/cric/sga,
// none of which pass a gauge) is unaffected.
export function accessDifficulty(kind, pat, opts = {}) {
  if (!pat) return { score: 1, band: "routine", factors: {} };
  const ap = pat.ageProfile;
  const age = ap?.age ?? 35;
  const vasodilation = pat.vasodilation || 0;        // 0-1, distributive shock (anaphylaxis/sepsis)
  const sbp = pat.sbp ?? 120;
  const edema = pat.edema || 0;                      // 0-1, obscures/distorts landmarks
  const uao = pat.upperAirwayObstruction || 0;        // 0-1, croup/epiglottitis/anaphylaxis airway swelling

  // Hypotension collapses peripheral veins — 0 at sbp>=100, ramping to 1 at sbp<=60.
  const hypotensionFactor = Math.max(0, Math.min(1, (100 - sbp) / 40));
  // Small, rolling veins in young children — ramps in below age 8, flat above.
  const pediatricFactor = age < 8 ? Math.max(0, (8 - age) / 8) : 0;

  // Obesity: derived from the patient's own existing weight/height (no new
  // patient field) — subcutaneous fat buries/flattens superficial veins.
  // BMI 25 (overweight threshold) is the zero point; BMI 40 (class III
  // obesity) is the ceiling, matching the WHO adult BMI categories.
  const heightM = (ap?.height ?? 170) / 100;
  const bmi = ap ? ap.weight / (heightM * heightM) : 24;
  const obesityFactor = Math.max(0, Math.min(1, (bmi - 25) / 15));

  // Volume deficit (dehydration OR hemorrhage — both collapse the same
  // veins the same way): fraction below the patient's own anatomical
  // baseline blood volume (pat.bodyScaleBaselineL, already computed once at
  // construction — see patient.js). A resting, unbled, hydrated patient
  // reads exactly 0.
  const volDeficit = pat.bodyScaleBaselineL > 0
    ? Math.max(0, Math.min(1, (pat.bodyScaleBaselineL - (pat.totalBloodVol ?? pat.bodyScaleBaselineL)) / pat.bodyScaleBaselineL))
    : 0;

  // Vasoconstriction: pat.alphaTone is the engine's real sympathetic/
  // adrenergic vascular-tone signal (cardiovascular.js) — distinct from
  // pat.vasodilation (the DISTRIBUTIVE, vessel-relaxing direction above).
  // A cold, compensating-hypovolemic, or catecholamine-surged patient
  // clamps down peripherally for a different reason than a septic one
  // dilates, and until now nothing here read this axis at all. Resting
  // alphaTone is ~0.225 (neuralSymp 0.25 * gain 0.9); that's the zero
  // point, ramping to 1 by alphaTone~1.5 (a severe, sustained pressor-range
  // sympathetic surge).
  const vasoconstriction = Math.max(0, Math.min(1, ((pat.alphaTone || 0) - 0.225) / 1.275));

  // Movement/combativeness: reuses pat.agitationBurden (already real,
  // already wired for pupil-diameter/VO2 effects — see conditions.js). A
  // moving target is harder to cannulate even when the vein itself is
  // perfect, so this only raises difficulty, never visibility/palpability.
  const agitation = pat.agitationBurden || 0;

  const factors = { vasodilation, hypotensionFactor, edema, pediatricFactor, uao, obesityFactor, volDeficit, vasoconstriction, agitation };
  let score = 1;

  if (kind === "iv") {
    score = 1 + vasodilation * 0.7 + hypotensionFactor * 0.6 + edema * 0.5 + pediatricFactor * 0.5
      + obesityFactor * 0.4 + volDeficit * 0.5 + vasoconstriction * 0.5 + agitation * 0.3;
    // Gauge vs. difficulty: only the excess above a routine (score 1) vein
    // is amplified, and only for a bore LARGER than the 18g default — a
    // bigger needle is less forgiving of a fragile vein, but a smaller one
    // than default is never penalized here (its own cost is the slower
    // flow rate, handled elsewhere, not cannulation difficulty).
    const gauge = opts.gauge ?? 18;
    const bigBoreFactor = Math.max(0, (18 - gauge) / 6); // 16g=0.33, 14g=0.67
    score += bigBoreFactor * Math.max(0, score - 1);
    factors.gauge = gauge;
  } else if (kind === "io") {
    // IO deliberately does NOT carry the vasodilation/hypotension/pediatric/
    // obesity/volume-deficit/vasoconstriction penalty — bypassing a
    // collapsed peripheral vein is the actual clinical reason IO is
    // preferred in pediatric/shock arrest. Edema (obscured landmarks) is
    // the one real difficulty driver this engine can express for IO; bone
    // density has no field to read (no such physiology mechanism exists).
    score = 1 + edema * 0.4;
  } else if (kind === "airway") {
    score = 1 + edema * 0.6 + uao * 0.8;
  }

  score = Math.max(0.7, Math.min(3.0, score));
  const band = score < 1.15 ? "routine" : score < 1.6 ? "moderate" : score < 2.2 ? "hard" : "severe";
  return { score, band, factors };
}

// 0..1 "how big/visible is the vein" signal for the IV mini-game's own
// visualization — the inverse of difficulty, floored so even a maximally
// hard stick still shows a real, if faint, target rather than nothing.
export function veinVisibility(pat) {
  const { score } = accessDifficulty("iv", pat);
  return Math.max(0.25, Math.min(1, 1.6 - (score - 0.7) / 1.5));
}

// 0..1 "how findable is the vein BY TOUCH" — distinct from visibility.
// Obesity and volume deficit both bury/flatten a vein far more to the EYE
// than to a palpating finger (the real clinical reason a paramedic
// palpates instead of just looking on a heavier or dehydrated patient), so
// this recomputes the score with those two terms halved rather than
// reusing accessDifficulty's own combined score directly.
export function veinPalpability(pat) {
  if (!pat) return 1;
  const { factors } = accessDifficulty("iv", pat);
  const softenedScore = 1
    + (factors.vasodilation || 0) * 0.7 + (factors.hypotensionFactor || 0) * 0.6
    + (factors.edema || 0) * 0.5 + (factors.pediatricFactor || 0) * 0.5
    + (factors.obesityFactor || 0) * 0.2 + (factors.volDeficit || 0) * 0.25
    + (factors.vasoconstriction || 0) * 0.5 + (factors.agitation || 0) * 0.3;
  return Math.max(0.35, Math.min(1, 1.6 - (softenedScore - 0.7) / 1.5));
}

// Real, cited gravity-flow ceiling per catheter gauge (Poiseuille's law:
// flow ∝ radius⁴, so a small change in bore size produces a large change
// in max flow). Reference figures are the standard published gravity-drip
// rates for peripheral IV catheters (e.g. Rosen's Emergency Medicine,
// vascular-access chapter): 14g ≈300+ mL/min, 16g ≈180 mL/min, 18g ≈105
// mL/min, 20g ≈60 mL/min, 22g ≈35 mL/min, 24g ≈20 mL/min.
const GAUGE_MAX_FLOW_ML_MIN = { 14: 300, 16: 180, 18: 105, 20: 60, 22: 35, 24: 20 };
export function gaugeMaxFlowMlMin(gauge) {
  return GAUGE_MAX_FLOW_ML_MIN[gauge] ?? GAUGE_MAX_FLOW_ML_MIN[18];
}

// ── IV realism helpers ────────────────────────────────────────────────
// Structure informed by ACM Extended's IV model (per-vein catheter size
// limit, stable per-patient antecubital layout, extravasation distal to an
// earlier puncture). Values are this project's own game calibration, not
// clinical constants.

// Antecubital layout. One of the four patterns taught for the fossa:
//   "n"         single median cubital oblique from cephalic to basilic (commonest)
//   "m"         median antebrachial splits: two shorter oblique veins
//   "separate"  no connecting vein; the middle of the fossa is empty
//   "dominant"  one side fat, the other thready
// Derived DETERMINISTICALLY from the patient's own fixed attributes (hash),
// never from Math.random, so it obeys this file's standing "no randomization
// in difficulty" rule and the same patient always has the same veins.
// Weighting is deliberately coarse: published prevalence figures disagree.
export function ivPhenotype(pat) {
  const ap = pat?.ageProfile;
  const key = `${ap?.age ?? 35}|${Math.round(ap?.weight ?? 70)}|${Math.round(ap?.height ?? 170)}|${pat?.sex ?? "male"}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  const r = ((h >>> 0) % 100) / 100;
  if (r < 0.52) return "n";
  if (r < 0.72) return "m";
  if (r < 0.84) return "separate";
  return "dominant";
}

// How the layout changes the antecubital target (width multiplier) and what
// the player sees on inspection.
export const IV_PHENOTYPE_EFFECT = {
  n: { widthMult: 1, note: "" },
  m: { widthMult: 0.9, note: "Two shorter veins fork in the fossa." },
  separate: { widthMult: 0.4, note: "The cephalic and basilic run parallel with no vein joining them; the middle of the fossa is empty." },
  dominant: { widthMult: 0.85, note: "One side of the fossa is full, the other is thready." },
};

// Catheter size limit. A vein takes catheters down to maxGauge (a higher gauge
// number is a smaller bore). Larger than that needs a more accurate stick:
// `margin` is the 0-1 placement quality the minigame already computes (1 =
// dead centre). Returns true if the oversized catheter blows the vein.
export function ivOversizeBlows(maxGauge, gauge, margin) {
  if (gauge >= maxGauge) return false;
  const steps = (maxGauge - gauge) / 2;
  const tolerance = steps >= 3 ? 0.15 : steps >= 2 ? 0.35 : 0.6; // allowed "inaccuracy"
  const inaccuracy = 1 - Math.max(0, Math.min(1, margin));
  return inaccuracy > tolerance;
}

// Extravasation. Venous blood drains distal to proximal, so a line placed
// BELOW (more distal than) an earlier puncture on the same limb leaks out
// that hole when flushed. `x` is the sub-site's position along the limb
// (0 distal .. 1 proximal). Marks are recorded by App.jsx on a puncture.
export function ivLeaksDistal(pat, limb, x) {
  const marks = pat?._ivMarks?.[limb] || [];
  return marks.some((mx) => x < mx - 0.02);
}
export function recordIvMark(pat, limb, x) {
  if (!pat) return;
  pat._ivMarks = pat._ivMarks || {};
  (pat._ivMarks[limb] = pat._ivMarks[limb] || []).push(x);
}

// ── The stick itself, shared by the 2D minigame and the 3D call ────────
// Both front ends judge the same stick with the same bands, so they cannot drift apart.

// The real superficial access points on a limb. x is the fraction along it
// (0 = hand or foot end, 1 = elbow or knee end); maxGauge is the largest
// catheter the vein takes comfortably; the brachial artery runs beside the
// median cubital vein, so only the antecubital site can be an arterial stick.
export const IV_ARM_SUBSITES = [
  { id: "hand", label: "dorsal hand", maxGauge: 20, x: 0.12, visMod: -0.05, widthMod: 0.65, arteryNear: false, trueDirection: "proximal" },
  { id: "forearm", label: "forearm (cephalic)", maxGauge: 18, x: 0.5, visMod: 0, widthMod: 1, arteryNear: false, trueDirection: "proximal" },
  { id: "ac", label: "antecubital (median cubital)", maxGauge: 16, x: 0.86, visMod: 0.18, widthMod: 1.35, arteryNear: true, trueDirection: "proximal" },
];
export const IV_LEG_SUBSITES = [
  { id: "foot", label: "dorsal foot", maxGauge: 20, x: 0.14, visMod: -0.05, widthMod: 0.65, arteryNear: false, trueDirection: "proximal" },
  { id: "saphenous", label: "saphenous", maxGauge: 16, x: 0.6, visMod: 0.05, widthMod: 1, arteryNear: false, trueDirection: "proximal" },
];
export const IV_GAUGES = [14, 16, 18, 20, 22, 24];
// Real peripheral-IV insertion angle, about 15 to 30 degrees.
export const IV_TARGET_ANGLE = 22;

/** The subsite with this patient's antecubital layout applied to its width. */
export function ivSubsiteFor(site, pat) {
  return site.id === "ac" ? { ...site, widthMod: site.widthMod * IV_PHENOTYPE_EFFECT[ivPhenotype(pat)].widthMult } : site;
}

/**
 * The bands for one attempt. `assist` is the accessibility margin multiplier and `direction` the
 * 2D game's bonus or cost for calling the vein's direction (1 when nobody was asked).
 */
export function ivTarget(pat, gauge, site, { assist = 1, direction = 1 } = {}) {
  const { score } = accessDifficulty("iv", pat, { gauge });
  const angleTol = Math.max(3, 10 - (score - 1) * 5) * assist;
  const lateralTol = Math.max(0.12, 0.34 - (score - 1) * 0.12) * direction * assist;
  const rawWidth = Math.max(0.06, 0.16 - (score - 1) * 0.06) * site.widthMod;
  const center = 0.34 + (score - 1) * 0.16 + rawWidth / 2;
  const veinWidth = Math.min(0.5, rawWidth * assist);
  const veinTop = Math.max(0, center - veinWidth / 2);
  return { score, targetAngle: IV_TARGET_ANGLE, angleTol, lateralTol, veinTop, veinBottom: veinTop + veinWidth, veinWidth };
}

/**
 * What the stick did. angle in degrees, lateral as a fraction off the vein's line, depth 0..1 of
 * the needle's travel, velocity in depth per second.
 */
export function judgeIvStick({ angle, lateral, depth, velocity }, t, site, gauge) {
  if (Math.abs(angle - t.targetAngle) > t.angleTol) return "angleMiss";
  if (Math.abs(lateral) > t.lateralTol) return "lateralMiss";
  // Too slow on a fragile vein: it rolls out of the way rather than being pierced.
  if (velocity < 0.4 && t.score > 1.3 && depth < t.veinBottom) return "rolled";
  if (depth < t.veinTop) return "shallow";
  // Too far, or too fast, goes out the back wall.
  if (depth > t.veinBottom || (velocity > 2.2 && depth > t.veinTop + t.veinWidth * 0.6)) {
    if (site.arteryNear && (angle > t.targetAngle + 7 || depth > t.veinBottom + 0.06)) return "artery";
    return "blown";
  }
  // How close to the edge it landed decides whether it holds up once flushed.
  const margin = Math.min(depth - t.veinTop, t.veinBottom - depth, t.angleTol - Math.abs(angle - t.targetAngle), t.lateralTol - Math.abs(lateral)) /
    Math.max(0.001, Math.min(t.veinWidth, t.angleTol, t.lateralTol));
  if (ivOversizeBlows(site.maxGauge, gauge, Math.min(1, margin * 2))) return "oversize";
  return margin < 0.22 ? "marginal" : "solid";
}

/** IO bands: how far off the landmark still seats, where the cortex gives, and how far past it is through. */
export function ioTarget(pat, assist = 1) {
  const { score } = accessDifficulty("io", pat);
  return { score, landmarkTol: Math.max(0.08, 0.32 - (score - 1) * 0.14) * assist, popDepth: 0.55 + (score - 1) * 0.1, popBand: 0.08 * assist };
}

