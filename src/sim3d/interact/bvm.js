// bvm.js: the bag-valve-mask's face mask as moves, and how much of a squeeze gets past it.
// The mask is carried over the face with the mouse and pressed on with the button (a hold move,
// moves.js). One rescuer holds it with one hand (the "E-C" grip, the other hand on the bag);
// two rescuers free both hands for the mask while the partner squeezes.
//
// What the engine receives is a physical result, the fraction of each squeezed breath that goes
// into the airway rather than out round the cushion (sealFraction). It multiplies the squeezed
// volume before bvmQuality.js judges the breath, so a leak is less volume, exactly as it is.
//
// Evidence: a two-handed mask hold delivers larger tidal volumes than the one-handed E-C clamp
// in apneic adults (Joffe, Hetzel, Liew, Anesthesiology 2010; 113:873-9). That is the direction
// this file encodes (one hand tires and presses less). The magnitudes are gameplay settings with
// no anchor: the force scale, the tolerance of the cushion's fit and the fatigue rates are tuned
// for feel, and are tagged so in each line.

const one = {
  id: "seal", kind: "hold",
  metersPerPixel: 0.00018, range: 0.06,  // feel setting, no anchor
  pressedDrag: 0.35,                     // a mask pressed onto skin slides about a third as far (feel, no anchor)
  pressPerSecond: 2.5,                   // to full force in about 0.4 s (feel, no anchor)
  maxForce: 1,
  enduranceS: 120,                       // one hand fully tired after two minutes of holding (no anchor)
  fatigueLoss: 0.4,                      // a tired single hand keeps 60% of its press (no anchor)
};
const two = { ...one, enduranceS: 300, fatigueLoss: 0.15 }; // both hands share the work (no anchor)

export const BVM_MASK = {
  one: { id: "bvm_one", yank: 2200, start: [0.012, 0.03], moves: [one] },
  two: { id: "bvm_two", yank: 2200, start: [0.012, 0.03], moves: [two] },
};

// Adult cushion over an adult face: it still covers the nose bridge and the chin cleft within
// about 1 cm of center, and is off one of them by 2.5 cm (anatomy approximate, no anchor).
export const FIT_M = 0.01, OFF_M = 0.025;
// The press at which the cushion is sealed all round. Below it the leak grows in proportion.
export const SEAL_FORCE = 0.75;          // gameplay setting, no anchor

/**
 * Fraction (0 to 1) of a squeezed breath that reaches the airway, from where the mask sits
 * (state.x, state.y: meters from the center of the nose-to-chin oval), how hard it is pressed
 * (`pressing`, from moves.js, fatigue already taken off) and whether the hand is jerking it (rush).
 */
export function sealFraction(state, pressing) {
  const r = Math.hypot(state.x, state.y);
  const fit = r <= FIT_M ? 1 : r >= OFF_M ? 0 : 1 - (r - FIT_M) / (OFF_M - FIT_M);
  const press = Math.max(0, Math.min(1, pressing / SEAL_FORCE));
  const steady = 1 - 0.5 * Math.max(0, (state.rush ?? 0) - 0.5) * 2; // a jerking hand lifts an edge (no anchor)
  return Math.max(0, Math.min(1, fit * press * steady));
}
