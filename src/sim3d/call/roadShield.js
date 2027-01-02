// roadShield.js: parking a rig to shield the patient on a road, turning the front wheels away
// from traffic, and putting on a hi-vis vest before working a road. Pure state and rules, no
// Babylon, no DOM, no physiology, so src/scripts/verifyRoadShield.mjs checks it in Node.
//
// What each lever is for, and why it is modelled at all:
//   Position. A rig parked between the traffic lane and the patient is a 2.4 m wide solid object
//   with lights on it. It is the first thing an oncoming driver sees, and it takes the space the
//   patient is lying in away from the lane. Parking clear of the scene leaves the patient exposed.
//   Wheels. Front wheels turned toward the kerb (away from the traffic lane) mean a rig struck from
//   behind is pushed off the patient instead of over them. This is taught for parked vehicles on
//   a hill and beside a breakdown, and it is the same idea here. Turning the wheels is only shown
//   in 3D: the call sets the vehicle's steering to the away lock while it is parked.
//   Vest. A person in dark uniform on a road at night or in rain is hard to see. A hi-vis vest is
//   the cheap thing that changes that, and it goes on before anybody works a road.
//
// [G] The hazard numbers are gameplay weights, not measurements. With the whole set in place the
// remaining hazard is a quarter of the starting 1.0. Missing any one of them leaves the call's
// care score marked down by shift/shiftScore.js, and the missing items stay on the call record.

export const ROAD_PLACES = Object.freeze(["roadside", "curbside"]);
/** Whether a place is a road scene where traffic still passes the patient. */
export const isRoadPlace = (placeId) => ROAD_PLACES.includes(String(placeId ?? ""));

export const POSITIONS = Object.freeze({
  shield: { id: "shield", label: "Park between the traffic and the patient" },
  kerb: { id: "kerb", label: "Park tight to the kerb beside the scene" },
  clear: { id: "clear", label: "Park clear of the scene" },
});
export const POSITION_IDS = Object.freeze(Object.keys(POSITIONS));

/** [G] What each lever takes off a road scene's hazard of 1.0. */
export const HAZARD_START = 1;
export const SHIELD_RELIEF = 0.4, WHEELS_RELIEF = 0.2, VEST_RELIEF = 0.15;
export const ALL_SAFE_HAZARD = HAZARD_START - SHIELD_RELIEF - WHEELS_RELIEF - VEST_RELIEF;

/** Which way to steer while parked: -1 is toward the kerb, away from the traffic lane. */
export const wheelSteerFor = (position) => (position === "shield" || position === "kerb" ? -1 : 1);

/** The remaining hazard of a road scene (0..1) and what is still missing. Pure. */
export function roadHazard({ position = null, wheelsTurned = false, vestOn = false } = {}) {
  const shielded = position === "shield";
  const turned = !!wheelsTurned;
  const vest = !!vestOn;
  let hazard = HAZARD_START;
  if (shielded) hazard -= SHIELD_RELIEF;
  if (turned) hazard -= WHEELS_RELIEF;
  if (vest) hazard -= VEST_RELIEF;
  hazard = Math.round(Math.max(0, Math.min(1, hazard)) * 100) / 100;
  const missing = [];
  if (!shielded) missing.push({ id: "position", text: "The rig was not parked to shield the patient." });
  if (!turned) missing.push({ id: "wheels", text: "The front wheels were not turned away from traffic." });
  if (!vest) missing.push({ id: "vest", text: "No hi-vis vest was worn at the road scene." });
  return { hazard, shielded, wheelsTurned: turned, vestOn: vest, missing, settled: missing.length === 0 };
}

/**
 * createRoadShield({ road, now, note, record })
 * `road` is false for calls off a road, where none of this applies. Each action notes its result
 * and writes it on the call record. `finalize()` runs once at the end and records what was missed.
 */
export function createRoadShield({ road = false, now = () => 0, note = () => {}, record = () => {} } = {}) {
  const state = { road: !!road, parked: false, position: null, wheelsTurned: false, vestOn: false, finalized: null };

  const refuse = (text) => { note(text); return { ok: false, text }; };
  const done = (action, text, extra = {}) => {
    note(text);
    record("sceneSafety", { what: "roadShield", action, text, at: now(), ...extra });
    return { ok: true, action, text, ...extra };
  };

  function park(positionId) {
    if (!state.road) return refuse("This is not a road scene.");
    if (!POSITION_IDS.includes(positionId)) return refuse("Pick where to park the rig.");
    state.parked = true;
    state.position = positionId;
    const label = POSITIONS[positionId].label.toLowerCase();
    return done("park", positionId === "shield"
      ? "You park the rig between the traffic and the patient, lights on."
      : `You park the rig: ${label}.`, { position: positionId, shielded: positionId === "shield" });
  }

  function turnWheels() {
    if (!state.road) return refuse("This is not a road scene.");
    if (!state.parked) return refuse("Park the rig first.");
    if (state.wheelsTurned) return refuse("The front wheels are already turned away.");
    state.wheelsTurned = true;
    return done("wheels", "You turn the front wheels away from the traffic.", { steer: wheelSteerFor(state.position) });
  }

  function putOnVest() {
    if (!state.road) return refuse("This is not a road scene.");
    if (state.vestOn) return refuse("Your hi-vis vest is already on.");
    state.vestOn = true;
    return done("vest", "You put on the hi-vis vest.");
  }

  /** What the review and the score read. No side effects. */
  function review() {
    if (!state.road) return { applies: false, hazard: 0, shielded: false, wheelsTurned: false, vestOn: false, missing: [], settled: true };
    return { applies: true, parked: state.parked, position: state.position, ...roadHazard(state) };
  }

  /** Called once when the call ends: the missing items stay on the call record. */
  function finalize() {
    const r = review();
    if (state.road && !state.finalized) {
      state.finalized = r;
      if (r.missing.length) {
        record("sceneSafety", { what: "roadShield", action: "missed", missing: r.missing.map((m) => m.id),
          text: `Road scene: ${r.missing.map((m) => m.text).join(" ")}`, hazard: r.hazard, at: now() });
      }
    }
    return r;
  }

  return { state, park, turnWheels, putOnVest, review, finalize,
    get wheelSteer() { return state.wheelsTurned ? wheelSteerFor(state.position) : 0; } };
}
