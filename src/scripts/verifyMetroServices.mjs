import { newState, nearestAvailable, responseTime, coverage, traumaTriage, travelSeconds } from "../campaign/metro/services.js";
import { bridgeChokepoint, INCIDENT_DURATION } from "../campaign/metro/traffic.js";
import fs from "node:fs";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const unit = (id, type, x, y, extra = {}) => ({ id, type, status: "available", pos: { x, y }, ...extra });
const clear = { weather: {}, events: [] };

const s = newState();
s.units.push(unit("a1", "ambulance", 0, 0), unit("a2", "ambulance", 100, 0));
ok(nearestAvailable(s, { x: 90, y: 0 }, "ambulance").id === "a2", "nearest picks a2");
s.units[1].status = "busy";
ok(nearestAvailable(s, { x: 90, y: 0 }, "ambulance").id === "a1", "busy unit skipped");
ok(nearestAvailable(s, { x: 0, y: 0 }, "engine") === null, "no unit of type");
s.units[1].status = "available";

const near = responseTime(s, { x: 10, y: 0 }, clear), far = responseTime(s, { x: 40, y: 0 }, clear);
ok(far > near, "farther call takes longer");
ok(responseTime(s, { x: 0, y: 0 }, clear) === 0, "zero distance gives 0, not NaN");
ok(responseTime(newState(), { x: 0, y: 0 }, clear) === Infinity, "no ambulance is Infinity");
const long = responseTime(s, { x: 600, y: 0 }, clear);
ok(responseTime(s, { x: 600, y: 0 }, { weather: { rain: true }, events: [] }) > long, "rain slows");
ok(responseTime(s, { x: 600, y: 0 }, { weather: {}, events: ["stadium"] }) > long, "event slows");

// Incident: slows during the window, restored after.
s.incidents.set("residential", { startTick: 10, duration: INCIDENT_DURATION });
s.tick = 5; const before = responseTime(s, { x: 40, y: 0 }, clear);
s.tick = 20; const during = responseTime(s, { x: 40, y: 0 }, clear);
s.tick = 10 + INCIDENT_DURATION; const after = responseTime(s, { x: 40, y: 0 }, clear);
ok(before === far && during > before && after === before, "incident slows only inside its window");

const g = [[0, 0, 0], [0, 0, 0]];
const full = coverage(s, g, 500, 2), one = (s.units[1].status = "busy", coverage(s, g, 500, 2));
ok(full[0][0] === 1 && one[0][0] === 0.5, "coverage drops with a unit out");
s.units[1].status = "available";

ok(bridgeChokepoint(true, 10) === 6 && bridgeChokepoint(false, 10) === 10, "bridge closed cuts speed");

// Triage: hospital position matters; severe patients never get a level 3.
const t = newState();
t.units.push(unit("h1", "hospital", 10, 0, { traumaLevel: 1 }), unit("h2", "hospital", 400, 0, { traumaLevel: 1 }), unit("h3", "hospital", 5, 0, { traumaLevel: 3 }));
const sev = traumaTriage(t, 1, { x: 0, y: 0 }, clear);
ok(sev.hospital.id === "h1", "severe goes to the nearer level 1");
t.units[0].status = "busy"; t.units[1].status = "busy";
ok(traumaTriage(t, 1, { x: 0, y: 0 }, clear) === null, "severe with no level 1/2 in range is null, not level 3");
ok(traumaTriage(t, 4, { x: 0, y: 0 }, clear).hospital.id === "h3", "minor takes the level 3");
const t2 = newState(); t2.units.push(unit("hx", "hospital", 100000, 0, { traumaLevel: 1 }));
ok(traumaTriage(t2, 1, { x: 0, y: 0 }, clear) === null, "level 1 beyond 30 min is null");
ok(travelSeconds(t, clear, 400) > travelSeconds(t, clear, 10), "farther hospital takes longer");

const src = ["services", "traffic"].map((f) => fs.readFileSync(new URL(`../campaign/metro/${f}.js`, import.meta.url), "utf8")).join("");
ok(!/[—–]/.test(src), "no em or en dashes");
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
