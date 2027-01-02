// medicalMenu.js: the layer between the held interaction ring (./interact.js) and the
// patient's own actions (../call/sceneUi.js, the trauma and vascular kits, the monitor).
//
// The patient is worked by where on the body the hands go: holding the key puts a dot on
// each part (head, mouth, neck, chest, belly, arms, legs), and reaching a dot opens only
// what is done there. What belongs to no body part (talking, gloves, moving them, the
// paperwork) stays in the row the ring draws under the dots. After each action the menu
// comes back where it was, so a run of steps is one hold and one slide per step.
//
// Nothing in here does a step. It sorts the nodes the scene UI handed over and wraps each
// leaf's run so the menu reopens once the player's hands are free; the run it calls is the
// scene UI's own, once, unchanged, and it is still the scene UI that decides what a patient
// will take. A mask refused to somebody who is breathing well enough to fight it is refused
// there, in the patient's own terms, so sorting must not turn a refusal into a greyed-out
// pill or a hidden one.
//
// The ring itself is untouched for everything that is not the patient: a door, the kit,
// the cot, the console and the monitor all still hand it a flat list.

import { IO_SITES } from "../interact/io.js";

/** The body parts, head to toe, which is also the order a controller steps through them. */
export const BODY_AREAS = [
  { id: "area_head", area: "head", label: "Head" },
  { id: "area_airway", area: "airway", label: "Mouth and airway" },
  { id: "area_neck", area: "neck", label: "Neck" },
  { id: "area_chest", area: "torso", label: "Chest" },
  { id: "area_abdo", area: "abdo", label: "Belly" },
  { id: "area_armR", area: "armR", label: "Right arm" },
  { id: "area_armL", area: "armL", label: "Left arm" },
  { id: "area_legR", area: "legR", label: "Right leg" },
  { id: "area_legL", area: "legL", label: "Left leg" },
];

/** Where each single action is done, in the order it is listed there. Keyed on action ids. */
export const AREA_ACTIONS = {
  head: ["rouse", "avpu", "pupils", "skin", "fast"],
  airway: ["airway", "suction", "adjunct", "oxygen", "bvm", "albuterolNeb", "nebEpiTask", "ipratropiumNeb", "narcan", "aspirin", "nitro", "mon_capno"],
  neck: ["carotid"],
  torso: ["look", "listen", "cpr", "mon_ecg", "mon_pads", "mon_clear_pt", "mon_12place"],
  // The finger probe and the glucose meter go on the right hand; the cuff and the bell on the
  // left arm (call/sceneUi.js says which side each one goes).
  armR: ["ox", "gluc", "mon_spo2"],
  armL: ["cuff", "steth", "mon_nibp"],
  legR: ["epiAuto", "epiIM", "glucagonIM"],
};

const LIMB_AREAS = ["armR", "armL", "legR", "legL"];
const areaOfLoc = (loc) => (loc === "ankleR" ? "legR" : loc);
// Whatever else the monitor brings (the 12-lead's own entries) is worked at the chest.
const singleArea = (id) => Object.keys(AREA_ACTIONS).find((a) => AREA_ACTIONS[a].includes(id))
  ?? (/^mon_/.test(id) ? "torso" : null);

const val = (v, ctx) => (typeof v === "function" ? v(ctx) : v);

/** The body part a single action is done at, or null when it has none or is split across several. */
export function groupOf(id) {
  const area = singleArea(id);
  return area ? BODY_AREAS.find((a) => a.area === area).id : null;
}

// The branches whose own children belong to different body parts. `areas` is every part the
// branch can reach, for a branch that is greyed out whole (not in the bag, above the
// certification) and so has no children to read.
const SPLIT = {
  // The head-to-toe survey: one region per part.
  sweep: {
    areas: [],
    at: (kid) => kid.id.replace(/^sweep_/, "").replace(/^chest$/, "torso"),
    make(kids) {
      return kids.flatMap((region) => {
        const acts = val(region.children) ?? [];
        // A region with one act is that act, not a branch round it.
        if (acts.length === 1) return acts;
        return [{ ...region, label: () => (String(val(region.label)).endsWith("(done)") ? "Detailed exam (done)" : "Detailed exam") }];
      });
    },
  },
  iv: { areas: LIMB_AREAS, at: (kid) => kid.id.replace(/^iv_/, ""),
    make: (kids) => kids.map((k) => ({ ...k, label: "IV line" })) },
  io: { areas: [...LIMB_AREAS, "torso"], at: (kid) => IO_SITES[kid.id.replace(/^io_/, "")]?.region,
    make: (kids) => kids.map((k) => ({ ...k, label: "IO needle" })) },
  // Bleeding and trauma: each thing is done on the wound it names, straight on that part.
  med_trauma: {
    areas: [], first: true,
    at: (kid) => (kid.id === "trauma_seal" ? "torso" : /^trauma_(collar|head_)/.test(kid.id) ? "neck"
      : areaOfLoc(kid.id.split("_").at(-1))),
    make: (kids) => kids,
  },
};

