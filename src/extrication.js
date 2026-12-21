import { LEVELS } from "./scope.js";

// A scenario may declare `pinned: {until, reason}`: the patient cannot be
// loaded until the state flag named by `until` is truthy (the crush
// scenario's `lifted`, set by its "lift" scene action). An old save with the
// flag undefined counts as pinned; the action that frees the patient is still
// on the scene.
export const isPinned = (scen, state) => !!scen?.pinned && !state?.[scen.pinned.until];
export const pinnedReason = (scen, state) => isPinned(scen, state) ? scen.pinned.reason : "";

// A driver borrowed from another unit on scene, for a transporting ambulance
// that has no crew of its own to drive it.
// crew: s.crew entries. Arrived responders are built in App.jsx's arrival
// loop as {id, name, level, unitId, vehicle, solo, role:"onscene", pilot};
// the player's own partners carry unitId:"own" and no role.
// taken: ids already riding. ownUnitIds: unit ids of the transporting crew.
// Eligible: on scene, not a pilot, EMT or higher, not on the transporting
// unit, not already riding. The LOWEST eligible level drives, so paramedics
// stay with the scene. Returns the crew member or null.
export function pickFallbackDriver(crew, { taken = [], ownUnitIds = ["own"] } = {}) {
  if (!Array.isArray(crew) || crew.length === 0) return null;
  const eligible = crew.filter((c) => c
    && c.role === "onscene"
    && !c.pilot
    && (LEVELS[c.level]?.n ?? -1) >= LEVELS.emt.n
    && !ownUnitIds.includes(c.unitId)
    && !taken.includes(c.id));
  if (!eligible.length) return null;
  return eligible.reduce((lo, c) => (LEVELS[c.level].n < LEVELS[lo.level].n ? c : lo));
}

// The "unit on scene" screen waits while a procedure minigame is open (every
// minigame lives in state.accessMinigame); it appears once the minigame closes.
export const unitScreenShows = (state) => !!state?.newUnit && !state?.accessMinigame;
