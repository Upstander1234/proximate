import { mapFor } from "./maps.js";
import { shortestPath } from "../mapGraph.js";

// hospitals.js — destination choice at the doors of the truck, before transport.
//
// A scenario opts into the "which hospital" teaching point by naming a
// `destSpecialty` ("trauma" | "cardiac" | "stroke") — the specialty center
// that is actually indicated for its condition. That is optional and
// additive: a
// scenario with no `destSpecialty` still gets the destination PICKER (every
// transport is a real destination decision), it just has no wrong-answer
// penalty attached, the same way most scenarios have no `probes.neuro` entry
// but the action still exists generically.
//
// Region (city/suburban/rural) is NOT a new concept here — fleet.js's MODES
// carries that distinction (g.mode, chosen at the "WHERE ARE YOU WORKING"
// screen). Since the map-expansion batch (see CLAUDE.md), the drive FROM the
// patient to whichever hospital gets picked is REAL road distance —
// src/mapGraph.js's shortestPath over the current map's own street graph
// (src/data/maps.js), from the incident's RoutingPoint to the chosen
// hospital building's node — not a flat regional scalar. A rural call's
// nearest trauma center is further out for the identical reason its nearest
// engine company is (thin, spread-out coverage), and that now shows up as
// genuinely more graph distance to drive, not a second number invented to
// say the same thing.
//
// `distMult` now survives only as a small RESIDUAL factor — the specialty
// center's own extra intake/workup time, not a stand-in for distance
// anymore (real geometry already accounts for a specialty center sitting
// further from a given incident than the nearest general ED).
export const HOSPITAL_TYPES = {
  community: {id: "community", name: "Nearest Community Hospital",
    tag: "General ED, not a major specialty center", distMult: 1.0},
  trauma: {id: "trauma", name: "Trauma Center",
    tag: "Trauma team activates on your ETA", distMult: 1.4},
  cardiac: {id: "cardiac", name: "Cardiac Center",
    tag: "Cath lab, 24/7 STEMI activation", distMult: 1.3},
  // Comprehensive stroke centers and cardiac (STEMI) receiving centers are
  // real, separate designations in most EMS systems — kept as distinct
  // options rather than folded into one "cardiac & stroke" entry, even
  // though no scenario declares destSpecialty:"stroke" yet (stroke/CVA has
  // no physiology condition built — see queue item 23 — so there is nothing
  // to score against it today; the picker still offers it, same as any
  // other destSpecialty-less scenario).
  stroke: {id: "stroke", name: "Stroke Center",
    tag: "CT and stroke team, 24/7 activation (tier shown per hospital)", distMult: 1.3},
};
export const HOSPITAL_ORDER = ["community", "trauma", "cardiac", "stroke"];

// Destination CHOICE is its own concern, kept separate from the time
// function below — the best-designated hospital that qualifies, rather than
// effTransportTime silently assuming "nearest" is always the answer.
//
// `designations` (src/data/maps.js, on each hospital building) is the real
// ACS-style vocabulary this ties the choice to: Trauma Center
// Level 1 (most capable) .. 4 (least), stroke center tier
// (comprehensive > primary > acute-ready), and a boolean `stemi` flag.
// Only hospitals.js reads it — a hospital with no `designations` object at
// all (nothing currently ships without one, but nothing requires it either)
// ranks as "no special capability," which is exactly right: it just won't
// be picked over one that has the designation.
function designationRank(h, capability) {
  const d = h.designations || {};
  if (capability === "trauma") return d.traumaLevel ? 5 - d.traumaLevel : 0;
  if (capability === "stroke") return { comprehensive: 4, "thrombectomy-capable": 3, primary: 2, "acute-ready": 1 }[d.stroke] || 0;
  if (capability === "cardiac") return d.stemi ? 1 : 0;
  return 0;
}

// "Community" means a general ED, so it skips the major centers (trauma level
// I or II, comprehensive stroke) and any hospital with no listed capability.
// Without this it was whatever stood closest, often the one center that the
// other three options also resolve to. A map with nothing else falls back.
function isCommunityHospital(h) {
  const d = h.designations || {};
  return (h.capabilities || []).length > 0 && !(d.traumaLevel <= 2) && d.stroke !== "comprehensive";
}