/** The actions that are done at one body part, read live so a redraw sees what has changed. */
function actionsAt(area, actions) {
  const first = [], single = [], split = [];
  for (const a of actions) {
    const rule = SPLIT[a.id];
    if (!rule) {
      if (singleArea(a.id) === area) single.push(a);
      continue;
    }
    if (!a.children) {
      // Greyed out whole: it keeps its place, with its reason, on every part it reaches.
      if (rule.areas.includes(area)) split.push({ ...a, id: `${a.id}_${area}` });
      continue;
    }
    const mine = (val(a.children) ?? []).filter((k) => rule.at(k) === area);
    (rule.first ? first : split).push(...rule.make(mine));
  }
  const order = AREA_ACTIONS[area] ?? [];
  const rank = (a) => (order.indexOf(a.id) + 1 || order.length + 1);
  single.sort((x, y) => rank(x) - rank(y));
  return [...first, ...single, ...split];
}

/** True when an action has a body part to go to; the rest stay in the ring's row. */
function placed(a) {
  const rule = SPLIT[a.id];
  if (!rule) return singleArea(a.id) !== null;
  return a.children ? true : rule.areas.length > 0;
}

/**
 * Sort the patient's actions onto the body. `decorate(node, areaId)` is handed every leaf
 * and branch so a caller can wrap what running it leads to; it must return a node, and by
 * default it returns the one it was given. `anchor(area)` says where that part is on screen
 * ({x, y}, or null); the ring draws a part with an anchor as a dot.
 *
 * A part is never itself disabled, however little of it can be done right now: a reason
 * belongs on the action it is about, where the player reads it.
 */
export function groupActions(actions, decorate = (node) => node, anchor = null) {
  const out = [];
  for (const slot of BODY_AREAS) {
    if (!actionsAt(slot.area, actions).length) continue;
    out.push({
      id: slot.id, label: slot.label,
      ...(anchor ? { anchor: () => anchor(slot.area) } : {}),
      children: () => actionsAt(slot.area, actions).map((k) => decorate(k, slot.id)),
    });
  }
  // An action with no body part, or one this table has never heard of, is still the player's
  // to take, so it goes in the row rather than quietly disappearing.
  for (const a of actions) if (!placed(a)) out.push(decorate(a, null));
  return out;
}

// How long after an action before the menu comes back. Long enough that the pill
// does not flash back under the cursor in the same frame the player clicked it and
// that the action's own line reaches the feed first, short enough to read as at
// once. A gameplay setting: no anchor.
export const REOPEN_MS = 120;

/**
 * menu:  the interaction ring (./interact.js).
 * busy:  true while the player's hands are not their own: a first-person session
 *        has them, or the game is paused. The reopen waits on this, so the mask,
 *        an adjunct, the catheter, the cylinder and the naloxone device all keep
 *        the ring off the screen until they are done, and a reopen cannot come up
 *        over the pause menu.
 * open:  reopens the ring on whatever the crosshair is on now, with the options
 *        the ring's own open() takes. Returns whether anything opened.
 * now/raf: the clock and the frame loop, injectable so a check can drive them.
 */
export function createMedicalMenu({ menu, busy = () => false, open, signal,
  now = () => (globalThis.performance?.now?.() ?? Date.now()),
  raf = globalThis.requestAnimationFrame } = {}) {
  let pending = null;   // { group, path, at }: a reopen waiting for the hands to come free
  let built = false;    // the ring built last included this menu's own groups
  let looping = false;

  /** Wrap one node so that finishing it asks for the menu back, on that same entry. */
  function decorate(node, group, above = group ? [group] : []) {
    const out = { ...node };
    const path = [...above, node.id];
    if (node.run) out.run = (ctx) => { node.run(ctx); pending = { group, path, at: now() + REOPEN_MS }; pump(); };
    if (node.children) out.children = (ctx) => (val(node.children, ctx) ?? []).map((k) => decorate(k, group, path));
    return out;
  }

  function pump() {
    if (looping || !pending || typeof raf !== "function") return;
    looping = true;
    raf(() => { looping = false; tick(); pump(); });
  }

  /**
   * Is the menu owed back yet? Called every frame while one is pending, and by
   * the checks directly. The hands are the gate: an action that handed the player
   * into a session keeps the ring away until the session lets go, and an action
   * that was over the moment it ran brings it back on the next beat.
   */
  function tick(t = now()) {
    if (!pending) return false;
    // The player has the ring open again, or has taken it somewhere else: their
    // own hold wins, and the reopen is dropped rather than queued behind it.
    if (menu?.isOpen) { pending = null; return false; }
    if (t < pending.at || busy()) return false;
    const { path } = pending;
    pending = null;
    built = false;
    const opened = !!open?.({ at: path, held: false });
    // The crosshair moved off the patient while the hands were busy, so the ring
    // that came back belongs to something else. It goes away again: the player
    // asked for a medical menu, not for whatever they happen to be facing now.
    if (opened && !built) { menu?.close(); return false; }
    return opened;
  }

  signal?.addEventListener?.("abort", () => { pending = null; });

  return {
    /** The patient's actions, sorted onto the body, for the ring's patient provider. */
    group(actions, anchor = null) {
      const nodes = groupActions(actions, decorate, anchor);
      if (nodes.length) built = true;
      return nodes;
    },
    tick,
    /** For checks: whether a reopen is owed, and which group it would come back to. */
    get owed() { return pending ? (pending.group ?? "") : null; },
    cancel() { pending = null; },
    dispose() { pending = null; },
  };
}
