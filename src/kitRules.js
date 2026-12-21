// Pure rules for the kit screen and the provider impression list.
import { PI, POCKETS } from "./gear.js";

// Same lock rule the kit screen draws: level 5 (Unlimited) may carry anything.
export const pocketAllowed = (p, L) => !((p.min ?? 0) > L && L < 5);

// What a new call starts with on the uniform: everything this level may carry.
export const defaultPockets = (L) => Object.keys(POCKETS).filter((k) => pocketAllowed(POCKETS[k], L));

// Applied to the state on every route into the kit screen. Other phases (a
// loaded save, a return from the loadout screen) keep the pockets they have.
export const enterKit = (s, L) => (s.phase === "kit" ? { ...s, pockets: defaultPockets(L) } : s);

export const togglePocket = (pockets, k) =>
  pockets.includes(k) ? pockets.filter((x) => x !== k) : [...pockets, k];

// Every impression code, sorted by name. The scenario's own list is never used
// to narrow this; the typed filter is the only thing that does.
export const impressionCodes = (filter = "") => {
  const q = filter.trim().toLowerCase();
  return Object.keys(PI)
    .filter((k) => PI[k].n.toLowerCase().includes(q))
    .sort((a, b) => PI[a].n.localeCompare(PI[b].n));
};
