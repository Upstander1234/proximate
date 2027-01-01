// rideAlongChoice.js: who sometimes asks to ride along at the station, and where they sit.
// Pure data and text, no engine or DOM, so the node check can drive it directly.
import { supervisorOffer } from "./supervisor.js";

export const RIDE_ALONG_ROLES = Object.freeze([
  Object.freeze({ id: "student", label: "a student" }),
  Object.freeze({ id: "reporter", label: "a reporter" }),
  Object.freeze({ id: "family", label: "a family friend" }),
]);
export const RIDE_ALONG_FRONT_X = 0.46; // front passenger seat, curb side (as partnerMover/call3d)

const hash = (n) => {
  let h = (Number.isFinite(n) ? n : 7) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
};

/** Sometimes somebody asks, picked the same way for the same seed. A supervisor shift takes the front seat instead. */
export function rideAlongOffer(seed = 0) {
  if (supervisorOffer(seed)) return null;
  const role = RIDE_ALONG_ROLES[hash(seed) % RIDE_ALONG_ROLES.length];
  return hash(seed + 17) % 4 === 0 ? null : role;
}

const cap = (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

/** The station line that says who is asking. */
export function rideAlongAsk(role) {
  if (!role) return null;
  return `${cap(role.label)} asks to ride along. Open your own menu and say yes or no.`;
}

/** The call review's note when they came along, or null when they did not. */
export function rideAlongNote(role) {
  if (!role) return null;
  return `${cap(role.label)} rode along up front and took no part in patient care.`;
}

/**
 * The passenger seat with a ride-along aboard: the guest sits up front on the curb side; the
 * partner keeps the wheel when they drive, and moves to the back when the player drives.
 * With no guest the partner sits in the front passenger seat as before.
 */
export function partnerSeatSlot({ partnerAtWheel = false, hasGuest = false } = {}) {
  return partnerAtWheel ? "driver" : hasGuest ? "back" : "passenger";
}

/** Where the ride-along sits in the cab: front passenger seat. */
export function rideAlongSeat() {
  return { x: RIDE_ALONG_FRONT_X, front: true };
}
