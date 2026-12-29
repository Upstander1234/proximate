// nitro.js: a nitroglycerin lingual spray as a thing with a state, rules only (no rendering, no
// DOM), so a plain Node check can drive it (src/scripts/verifyNitroSpray.mjs).
//
// Nothing here has an order. The cap can go on and off, the button can be pressed at any time, the
// canister can be turned, tipped, shaken and carried anywhere, and each press comes to whatever
// that state makes it:
//   capped            the button is covered and nothing happens.
//   tipped well over  the pump draws from the bottom of the canister and gets nothing.
//   unprimed          a thin puff: a new pump gives a full dose only after five presses.
//   away / beside     the spray goes into the air or past the face.
//   turned round      it comes back at the player.
//   mouth shut        it wets the lips.
//   on the tongue     that much of a 0.4 mg dose, every time.
// Priming and upright use are the product's label (nitroglycerin lingual spray, DailyMed). How much
// an unprimed puff holds, and the angles and distances, are feel settings with no anchor.

export const SPRAY_MG = 0.4;
export const PRIME_PRESSES = 5;
export const DRY_DEG = 60;       // tipped further than this from upright, the pump gets nothing [G]
export const AIM_DEG = 40;       // the nozzle has to point this near the patient [G]
export const AT_MOUTH_M = 0.03;  // nozzle this near the mouth is at it [G]
export const NEAR_FACE_M = 0.08;  // this near, a spray still hits the face [G]
export const OPEN_S = 25;        // how long a patient holds their mouth open when asked [G]
const SHAKE_PX_S = 500, SHAKES = 4, SHAKE_WINDOW_S = 1.5; // [G]

/** Where the nozzle is from the mouth, meters across the view. */
export const reachOf = (dist) => (dist <= AT_MOUTH_M ? "mouth" : dist <= NEAR_FACE_M ? "face" : "away");

/** A new, capped canister. */
export function createSpray() {
  const s = { capped: true, presses: 0, turn: 0, tip: 0, shaken: false, openUntil: -1, doses: 0 };
  const swings = [];
  let way = 0;
  return {
    state: s,
    uncap() { s.capped = false; },
    recap() { s.capped = true; },
    /** Degrees about its own axis; 0 is the nozzle at the patient, 180 at the player. */
    turn(deg) { s.turn = ((s.turn + deg + 540) % 360) - 180; },
    /** Degrees over from upright. */
    tilt(deg) { s.tip = Math.max(-180, Math.min(180, s.tip + deg)); },
    /** The hand carrying it moved dx pixels at time t: quick swings to and fro shake it. */
    carried(dx, dt, t) {
      if (Math.abs(dx) / Math.max(dt, 1 / 240) < SHAKE_PX_S) return;
      const d = Math.sign(dx);
      if (d === way) return;
      way = d;
      swings.push(t);
      while (swings.length && t - swings[0] > SHAKE_WINDOW_S) swings.shift();
      if (swings.length >= SHAKES) s.shaken = true;
    },
    /** "Open your mouth and lift your tongue". Only someone awake can do it. */
    ask(t, awake = true) { if (awake) s.openUntil = t + OPEN_S; return awake; },
    /** Asked and still holding it open, or not awake with the jaw slack. */
    open(t, awake = true) { return !awake || t < s.openUntil; },
    /** How full a puff is now, 0 to 1. */
    get strength() { return Math.min(1, 0.2 + 0.8 * (s.presses / PRIME_PRESSES)); },
    /** The button, pressed once. `reach` is from reachOf. Returns { what, mg }. */
    press({ t, reach, awake = true }) {
      if (s.capped) return { what: "capped", mg: 0 };
      if (Math.abs(s.tip) > DRY_DEG) return { what: "dry", mg: 0 };
      const strength = this.strength;
      s.presses++;
      const off = Math.abs(s.turn);
      if (reach === "away") return { what: "air", mg: 0 };
      if (off > 180 - AIM_DEG) return { what: "self", mg: 0 };
      if (off > AIM_DEG) return { what: "air", mg: 0 };
      if (reach !== "mouth") return { what: "face", mg: 0 };
      if (!this.open(t, awake)) return { what: "lips", mg: 0 };
      s.doses++;
      return { what: "mouth", mg: Math.round(SPRAY_MG * strength * 1000) / 1000 };
    },
  };
}
