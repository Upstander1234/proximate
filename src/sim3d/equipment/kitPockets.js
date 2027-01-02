// kitPockets.js: the trauma and airway bags with real pockets (W274), as state and rules only.
// No Babylon, no DOM, no physiology, so src/scripts/verifyKitPockets.mjs checks it in Node.
//
// Each bag has named pockets. Every item starts in one pocket and can be moved to another by the
// player; the layout is kept per bag for the session. An item can only be taken from the pocket it
// sits in, and a pocket has to be opened before its contents can be taken. The bag panel draws
// this state and the existing equipment ring gates the actions with pocketBlock().

import { BAGS } from "../../gear.js";

export const BAG_POCKETS = Object.freeze({
  trauma: Object.freeze([
    Object.freeze({ id: "bleeding", name: "Bleeding" }),
    Object.freeze({ id: "chest", name: "Chest" }),
    Object.freeze({ id: "fractures", name: "Fractures" }),
    Object.freeze({ id: "tools", name: "Tools" }),
  ]),
  airway: Object.freeze([
    Object.freeze({ id: "airway", name: "Airway" }),
    Object.freeze({ id: "breathing", name: "Breathing" }),
    Object.freeze({ id: "oxygen", name: "Oxygen" }),
    Object.freeze({ id: "suction", name: "Suction" }),
  ]),
});

/** The things in each bag's pockets. `supply` is the shiftSetup counted-supply id when there is one. */
export const POCKET_ITEMS = Object.freeze({
  trauma: Object.freeze({
    pack: Object.freeze({ name: "Wound packing", pocket: "bleeding", supply: "pack" }),
    tq: Object.freeze({ name: "Tourniquet", pocket: "bleeding", supply: "tq" }),
    dressings: Object.freeze({ name: "Dressings", pocket: "bleeding" }),
    chestSeal: Object.freeze({ name: "Vented chest seal", pocket: "chest", supply: "chestSeal" }),
    decompression: Object.freeze({ name: "Decompression needle", pocket: "chest" }),
    cCollar: Object.freeze({ name: "Cervical collar", pocket: "fractures", supply: "cCollar" }),
    splint: Object.freeze({ name: "Splint", pocket: "fractures", supply: "splint" }),
    wedge: Object.freeze({ name: "Door wedge", pocket: "tools" }),
    sheet: Object.freeze({ name: "Privacy sheet", pocket: "tools" }),
  }),
  airway: Object.freeze({
    opa: Object.freeze({ name: "Oral airway", pocket: "airway", supply: "opa" }),
    npa: Object.freeze({ name: "Nasal airway", pocket: "airway", supply: "npa" }),
    sga: Object.freeze({ name: "Supraglottic airway", pocket: "airway" }),
    bvm: Object.freeze({ name: "Bag valve mask", pocket: "breathing" }),
    oxygen: Object.freeze({ name: "Oxygen", pocket: "oxygen" }),
    o2mask: Object.freeze({ name: "Oxygen mask", pocket: "oxygen" }),
    o2nc: Object.freeze({ name: "Nasal cannula", pocket: "oxygen" }),
    suction: Object.freeze({ name: "Suction unit", pocket: "suction" }),
  }),
});

/** Scene action ids that take an item out of one of the pockets. Prefix matches cover sized variants. */
const ACTION_ITEM = Object.freeze({
  dressing: ["trauma", "pack"], pack: ["trauma", "pack"], pack_open_dressing: ["trauma", "pack"], trauma_pack: ["trauma", "pack"],
  tourniquet: ["trauma", "tq"], tq: ["trauma", "tq"], pack_open_tourniquet: ["trauma", "tq"], trauma_tq: ["trauma", "tq"],
  chestSeal: ["trauma", "chestSeal"], needleD: ["trauma", "decompression"],
  cCollar: ["trauma", "cCollar"], splint: ["trauma", "splint"],
  wedge: ["trauma", "wedge"], sheet: ["trauma", "sheet"],
  bvm: ["airway", "bvm"], bvmHelper: ["airway", "bvm"], mouthMask: ["airway", "bvm"],
  opa: ["airway", "opa"], npa: ["airway", "npa"], sga: ["airway", "sga"],
  suction: ["airway", "suction"],
  oxygen: ["airway", "oxygen"], o2: ["airway", "oxygen"], o2nrb: ["airway", "oxygen"],
  o2mask: ["airway", "o2mask"], o2nc: ["airway", "o2nc"], vent: ["airway", "oxygen"], cpap: ["airway", "oxygen"],
});

