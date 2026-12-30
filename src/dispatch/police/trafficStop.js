// trafficStop.js: officer-initiated traffic and pedestrian stops, a records check on the car
// computer, and what the stop ends with: a warning, a citation or an arrest. Nobody dispatches
// these. A free patrol unit starts one on its own, announces the stop and where it is, runs the
// plate or the ID, and closes the record with what it found. When a driver flees, the stop hands
// off to onFlee (the pursuit module in session.js), which decides by policy whether to pursue.
//
// Every officer, driver, plate, record and outcome here is made up for the game [G]. Nothing in
// this file states real law, real records systems or a real department's enforcement policy.
//
// attachTrafficStops(dispatch, { rng, pace, auto, saved, onFlee }) ->
//   { start(unitId, t, opts), step(t), status(incidentId), list(), save(), dispose() }
import { NAME_POOL } from "../../names.js";
import { census } from "../generate/places.js";

// [G] Officer times in seconds.
export const APPROACH_S = [6, 14];    // out of the car and up to the window or the person
export const RECORDS_S = [60, 180];   // car computer / radio records check
export const DECIDE_S = [15, 40];     // back at the car, writing it up
export const START_S = [240, 480];    // gap between officer-initiated stops on a shift [G]
export const FIRST_STOP_S = [90, 200];
export const MAX_ACTIVE = 2;          // [G] stops running at once, so the board stays readable

export const STOP_REASONS = {
  vehicle: [
    { text: "tail light out", kind: "equipment" }, { text: "no front plate", kind: "equipment" },
    { text: "window tint", kind: "equipment" }, { text: "expired registration sticker", kind: "registration" },
    { text: "speeding", kind: "moving" }, { text: "ran a red light", kind: "moving" },
    { text: "swerving between lanes", kind: "moving" }, { text: "matching a vehicle from a call", kind: "investigation" },
  ],
  pedestrian: [
    { text: "crossing against the light", kind: "moving" }, { text: "walking in the roadway", kind: "moving" },
    { text: "open container", kind: "citation" }, { text: "matching a description", kind: "investigation" },
    { text: "loitering after hours", kind: "warning" },
  ],
};

const BODY = ["sedan", "hatchback", "SUV", "pickup", "van", "coupe"];
const COLORS = ["silver", "white", "black", "blue", "red", "gray", "green", "tan"];
const PLATE_LETTERS = "ABCDEFGHJKLMNPRSTUVWXYZ";

