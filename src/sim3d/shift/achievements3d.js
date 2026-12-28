// achievements3d.js: achievements for the 3D game. The list and its rules are the game's own
// (src/achievements.js). 3D calls have no save in Medical Education Mode, so they count toward one
// record per browser; a story's calls count there and in the story's own save. No DOM here.
import { ACHIEVEMENTS, newlyUnlocked } from "../../achievements.js";
import { listSaves, loadSave } from "../../saves.js";
import { rateCall } from "./shiftScore.js";

export const PROFILE_KEY = "proximate3d.achievements";
/** A shift counts as perfect only with this many calls in it. [G] */
export const PERFECT_SHIFT_CALLS = 3;

const unlock = (stats, have) => [...have, ...newlyUnlocked(stats, have)];

/**
 * One finished call (game/call3d.js callResult) added to a record { lifetimeStats, achievements },
 * a story save included. Returns the two fields updated.
 */
export function creditCall(record, result) {
  const prev = record?.lifetimeStats ?? {};
  const survived = !result.died;
  const streak = survived ? (prev.currentSurvivalStreak || 0) + 1 : 0;
  const stats = {
    ...prev,
    callsRun: (prev.callsRun || 0) + 1,
    callsSurvived: (prev.callsSurvived || 0) + (survived ? 1 : 0),
    correctImpressions: (prev.correctImpressions || 0) + (result.correct ? 1 : 0),
    currentSurvivalStreak: streak,
    bestSurvivalStreak: Math.max(prev.bestSurvivalStreak || 0, streak),
    heroicActions: (prev.heroicActions || 0) + (survived && result.correct && result.highAcuity ? 1 : 0),
    // A grade needs the vitals to be there to grade.
    fiveStarCalls: (prev.fiveStarCalls || 0) + (result.vitals && rateCall(result).grade === "A" ? 1 : 0),
  };
  return { lifetimeStats: stats, achievements: unlock(stats, record?.achievements ?? []) };
}

/** A finished shift: perfect when there were enough calls and every one was survived and identified. */
export function creditShift(record, results) {
  const prev = record?.lifetimeStats ?? {};
  const perfect = results.length >= PERFECT_SHIFT_CALLS && results.every((r) => !r.died && r.correct);
  const stats = perfect ? { ...prev, perfectShifts: (prev.perfectShifts || 0) + 1 } : prev;
  return { lifetimeStats: stats, achievements: unlock(stats, record?.achievements ?? []) };
}

const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

export function loadProfile(storage = browserStorage()) {
  try {
    const p = JSON.parse(storage?.getItem(PROFILE_KEY) ?? "null");
    if (p && Array.isArray(p.achievements)) return p;
  } catch { /* unreadable: start over */ }
  return { lifetimeStats: {}, achievements: [] };
}
const saveProfile = (p, storage) => { try { storage?.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* private window or full */ } };

/** Every achievement earned on this browser: in 3D calls, and in any saved story. */
export function earned(storage = browserStorage(), saves = () => listSaves().map((m) => loadSave(m.id))) {
  const ids = new Set(loadProfile(storage).achievements);
  for (const g of saves()) for (const id of g?.achievements ?? []) ids.add(id);
  return ids;
}

const names = (ids) => ids.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name).filter(Boolean);

/** Apply `credit` to this browser's record. Returns the names of what is new to the player. */
function record(credit, storage, saves) {
  const before = earned(storage, saves);
  const next = credit(loadProfile(storage));
  saveProfile(next, storage);
  return names(next.achievements.filter((id) => !before.has(id)));
}
export const recordCall = (result, storage = browserStorage(), saves) => record((p) => creditCall(p, result), storage, saves);
export const recordShift = (results, storage = browserStorage(), saves) => record((p) => creditShift(p, results), storage, saves);

/** The achievements screen's rows: the ones that can be earned, and whether each has been. */
export const achievementRows = (have = earned()) =>
  ACHIEVEMENTS.filter((a) => !a.locked).map((a) => ({ id: a.id, name: a.name, desc: a.desc, on: have.has(a.id) }));
