// glucometer.js: what the meter shows, which is not what the blood holds. Plain numbers, no
// renderer, so src/scripts/verifyGlucometer.mjs measures all of it under node, and both the 2D
// action and a 3D scene check read the same model.
//
// What was wrong before. The "Blood glucose" action printed `v.glu` straight out: the engine's own
// true glucose, to the digit, for every patient in every state. A meter that cannot be wrong is the
// one assessment tool a paramedic is taught to distrust, and the game taught the opposite. Worse,
// GlucometerMinigame.jsx already told the player that milking the finger "dilutes the drop and
// reads falsely low" and then gave them no reading at all, so the claim in the player-facing text
// was not what any code did.
//
// The mechanism. A strip reads the blood that reaches the fingertip. When the capillary bed is shut
// down, that blood has sat there, and what the meter reads is lower than what is circulating. Two
// independent causes, which is also how the one study with usable numbers defined its groups
// ("MAP < 70 mmHg or requiring vasopressors"):
//
//   - low driving pressure, and
//   - precapillary constriction, whether the patient's own or a drug's.
//
// Numbers:
//   Rodbard-era meter accuracy is not the issue here; the anchor is Petersen et al.'s fingerstick-
//   versus-venous comparison in 186 paired critical-care measurements (92 normotensive, 94
//   hypotensive; PMC4455371). Mean bias was -12.4 mg/dL normotensive and -34.9 mg/dL hypotensive,
//   i.e. the meter read LOW in both, and much more so in shock. ISO 15197 concordance fell from
//   95.7% to 79.8%.
//
//   [PIN] The -12.4 mg/dL normotensive bias is deliberately NOT modeled. Part of it is the
//   capillary-versus-venous reference difference, and `pat.glucose` is not labelled as either, so
//   charging it to the meter would be inventing a claim about a number the engine never made. It
//   also means every scenario calibrated against a well-perfused patient's reading is unmoved: a
//   normally perfused finger reads true here.
//
//   [A] What IS modeled is the excess, -34.9 - -12.4 = -22.5 mg/dL, as a fraction rather than an
//   absolute offset. The paper reports no mean glucose, so the conversion assumes a cohort around
//   150 mg/dL, which is ordinary for critical care on an insulin protocol: -22.5/150 is about -15%.
//   A fraction is also the physically right shape, because dilution and stagnation act on what is
//   there; an absolute -22 would read a true 40 as 18, which the paper explicitly cannot support
//   (only 7 of its measurements were below 75 mg/dL). The assumed 150 is the weak link, and a
//   reported mean glucose for that cohort would settle it.
//
//   [A] SHORTFALL_FULL_FRAC 0.25. The -15% above is the bias at that cohort's own state, which on
//   this engine's two drivers lands near a 0.6 shortfall (see shortfall()); 0.15/0.6 is 0.25 at a
//   fingertip with no flow at all. Placing their group at 0.6 is this file's estimate, not theirs.
//
//   [A] Technique. Milking the finger, reading through wet alcohol and using the drop the lancet
//   raised first all dilute the drop with interstitial fluid, and all three are taught against for
//   that reason: WHO's "Guidelines on drawing blood" (2010) says to let the alcohol air dry, to
//   "wipe away the first drop of blood because it may be contaminated with tissue fluid or debris",
//   and to "avoid squeezing the finger too tightly" because it "dilutes the specimen with tissue
//   fluid". No paper gives the size of any of them in a form this can use. The directions are
//   certain and the magnitudes are estimates, kept below the shock term so that bad technique
//   cannot matter more than a shut-down capillary bed.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The engine's own resting figures, measured across the staged scenarios, not assumed. */
export const MAP_NORMAL = 88;   // od 89, chronicBackPain 91, bowelObstruction 92, benignFaint 85
export const MAP_NO_FLOW = 40;  // renal.js's own zero-flow reference, 0.43 x mapBaseline
export const TONE_REST = 0.25;  // alphaTone settles at 0.24 to 0.31 in a well-perfused patient
export const TONE_SHUT = 1.0;   // saturates near 1.07 in near-terminal shock

export const SHORTFALL_FULL_FRAC = 0.25; // [A] fraction low at a fingertip with no flow
export const MILKED_FRAC = 0.10;         // [A] interstitial fluid in an over-squeezed drop
export const WET_FRAC = 0.08;            // [A] alcohol still on the skin
export const FIRST_DROP_FRAC = 0.06;     // [A] tissue fluid in the drop the lancet raised first
/** Below this the strip has not wicked enough blood and the meter errors instead of reading. */
export const MIN_DROP = 0.2;

/**
 * How far the fingertip is from normal capillary flow, 0 normal to 1 none at all. The two causes
 * are independent, so they compose the way inflammation.js composes two insults on one barrier:
 * either alone can get there, and together they get there sooner.
 */
export function shortfall({ map = MAP_NORMAL, alphaTone = TONE_REST } = {}) {
  const byPressure = clamp((MAP_NORMAL - map) / (MAP_NORMAL - MAP_NO_FLOW), 0, 1);
  const byTone = clamp((alphaTone - TONE_REST) / (TONE_SHUT - TONE_REST), 0, 1);
  return clamp(1 - (1 - byPressure) * (1 - byTone), 0, 1);
}

/**
 * What the meter shows for this patient and this fingerstick.
 *
 * `pat` is the live patient: glucose, and the two perfusion signals the engine already publishes.
 * `technique` is what the player's hands did, which for the 2D minigame is the drop it already
 * measures. Left out, it is a clean stick, so nothing that calls this without a minigame is
 * penalized for a technique it never had the chance to get wrong, `firstDrop` included: the 2D
 * minigame has no wipe step, so only the 3D session, which does, ever sets it.
 */
export function meterReading(pat = {}, technique = {}) {
  const trueMgdl = pat.glucose;
  if (trueMgdl == null) return { mgdl: null, error: "no reading", why: "There is no glucose to read.", trueMgdl: null, bias: 0, shortfall: 0 };

  const { drop = 1, milked = false, wet = false, firstDrop = false } = technique;
  if (drop < MIN_DROP) {
    return { mgdl: null, error: "insufficient sample", why: "Not enough blood on the strip. The meter throws an error.",
      trueMgdl, bias: 0, shortfall: 0 };
  }

  const map = pat.map ?? pat._map ?? MAP_NORMAL;
  const sf = shortfall({ map, alphaTone: pat.alphaTone ?? TONE_REST });
  // Each one reads low, so they add rather than compete, and the total is held under a full
  // dilution: a fingerstick that is wrong is still a fingerstick, not a blank.
  const frac = clamp(sf * SHORTFALL_FULL_FRAC + (milked ? MILKED_FRAC : 0) + (wet ? WET_FRAC : 0)
    + (firstDrop ? FIRST_DROP_FRAC : 0), 0, 0.6);
  const mgdl = Math.max(0, Math.round(trueMgdl * (1 - frac)));
  return { mgdl, error: null, why: null, trueMgdl, bias: mgdl - trueMgdl, shortfall: sf };
}

/**
 * Whether this reading is one to distrust, for a crew member deciding whether to say so out loud.
 * Not a hint to the player: it is what someone who could feel the hand would notice.
 */
export function readingSuspect(pat = {}) {
  return shortfall({ map: pat.map ?? pat._map ?? MAP_NORMAL, alphaTone: pat.alphaTone ?? TONE_REST }) >= 0.4;
}
