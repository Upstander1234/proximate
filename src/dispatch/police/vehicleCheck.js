// vehicleCheck.js: a patrol vehicle's pre-shift check list (lights, siren, radio, first aid kit,
// fuel) that an officer runs before going on patrol. The result is filed on the unit, said on the
// radio log and shown on the police status board.
// All plain data and functions, no patient or vehicle engine. Game values [G].

export const CHECK_ITEMS = [
  { id: "lights", label: "Lights" },
  { id: "siren", label: "Siren" },
  { id: "radio", label: "Radio" },
  { id: "firstAid", label: "First aid kit" },
  { id: "fuel", label: "Fuel" },
];

/** Every item ticked: a fresh checklist. */
export function blankCheck() {
  return Object.fromEntries(CHECK_ITEMS.map((it) => [it.id, true]));
}

/** Run the checklist: items is { lights: true, ... }. A missing item counts as not checked. */
export function runVehicleCheck(items = {}) {
  const results = CHECK_ITEMS.map((it) => ({ ...it, ok: items[it.id] === true }));
  const failed = results.filter((r) => !r.ok);
  const passed = failed.length === 0;
  const text = passed
    ? "Pre-shift vehicle check passed: lights, siren, radio, first aid kit and fuel."
    : `Pre-shift vehicle check failed: ${failed.map((f) => f.label.toLowerCase()).join(", ")}. Fix ${failed.length === 1 ? "it" : "them"} before patrol.`;
  return {
    passed, ok: passed, total: CHECK_ITEMS.length, passedCount: results.length - failed.length,
    failed: failed.map((f) => f.id), failedLabels: failed.map((f) => f.label), results, text,
  };
}

/**
 * attachVehicleChecks: the pre-shift checks run on patrol units this shift.
 * check(unitId, items, t) -> { ok, passed, text, ... } or { ok: false, error } if it cannot run.
 */
export function attachVehicleChecks(dispatch, { saved = null } = {}) {
  const latest = new Map(); // unit id -> { unit, t, items, result }
  const history = saved?.history ? structuredClone(saved.history) : [];

  function check(unitId, items = {}, t = dispatch.time) {
    const unit = dispatch.unit(unitId);
    if (!unit || unit.agency !== "police") return { ok: false, error: "That is not a patrol unit." };
    if (unit.incident) return { ok: false, error: `${unit.callsign} is on a call and cannot run the check now.` };
    const clean = Object.fromEntries(CHECK_ITEMS.map((it) => [it.id, items[it.id] === true]));
    const result = runVehicleCheck(clean);
    const entry = { unit: unitId, callsign: unit.callsign, t, items: clean, passed: result.passed, failed: result.failed, text: result.text };
    latest.set(unitId, entry);
    history.push(entry);
    if (history.length > 100) history.shift();
    dispatch.radio({ from: unitId, kind: "status", text: result.text }, t);
    return { ...result, ok: true, unit: unitId, t };
  }

  const status = (unitId) => latest.get(unitId) ?? null;
  const list = () => [...latest.values()].map((e) => ({ ...e }));
  const save = () => structuredClone({ latest: [...latest.values()], history });
  const dispose = () => latest.clear();

  if (saved?.latest) for (const e of saved.latest) latest.set(e.unit, structuredClone(e));

  return { check, status, list, save, dispose };
}