export function chooseDestination(map, incidentPoint, neededCapability, weather = "clear") {
  if (!map || !incidentPoint) return null;
  const hospitals = map.buildings.filter((b) => b.type === "hospital");
  if (!hospitals.length) return null;
  const qualifying = neededCapability
    ? hospitals.filter((h) => (h.capabilities || []).includes(neededCapability))
    : hospitals.filter(isCommunityHospital);
  const pool = qualifying.length ? qualifying : hospitals;

  const timed = pool
    .map((h) => ({ h, seconds: shortestPath(map, incidentPoint, { type: "node", nodeId: h.node }, weather).seconds }))
    .filter((x) => Number.isFinite(x.seconds))
    .sort((a, b) => a.seconds - b.seconds);
  const nearest = timed[0];
  if (!nearest) return null;

  // "community" is the closest general ED. A specialty option means the most
  // capable center for it, with drive time only breaking ties: the picker shows
  // the ETA, so the longer drive is the player's call. A drive-time cap here
  // used to send all four options to whichever hospital was next door.
  if (!neededCapability) return nearest.h;
  return timed.reduce((best, x) =>
    (designationRank(x.h, neededCapability) > designationRank(best.h, neededCapability) ? x : best)).h;
}

// A short, real designation summary for a hospital building — used by the
// transport-destination UI so a player sees what they're actually
// committing to (e.g. "Trauma Level I · Comprehensive Stroke · STEMI"),
// not just the generic archetype tag. Returns null for a hospital with no
// designations object (renders nothing extra, not an empty string).
const TRAUMA_NUMERAL = { 1: "I", 2: "II", 3: "III", 4: "IV" };
const STROKE_LABEL = { comprehensive: "Comprehensive Stroke", "thrombectomy-capable": "Thrombectomy-Capable Stroke", primary: "Primary Stroke", "acute-ready": "Acute Stroke-Ready" };
export function designationLabel(h) {
  const d = h?.designations;
  if (!d) return null;
  const parts = [];
  if (d.traumaLevel) parts.push(`Trauma Level ${TRAUMA_NUMERAL[d.traumaLevel] || d.traumaLevel}`);
  if (d.stroke) parts.push(STROKE_LABEL[d.stroke] || d.stroke);
  if (d.stemi) parts.push("STEMI");
  if (d.pediatric) parts.push("Pediatric");
  if (d.burn) parts.push("Burn");
  if (d.psych) parts.push("Psych");
  return parts.length ? parts.join(" · ") : null;
}

// Real road time from the incident to whichever hospital building
// chooseDestination lands on for this destType (community imposes no
// capability constraint, so it resolves to the nearest hospital regardless
// of specialty — the correct "closest general ED" reading). Threads
// state.weather through — a transport in the rain genuinely takes longer
// if the route runs over an unpaved rural branch road (see mapGraph.js's
// edgeSeconds/GRAVEL_WEATHER_MULT), same as the player's own response drive.
function transportDriveSeconds(state, destType) {
  if (!state?.locations?.incident) return 0;
  const map = mapFor(state);
  const weather = state.weather || "clear";
  const dest = chooseDestination(map, state.locations.incident, destType === "community" ? null : destType, weather);
  if (!dest) return 0;
  const { seconds } = shortestPath(map, state.locations.incident, { type: "node", nodeId: dest.node }, weather);
  return Number.isFinite(seconds) ? seconds : 0;
}

export function effTransportTime(scen, destType, state) {
  const base = (scen && scen.transport) || 600;
  const h = HOSPITAL_TYPES[destType] || HOSPITAL_TYPES.community;
  // No g.locations yet (a save mid-transition, or called before a dispatch
  // has ever seeded one) — fall back to the pre-batch flat-scalar shape so
  // nothing crashes; real geometry always wins once a dispatch has run.
  if (!state?.locations?.incident) return Math.round(base * h.distMult);
  const driveSeconds = transportDriveSeconds(state, destType);
  // `base*0.3` is a floor, not the driver of the number — even a very
  // close hospital still costs real time getting the patient packaged and
  // loaded. distMult is now only the residual specialty-center premium
  // (extra intake/workup), not a stand-in for distance.
  return Math.round(Math.max(driveSeconds, base * 0.3) + base * 0.15 * (h.distMult - 1));
}

// The debrief note for picking a destination that doesn't match the
// scenario's declared specialty need. Silent (returns null) whenever the
// scenario has no opinion (`destSpecialty` unset) or the player got it right
// — this is additive information, not a new pass/fail axis on its own.
export function destinationNote(scen, destType, state) {
  if (!scen || !scen.destSpecialty || !destType) return null;
  if (destType === scen.destSpecialty) return null;
  // Two options can land on the same building; arriving there is not a mistake.
  if (state?.locations?.incident) {
    const at = (type) => chooseDestination(mapFor(state), state.locations.incident,
      type === "community" ? null : type, state.weather || "clear")?.id;
    if (at(destType) && at(destType) === at(scen.destSpecialty)) return null;
  }
  const wanted = HOSPITAL_TYPES[scen.destSpecialty];
  const got = HOSPITAL_TYPES[destType];
  return `Destination: you took this patient to the ${got.name.toLowerCase()}. `
    + `This presentation needed the ${wanted.name.toLowerCase()}. The extra transport time to get there is the tradeoff `
    + `"closest hospital" doesn't account for.`;
}
