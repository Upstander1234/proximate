// personalGear.js: the responder's own badge, stethoscope and trauma shears. Pure state, no Babylon
// and no physiology. The items can be worn, left in the rig, put down on scene or lost; the ring and
// the patient actions read this state, mirroring the pocket gear in gear.js (POCKETS).
import { POCKETS } from "../../gear.js";

export const PERSONAL_ITEMS = Object.freeze(["badge", "scope", "shears"]);
export const GEAR_LOCATIONS = Object.freeze(["on", "rig", "scene", "lost"]);

const LABEL = {
  badge: "ID badge",
  scope: POCKETS.scope?.name ?? "Stethoscope",
  shears: POCKETS.shears?.name ?? "Trauma shears",
};

/** Which personal item a patient action needs, or null. */
export function itemForAction(action = "") {
  const id = String(action);
  if (/^(trauma_cut|cut)/.test(id)) return "shears";
  if (/^(listen|steth|bp|auscultate)/.test(id)) return "scope";
  return null;
}

/** A short phrase for why an item is not on the player. */
export function missingPlace(location) {
  return location === "rig" ? "in the rig" : location === "scene" ? "where you left it" : location === "lost" ? "lost" : "not on you";
}

/**
 * createPersonalGear({ name, service, saved })
 * name and service are printed on the badge. saved is a snapshot from another call, or null.
 */
export function createPersonalGear({ name = "Alex Morgan", service = "Northwood EMS", saved = null } = {}) {
  const state = {};
  for (const id of PERSONAL_ITEMS) state[id] = { location: "on", at: null };
  if (saved && typeof saved === "object") {
    for (const id of PERSONAL_ITEMS) {
      const s = saved[id];
      if (!s || !GEAR_LOCATIONS.includes(s.location)) continue;
      state[id] = { location: s.location, at: s.at && typeof s.at === "object" ? { x: Number(s.at.x) || 0, y: Number(s.at.y) || 0, z: Number(s.at.z) || 0 } : null };
    }
  }
  const item = (id) => state[id];
  const label = (id) => LABEL[id] ?? id;
  const at = (value) => (value && Number.isFinite(Number(value.x)) && Number.isFinite(Number(value.z))
    ? { x: Number(value.x), y: Number(value.y) || 0, z: Number(value.z) } : null);

  function items() {
    return PERSONAL_ITEMS.map((id) => ({ id, label: label(id), location: state[id].location, at: state[id].at ? { ...state[id].at } : null }));
  }
  function locations() {
    return Object.fromEntries(PERSONAL_ITEMS.map((id) => [id, state[id].location]));
  }
  function location(id) { return item(id)?.location ?? null; }
  function isOn(id) { return location(id) === "on"; }
  /** Leave one item in the rig, or put it down on scene at `where`. */
  function leave(id, where, whereAt = null) {
    if (!item(id) || (where !== "rig" && where !== "scene")) return { ok: false, text: "That cannot be left there." };
    if (state[id].location === "lost") return { ok: false, text: `Your ${label(id).toLowerCase()} is lost.` };
    state[id] = { location: where, at: where === "scene" ? at(whereAt) : null };
    return { ok: true, text: where === "rig" ? `You leave your ${label(id).toLowerCase()} in the rig.` : `You put your ${label(id).toLowerCase()} down here.` };
  }
  /** Pick an item up again where it was left. Proximity is the caller's check. */
  function pickup(id) {
    if (!item(id)) return { ok: false, text: "There is nothing to pick up." };
    if (state[id].location === "lost") return { ok: false, text: `Your ${label(id).toLowerCase()} is lost.` };
    if (state[id].location === "on") return { ok: false, text: `Your ${label(id).toLowerCase()} is already on you.` };
    const was = state[id].location;
    state[id] = { location: "on", at: null };
    return { ok: true, text: was === "rig" ? `You take your ${label(id).toLowerCase()} back from the rig.` : `You pick up your ${label(id).toLowerCase()}.` };
  }
  function lose(id) {
    if (!item(id)) return { ok: false, text: "There is nothing to lose." };
    if (state[id].location === "lost") return { ok: false, text: `Your ${label(id).toLowerCase()} is already lost.` };
    state[id] = { location: "lost", at: null };
    return { ok: true, text: `Your ${label(id).toLowerCase()} is lost.` };
  }
  /** Items left on scene and abandoned farther than `radius` become lost. Returns their ids. */
  function sweep(position, radius = 15) {
    if (!position) return [];
    const gone = [];
    for (const id of PERSONAL_ITEMS) {
      const s = state[id];
      if (s.location !== "scene" || !s.at) continue;
      if (Math.hypot(s.at.x - position.x, s.at.z - position.z) > radius) {
        state[id] = { location: "lost", at: null };
        gone.push(id);
      }
    }
    return gone;
  }
  /** Why a patient action cannot be done for want of a personal item, or null. */
  function blockReason(action) {
    const id = itemForAction(action);
    if (!id || !state[id] || state[id].location === "on") return null;
    return `Your ${label(id).toLowerCase()} is ${missingPlace(state[id].location)}.`;
  }
  /** How worn an item looks on the model: on is visible. */
  function worn(id) { return state[id]?.location === "on"; }
  function snapshot() {
    return Object.fromEntries(PERSONAL_ITEMS.map((id) => [id, { location: state[id].location, at: state[id].at ? { ...state[id].at } : null }]));
  }
  function restore(saved) {
    if (!saved || typeof saved !== "object") return;
    for (const id of PERSONAL_ITEMS) {
      const s = saved[id];
      if (s && GEAR_LOCATIONS.includes(s.location)) state[id] = { location: s.location, at: at(s.at) };
    }
  }
  function reset() {
    for (const id of PERSONAL_ITEMS) state[id] = { location: "on", at: null };
  }

  return { owner: { name: String(name || ""), service: String(service || "") }, items, locations, location, isOn, leave, pickup, lose, sweep,
    blockReason, worn, snapshot, restore, reset, label, itemForAction };
}