const layouts = new Map();

function freshLayout(kind) {
  const items = {};
  for (const [id, it] of Object.entries(POCKET_ITEMS[kind] ?? {})) items[id] = it.pocket;
  return { items, open: new Set() };
}

function stateFor(kind) {
  if (!layouts.has(kind)) layouts.set(kind, freshLayout(kind));
  return layouts.get(kind);
}

export const hasPockets = (kind) => !!BAG_POCKETS[kind];
export const pocketsFor = (kind) => (BAG_POCKETS[kind] ? BAG_POCKETS[kind].map((p) => ({ ...p })) : []);
export const pocketById = (kind, id) => BAG_POCKETS[kind]?.find((p) => p.id === id) ?? null;
export const pocketItems = (kind) => Object.entries(POCKET_ITEMS[kind] ?? {}).map(([id, it]) => ({ id, ...it }));

/** The item id an action takes out of a bag, or null when the action is not pocketed. */
export function actionItem(actionId) {
  const id = String(actionId ?? "");
  if (ACTION_ITEM[id]) return ACTION_ITEM[id];
  for (const key of Object.keys(ACTION_ITEM)) {
    if (id.startsWith(`${key}_`) || id.startsWith(`${key}Task`)) return ACTION_ITEM[key];
  }
  return null;
}

/** Which pocket an item currently sits in. */
export function pocketOf(kind, itemId) {
  if (!POCKET_ITEMS[kind]?.[itemId]) return null;
  return stateFor(kind).items[itemId] ?? POCKET_ITEMS[kind][itemId].pocket;
}

/** The items currently in one pocket, in shelf order. */
export function itemsInPocket(kind, pocketId) {
  return pocketItems(kind).filter((it) => pocketOf(kind, it.id) === pocketId);
}

/** Move an item to another pocket of the same bag. The layout stays for the session. */
export function moveItem(kind, itemId, toPocket) {
  const it = POCKET_ITEMS[kind]?.[itemId];
  if (!it) return { ok: false, why: "That item is not in this bag." };
  const pocket = pocketById(kind, toPocket);
  if (!pocket) return { ok: false, why: "That pocket is not on this bag." };
  if (pocketOf(kind, itemId) === toPocket) return { ok: false, why: "It is already in that pocket." };
  stateFor(kind).items[itemId] = toPocket;
  return { ok: true, pocket: toPocket, text: `You move the ${it.name.toLowerCase()} to the ${pocket.name.toLowerCase()} pocket.` };
}

export const isPocketOpen = (kind, pocketId) => !!stateFor(kind).open.has(pocketId);

/** Open or close a pocket while the bag is open. */
export function setPocketOpen(kind, pocketId, open = true) {
  if (!pocketById(kind, pocketId)) return { ok: false, why: "That pocket is not on this bag." };
  const s = stateFor(kind);
  const next = !!open;
  if (next) s.open.add(pocketId); else s.open.delete(pocketId);
  return { ok: true, open: next };
}

export function togglePocket(kind, pocketId) {
  return setPocketOpen(kind, pocketId, !isPocketOpen(kind, pocketId));
}

/** The pocket an action's thing sits in now, with its bag and item. Null for unpocketed actions. */
export function pocketForAction(actionId) {
  const hit = actionItem(actionId);
  if (!hit) return null;
  const [bag, itemId] = hit;
  const it = POCKET_ITEMS[bag]?.[itemId];
  const pocketId = pocketOf(bag, itemId);
  const pocket = pocketById(bag, pocketId);
  if (!it || !pocket) return null;
  return { bag, bagName: BAGS[bag]?.name ?? bag, item: itemId, itemName: it.name,
    pocket: pocketId, pocketName: pocket.name };
}

/**
 * Why an action cannot take its thing out of the bag right now, or null when the pocket it sits in
 * is open. An action with no pocketed item passes.
 */
export function pocketBlock(actionId) {
  const p = pocketForAction(actionId);
  if (!p) return null;
  if (isPocketOpen(p.bag, p.pocket)) return null;
  return { ...p, reason: `The ${p.itemName.toLowerCase()} is in the ${p.pocketName.toLowerCase()} pocket of the ${p.bagName.toLowerCase()}. Open that pocket first.` };
}

/** Put every item back where it started and close the pockets. One bag, or all of them. */
export function resetPockets(kind = null) {
  if (kind) { layouts.delete(kind); return; }
  layouts.clear();
}

/** Test hook: forget the session layouts and open pockets. */
export const resetPocketSession = () => layouts.clear();
