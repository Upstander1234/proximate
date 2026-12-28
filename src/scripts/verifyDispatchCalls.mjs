// verifyDispatchCalls.mjs: calls that come out of the city (src/dispatch/generate/).
// node src/scripts/verifyDispatchCalls.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createCallSource, drawCall, callsPerHour, watchWorld } from "../dispatch/generate/calls.js";
import { CALL_TYPES } from "../dispatch/generate/callTypes.js";
import { census, PLACE_TAGS } from "../dispatch/generate/places.js";
import { timesTo, etaFor } from "../dispatch/generate/travel.js";
import { createIncident } from "../incident/incident.js";
import { SCEN } from "../data/scenarios.js";
import { mulberry32 } from "../mapGraph.js";
import { createDispatch, INCIDENT_TYPES } from "../dispatch/core/index.js";
import { attachGenerator } from "../dispatch/generate/index.js";
import { incidentTypeOf } from "../dispatch/generate/callTypes.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const map = gameMap();
const city = census(map);

const missing = Object.keys(SCEN).filter((k) => k !== "baseline" && !CALL_TYPES[k]);
check("every written scenario has a call type", missing.length === 0, missing.join(" "));
const stray = Object.keys(CALL_TYPES).filter((k) => !SCEN[k]);
check("every call type is a written scenario", stray.length === 0, stray.join(" "));
const badTags = Object.values(CALL_TYPES).flatMap((r) => r.places).filter((t) => !PLACE_TAGS.includes(t));
check("every place named is a known tag", badTags.length === 0, badTags.join(" "));
const unplaced = Object.entries(CALL_TYPES).filter(([, r]) => !city.districts.some((d) => r.places.some((t) => city.at(d.id, t).length)));
check("every call type can happen somewhere in the city", unplaced.length === 0, unplaced.map(([k]) => k).join(" "));

const rate = callsPerHour(map, 12);
check("a city of this size takes a few calls an hour", rate > 3 && rate < 15, rate.toFixed(1));
check("fewer calls in the small hours than at midday", callsPerHour(map, 4) < callsPerHour(map, 12) / 2);

const draws = (opts, n = 3000, seed = 5) => {
  const rng = mulberry32(seed);
  return Array.from({ length: n }, () => drawCall(map, rng, opts)).filter(Boolean);
};
const noon = draws({ hour: 13 }), night = draws({ hour: 2 });
const share = (calls, f) => calls.filter(f).length / calls.length;
check("a draw always finds a call", noon.length === 3000 && night.length === 3000);
check("overdoses and fights take a bigger share at night", share(night, (c) => c.nature === "overdose" || c.nature === "assault") > 1.5 * share(noon, (c) => c.nature === "overdose" || c.nature === "assault"));
check("crashes take a bigger share at rush hour", share(draws({ hour: 8 }), (c) => c.nature === "mvc") > share(night, (c) => c.nature === "mvc"));
check("school calls come in school hours", share(noon, (c) => c.place === "school") > share(night, (c) => c.place === "school"));
check("downtown fills up in the day", share(noon, (c) => c.district.id === "midtown") > share(night, (c) => c.district.id === "midtown"));
const hot = share(draws({ hour: 14, weather: "heat" }), (c) => c.scen === "heatStroke");
const mild = share(draws({ hour: 14 }), (c) => c.scen === "heatStroke");
check("heat brings heat stroke", hot > mild, `${hot.toFixed(3)} vs ${mild.toFixed(3)}`);
check("calls spread over the districts", new Set(noon.map((c) => c.district.id)).size >= 14);
const ids = new Set(map.buildings.map((b) => b.id)), nodes = new Set(map.nodes.map((n) => n.id));
check("every call is on the map with an address", noon.every((c) => nodes.has(c.node) && c.address && (c.at === null || ids.has(c.at))));
check("road calls have no building", noon.filter((c) => c.onRoad).every((c) => c.at === null) && noon.some((c) => c.onRoad));

const run = (seed) => {
  const src = createCallSource(map, { seed });
  const all = [];
  for (let t = 0; t <= 6 * 3600; t += 30) all.push(...src.poll(t, { hour: 12, openCalls: all.slice(-4) }));
  return all;
};
const a = run(3), b = run(3), c = run(4);
check("the same seed gives the same shift", JSON.stringify(a) === JSON.stringify(b));
check("another seed gives another", JSON.stringify(a) !== JSON.stringify(c));
check("six hours at midday bring about six hours of calls", a.length > rate * 6 * 0.6 && a.length < rate * 6 * 1.4, String(a.length));
check("calls arrive in order with their own ids", a.every((x, i) => i === 0 || x.atS >= a[i - 1].atS) && new Set(a.map((x) => x.id)).size === a.length);
const paced = createCallSource(map, { seed: 3, pace: 4 }).poll(3600, { hour: 12 });
check("pace multiplies the rate", paced.length > rate * 4 * 0.6, String(paced.length));
const second = createCallSource(map, { seed: 9, pace: 40 });
const crash = { id: "x", scen: "motorcycle", nature: "mvc", at: null, node: map.nodes[0].id, onRoad: true, address: "a road" };
const calls = second.poll(3600, { hour: 8, openCalls: [crash] });
check("a crash in the road gets a second caller", calls.some((x) => x.duplicateOf === "x"));
check("a second caller has their own id", calls.filter((x) => x.duplicateOf).every((x) => x.id !== "x"));

