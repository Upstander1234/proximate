// roughRide.js: what the back of the ambulance feels like while you drive with a patient aboard,
// as a real driver monitor hears it: a growl when you brake or corner harder than it likes, and one
// hard moment counted each time you go well past that. Reads the chassis acceleration only; nothing
// here touches the patient. Pure, so node can run it (src/scripts/verifyRoughRide.mjs).
import { GRAVITY } from "../../world/units.js";

// [G] Sideways or fore-and-aft, in g. Gentle driving stays under WARN_G; holding the brake key from
// speed is about 0.65 g (raycastVehicle.js mu and absEfficiency).
export const WARN_G = 0.3, HARD_G = 0.45, HIT_G = 1;
// [G] A hard moment has to last, so a tap of the brake is only a growl. A new one needs a calm spell.
export const HOLD_S = 0.35, CALM_S = 1;
const SMOOTH_S = 0.15; // takes the suspension's step-to-step chatter out

export function createRideWatch() {
  let ax = 0, az = 0, over = 0, calm = CALM_S, counted = false;
  const reset = () => { ax = az = over = 0; calm = CALM_S; counted = false; };
  return {
    reset,
    /**
     * One physics step. accel and velocity are the chassis's, world frame ({ x, z }).
     * Returns { growl, hard: null | "brake" | "corner" | "hit" }.
     */
    step(dt, accel, velocity) {
      const k = Math.min(1, dt / SMOOTH_S);
      ax += (accel.x - ax) * k;
      az += (accel.z - az) * k;
      const g = Math.hypot(ax, az) / GRAVITY;
      if (g < WARN_G) {
        calm += dt; over = 0;
        if (calm >= CALM_S) counted = false;
        return { growl: false, hard: null };
      }
      calm = 0;
      over = g >= HARD_G ? over + dt : 0;
      if (counted || (g < HIT_G && over < HOLD_S)) return { growl: true, hard: null };
      counted = true;
      const speed = Math.hypot(velocity.x, velocity.z) || 1;
      const along = (ax * velocity.x + az * velocity.z) / speed;
      const across = (ax * velocity.z - az * velocity.x) / speed;
      return { growl: true, hard: g >= HIT_G ? "hit" : Math.abs(across) > Math.abs(along) ? "corner" : "brake" };
    },
  };
}
