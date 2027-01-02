// W106: bus, metro and train are linked to travel, with route, cost and time
// from the road grid and the transit lines instead of straight-line distance.
import { newLife, travel } from "../campaign/life.js";
import { modesFor, roadKm, straightKm, MODES } from "../campaign/transport.js";
import { METRO_LINE, TRAIN_LINE, lineTrip, nearestStation } from "../campaign/transit.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

const g = (hour = 10, day = 3, extra = {}) => ({
  money: 500, fatigue: 0, fitness: 10, stamina: 10, relationships: {},
  life: { ...newLife("workforce"), day, hour, location: "home", transport: {}, ...extra },
});

// Lines have stations and cumulative path distances.
for (const line of [METRO_LINE, TRAIN_LINE]) {
  ok(line.stations.length >= 5, `${line.id} has at least five stations`);
  ok(line.cumulative.length === line.stations.length && line.cumulative.every((v, i) => i === 0 || v > line.cumulative[i - 1]), `${line.id} cumulative path grows`);
}
const trip = lineTrip({ x: 0, y: 0 }, { x: 5.2, y: 0 }, METRO_LINE);
ok(trip.rideKm > 0 && trip.stops >= 1 && trip.fromStation && trip.toStation, "line trip rides between two stations");
ok(trip.km === trip.accessKm + trip.rideKm, "line trip distance is access plus ride");
ok(trip.rideKm >= Math.hypot(trip.toStation.x - trip.fromStation.x, trip.toStation.y - trip.fromStation.y) - 1e-9, "ride follows the line, at least the station gap");
const near = nearestStation(5.2, 0, METRO_LINE);
ok(near.station.id === "industrial", "nearest station picks the closest access");

// Road path beats straight line on a diagonal trip.
ok(roadKm("home", "college") > straightKm("home", "college"), "road km follows the grid, not straight line");
const quiet = g(10);
const modes = modesFor(quiet, "hospital");
const by = Object.fromEntries(modes.map((m) => [m.mode, m]));
ok(by.walk && by.bus && by.metro && by.train && by.bike && by.car, "all six travel modes are offered");
ok(by.bus.route === "road" && by.metro.route === "metro" && by.train.route === "train", "transit modes carry their route type");
ok(by.bus.hours !== by.walk.hours && by.metro.hours !== by.walk.hours && by.train.hours !== by.walk.hours, "walk, bus, metro and train have different times");
ok(by.bus.cost === MODES.bus.fare && by.metro.cost === MODES.metro.fare && by.train.cost === MODES.train.fare, "each mode charges its own fare");
ok(by.metro.stops >= 0 && Number.isFinite(by.metro.rideKm) && Number.isFinite(by.metro.accessKm), "metro carries stops and line distance");
const busHoursIfStraight = straightKm("home", "hospital") / MODES.bus.speed + MODES.bus.wait + MODES.bus.stopWalk;
ok(Math.abs(by.bus.hours - busHoursIfStraight) > 1e-6 && by.bus.hours > busHoursIfStraight, "bus time uses road distance, not straight line");
const metroAt = (hour) => modesFor(g(hour), "hospital").find((m) => m.mode === "metro");
ok(metroAt(3).available === false && metroAt(3).why, "metro is closed overnight with a reason");
ok(metroAt(10).available === true, "metro runs during the day");
const trainAt = (hour) => modesFor(g(hour), "hospital").find((m) => m.mode === "train");
ok(trainAt(23.5).available === false, "trains stop late at night");

// Taking the metro actually changes location, cost and clock, and logs the route.
const before = g(10);
const after = travel(before, "hospital", { mode: "metro" });
ok(after && after !== before, "metro travel returns a new state");
ok(after.life.location === "hospital", "metro travel reaches the destination");
ok(after.money === before.money - MODES.metro.fare, "metro travel charges the metro fare");
ok(after.life.hour > before.life.hour, "metro travel takes time");
const bus = travel(before, "hospital", { mode: "bus" });
ok(bus.money === before.money - MODES.bus.fare && bus.life.hour > before.life.hour, "bus travel charges the bus fare and takes time");

// The old straight-line helper and mode names stay exported for callers.
ok(typeof straightKm === "function" && typeof MODES.metro.wait === "number" && typeof MODES.train.dwell === "number", "mode table carries transit waits and dwell");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
