// packaging.js: sealed items that have to be opened before they can be used, as rules only. No
// Babylon, no DOM, no physiology, so src/scripts/verifyPackaging.mjs checks it in Node.
//
// Five things arrive sealed: a dressing pack, a saline bag outer wrap, a tourniquet pouch, a blister
// pack of tablets and an oxygen mask bag. None can be used until the player opens it. Opening is
// one short action with both hands, and it takes longer with gloves off or while walking; the
// caller multiplies the existing act timer by `openSlow`. The empty wrapper is litter on the scene
// and the existing last look can pick it up.

/** [G] Extra time to open a pack with bare hands and while walking (multiplies the act's own time). */
export const BARE_HAND_SLOW = 1.5;
export const WALKING_SLOW = 1.75;

/** The sealed items, in the order the kit carries them. `spent` is the litter model kind. */
export const PACKS = Object.freeze([
  Object.freeze({ id: "dressing", label: "Dressing pack", use: "dressing", spent: "wrapper", wrapper: "dressing wrapper" }),
  Object.freeze({ id: "saline", label: "Saline bag outer wrap", use: "saline", spent: "wrapper", wrapper: "saline bag wrap" }),
  Object.freeze({ id: "tourniquet", label: "Tourniquet pouch", use: "tourniquet", spent: "pouch", wrapper: "tourniquet pouch" }),
  Object.freeze({ id: "tablets", label: "Blister pack of tablets", use: "tablets", spent: "wrapper", wrapper: "blister pack" }),
  Object.freeze({ id: "oxygenMask", label: "Oxygen mask bag", use: "oxygenMask", spent: "wrapper", wrapper: "oxygen mask bag" }),
]);

export const packById = (id) => PACKS.find((p) => p.id === id) ?? null;
export const packForUse = (use) => PACKS.find((p) => p.use === use) ?? null;

/** The time multiplier for opening a pack in this situation. 1 is quickest. */
export function openSlow({ gloves = true, walking = false } = {}) {
  return (gloves ? 1 : BARE_HAND_SLOW) * (walking ? WALKING_SLOW : 1);
}

/** The short message when a sealed item is reached for before it is opened. */
export const sealedWhy = (pack) => {
  const p = typeof pack === "string" ? packById(pack) : pack;
  return `The ${(p?.label ?? "pack").toLowerCase()} is still sealed. Open it first.`;
};

/**
 * The state of every sealed item on the call. `open` opens one and returns what happened; the
 * pack stays open on the scene and its wrapper becomes litter.
 */
export function createPackaging() {
  const opened = new Set();
  const litter = [];
  return {
    isOpen: (id) => opened.has(id),
    isSealed: (id) => !opened.has(id),
    openCount: () => opened.size,
    litter: () => litter.slice(),
    open(id, { gloves = true, walking = false } = {}) {
      const p = packById(id);
      if (!p) return { ok: false, why: "There is nothing like that to open." };
      if (opened.has(id)) return { ok: false, why: `The ${p.label.toLowerCase()} is already open.`, already: true };
      opened.add(id);
      const wrapper = { id: `litter:${id}`, pack: id, label: p.wrapper, kind: "litter", spent: p.spent };
      litter.push(wrapper);
      return { ok: true, id, pack: p, spent: p.spent, wrapper: p.wrapper, slow: openSlow({ gloves, walking }),
        text: `You tear open the ${p.label.toLowerCase()}.` };
    },
    reset() { opened.clear(); litter.length = 0; },
  };
}
