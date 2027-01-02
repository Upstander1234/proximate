// shiftSetup.js: what the player signs on with for a Medical Education shift in 3D: their
// certification and the ambulance they are on. The 2D game asks this on its setup screens
// (App.jsx: level, then vehicle); in 3D the player does it in EMS Station 1 (./stationSignOn.js).
// The levels, vehicle kinds and scope of practice are the 2D game's own data.
//
// No Babylon and no DOM here, so node can check it (src/scripts/verifyShiftSetup.mjs).
import { LEVELS } from "../../scope.js";
import { KINDS, KIND_MIN_LEVEL_N, DEPARTMENT_ORDER, DEPARTMENT_KINDS } from "../../fleet.js";
// Not ../../scopes/index.js, which only Vite can load; 3D has the city's one scope.
import northwood from "../../scopes/northwood.js";
import { effectiveLvl } from "../../scopes/engine.js";
import { gateByScope as gateScope, scopeBlock as scopeGateBlock } from "./scopeGate.js";
import { PROCS } from "../../data/procedures.js";
import { DRUGS } from "../../data/drugs.js";
import { POCKETS } from "../../gear.js";
import { STOCK_ITEMS, defaultLoadout, maxCapacity } from "../../data/loadout.js";
import { normalizeControlledBox } from "./controlledBox.js";

export const SETUP_KEY = "proximate.shiftSetup";
// As the 2D level screen for Medical Education: a layperson has too little scope to practice against.
export const SHIFT_LEVELS = Object.keys(LEVELS).filter((k) => k !== "layperson");
// The units in the 3D station's bay: both carry patients, which the 3D call needs.
export const RIGS = ["ambBLS", "ambALS"];
export const rigName = (rig) => KINDS[rig].label;
// The 2D department picker, less the departments with no unit in this bay. The department is not
// stored: it is whoever runs the unit you are signed on to.
export const DEPARTMENTS = DEPARTMENT_ORDER.filter((d) => DEPARTMENT_KINDS[d].some((k) => RIGS.includes(k)));
export const departmentOf = (rig) => KINDS[rig].agency;
/** The unit `department` would put `level` on, or null when they could not lead its crew. */
export const departmentRig = (department, level) =>
  DEPARTMENT_KINDS[department].find((k) => RIGS.includes(k) && rigAllowed(k, level)) ?? null;

/** The 2D vehicle picker's own rule: nobody rides a unit whose crew could outrank them. */
export const rigAllowed = (rig, level) => LEVELS[level].n >= KIND_MIN_LEVEL_N[rig];

/** A stored or half-filled setup made whole and legal. */
export function normalizeSetup(raw) {
  const level = SHIFT_LEVELS.includes(raw?.level) ? raw.level : "paramedic";
  // With no choice made, the 2D game's usual unit for the level (fleet.js myVehicle).
  const usual = rigAllowed("ambALS", level) ? "ambALS" : "ambBLS";
  const rig = RIGS.includes(raw?.rig) && rigAllowed(raw.rig, level) ? raw.rig : usual;
  // Supplies are kept only once somebody has been to the shelves. The truck's condition and
  // its last walk-around (vehicle/readiness.js) are kept once somebody has checked the truck.
  return { level, rig, ...(raw?.limited ? { limited: true } : {}),
    ...(raw?.loadout ? { loadout: raw.loadout } : {}), ...(raw?.stock ? { stock: raw.stock } : {}),
    ...(raw?.vehicle && typeof raw.vehicle === "object" ? { vehicle: raw.vehicle } : {}),
    ...(raw?.readiness && typeof raw.readiness === "object" ? { readiness: raw.readiness } : {}),
    ...(raw?.rigSupply && typeof raw.rigSupply === "object" ? { rigSupply: raw.rigSupply } : {}),
    ...(raw?.controlledBox && typeof raw.controlledBox === "object" ? { controlledBox: normalizeControlledBox(raw.controlledBox) } : {}),
    ...(raw?.student ? { student: true } : {}),
    ...(Number.isFinite(Number(raw?.studentBags)) && Number(raw.studentBags) > 0 ? { studentBags: Math.floor(Number(raw.studentBags)) } : {}),
    ...(Number.isFinite(Number(raw?.studentCalls)) && Number(raw.studentCalls) > 0 ? { studentCalls: Math.floor(Number(raw.studentCalls)) } : {}),
    ...(raw?.studentCleared ? { studentCleared: true } : {}) };
}

const defaultStorage = () => { try { return globalThis.localStorage; } catch { return null; } };

export function readSetup(storage = defaultStorage()) {
  try { return normalizeSetup(JSON.parse(storage?.getItem(SETUP_KEY) ?? "null")); }
  catch { return normalizeSetup(null); }
}

