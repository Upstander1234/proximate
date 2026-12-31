// privacySheet.js: holding a sheet up between the patient and the public. Pure state and placement
// rule, so the check can run under Node. A sheet is only available on a call staged in a public
// place (world/places/registry.js), never in the private flat.
export const SHEET_WIDTH = 1.8;
export const SHEET_HEIGHT = 1.35;
export const SHEET_REACH = 0.7;

/** Whether a call at this place is public enough to need a screen. */
export function publicPlace(place) {
  return !!place;
}

/**
 * Where the sheet stands: on the line from the patient toward the bystander (or the way the
 * patient faces when nobody is beside them), a short step from the patient.
 */
export function sheetPlacement({ patient, bystander = null, facing = null, reach = SHEET_REACH } = {}) {
  if (!patient) return null;
  let dx = 0, dz = 1;
  if (bystander) { dx = bystander.x - patient.x; dz = bystander.z - patient.z; }
  else if (facing) { dx = facing.x; dz = facing.z; }
  const len = Math.hypot(dx, dz);
  if (len > 1e-6) { dx /= len; dz /= len; } else { dx = 0; dz = 1; }
  return {
    x: patient.x + dx * reach,
    y: patient.y ?? 0,
    z: patient.z + dz * reach,
    yaw: Math.atan2(dx, dz),
    width: SHEET_WIDTH,
    height: SHEET_HEIGHT,
    reach,
  };
}

/**
 * The sheet's own state for one call. patient, bystander and facing are read when the sheet is
 * raised, so the screen follows the patient across the scene.
 */
export function createPrivacySheet({ place = null, patient = () => null, bystander = () => null, facing = () => null } = {}) {
  const available = publicPlace(place);
  let up = false;
  return {
    get available() { return available; },
    get up() { return up; },
    raise() { if (!available || up) return false; up = true; return true; },
    putAway() { if (!up) return false; up = false; return true; },
    /** The sheet hides the patient from the bystander while it is up. */
    screens() { return up; },
    placement() {
      return up ? sheetPlacement({ patient: patient(), bystander: bystander(), facing: facing() }) : null;
    },
  };
}
