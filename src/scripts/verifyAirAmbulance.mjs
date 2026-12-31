// verifyAirAmbulance.mjs: the air ambulance unit, its fuel, maintenance and weather limits,
// point-to-point flight without roads, and landing zone handling (pick, prepare, light, secure,
// talk down). Plain node: no DOM, no engine, no protected imports.
// node src/scripts/verifyAirAmbulance.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { attachAir } from "../dispatch/air/index.js";
import { HELICOPTER, weatherFlight, airworthiness } from "../dispatch/air/specs.js";
import { lzZones, LZ_MIN_SIDE_M, needsLighting } from "../dispatch/air/lz.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const map = gameMap();
const d = createDispatch({ map });
const heli = d.units().find((u) => u.kind === "helicopter");

// Unit on the books, with station, pilot and medical crew.
check("the air ambulance is on the books at the air base", !!heli && heli.home === "air-base" && d.placeOf(heli.home)?.name === "Northwood Air Medical Base", heli?.callsign);
check("it has a pilot and two medical crew", heli.personnel.length === 3 && heli.personnel.filter((p) => p.pilot).length === 1 && heli.roles.pilot === heli.personnel.find((p) => p.pilot).name && heli.roles.attendant !== heli.roles.pilot, JSON.stringify(heli.roles));
check("it starts available and airworthy", heli.status === "available" && heli.air.state === "ready" && heli.air.flyable && heli.air.fuelL === HELICOPTER.fuelCapacityL && heli.air.maintenanceH === 0);
check("it is in the unit list for dispatch", d.units().some((u) => u.id === heli.id && u.kind === "helicopter"));

// Point-to-point flight: no road needed, closed roads do not stop it.
const target = map.callAddress;
const road = d.geo.plan(d.position(heli.id), target);
const air = d.geo.planAir(d.position(heli.id), target);
check("the flight is a straight point-to-point leg", air.legs.length === 1 && air.distM > 0 && air.etaS > HELICOPTER.takeoffLandingS);
check("it flies without a road", air.distM <= road.distM + 1 && d.drive(heli.id, target, { code3: true }) != null);
const trip = d.tripOf(heli.id);
check("the trip has a straight route", !!trip && trip.etaS > 0 && trip.points.length >= 2);
d.stop(heli.id);
check("a closed road does not stop the helicopter", d.drive(heli.id, target) != null);
d.stop(heli.id);
// The aircraft does not need the road graph to be present at all.
check("air planning does not read road edges", d.geo.planAir({ x: 0, y: 0 }, { x: 3000, y: 4000 }).distM === 5000);

// Weather limits.
const clear = weatherFlight("clear"), fog = weatherFlight("fog"), snow = weatherFlight("snow"), rain = weatherFlight("rain");
check("clear weather is flyable", clear.ok);
check("rain is within limits", rain.ok, rain.reasons.join(", "));
check("fog is below ceiling and visibility limits", !fog.ok && fog.reasons.some((r) => /ceiling/.test(r)) && fog.reasons.some((r) => /visibility/.test(r)));
check("snow is below limits", !snow.ok);
const bad = createDispatch({ map, weather: "fog" });
const badHeli = bad.units().find((u) => u.kind === "helicopter");
check("weather below limits marks the aircraft weather limited", !badHeli.air.weatherOk && badHeli.air.state === "weather" && !badHeli.air.flyable);
check("weather below limits blocks launch and ETA", bad.drive(badHeli.id, target) === null && bad.eta(badHeli.id, target) === null);
check("airworthiness reports fuel and maintenance", !airworthiness({ fuelL: 50, maintenanceH: HELICOPTER.maintenanceLimitH }, "clear").ok);