const one = (rng, list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
const nameFrom = (rng) => one(rng, NAME_POOL).name;
const plateFrom = (rng) => {
  const digit = () => String(Math.floor(rng() * 10));
  const letter = () => PLATE_LETTERS[Math.min(PLATE_LETTERS.length - 1, Math.floor(rng() * PLATE_LETTERS.length))];
  return `${digit()}${letter()}${letter()}${letter()}${digit()}${digit()}${digit()}`;
};

/** The car as the officer would call it in: { body, color, description, plate }. */
export function drawVehicle(rng) {
  const body = one(rng, BODY), color = one(rng, COLORS);
  return { body, color, description: `${color} ${body}`, plate: plateFrom(rng) };
}

// [G] What the records really say, picked once when the stop starts. Shares are game values.
const drawRecord = (rng) => {
  const reg = rng();
  const lic = rng();
  const war = rng();
  return {
    name: nameFrom(rng),
    registration: reg < 0.82 ? "valid" : reg < 0.96 ? "expired" : "suspended",
    license: lic < 0.86 ? "valid" : lic < 0.92 ? "expired" : lic < 0.98 ? "suspended" : "none",
    warrant: war < 0.94 ? "none" : war < 0.985 ? "misdemeanor" : "felony",
  };
};

/**
 * One stop as drawn, before the officer has learned anything: the reason, the vehicle (vehicle
 * stops), and the hidden truth (record, stolen, offense, whether the driver will flee, and the roll
 * that decides a warning from a citation). Plain data.
 */
export function createStop({ rng = Math.random, kind = "vehicle", hour = 12 } = {}) {
  const reasons = STOP_REASONS[kind] ?? STOP_REASONS.vehicle;
  const reason = { ...one(rng, reasons) };
  const vehicle = kind === "vehicle" ? drawVehicle(rng) : null;
  const record = drawRecord(rng);
  const stolen = kind === "vehicle" && rng() < 0.015;
  const offense = stolen ? "stolenVehicle"
    : record.warrant === "felony" ? "felonyWarrant"
    : record.warrant === "misdemeanor" ? "misdemeanorWarrant"
    : reason.kind === "investigation" ? "investigation"
    : reason.text === "swerving between lanes" ? "impairedDriving" : "minorTraffic";
  // [G] A driver wanted for a serious matter is likelier to run; a tail light, seldom.
  const fleeChance = offense === "minorTraffic" || offense === "misdemeanorWarrant" || offense === "investigation" ? 0.06 : 0.3;
  return {
    kind, hour, reason, vehicle,
    roll: rng(),
    truth: { ...record, stolen, offense, flee: kind === "vehicle" && rng() < fleeChance },
  };
}

/** What the car computer comes back with. kind: "vehicle" (plate and driver) or "pedestrian" (ID). */
export function recordsCheck(truth, kind = "vehicle") {
  const vehicle = kind === "vehicle";
  const parts = [];
  if (vehicle) parts.push(`registration ${truth.registration}`);
  parts.push(`license ${truth.license}`);
  parts.push(truth.warrant === "none" ? "no warrants" : `${truth.warrant} warrant`);
  if (vehicle && truth.stolen) parts.push("vehicle reported stolen");
  return {
    registration: vehicle ? truth.registration : null, license: truth.license,
    warrant: truth.warrant, stolen: vehicle ? !!truth.stolen : false, summary: parts.join(", "),
  };
}

/**
 * How the stop ends when the driver stays: the most serious finding decides, else the reason and
 * the stop's roll pick between a warning and a citation. Returns { key, text, disposition, radio }.
 */
export function outcomeFor(stop, check) {
  const vehicle = stop.kind === "vehicle";
  const cite = (text, radio) => ({ key: "citation", text, disposition: "Citation issued", radio });
  if (vehicle && check.stolen) return { key: "arrest", text: "Stolen vehicle, driver arrested", disposition: "Arrest made", radio: "The vehicle is reported stolen. Driver under arrest, vehicle being towed." };
  if (check.warrant === "felony") return { key: "arrest", text: "Felony warrant, driver arrested", disposition: "Arrest made", radio: "Felony warrant on the driver. Under arrest, transporting to the station." };
  if (check.warrant === "misdemeanor") return { key: "arrest", text: "Misdemeanor warrant, driver arrested", disposition: "Arrest made", radio: "Misdemeanor warrant on the driver. Under arrest, transporting to the station." };
  if (check.license === "none") return cite(vehicle ? "No license, citation issued, vehicle towed" : "No license, citation issued", vehicle ? "No license on the driver. Citation issued and the vehicle is being towed." : "No license on the driver. Citation issued.");
  if (check.license === "suspended") return cite(vehicle ? "License suspended, citation issued, vehicle towed" : "License suspended, citation issued", vehicle ? "License is suspended. Citation issued and the vehicle is being towed." : "License is suspended. Citation issued.");
  if (vehicle && (check.registration === "expired" || check.registration === "suspended")) {
    return cite(`Registration ${check.registration}, citation issued`, `Registration is ${check.registration}. Citation issued.`);
  }
  const roll = stop.roll ?? 0.5;
  const citeChance = stop.reason.kind === "moving" ? 0.6 : stop.reason.kind === "equipment" || stop.reason.kind === "registration" ? 0.4 : stop.reason.kind === "citation" ? 0.8 : 0;
  if (citeChance > 0 && roll < citeChance) return cite(`Citation issued, ${stop.reason.text}`, "Citation issued. Clearing.");
  if (stop.reason.kind === "warning") return { key: "warning", text: "No action taken", disposition: "Completed", radio: "Spoke with them and cleared." };
  return { key: "warning", text: "Warning given", disposition: "Completed", radio: "Warning given. Clearing." };
}

const nearestCache = new WeakMap();
function nearestBuilding(map) {
  let near = nearestCache.get(map);
  if (!near) {
    const nodes = new Map(map.nodes.map((n) => [n.id, n]));
    const list = map.buildings.filter((b) => b.pos || nodes.has(b.node));
    near = (nodeId) => {
      const n = nodes.get(nodeId);
      if (!n) return null;
      let best = null, bd = Infinity;
      for (const b of list) {
        const p = b.pos ?? nodes.get(b.node);
        const d = Math.hypot(p.x - n.x, p.y - n.y);
        if (d < bd) { bd = d; best = b; }
      }
      return best?.id ?? null;
    };
    nearestCache.set(map, near);
  }
  return near;
}

/**
 * attachTrafficStops: officer-initiated stops. opts: rng, pace (multiplies the gap between
 * automatic stops; below 1 hurries them), auto (false turns the automatic stream off), saved,
 * onFlee({ unit, at, incident, offense, vehicle, reason }, t) called after the stop is closed as
 * "Vehicle fled"; if it returns { denialText }, the officer says that on the radio.
 */
export function attachTrafficStops(dispatch, { rng = Math.random, pace = 1, auto = true, saved = null, onFlee = null } = {}) {
  const map = dispatch.map;
  const stops = new Map(); // incident id -> the stop this module is running
  const returning = new Map(); // unit id -> to building id, for "Available at ..." on arrival
  let now = dispatch.time;
  let nextAt = saved?.nextAt ?? null;

  const between = ([a, b]) => a + rng() * (b - a);
  const placeName = (id) => dispatch.placeOf(id)?.name ?? "the address";

  function randomStreetAddress() {
    const city = census(map);
    const spots = city.districts.flatMap((d) => city.at(d.id, "street"));
    if (!spots.length) return null;
    const spot = spots[Math.min(spots.length - 1, Math.floor(rng() * spots.length))];
    return spot.at ?? nearestBuilding(map)(spot.node);
  }

  const active = () => [...stops.values()].filter((s) => !s.closed).length;

  /** Start a stop on a free unit. Returns the incident id, or null if the unit cannot take it. */
  function start(unitId, t = now, { kind = "vehicle", at = null } = {}) {
    const unit = dispatch.unit(unitId);
    if (!unit || unit.agency !== "police" || unit.incident || !["available", "clear"].includes(unit.status)) return null;
    const address = at ?? randomStreetAddress();
    if (!address || !dispatch.placeOf(address)) return null;
    const stop = createStop({ rng, kind, hour: dispatch.hourAt(t) });
    const fields = {
      stopKind: kind === "vehicle" ? "traffic stop" : "pedestrian stop",
      stopReason: stop.reason.text,
      ...(stop.vehicle ? { vehicle: stop.vehicle.description, plate: stop.vehicle.plate } : {}),
    };
    const incident = dispatch.create(null, { type: kind === "vehicle" ? "trafficStop" : "pedestrianStop", address, priority: 4, patients: 0, ...fields }, t);
    if (!dispatch.assign(incident, unitId, t)) return null;
    dispatch.status(unitId, "enroute", { at: address, t });
    dispatch.drive(unitId, address, { code3: false });
    dispatch.radio({ from: unitId, kind: "status", incident, text: `Out on a ${kind === "vehicle" ? "traffic" : "pedestrian"} stop at ${placeName(address)}, ${stop.reason.text}.` }, t);
    stops.set(incident, {
      incident, unit: unitId, kind, stop, address, phase: "enroute", dueAt: null,
      check: null, outcome: null, closed: false,
    });
    return incident;
  }

  function driveHome(unitId, t) {
    const view = dispatch.unit(unitId);
    if (!view || view.incident || view.status !== "clear") return;
    if (!dispatch.drive(unitId, view.home, { code3: false })) { dispatch.status(unitId, "available", { at: view.home, t }); return; }
    returning.set(unitId, view.home);
  }

  const offArrive = dispatch.onArrive(({ unit, to }, t) => {
    const view = dispatch.unit(unit);
    if (!view) return;
    if (returning.get(unit) === to && !view.incident) {
      returning.delete(unit);
      if (view.status === "clear" || view.status === "assigned") {
        dispatch.status(unit, "available", { at: to, t });
        dispatch.radio({ from: unit, kind: "status", text: `Available at ${placeName(to)}.` }, t);
      }
      return;
    }
    const s = [...stops.values()].find((x) => !x.closed && x.unit === unit && x.phase === "enroute" && x.address === to);
    if (!s) return;
    s.phase = "approach";
    dispatch.status(unit, "onscene", { t });
    s.dueAt = t + between(APPROACH_S);
  });

  function finish(s, t) {
    s.outcome = outcomeFor(s.stop, s.check);
    s.closed = true;
    dispatch.report(s.incident, { outcome: s.outcome.text }, { from: s.unit, t });
    dispatch.radio({ from: s.unit, kind: "report", incident: s.incident, text: s.outcome.radio }, t);
    dispatch.close(s.incident, s.outcome.disposition, t);
    driveHome(s.unit, t);
  }

  function flee(s, t) {
    const plate = s.stop.vehicle?.plate ?? "unknown plate";
    s.outcome = { key: "fled", text: "Vehicle fled during the stop", disposition: "Vehicle fled", radio: `The vehicle is fleeing. Plate ${plate}, ${s.stop.vehicle?.description ?? "unknown vehicle"}.` };
    s.closed = true;
    dispatch.report(s.incident, { outcome: s.outcome.text }, { from: s.unit, t });
    dispatch.radio({ from: s.unit, kind: "report", incident: s.incident, text: s.outcome.radio }, t);
    dispatch.close(s.incident, s.outcome.disposition, t);
    const denied = onFlee?.({ unit: s.unit, at: s.address, incident: s.incident, offense: s.stop.truth.offense, vehicle: s.stop.vehicle, reason: s.stop.reason.text }, t);
    if (denied?.denialText) dispatch.radio({ from: s.unit, kind: "status", incident: s.incident, text: denied.denialText }, t);
    if (!denied?.taken) driveHome(s.unit, t);
  }

  function step(t) {
    now = Math.max(now, t);
    for (const s of [...stops.values()]) {
      if (s.closed || s.phase === "enroute" || s.dueAt == null || s.dueAt > now) continue;
      const inc = dispatch.incidentById(s.incident);
      if (!inc || inc.disposition) { s.closed = true; continue; }
      if (s.phase === "approach") {
        s.phase = "records";
        s.dueAt = now + between(RECORDS_S);
        dispatch.radio({ from: s.unit, kind: "status", incident: s.incident, text: s.kind === "vehicle" ? "Back at the car, running the plate and the license." : "Running the ID." }, now);
      } else if (s.phase === "records") {
        s.check = recordsCheck(s.stop.truth, s.kind);
        s.phase = "deciding";
        s.dueAt = now + between(DECIDE_S);
        dispatch.report(s.incident, { driver: s.stop.truth.name, records: s.check.summary }, { from: s.unit, t: now });
        dispatch.radio({ from: s.unit, kind: "info", incident: s.incident, text: `Records check: ${s.check.summary}.` }, now);
      } else if (s.phase === "deciding") {
        if (s.stop.truth.flee) flee(s, now); else finish(s, now);
      }
    }
    if (!auto) return;
    if (nextAt == null) nextAt = now + between(FIRST_STOP_S) * pace;
    while (now >= nextAt) {
      if (active() < MAX_ACTIVE) {
        const unit = dispatch.units().find((u) => u.agency === "police" && !u.incident && u.status === "available");
        if (unit) start(unit.id, nextAt, { kind: rng() < 0.2 ? "pedestrian" : "vehicle" });
      }
      nextAt += between(START_S) * pace;
    }
  }

  /** What happened at a stop this module ran, or null: no hidden truth, only what was said and filed. */
  function status(incidentId) {
    const s = stops.get(incidentId);
    if (!s) return null;
    return {
      incident: s.incident, unit: s.unit, kind: s.kind, at: s.address, phase: s.phase, closed: s.closed,
      reason: s.stop.reason.text, vehicle: s.stop.vehicle, records: s.check?.summary ?? null,
      outcome: s.outcome ? { key: s.outcome.key, text: s.outcome.text, disposition: s.outcome.disposition } : null,
    };
  }
  const list = () => [...stops.keys()].map(status);

  if (saved) {
    nextAt = saved.nextAt;
    for (const s of saved.stops) stops.set(s.incident, structuredClone(s));
  }
  const save = () => structuredClone({ nextAt, stops: [...stops.values()] });

  return { start, step, status, list, save, dispose() { offArrive(); stops.clear(); returning.clear(); } };
}
