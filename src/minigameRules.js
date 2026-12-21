// Pure decisions behind the minigames (no React, Node-importable) so
// scripts/verifyZth2Minigames.mjs exercises the same logic the components run.

// Technique text shown only behind the Hint button. Qualitative words only:
// no numbers, ranges, correct option or grade.
export const HINTS = {
  needleLandmark: "Think about where the chest wall is thin and clear of the heart and great vessels. Vessels and nerve travel along one border of each rib. Stay away from that border.",
  needleDepth: "Advance slowly and stop as soon as you feel and hear the space give.",
  chestSealWipe: "A seal only sticks to skin that is clean and dry.",
  chestSealPlace: "Think about what the breathing cycle does to air in the chest when you close the hole.",
  headTilt: "Lift on bone, not soft tissue, and watch the airway line up.",
  jawThrust: "Move the jaw without moving the neck.",
  collar: "Someone holds the head still first. Judge the size from the space between chin and shoulder, and fit it firmly without choking.",
  cspine: "Small, gentle corrections keep the head in line with the body.",
  airwaySize: "Compare the airway against the face before you choose.",
  opa: "A working gag reflex changes what this patient will tolerate. Check before you insert.",
  npa: "Protect the lining of the nose and follow the natural path of the passage.",
  suction: "Suction on the way out, keep passes short, and give oxygen between them.",
  oxygen: "Get the gas flowing and the device ready before it goes on the face.",
  fundus: "Firm, steady massage. It softens again if you let go too early.",
  recovery: "Position them so fluid runs out of the mouth and they cannot roll back.",
  heimlich: "Quick inward and upward thrusts, hands clear of the breastbone and ribs.",
  traction: "Pull until the spasm and pain ease. More is not better.",
  magnet: "Know which functions of an implanted device a magnet changes before you use it.",
  chestTube: "Stay clear of the vessels under each rib, check the tract by feel, and keep every drainage hole inside the chest.",
  lucas: "The piston belongs where your hands would go for compressions.",
  binder: "A binder has to close the ring of the pelvis. Snug it until it feels stable.",
  artline: "Check the other blood supply to the hand first. Come in much flatter than for a vein.",
  reboa: "Choose where to occlude from where the bleeding is, and inflate slowly while you feel the pulse below.",
  paCath: "Let flow carry the balloon and read each waveform as it changes. Do not leave it wedged.",
  cpap: "Seal first. Begin gently and increase only as the patient tolerates it.",
  vent: "Size breaths to the lungs, which follow height and not weight.",
  rescueBreath: "A gentle breath, just enough to lift the chest. Too much fills the stomach.",
  efast: "Fan and tilt the probe slowly until the structures sharpen.",
  pulseOx: "Choose a warm, well perfused site without anything in the light path, and seat the sensor squarely.",
  forehead: "Firm contact without squeezing the skin pale.",
  pads: "Dry, bare skin. Place them so the current crosses the heart.",
  capno: "Make sure the sampling path is open and the cannula sits where the breath leaves.",
  cuffSize: "A cuff that does not fit the arm gives a false reading. Look at how far the bladder wraps.",
  cuffAlign: "The mark belongs over the artery you can feel.",
  transducer: "Clear the air, level with the heart, then zero to the room.",
  cardiovert: "The patient still has a pulse, so the shock must be timed to the rhythm. Start gently and escalate if needed.",
  pacingPads: "Think about which pad path captures most reliably when pacing.",
  pacing: "Raise the current until each spike drives a beat, then feel for it. The screen alone does not prove the heart is squeezing.",
  ivPort: "Clean the hub and prove the line is good before anything goes in.",
  ivPush: "Match the push speed to the drug. Some need to be slow, a few need to be very fast with a flush behind.",
  imShot: "Go straight into the muscle, inject steadily, then hold pressure.",
  neb: "Enough flow to make a fine mist without blowing it away.",
  splint: "Check circulation, movement and feeling before and after. Splint the limb as it lies, pad the hard spots and keep the end of the limb visible.",
  splintSnug: "Firm enough to hold still, loose enough to leave circulation alone.",
  bvm: "Seal the mask while lifting the jaw up into it. Gentle, unhurried breaths that just lift the chest.",
  glucometer: "Start with a clean, dry finger. Use the side of the tip and do not milk it hard.",
  bpListen: "Listen over the artery, inflate past where the pulse vanishes, then let air out slowly and attend to when sounds start and stop.",
  ioLandmark: "Find the flat, broad part of the bone and go in square to it.",
  ioAdvance: "Steady pressure. Stop as soon as you feel it give.",
  bleedDressing: "Something that can soak and hold pressure, with a barrier between you and the blood.",
  bleedHold: "Firm and uninterrupted. Lifting early undoes it.",
  bleedPack: "Fill the wound from the bottom up, then hold pressure on top.",
  tqPlace: "The band has to squeeze the artery against a single bone, between the bleed and the heart.",
  tqTwist: "Tighten until the bleeding stops, then lock it and record when it went on.",
  hang: "Fill the chamber partway, clear all the air from the tubing, and check the line before you open it.",
  drawUp: "Read the label, draw the dose you intend and clear the air.",
  leads: "Each wire is labeled for a limb. Clean, dry skin over the limb holds an electrode best. The trace appears once the cable is in the monitor.",
};

export function hasWound(pat, site) {
  const byLocation = pat?.woundBleedByLocation || {};
  if (Object.keys(byLocation).length) return byLocation[site] > 0;
  return pat?.activeBleedRate > 0;
}

export function canPlaceDressing(dressing) {
  return !!dressing;
}

export function bleedingStartState(entry, isLimb) {
  return entry === "tq" && isLimb ? "tourniquet" : "dressing";
}

// The rhythms physio/pk.js converts on rhythmFix "cardiovert".
const CARDIOVERTABLE = ["svt", "afib", "flutter", "VT"];

// Takes pat.vitals(). Pulselessness uses the same cardiac-output floor as
// physio/mortality.js (co < 0.1 L/min).
export function cardioversionBlock(vitals, padsOn) {
  if (!padsOn) return "No pads are on the patient.";
  if (!vitals) return "No rhythm on the monitor.";
  if (!CARDIOVERTABLE.includes(vitals.rhythm)) return "The rhythm on the monitor is not one that cardioversion treats.";
  if ((vitals._cv?.co ?? 1) < 0.1) return "There is no pulse.";
  return null;
}

export function ioJudge(offset, depth, landmarkTol, popDepth, popBand) {
  if (Math.abs(offset) > landmarkTol) return "landmark";
  if (depth < popDepth - popBand / 2) return "shallow";
  if (depth > popDepth + popBand) return "through";
  return "success";
}

export function gagResponse(pat) {
  const awake = !pat?.consciousness || pat.consciousness === "awake";
  return awake
    ? { gags: true, text: "The patient retches and pushes your hand away." }
    : { gags: false, text: "No reaction." };
}

// What the player sees holding an airway against the face (sizes are indexes).
export function airwayFit(chosenIdx, neededIdx) {
  if (chosenIdx === neededIdx) return "Held against the face, it reaches the earlobe.";
  return chosenIdx < neededIdx
    ? "Held against the face, it stops short of the earlobe."
    : "Held against the face, it runs past the earlobe.";
}

const CUFFS = ["child", "adult", "large"];
export function cuffFit(size, rightSize) {
  const d = CUFFS.indexOf(size) - CUFFS.indexOf(rightSize);
  if (d === 0) return "The bladder wraps most of the way around the arm.";
  return d < 0 ? "The bladder barely wraps halfway around the arm." : "The bladder overlaps itself around the arm.";
}
