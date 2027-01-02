// scopeGate.js: the pure scope-of-practice checks for the 3D patient menu.
// shiftSetup.js supplies the base certification levels from the drug, procedure and gear
// tables, so this file stays free of the protected clinical data and can run under node.
import { LEVELS } from "../../scope.js";

// The menu's ids (call/sceneUi.js, trauma/index.js, game/call3d.js) against the scope items they
// stand for. An id that is not listed needs no certification.
export const ITEM = [
  [/^narcan$/, "naloxone_in"],
  [/^aspirin$/, "aspirin"],
  [/^nitro$/, "nitro"],
  [/^epiAuto$/, "epiAuto"],
  [/^epiIM$/, "epiIM"],
  [/^glucagonIM$/, "glucagon"],
  [/^albuterolNeb$/, "albuterol"],
  [/^nebEpiTask$/, "nebEpi"],
  [/^ipratropiumNeb$/, "ipratropium"],
  [/^trauma_collar$/, "cCollar"],
  [/^trauma_seal$/, "chestSeal"],
  [/^ox$|^mon_spo2$/, "pulseox"],
  [/^cuff|^steth$/, "manualBP"],
  [/^mon_nibp$/, "autoBP"],
  [/^mon_ecg$|^mon_12/, "ecgAcquire"],
  [/^bvm$/, "bvm"],
  [/^suction$/, "suction"],
  [/^oxygen$/, "o2nc"],
  [/^opa_/, "opa"],
  [/^npa_/, "npa"],
  [/^gluc$/, "glucometer"],
  [/^iv($|_)/, "iv"],
  [/^io($|_)/, "io"],
];

export const scopeItem = (id) => ITEM.find(([re]) => re.test(id))?.[1] ?? null;

/** True when the editor turned this item off: a 3D call never shows it. */
export function scopeOff(id, scope) {
  const item = scopeItem(id);
  return !!(item && scope?.off?.[item]);
}

/** Why `level` may not do the menu action `id`, or null when they may. */
export function scopeBlock(id, level, scope, minLevel) {
  const item = scopeItem(id);
  if (!item || !scope || scope.off?.[item]) return null;
  if (scope.override?.[item]) return null;
  const min = minLevel(item, scope);
  if (LEVELS[level].n >= min) return null;
  return `Outside your scope. ${Object.values(LEVELS).find((l) => l.n === min).name} and up.`;
}

/** The same menu nodes: disabled items removed, and items above `level` greyed out. */
export function gateByScope(actions, level, scope, minLevel) {
  return actions.filter((a) => !scopeOff(a.id, scope)).map((a) => {
    const why = scopeBlock(a.id, level, scope, minLevel);
    if (why) return { ...a, children: undefined, disabled: true, reason: why };
    const kids = a.children;
    return kids ? { ...a, children: (...args) => gateByScope(typeof kids === "function" ? kids(...args) : kids, level, scope, minLevel) } : a;
  });
}