export function writeSetup(patch, storage = defaultStorage()) {
  const next = normalizeSetup({ ...readSetup(storage), ...patch });
  try { storage?.setItem(SETUP_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  // The station's readiness board redraws (shift/readinessBoard.js). No DOM under node.
  try { globalThis.dispatchEvent?.(new CustomEvent("proximate:shiftsetup")); } catch { /* no DOM */ }
  return next;
}

/** The shift's setup as the call reads it: stored, so the next call and the menus see it. */
export function createShiftSetup(storage = defaultStorage()) {
  let now = readSetup(storage);
  return { get: () => now, set: (patch) => (now = writeSetup({ ...now, ...patch }, storage)) };
}

// ---- supplies (data/loadout.js, the 2D game's limited items) ----------------------------------
// Only the supplies the 3D call uses up: a count of anything else would do nothing. The trauma
// bag's seal, collar and splint join the list now that all three are done by hand in 3D
// (trauma/index.js records chestSeal, cCollar and splint when each one goes on).
export const SHELF_ITEMS = ["naloxone_in", "opa", "npa", "pack", "tq", "chestSeal", "cCollar", "splint", "glucoseStrips"];
export const itemName = (id) => STOCK_ITEMS[id].label;

/** What a truck may carry: the player's certification, and on the BLS unit no more than its crew's (AEMT). */
export const stockLevel = ({ level, rig }) => (rig === "ambBLS" ? Math.min(LEVELS[level].n, LEVELS.aemt.n) : LEVELS[level].n);
export const capacity = (setup, id) => maxCapacity(id, stockLevel(setup));

const count = (value, fallback, max) => Math.max(0, Math.min(max, Number.isInteger(value) ? value : fallback));

/** What the shift is set to carry: in the bags, and spare on the truck. */
export function loadoutFor(setup) {
  const base = defaultLoadout(stockLevel(setup)), out = { bags: {}, truck: {} };
  for (const id of SHELF_ITEMS) {
    const max = capacity(setup, id);
    out.bags[id] = count(setup.loadout?.bags?.[id], base.carried[id], max);
    out.truck[id] = count(setup.loadout?.truck?.[id], base.truck[id], max);
  }
  return out;
}

/** What is left of it now. */
export function stockFor(setup) {
  const full = loadoutFor(setup), out = { bags: {}, truck: {} };
  for (const pool of ["bags", "truck"]) for (const id of SHELF_ITEMS) out[pool][id] = count(setup.stock?.[pool]?.[id], full[pool][id], full[pool][id]);
  return out;
}

/** Change what one pool carries of one item. Restocks, since it is done at the station's shelves. */
export function packItem(setup, pool, id, n) {
  const loadout = { bags: { ...setup.loadout?.bags }, truck: { ...setup.loadout?.truck } };
  loadout[pool][id] = count(n, 0, capacity(setup, id));
  return { loadout, stock: undefined };
}

/** One of `id` used from the bags. Null when there is nothing to take off the count. */
export function spendItem(setup, id) {
  if (!setup.limited) return null;
  const stock = stockFor(setup);
  if (!stock.bags[id]) return null;
  stock.bags[id] -= 1;
  return { stock };
}

/** The bags refilled from the truck's spares, as the 2D crew's "fetch" does. Null when nothing would move. */
export function topUp(setup) {
  if (!setup.limited) return null;
  const full = loadoutFor(setup), stock = stockFor(setup);
  let moved = 0;
  for (const id of SHELF_ITEMS) {
    const n = Math.min(full.bags[id] - stock.bags[id], stock.truck[id]);
    stock.bags[id] += n; stock.truck[id] -= n; moved += n;
  }
  return moved ? { stock } : null;
}

/** The supply a line of the call's record used up, or null. */
export function itemUsed(event) {
  if ((event.kind === "dose" || event.kind === "wasted") && event.id === "naloxone_in") return "naloxone_in";
  if (event.kind !== "procedure") return null;
  if (event.id === "gluc") return "glucoseStrips";
  return SHELF_ITEMS.includes(event.id) ? event.id : null;
}

const NEEDS = [[/^narcan$/, "naloxone_in"], [/^opa_/, "opa"], [/^npa_/, "npa"], [/^gluc$/, "glucoseStrips"],
  [/^trauma_pack_/, "pack"], [/^trauma_tq_/, "tq"], [/^trauma_seal$/, "chestSeal"],
  [/^trauma_collar$/, "cCollar"], [/^trauma_splint_/, "splint"]];

/** The menu with what has run out of the bags greyed out, down through its children. */
export function gateByStock(actions, setup) {
  if (!setup.limited) return actions;
  const stock = stockFor(setup);
  const walk = (list) => list.map((a) => {
    const id = NEEDS.find(([re]) => re.test(a.id))?.[1];
    if (id && !stock.bags[id]) return { ...a, children: undefined, disabled: true, reason: "None left in your bags." };
    const kids = a.children;
    return kids ? { ...a, children: (...args) => walk(typeof kids === "function" ? kids(...args) : kids) } : a;
  });
  return walk(actions);
}

// ---- scope of practice on the 3D patient menu ------------------------------------------------
// The item table and pure gating are in ./scopeGate.js, so they run under node without the
// protected drug and procedure tables. This file supplies the base level of each item.
function minLevel(item, scope) {
  if (item === "glucometer") return POCKETS.glucometer.min; // a pocket item, not in the scope table
  return effectiveLvl(item, (PROCS[item] ?? DRUGS[item]).lvl, scope);
}

/** Why `level` may not do the menu action `id`, or null when they may. */
export function scopeBlock(id, level, scope = northwood) {
  return scopeGateBlock(id, level, scope, minLevel);
}

/** The same menu nodes: off items removed, and items above `level` greyed out. */
export function gateByScope(actions, level, scope = northwood) {
  return gateScope(actions, level, scope, minLevel);
}
