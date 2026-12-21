// Map and travel regressions from the 2026-12-14 Zero-To-Hero click-test.
import { LOCATIONS, JOBS, GEO_ALL, newLife, visibleLocations } from "../campaign/life.js";
import { GEO, roadKm } from "../campaign/transport.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const ids = Object.keys(LOCATIONS);

// Travel reads the same coordinates the map draws.
for (const id of ids) ok(GEO[id] && GEO_ALL[id], `${id} has coordinates`);
const unknown = roadKm("home", "no_such_place");
const same = ids.filter((id) => id !== "home" && roadKm("home", id) === unknown && (GEO[id]?.x !== GEO.home.x || GEO[id]?.y !== GEO.home.y));
ok(same.length < ids.length * 0.1, `places at the fallback distance: ${same.length} of ${ids.length}`);
ok(new Set(ids.map((id) => roadKm("home", id).toFixed(3))).size > 30, "distances differ across town");

const names = ids.map((id) => LOCATIONS[id].name);
const dup = names.filter((n, i) => names.indexOf(n) !== i);
ok(dup.length === 0, `duplicate names: ${dup.join(", ")}`);
for (const n of ["Fast Food Place", "Family Restaurant", "Fine Dining", "Local shop", "Red Light District Block"]) ok(!names.includes(n), `placeholder name ${n}`);
for (const e of ["Northwood Mountain Resort", "Northwood State Park", "Camp Pinecrest", "The Copper Lantern"]) {
  const job = Object.values(JOBS).find((j) => j.employer === e);
  ok(job && LOCATIONS[job.location].name === e, `${e} is on the map`);
}
const g = { money: 100, relationships: {}, life: newLife() };
ok(!visibleLocations(g).includes("hangout"), "no friend's house without a friend");
ok(visibleLocations({ ...g, relationships: { jo: { friendship: 20 } } }).includes("hangout"), "a friend's house shows with a friend");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
