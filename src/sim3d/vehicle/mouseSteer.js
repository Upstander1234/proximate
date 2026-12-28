// mouseSteer.js: the mouse as a steering wheel. Moving it right turns the wheel right, it stays
// where it is put, and while the truck rolls it eases back to straight as a real wheel does.
export const FULL_LOCK_PX = 300;   // mouse travel from straight to full lock at sensitivity 1 [G]
export const CENTER_S = 1.0;       // time constant of the self-centering while rolling [G]
const ROLLING_MPS = 0.5;

export function createMouseSteer() {
  let wheel = 0;
  return {
    move(dx, sensitivity = 1) { wheel = Math.max(-1, Math.min(1, wheel + (dx * sensitivity) / FULL_LOCK_PX)); },
    /** Once a frame. Returns the steer value, -1 (left) to 1 (right). */
    update(dt, speedMps) {
      if (Math.abs(speedMps) > ROLLING_MPS) wheel *= Math.exp(-dt / CENTER_S);
      if (Math.abs(wheel) < 0.002) wheel = 0;
      return wheel;
    },
    reset() { wheel = 0; },
    get value() { return wheel; },
  };
}
