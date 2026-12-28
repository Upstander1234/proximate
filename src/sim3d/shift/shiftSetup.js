// shiftSetup.js: what the player signs on with for a Medical Education shift in 3D: their
// certification and the ambulance they are on. The 2D game asks this on its setup screens
// (App.jsx: level, then vehicle); in 3D the player does it in EMS Station 1 (./stationSignOn.js).
// The levels, vehicle kinds and scope of practice are the 2D game's own data.
//
// No Babylon and no DOM here, so node can check it (src/scripts/verifyShiftSetup.mjs).
import { LEVELS } from "../../scope.js";
import { KINDS, KIND_MIN_LEVEL_N } from "../../fleet.js";
// Not ../../scopes/index.js, which only Vite can load; 3D has the city's one scope.
import northwood from "../../scopes/northwood.js";
import { effectiveLvl } from "../../scopes/engine.js";
import { PROCS } from "../../data/procedures.js";
import { DRUGS } from "../../data/drugs.js";
import { POCKETS } from "../../gear.js";

export const SETUP_KEY = "proximate.shiftSetup";
// As the 2D level screen for Medical Education: a layperson has too little scope to practice against.
export const SHIFT_LEVELS = Object.keys(LEVELS).filter((k) => k !== "layperson");
// The units in the 3D station's bay: both carry patients, which the 3D call needs.
export const RIGS = ["ambBLS", "ambALS"];
export const rigName = (rig) => KINDS[rig].label;

/** The 2D vehicle picker's own rule: nobody rides a unit whose crew could outrank them. */
export const rigAllowed = (rig, level) => LEVELS[level].n >= KIND_MIN_LEVEL_N[rig];

/** A stored or half-filled setup made whole and legal. */
export function normalizeSetup(raw) {
  const level = SHIFT_LEVELS.includes(raw?.level) ? raw.level : "paramedic";
  // With no choice made, the 2D game's usual unit for the level (fleet.js myVehicle).
  const usual = rigAllowed("ambALS", level) ? "ambALS" : "ambBLS";
  const rig = RIGS.includes(raw?.rig) && rigAllowed(raw.rig, level) ? raw.rig : usual;
  return { level, rig };
}

const defaultStorage = () => { try { return globalThis.localStorage; } catch { return null; } };

export function readSetup(storage = defaultStorage()) {
  try { return normalizeSetup(JSON.parse(storage?.getItem(SETUP_KEY) ?? "null")); }
  catch { return normalizeSetup(null); }
}

export function writeSetup(patch, storage = defaultStorage()) {
  const next = normalizeSetup({ ...readSetup(storage), ...patch });
  try { storage?.setItem(SETUP_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  return next;
}

/** The shift's setup as the call reads it: stored, so the next call and the menus see it. */
export function createShiftSetup(storage = defaultStorage()) {
  let now = readSetup(storage);
  return { get: () => now, set: (patch) => (now = writeSetup({ ...now, ...patch }, storage)) };
}

// ---- scope of practice on the 3D patient menu ------------------------------------------------
// The menu's ids (call/sceneUi.js, trauma/index.js, game/call3d.js) against the scope items they
// stand for. An id that is not listed needs no certification.
const ITEM = [
  [/^narcan$/, "naloxone_in"],
  [/^ox$|^mon_spo2$/, "pulseox"],
  [/^cuff|^steth$/, "manualBP"],
  [/^mon_nibp$/, "autoBP"],
  [/^mon_ecg$|^mon_12/, "ecgAcquire"],
  [/^bvm$/, "bvm"],
  [/^suction$/, "suction"],
  [/^oxygen$/, "o2nc"],
  [/^opa_|^adjunct$/, "opa"],
  [/^npa_/, "npa"],
  [/^gluc$/, "glucometer"],
];

function minLevel(item, scope) {
  if (item === "glucometer") return POCKETS.glucometer.min; // a pocket item, not in the scope table
  return effectiveLvl(item, (PROCS[item] ?? DRUGS[item]).lvl, scope);
}

/** Why `level` may not do the menu action `id`, or null when they may. */
export function scopeBlock(id, level, scope = northwood) {
  const item = ITEM.find(([re]) => re.test(id))?.[1];
  if (!item) return null;
  const min = minLevel(item, scope);
  if (LEVELS[level].n >= min) return null;
  return `Outside your scope. ${Object.values(LEVELS).find((l) => l.n === min).name} and up.`;
}

/** The same menu nodes with everything above `level` greyed out, down through their children. */
export function gateByScope(actions, level) {
  return actions.map((a) => {
    const why = scopeBlock(a.id, level);
    if (why) return { ...a, children: undefined, disabled: true, reason: why };
    const kids = a.children;
    return kids ? { ...a, children: (...args) => gateByScope(typeof kids === "function" ? kids(...args) : kids, level) } : a;
  });
}
