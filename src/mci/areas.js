// areas.js: the places a mass casualty incident sets up, where a casualty is waiting, and the
// places the player can put an area (the incident's own address, then the map's staging grounds).

export const AREA_KINDS = ["collection", "treatment", "transport", "staging"];
export const AREAS = {
  collection: { label: "Casualty collection point", short: "Collection point",
    note: "Where triaged casualties are gathered for treatment and loading." },
  treatment: { label: "Treatment area", short: "Treatment area",
    note: "Where casualties wait for or receive care." },
  transport: { label: "Transport area", short: "Transport area",
    note: "Where ambulances load casualties, away from the treatment area." },
  staging: { label: "Ambulance staging area", short: "Staging area",
    note: "Where waiting ambulances park until the transport officer calls them forward." },
};
export const isAreaKind = (k) => typeof k === "string" && AREA_KINDS.includes(k);

/** Where a casualty is waiting before it is loaded. */
export const PLACEMENTS = ["scene", "collection", "treatment", "transport"];
export const PLACEMENT_LABELS = { scene: "At the scene", collection: "Collection point", treatment: "Treatment area", transport: "Transport area" };

/** The casualty's place in the incident: delivered, aboard, or one of the waiting areas. */
export function casualtyLocation(c) {
  if (c.delivered) return "delivered";
  if (c.unit) return "aboard";
  return PLACEMENTS.includes(c.placement) ? c.placement : "scene";
}

/** Places to put an area: the incident's address first, then each staging ground on the map. */
export function locationChoices(dispatch, incidentId) {
  const inc = dispatch.incidentById(incidentId);
  const out = [];
  const place = inc?.address ? dispatch.placeOf(inc.address) : null;
  if (place) out.push({ key: "scene", label: `At the scene: ${place.name}`, x: place.x, y: place.y });
  for (const [i, s] of (dispatch.map.staging ?? []).entries()) out.push({ key: `ground-${i}`, label: s.name, x: s.x, y: s.y });
  return out;
}
