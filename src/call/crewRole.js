// crewRole.js: who drives and who rides in the patient compartment. Pure rules plus the
// start menu's saved choice; no engine, no Babylon, no DOM beyond optional localStorage.
export const CREW_SEAT_KEY = "proximate_seat";
export const CREW_SEATS = Object.freeze(["driver", "attendant"]);

/** "attendant" means the player rides in the patient compartment. Anything else is the driver. */
export function normalizeCrewSeat(value) {
  return value === "attendant" || value === "back" || value === "rear" ? "attendant" : "driver";
}

export function savedCrewSeat(storage = globalThis.localStorage) {
  try { return normalizeCrewSeat(storage?.getItem(CREW_SEAT_KEY)); }
  catch { return "driver"; }
}

export function saveCrewSeat(seat, storage = globalThis.localStorage) {
  const value = normalizeCrewSeat(seat);
  try { storage?.setItem(CREW_SEAT_KEY, value); } catch { /* storage unavailable */ }
  return value;
}

/**
 * Where each person starts. The player rides in the patient compartment only when they asked to and
 * the call has a compartment, a partner, and no story/testing override that puts them on foot.
 */
export function startSeatPlan({ preference = "driver", interior = true, patrol = false, onScene = false,
  bystander = false, coop = false } = {}) {
  const wantsBack = normalizeCrewSeat(preference) === "attendant";
  const ridesBack = wantsBack && !!interior && !patrol && !onScene && !bystander && !coop;
  return {
    playerSeat: ridesBack ? "attendant" : "driver",
    partnerSeat: ridesBack ? "driver" : "passenger",
    partnerDrives: ridesBack,
    startView: ridesBack ? "back" : "cab",
  };
}
