// minorSprain: the right-ankle exam finding and the ice-pack action gate.
// Pure helpers, no physiology: the sprain is an observation only (no wounds
// entry, no patient writes).

const hasSprain = (condition) =>
  condition === "minorSprain" || (Array.isArray(condition) && condition.includes("minorSprain"));

export const ANKLE_FINDING_TEXT =
  "Swelling and tenderness over the outside of the right ankle. Pain on bearing weight. No open wound.";

/** The finding for `region` under `condition`, or null. */
export function ankleFinding(condition, region) {
  if (region !== "legR" || !hasSprain(condition)) return null;
  return { text: ANKLE_FINDING_TEXT };
}

/**
 * The finding only once the ankle can actually be seen: the leg exposed and,
 * when the patient wore shoes, the right shoe off (initialShoes() stores 1 for
 * "off or never worn"). Null otherwise.
 */
export function ankleFindingVisible(condition, region, exposed, shoesOff) {
  const f = ankleFinding(condition, region);
  if (!f) return null;
  return exposed?.[region] && shoesOff?.[region] ? f : null;
}

/** The ice-pack action is offered only for a sprain whose ankle is visible. */
export const iceOffered = (condition, exposed, shoesOff) =>
  !!ankleFindingVisible(condition, "legR", exposed, shoesOff);
