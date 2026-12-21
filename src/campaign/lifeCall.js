// Rules for calls run from the Zero-To-Hero week. Pure, so they can be tested from Node.

/** On a life call with a job (not stumbling onto one): the player was dispatched. */
export const onDuty = (g) => !!g.lifeCallActive && g.lifeJob !== "bystander";

/** A life call adds one ambulance to the player's own unit, not a whole response. */
export const lifeUnits = (units) => units.filter((u) => u.vehicle.transport).slice(0, 1);

/** Oxygen needs a rig or bag; wound actions need something bleeding. Only life calls are filtered. */
export function lifeActionHidden(g, actionId, level) {
  if (!g.lifeCallActive) return false;
  if (actionId === "swapO2Tank") return level === 0;
  if (["directPressure", "pack", "tq"].includes(actionId)) return !((g.patient?.activeBleedRate ?? 0) > 0);
  return false;
}

/** Shift-summary scoring: only a declared impression can be right or wrong. */
export function shiftScore(results) {
  const declared = results.filter((r) => r.declared !== false);
  return {
    correctPct: declared.length ? Math.round((100 * declared.filter((r) => r.correct).length) / declared.length) : null,
    perfect: results.length > 0 && results.every((r) => r.declared !== false && r.correct && !r.died),
  };
}
