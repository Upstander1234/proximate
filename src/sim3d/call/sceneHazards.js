// sceneHazards.js: hazards the crew has to notice for themselves on a 3D call. Pure state and
// rules, no Babylon, no DOM, no physiology. Each hazard is derived from the call's own scenario,
// staging, place and existing scene facts and gives one short fix through the scene ring.
// Nothing here adds a condition, a finding or a vital-sign change.

export const SPOT_RANGE_M = 4.5;

export const HAZARD_TYPES = Object.freeze({
  gas_smell: {
    id: "gas_smell", label: "Open a window and shut off the gas", consequential: false,
    caption: "A faint gas smell hangs in the air near the kitchen.",
    fixText: "open a window and shut off the gas at the meter",
  },
  running_car: {
    id: "running_car", label: "Shut off the car", consequential: true,
    caption: "A car is running inside the closed garage.",
    fixText: "shut off the car and open the garage door",
  },
  running_generator: {
    id: "running_generator", label: "Shut off the generator", consequential: true,
    caption: "A generator is running inside the closed garage.",
    fixText: "shut off the generator and open the garage door",
  },
  downed_wire: {
    id: "downed_wire", label: "Keep people back from the wire", consequential: false,
    caption: "A downed power line is lying across the edge of the scene.",
    fixText: "keep everyone well back from the downed wire",
  },
  broken_glass: {
    id: "broken_glass", label: "Sweep up the broken glass", consequential: false,
    caption: "Broken glass is scattered across the floor.",
    fixText: "sweep up the broken glass and pad the edge",
  },
  smoking_oxygen: {
    id: "smoking_oxygen", label: "Tell the smoker to put it out", consequential: true,
    caption: "Someone is smoking beside the oxygen.",
    fixText: "tell the smoker to put the cigarette out and move away from the oxygen",
  },
  unsafe_object: {
    id: "unsafe_object", label: "Move the unsafe item", consequential: false,
    caption: "Something unsafe is standing in the way.",
    fixText: "move the unsafe item out of the way",
  },
});

const textOf = (value) => (Array.isArray(value) ? value.join(" ") : String(value ?? ""));
const compact = (parts) => parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
const make = (id, extra = {}) => ({ ...HAZARD_TYPES[id], ...extra });

/** The hazards the existing call and scene data support, at most two, in a stable order. */
export function hazardsFor({ key = "", scenario = {}, staging = {}, placeId = null, placeName = "", sceneText = "" } = {}) {
  const S = scenario.S ?? scenario;
  const text = compact([
    key, S.id, S.title, S.condition, textOf(S.dispatch), textOf(S.update), S.impression, S.bystanders,
    staging.complaint, placeId, placeName, sceneText,
  ]);
  const out = [];

  // A running engine in a closed space. The carbon monoxide case and the garage/scene data both
  // point at it; the generator is the existing loading dock prop, otherwise it is a car.
  if (/\bcarbon monoxide\b|\bcarboxyhemoglobin\b|\bclosed garage\b|\bgarage\b|\bgenerator\b|\bcar (?:left )?running\b|\bengine (?:left )?running\b|\bexhaust\b/i.test(text)
    && /\b(?:garage|generator|running|left running|exhaust|carbon monoxide|closed)\b/i.test(text)) {
    const generator = /\bgenerator\b/i.test(text) && !/\bcar (?:left )?running\b|\bvehicle\b/i.test(text);
    out.push(make(generator ? "running_generator" : "running_car", { source: "scene" }));
  }

  // Smoking beside oxygen: both facts have to be in the call or scene data.
  const smoke = /\b(?:smok(?:er|ing)|cigarette|cigar)\b/i.test(text);
  const oxygen = /\b(?:oxygen|o2|nasal cannula|oxygen tank|oxygen cylinder)\b/i.test(text);
  if (smoke && oxygen) out.push(make("smoking_oxygen", { source: "scene" }));

  if (/\bgas (?:smell|leak)\b|\bsmell of gas\b|\bnatural gas\b|\bpropane\b|\bgas (?:stove|range|furnace)\b|\bfurnace\b/i.test(text)) {
    out.push(make("gas_smell", { source: "scene" }));
  }
  if (/\bdowned (?:power )?wire\b|\bpower line\b|\blive wire\b|\belectrical wire\b|\bwires? down\b|\butility pole\b/i.test(text)) {
    out.push(make("downed_wire", { source: "scene" }));
  }
  if (/\bbroken glass\b|\bshattered glass\b|\bglass (?:on|across) the floor\b|\bcut (?:a |his |her |their )?foot on glass\b/i.test(text)) {
    out.push(make("broken_glass", { source: "scene" }));
  }
  if (staging.unsafe === true
    || /\bunsafe (?:space|item|way)\b|\bunstable load\b|\bloose pallets?\b|\bblocked exit\b/i.test(text)) {
    out.push(make("unsafe_object", { source: "scene" }));
  }

  const seen = new Set(), list = [];
  for (const h of out) {
    if (seen.has(h.id)) continue;
    seen.add(h.id);
    list.push(h);
    if (list.length === 2) break;
  }
  return list;
}

