// scopeChoice.js: the 3D game's saved scope editor choices, separate from the 2D save.
// The 2D editor's scope profile, disabled items and overrides are kept in one browser setting
// so a 3D shift can use them. Pure storage code, no DOM and no protected data imports, so node
// can check it (src/scripts/verifyScopeEditor3d.mjs).
export const SCOPE_CHOICE_KEY = "proximate3d.scope";

const defaultStorage = () => { try { return globalThis.localStorage; } catch { return null; } };

const idMap = (raw) => {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, value] of Object.entries(raw)) if (value) out[id] = 1;
  return out;
};

/** A stored or half-filled choice made whole and legal. */
export function normalizeScopeChoice(raw) {
  const profile = typeof raw?.profile === "string" && raw.profile.trim() ? raw.profile.trim() : "northwood";
  return { profile, off: idMap(raw?.off), override: idMap(raw?.override) };
}

export function readScopeChoice(storage = defaultStorage()) {
  try { return normalizeScopeChoice(JSON.parse(storage?.getItem(SCOPE_CHOICE_KEY) ?? "null")); }
  catch { return normalizeScopeChoice(null); }
}

export function writeScopeChoice(choice, storage = defaultStorage()) {
  const next = normalizeScopeChoice(choice);
  try { storage?.setItem(SCOPE_CHOICE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  return next;
}

/** The saved choice as the 3D call and editor read it. */
export function createScopeChoice(storage = defaultStorage()) {
  let now = readScopeChoice(storage);
  return { get: () => now, set: (patch) => (now = writeScopeChoice({ ...now, ...patch }, storage)) };
}
