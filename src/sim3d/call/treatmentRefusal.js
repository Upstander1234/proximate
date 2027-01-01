// treatmentRefusal.js: one treatment a patient refuses while accepting the rest (W239).
// Pure data, matching and the action guard. No physiology, drug or procedure changes.

const hash = (n) => {
  let h = (Number.isFinite(n) ? n : 7) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
};

/** The treatments a patient may refuse, in the patient's own words. */
export const REFUSAL_CATEGORIES = Object.freeze([
  Object.freeze({ id: "needle", label: "a needle", words: "No needle. I don't want a needle.", test: (id) => /^(iv_|io_|epiAuto$)/.test(id) }),
  Object.freeze({ id: "oxygen", label: "oxygen", words: "I don't want oxygen. Take that off me.", test: (id) => /^(o2_cannula|o2_mask|o2_nrb|oxygen$)/.test(id) }),
  Object.freeze({ id: "splint", label: "a splint", words: "No splint. Don't put that on my leg.", test: (id) => /^trauma_splint_/.test(id) }),
  Object.freeze({ id: "position", label: "moving into that position", words: "No. Don't roll me onto that side.", test: (id) => /^roll_(left|right)$/.test(id) }),
  Object.freeze({ id: "tourniquet", label: "a tourniquet", words: "No tourniquet. Keep that off my arm.", test: (id) => /^trauma_tq_(?!time_|check_)/.test(id) }),
  Object.freeze({ id: "bvm", label: "the bag mask", words: "Don't put that mask on my face.", test: (id) => /^bvm$/.test(id) }),
  Object.freeze({ id: "narcan", label: "naloxone", words: "Keep that spray out of my nose.", test: (id) => /^(narcan|naloxone_in|naloxoneIN)$/.test(id) }),
  Object.freeze({ id: "collar", label: "a neck collar", words: "No collar around my neck.", test: (id) => /^trauma_collar$/.test(id) }),
  Object.freeze({ id: "seal", label: "a chest seal", words: "Don't stick that patch on my chest.", test: (id) => /^trauma_seal$/.test(id) }),
]);

/** The one treatment this patient refuses this call, chosen the same way for the same seed. */
export function refusalForSeed(seed = 0) {
  return REFUSAL_CATEGORIES[hash(seed + 239) % REFUSAL_CATEGORIES.length];
}

/** Which refusal this action starts, if any. `already` says the patient has refused it already. */
export function refusalFor(category, actionId, refused = null) {
  if (!category || !actionId || !category.test(actionId)) return null;
  const already = typeof refused?.has === "function" ? refused.has(category.id) : false;
  return { category, text: category.words, label: category.label, already };
}

/** The call-log event to record when the player confirms the refusal. */
export function refusalEvent(actionId, category) {
  return { kind: "treatmentRefusal", id: category.id, action: actionId, label: category.label, text: category.words };
}

/** Wrap a tree of leaf actions so a refused treatment never runs and other actions run normally. */
export function guardActions(actions, guard) {
  if (!Array.isArray(actions)) return actions;
  return actions.map((a) => {
    const out = { ...a };
    if (typeof a.run === "function") out.run = (...args) => guard(a, () => a.run(...args));
    if (typeof a.children === "function") out.children = (...args) => guardActions(a.children(...args), guard);
    else if (Array.isArray(a.children)) out.children = guardActions(a.children, guard);
    return out;
  });
}
