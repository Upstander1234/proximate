// emsDesk.js: the EMS room desk at the hospital, where the report is written, as rules only. No
// Babylon, no DOM, no physiology, so src/scripts/verifyEmsDesk.mjs checks it in Node.
//
// The desk is at the hospital, across the corridor from the resuscitation room. The player walks
// there on foot, sits down and uses the existing report actions and the existing call review. The
// writing place decides how long the report takes and how it scores: at the desk is fastest and
// scores best, the truck cab is slower and scores a little less, and standing in the hallway is
// the slowest and gets no writing bonus. The chart itself is still audited and scored by the
// existing rules (call/careReport.js).

/** [G] Writing bonus out of 100, added to the existing chart audit score. */
export const WRITE_BONUS = Object.freeze({ desk: 10, cab: 2, hallway: 0 });

/** [G] Time multiplier for writing the report in each place. Desk is fastest. */
export const WRITE_TIME_MULT = Object.freeze({ desk: 0.75, cab: 1.15, hallway: 1.35 });

/** [G] Baseline sim seconds to write one word of the narrative, before the place multiplier. */
export const WRITE_S_PER_WORD = 1.2;

export const WRITE_PLACES = Object.freeze(["desk", "cab", "hallway"]);

/** Where the report is being written: the desk if seated there, the cab if seated in the truck, else the hallway. */
export function writePlace({ seatedAtDesk = false, inCab = false } = {}) {
  if (seatedAtDesk) return "desk";
  if (inCab) return "cab";
  return "hallway";
}

/** The writing bonus, out of 100, for a place. Unknown places get nothing. */
export const writeBonus = (place) => WRITE_BONUS[place] ?? 0;

/** Sim seconds to write `words` words at `place`: the shorter the better, the desk is fastest. */
export function writingSeconds(words = 0, place = "hallway") {
  const n = Math.max(0, Number(words) || 0);
  return Math.round(n * WRITE_S_PER_WORD * (WRITE_TIME_MULT[place] ?? WRITE_TIME_MULT.hallway) * 10) / 10;
}

/** What the review says about where the report was written. */
export function writePlaceLine(place) {
  return place === "desk" ? "Written at the EMS room desk."
    : place === "cab" ? "Written in the truck cab."
      : "Written standing in the hallway.";
}

/**
 * The EMS room's desk, chair, keyboard, login screen and paper forms, in the building's local frame
 * (the hospital layout's rooms.ems anchor). Same shape as world/edRoom.js pieces.
 * [x, z, width, depth, height, color, lift].
 */
export const EMS_DESK = Object.freeze({
  desk: Object.freeze({ dx: 0, dz: 1.1, w: 1.5, d: 0.75, h: 0.74 }),
  chair: Object.freeze({ dx: 0, dz: 0.35, w: 0.45, d: 0.45, h: 0.46 }),
  keyboard: Object.freeze({ dx: 0, dz: 0.9, w: 0.45, d: 0.16, h: 0.03, lift: 0.74 }),
  screen: Object.freeze({ dx: 0, dz: 1.35, w: 0.55, d: 0.05, h: 0.34, lift: 0.82 }),
  forms: Object.freeze({ dx: 0.42, dz: 0.85, w: 0.22, d: 0.3, h: 0.012, lift: 0.74 }),
});

/** Pieces for the EMS room at room anchor `at` (local x, z). Solid desk and chair; the rest on top. */
export function emsPieces(at = { x: 0, z: 0 }) {
  const p = EMS_DESK;
  return [
    { x: at.x + p.desk.dx, z: at.z + p.desk.dz, w: p.desk.w, d: p.desk.d, h: p.desk.h, color: "#8A6A48", lift: 0, solid: true },
    { x: at.x + p.chair.dx, z: at.z + p.chair.dz, w: p.chair.w, d: p.chair.d, h: p.chair.h, color: "#3A3F45", lift: 0, solid: true },
    { x: at.x + p.keyboard.dx, z: at.z + p.keyboard.dz, w: p.keyboard.w, d: p.keyboard.d, h: p.keyboard.h, color: "#D8DCE0", lift: p.keyboard.lift, solid: false },
    { x: at.x + p.screen.dx, z: at.z + p.screen.dz, w: p.screen.w, d: p.screen.d, h: p.screen.h, color: "#22313F", lift: p.screen.lift, solid: false },
    { x: at.x + p.forms.dx, z: at.z + p.forms.dz, w: p.forms.w, d: p.forms.d, h: p.forms.h, color: "#F2F0E8", lift: p.forms.lift, solid: false },
  ];
}

/** The middle of the chair, where the player sits, in the building's local frame. */
export function emsSeat(at = { x: 0, z: 0 }) {
  return { x: at.x + EMS_DESK.chair.dx, z: at.z + EMS_DESK.chair.dz };
}

/** The middle of the desk, for looking at it to sit down. */
export function emsDeskCentre(at = { x: 0, z: 0 }) {
  return { x: at.x + EMS_DESK.desk.dx, z: at.z + EMS_DESK.desk.dz };
}