/**
 * createSceneHazards({ hazards, now, note, record })
 * `hazards` comes from hazardsFor. A hazard is spotted when the crew gets near it, and each fix
 * is one short scene action. `finalize()` records what was never spotted or never fixed.
 */
export function createSceneHazards({ hazards = [], now = () => 0, note = () => {}, record = () => {} } = {}) {
  const state = {
    hazards: hazards.map((h) => ({ ...h, spotted: false, fixed: false, spottedAt: null, fixedAt: null, missed: false })),
    finalized: null,
  };
  const find = (id) => state.hazards.find((h) => h.id === id) ?? null;
  const refuse = (text) => { note(text); return { ok: false, text }; };

  function spot(id) {
    const h = find(id);
    if (!h || h.spotted) return { ok: false, already: true };
    h.spotted = true; h.spottedAt = now();
    note(h.caption);
    record("sceneHazard", { action: "spotted", id: h.id, text: `You notice: ${h.caption}`, consequential: !!h.consequential });
    return { ok: true, action: "spotted", id: h.id, text: h.caption };
  }

  function fix(id) {
    const h = find(id);
    if (!h) return refuse("There is nothing there to fix.");
    if (h.fixed) return refuse("That is already dealt with.");
    if (!h.spotted) return refuse("You have not noticed anything to fix there yet.");
    h.fixed = true; h.fixedAt = now();
    const text = `You ${h.fixText}.`;
    note(text);
    record("sceneHazard", { action: "fixed", id: h.id, text, consequential: !!h.consequential });
    return { ok: true, action: "fixed", id: h.id, text };
  }

  function review() {
    const list = state.hazards;
    return {
      total: list.length,
      spotted: list.filter((h) => h.spotted).map((h) => h.id),
      fixed: list.filter((h) => h.fixed).map((h) => h.id),
      missed: list.filter((h) => !h.spotted).map((h) => h.id),
      contingentMissed: list.filter((h) => h.consequential && !h.fixed).map((h) => h.id),
      consequentialMissed: list.filter((h) => h.consequential && !h.fixed).map((h) => h.id),
    };
  }

  function finalize() {
    if (state.finalized) return state.finalized;
    for (const h of state.hazards) {
      if (!h.spotted) {
        h.missed = true;
        record("sceneHazard", { action: "missed", id: h.id, text: `Missed hazard: ${h.caption}`, consequential: !!h.consequential });
      } else if (!h.fixed) {
        record("sceneHazard", { action: "unfixed", id: h.id, text: `Hazard left unfixed: ${h.caption}`, consequential: !!h.consequential });
      }
    }
    state.finalized = review();
    return state.finalized;
  }

  return { state, spot, fix, review, finalize, hazards: state.hazards };
}