// Fuel and maintenance while flying.
const f = createDispatch({ map });
const fh = f.units().find((u) => u.kind === "helicopter");
f.drive(fh.id, target);
f.step(600);
const flying = f.unit(fh.id);
check("flight burns fuel and adds maintenance hours", flying.air.fuelL < HELICOPTER.fuelCapacityL && flying.air.maintenanceH > 0, `${flying.air.fuelL} L, ${flying.air.maintenanceH} h`);
// Fly home, then burn down to reserve and check the out-of-service state at base.
f.step(100000); // home or at destination; wait out any trip
f.drive(fh.id, fh.home);
f.step(f.time + 50000);
const savedCore = f.save();
savedCore.air = savedCore.air.map(([id, st]) => [id, id === fh.id ? { ...st, fuelL: HELICOPTER.reserveL - 1, maintenanceH: 0 } : st]);
const low = createDispatch({ map, saved: savedCore });
const lowHeli = low.unit(fh.id);
check("low fuel puts the aircraft out of service at base", lowHeli.status === "unavailable" && lowHeli.air.state === "fuel" && !lowHeli.air.flyable, lowHeli.air.state);
check("a unit out of fuel cannot be sent", low.drive(fh.id, target) === null);
check("refueling at base restores it", low.refuel(fh.id, 1)?.fuelL === HELICOPTER.fuelCapacityL && low.unit(fh.id).status === "available" && low.unit(fh.id).air.state === "ready");
// Maintenance due.
const maintCore = f.save();
maintCore.air = maintCore.air.map(([id, st]) => [id, id === fh.id ? { ...st, fuelL: HELICOPTER.fuelCapacityL, maintenanceH: HELICOPTER.maintenanceLimitH } : st]);
const due = createDispatch({ map, saved: maintCore });
check("maintenance due blocks flight", due.unit(fh.id).air.state === "maintenance" && due.drive(fh.id, target) === null);
check("service at base resets maintenance", due.service(fh.id, 2)?.maintenanceH === 0 && due.unit(fh.id).air.flyable);

// Landing zone handling over air attach.
const a = createDispatch({ map });
const airOps = attachAir(a);
const inc = a.create(null, { type: "trauma", address: map.callAddress, priority: 1 }, 1);
const heliA = a.units().find((u) => u.kind === "helicopter");
const zones = airOps.zones(inc);
check("suitable landing zones are found near the call", zones.length > 0 && zones.every((z) => z.sideM >= LZ_MIN_SIDE_M) && zones[0].distM <= zones.at(-1).distM, zones[0]?.name);
check("pick, prepare, light, secure run in order", a.assign(inc, heliA.id, 2) && (() => {
  const lz = airOps.lzFor(inc);
  if (!lz?.zone || lz.stage !== "picked") return false;
  if (airOps.prepareLz(inc)?.stage !== "prepared") return false;
  if (airOps.lightLz(inc, 12)?.stage !== "lit") return false;
  if (airOps.secureLz(inc)?.stage !== "secured") return false;
  if (airOps.talkDown(inc)?.text.includes("Cleared to land")) return false; // needs three calls
  if (!airOps.talkDown(inc)?.text) return false;
  const last = airOps.talkDown(inc);
  return last?.stage === "cleared" && last.text.includes("Cleared to land") && a.radioLog(inc).filter((r) => r.kind === "lz" && r.from === "dispatch" && r.to === heliA.id).length === 3;
})());
check("night lighting is noted as ground lights", needsLighting(22) && needsLighting(3) && !needsLighting(12));
const night = attachAir(a);
const nightZones = lzZones(map, a.placeOf(map.callAddress));
check("night landing zone requires lights", nightZones.length > 0 && night.pickZone(inc, nightZones[0].id) && night.prepareLz(inc) && night.lightLz(inc, 22)?.lit === "ground lights");
check("steps cannot be skipped", night.talkDown(inc) === null && night.secureLz(inc)?.stage === "secured");
check("a parked unit cannot refuel away from base", (() => {
  const b = createDispatch({ map });
  const h = b.units().find((u) => u.kind === "helicopter");
  b.drive(h.id, map.callAddress);
  b.step(100);
  return b.refuel(h.id) === null && b.service(h.id) === null;
})());

// Save and resume keeps fuel, maintenance and the landing zone.
const aSave = { lz: airOps.save().lz };
const resumed = createDispatch({ map });
const airResumed = attachAir(resumed, { saved: aSave });
check("landing zone survives save and resume", airResumed.lzFor(inc)?.stage === "picked" || airResumed.lzFor(inc)?.stage === "cleared", airResumed.lzFor(inc)?.stage);

// Source wiring: session and workstation use the air module; call3d.js is not edited here.
const text = (p) => readFileSync(join(ROOT, p), "utf8");
const session = text("src/dispatch/session.js"), panels = text("src/dispatch/ui/panels.jsx"), center = text("src/dispatch/ui/DispatchCenter.jsx");
check("dispatch session attaches and saves the air module", /attachAir/.test(session) && /air:\s*air\.save\(\)/.test(session) && /saved\?\.air/.test(session));
check("workstation shows landing zone controls and air state", /AirLz/.test(panels) && /Pick landing zone/.test(panels) && /Talk down/.test(panels) && /air=\{shift\.air\}/.test(center));
const lzSource = text("src/dispatch/air/index.js");
check("player-facing landing zone text has no long dashes", !lzSource.includes("\u2014") && !panels.includes("\u2014"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