const inc = createIncident();
const heard = [];
watchWorld(inc, map, (x) => heard.push(x));
const house = map.buildings.find((x) => x.type === "house");
inc.post("fire.started", { id: "f1", at: house.id, t0: 0, areaM2: 80, ventM: 4 }, 12);
check("a fire in the world is phoned in", heard.length === 1 && heard[0].nature === "fire" && heard[0].at === house.id);

// Roads.
const from = map.buildings.find((x) => x.id === "ems-1").node, to = map.buildings.find((x) => x.id === "canyon-valley").node;
const clear = etaFor(map, from, to, { hour: 3 }), rush = etaFor(map, from, to, { hour: 17 }), rain = etaFor(map, from, to, { hour: 17, weather: "rain" });
check("a drive across the city takes minutes", clear > 300 && clear < 3000, `${Math.round(clear)} s`);
check("rush hour and rain slow it", rush > clear && rain > rush);
check("lights and siren beat ordinary traffic", etaFor(map, from, to, { hour: 17, emergency: false }) > rush);
const near = timesTo(map, to, { hour: 3 });
check("one search times every unit", near(from) === clear && near(to) === 0);
const closed = new Set(map.edges.filter((e) => e.to === to).map((e) => e.id));
check("a closed road is not driven", etaFor(map, from, to, { closed }) === Infinity);
const t0 = performance.now();
for (let i = 0; i < 50; i++) timesTo(map, map.nodes[i * 37].id);
check("a road search is quick", (performance.now() - t0) / 50 < 20, `${((performance.now() - t0) / 50).toFixed(1)} ms`);
const t1 = performance.now();
for (let i = 0; i < 100; i++) drawCall(map, mulberry32(i), { hour: 12 });
check("drawing a call is quick", (performance.now() - t1) / 100 < 20, `${((performance.now() - t1) / 100).toFixed(1)} ms`);

// Rung into the dispatch core.
const badType = Object.entries(CALL_TYPES).filter(([k, r]) => !INCIDENT_TYPES[incidentTypeOf(k, r.nature)] || incidentTypeOf(k, r.nature) === "other");
check("every case is a CAD incident type", badType.length === 0, badType.map(([k]) => k).join(" "));
const d = createDispatch({ map });
const gen = attachGenerator(d, { rng: mulberry32(2), pace: 4 });
gen.step(1);
check("nothing rings before the shift settles", d.calls().length === 0);
gen.step(3);
check("then the first call rings", d.calls().length === 1 && d.calls()[0].state === "ringing");
for (let t = 4; t <= 3600; t += 1) { d.step(t); gen.step(t); for (const c of d.calls({ open: true })) if (t - c.ringingAt > 60) d.hangUp(c.id, "dispatcher", t); }
const rung = d.calls();
check("an hour brings a steady stream", rung.length > 15 && rung.length < 50, String(rung.length));
const truths = rung.map((c) => d.truth(c.id));
check("every call has a real address, a type and a caller", truths.every((s) => d.placeOf(s.at) && INCIDENT_TYPES[s.type] && s.caller.name && s.caller.relation && s.caller.persona && /^555-01\d\d$/.test(s.caller.phone)));
check("patients are people with a sex, and most with an age", truths.every((s) => s.patient.sex && s.patient.name) && truths.filter((s) => s.patient.age).length > truths.length * 0.6);
check("callers differ", new Set(truths.map((s) => s.caller.persona)).size >= 3);
check("the phone's fix is near the address", truths.filter((s) => s.ali).every((s) => { const p = d.placeOf(s.at); return Math.hypot(s.ali.x - p.x, s.ali.y - p.y) <= s.ali.accuracyM + 1; }));
check("no view of a call holds the truth", rung.every((c) => !("scen" in c) && !JSON.stringify(c).includes("persona")));
const busy = createDispatch({ map });
const flood = attachGenerator(busy, { rng: mulberry32(8), pace: 200 });
for (let t = 0; t <= 300; t++) flood.step(t);
check("unanswered lines fill up and stop", busy.calls().length === 6, String(busy.calls().length));
const world = createDispatch({ map });
const listening = attachGenerator(world, { rng: mulberry32(8) });
world.incident.post("fire.started", { id: "f1", at: house.id, t0: 0, areaM2: 80, ventM: 4 }, 12);
check("a fire in the world rings dispatch", world.calls().length === 1 && world.truth(world.calls()[0].id).type === "fire");
listening.dispose();
world.incident.post("fire.started", { id: "f2", at: house.id, t0: 0, areaM2: 80, ventM: 4 }, 20);
check("and stops when the generator is let go", world.calls().length === 1);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
