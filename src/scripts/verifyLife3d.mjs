// Zero-To-Hero in the 3D city: every 2D place has somewhere to be, the player can
// arrive there, and what they can do there is the campaign's own list and rules.
// Pure Node, no Babylon. Run: node src/scripts/verifyLife3d.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { isWater, REGION_BOUNDS } from "../sim3d/world/maps/region.js";
import { interiorLayout } from "../sim3d/world/interiors.js";
import { LOCATIONS, GEO_ALL, JOBS, OPENING_DAY, weekday } from "../campaign/life.js";
import { roadKm } from "../campaign/transport.js";
import { assignPlaces, placeMap, placeIndex, applyCityGeo, RULES, frameOf } from "../sim3d/life/places3d.js";
import {
  newLifeGame, createLifeClock, enterPlace, placeEntries, startShift3d, firePage, closeCall, tripChoices, takeTrip,
  dueStory, playableCalls, CLOCK_STEP_H, statusChips, nextUp, isLifeSave,
} from "../sim3d/life/lifeWorld.js";
import { PLAYABLE } from "../sim3d/call/scenario3d.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const rng = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();

// ── The place map ─────────────────────────────────────────────────────────
const map = gameMap("city");
const places = assignPlaces(map, LOCATIONS);
const byId = new Map(map.buildings.map((b) => [b.id, b]));
const nodes = new Map(map.nodes.map((n) => [n.id, n]));
const ids = Object.keys(LOCATIONS);

ok(ids.every((id) => places.has(id)), "every Zero-To-Hero place is placed");
ok(ids.every((id) => RULES[id]), "every place has a rule");
ok([...places.values()].every((p) => !p.building || byId.has(p.building)), "every placed building is on the map");
const own = [...places.values()].filter((p) => p.building && !p.with);
const owners = new Map();
for (const p of own) (owners.get(p.building) ?? owners.set(p.building, []).get(p.building)).push(p.id);
const doubled = [...owners.entries()].filter(([, l]) => l.length > 1 && !(l.includes("home") && l.includes("block")));
ok(!doubled.length, `no two places took the same building by accident ${JSON.stringify(doubled)}`);
ok(!places.get("home").building.startsWith("city-") && byId.get(places.get("home").building).type === "house", "home is a house");
ok(places.get("home").building !== map.callAddress, "home is not the overdose call's house");
ok(places.get("block").building === places.get("home").building, "the hallway is in your own building");
ok(places.get("hospital").building === "city-trauma" && places.get("healthED").building === "city-trauma", "the hospital and its ED share a building");
ok(places.get("hospital").display === "Northwood Trauma Center", "a landmark shows its 3D name");
ok(places.get("mall").display === "Northwood Galleria", "the 2D mall is the 3D Galleria, not the park");
ok(places.get("edTechRoom").display === "ED Tech Workroom, Northwood Trauma Center", "a room inside another place names both");
ok(places.get("diner").display === "Corner Diner", "a kit lot takes the 2D name");
const core = [...places.values()].filter((p) => p.building && !p.region).length;
const region = [...places.values()].filter((p) => p.region).length;
const grounds = [...places.values()].filter((p) => p.ground);
const away = [...places.values()].filter((p) => p.away);
ok(core + region + grounds.length + away.length === ids.length, "every place is a building, a ground spot or a trip");
ok(away.every((p) => ["oilRig", "skiArea", "skiPatrolHut", "bigCity", "hometown"].includes(p.id)), `only places with no ground in the region are trips (${away.map((p) => p.id)})`);
for (const p of grounds) {
  ok(!isWater(p.ground.x, p.ground.y, p.ground.r) && p.ground.x > 0 && p.ground.y > 0 && p.ground.x < REGION_BOUNDS.width && p.ground.y < REGION_BOUNDS.height,
    `${p.id} stands on dry land in the region`);
}

// The same map gives the same city.
const again = assignPlaces(gameMap("city"), LOCATIONS);
ok(ids.every((id) => again.get(id).building === places.get(id).building), "assignment is deterministic");

// Labels before the world is drawn.
const inside = placeMap(map, places);
const home = byId.get(places.get("home").building);
ok(home.interior === "residence", "the home gets the residence plan the apartment fit-out needs");
ok(interiorLayout(home.interior, home.footprint, home.floors).local.dx != null, "the residence plan publishes the bedroom split");
ok(byId.get(places.get("diner").building).use === "Corner Diner", "the diner's sign says Corner Diner");
ok(byId.get("city-trauma").name === "Northwood Trauma Center", "landmark names are left alone");
ok(byId.get("school-elementary-tokyo").name === "Alameda Primary School", "a named school is not renamed");
ok(inside.get("city-trauma").length === 4, "four hospital places share the trauma center");

// Where am I.
const index = placeIndex(map, places);
for (const p of places.values()) {
  if (p.away) continue;
  const d = index.door(p.id);
  const at = d && index.at(d.x, d.y);
  if (!at || !at.ids.includes(p.id)) { ok(false, `standing at ${p.id}'s door finds it`); continue; }
  pass++;
}
const hb = frameOf(home, nodes);
const id0 = index.door("home");
const middle = hb.toW(0, 0);
ok(index.at(middle.x, middle.y)?.inside && index.at(middle.x, middle.y).ids.includes("home"), "inside the house is home");
const street = { x: id0.x + (id0.x - hb.pos.x) / Math.hypot(id0.x - hb.pos.x, id0.y - hb.pos.y) * 4, y: id0.y + (id0.y - hb.pos.y) / Math.hypot(id0.x - hb.pos.x, id0.y - hb.pos.y) * 4 };   // further out toward the street
ok(index.at(street.x, street.y) === null, "out in the street is nowhere");
ok(index.nearest(street.x, street.y) === "home", "the nearest place to your doorstep is home");
const hl = hb.toL(id0.x, id0.y);
ok(Math.abs(Math.abs(hl.x) - hb.X - 1.5) < 1e-6 || Math.abs(Math.abs(hl.z) - hb.Z - 1.5) < 1e-6, "home's street spot is 1.5 m off a wall");
// Each street spot stands clear of every building on the map, not in a neighbor.
const allFrames = map.buildings.filter((b) => b.footprint && b.type !== "park").map((b) => ({ id: b.id, f: frameOf(b, nodes) }));
const blocked = [...places.values()].filter((p) => p.building && !p.region).filter((p) => {
  const d = index.door(p.id);
  return allFrames.some(({ id, f }) => { if (id === p.building || Math.hypot(f.pos.x - d.x, f.pos.y - d.y) > 200) return false; const l = f.toL(d.x, d.y); return Math.abs(l.x) < f.X && Math.abs(l.z) < f.Z; });
});
ok(blocked.length === 0, `no street spot is inside another building (${blocked.map((p) => p.id)})`);

// The travel table on the 3D map, and back.
const before = { ...GEO_ALL.diner };
const restore = applyCityGeo(GEO_ALL, places, index);
const dd = index.door("diner");
ok(near(roadKm("home", "diner"), Math.max(0.3, 0.9 * (Math.abs(dd.x - id0.x) + Math.abs(dd.y - id0.y)) / 1000)), "trip distance is the 3D doors' street distance");
restore();
ok(GEO_ALL.diner.x === before.x && GEO_ALL.diner.y === before.y, "the 2D table comes back");

// ── The life runtime ──────────────────────────────────────────────────────
let g = newLifeGame({ path: "university" });
ok(isLifeSave(g) && g.life.location === "home" && g.life.day === OPENING_DAY && g.money === 250, "a new save starts at home on the opening day");
ok(dueStory(g)?.id === "arrival", "the opening scene plays first at home");

// The clock: wall time.
const clock = createLifeClock();
let t = clock.tick(g, CLOCK_STEP_H * 3600 * 0.5);
ok(t === g && clock.banked > 0, "less than a step is banked, not applied");
t = clock.tick(t, 3600 - CLOCK_STEP_H * 3600 * 0.5);
ok(near(t.life.hour, g.life.hour + 1, 1e-6), "an hour of play is an hour of game");
ok(t.life.satiety < g.life.satiety, "and an hour of hunger");

// Arriving on foot.
g = { ...g, life: { ...g.life, hour: 8, seen: { arrival: OPENING_DAY } } };
let r = enterPlace(g, "diner");
ok(r.refused === null && r.g.life.location === "diner" && r.g.life.hour === 8, "walking in is arriving, with no extra time");
r = enterPlace(g, "station");
ok(r.refused && r.g.life.location === "home", `PATROL's station is staff only (${r.refused})`);

// What the diner offers is the hub's list.
g = enterPlace(g, "diner").g;
const eat = placeEntries(g, "diner").find((e) => e.id === "act_eatOut");
ok(eat && eat.reason === null, "eating at the diner is open at 8 AM");
const fed = eat.act({ ...g, life: { ...g.life, satiety: 20 } });
ok(fed.life.satiety > 80 && fed.money === g.money - 12 && fed.life.hour === 9, "eating costs $12 and an hour, as in 2D");
const late = placeEntries({ ...g, life: { ...g.life, hour: 23 } }, "diner").find((e) => e.id === "act_eatOut");
ok(late.reason === "Closed", "and is closed at 11 PM with the campaign's reason");
const homeEntries = placeEntries(g, "home");
ok(homeEntries.some((e) => e.id === "act_shopOnline" && /not in 3D yet/.test(e.reason)), "a screen 3D lacks is listed, greyed, with why");
ok(!homeEntries.some((e) => e.id === "act_jobBoard"), "no job board: jobs are asked about at their own building");
const ask = placeEntries(g, "arena").find((e) => e.id === "apply_eventMedic");
ok(ask && ask.reason, `asking the arena about event medic work is refused without a card (${ask?.reason})`);
const sign = placeEntries(g, "gym").find((e) => e.id === "enroll_firstaid");
ok(sign && sign.reason === null, "First Aid and CPR can be signed up for at the Rec Center");
const signed = sign.act(g);
ok(signed.life.course?.id === "firstaid" && signed.money === g.money - 60, "signing up is the campaign's enrollCourse");

// A shift whose calls play in 3D.
ok(playableCalls("eventMedic").length > 0 && playableCalls("ems911").includes("od"), "event medic and County 911 have 3D calls");
ok(playableCalls("ift").length === 0, "IFT has none yet");
const job = JOBS.eventMedic, day = (() => { let d = g.life.day; while (!job.days.includes(weekday(d))) d++; return d; })();
let w = { ...g, level: "emt", life: { ...g.life, day, hour: job.start, location: "arena", jobs: ["eventMedic"], certs: ["firstaid", "emr", "emt"] } };
const startE = placeEntries(w, "arena").find((e) => e.id === "shift_now");
ok(startE && startE.reason === null, "the shift can be started at the arena at its hour");
w = startShift3d(w, "eventMedic", rng);
ok(w.life.onShift && w.life.onShift.pages.length > 0 && w.life.onShift.pages.every((p) => PLAYABLE.includes(p.scen)), "every page is a 3D-playable call from the job's own list");
ok(w.life.onShift.pages.every((p) => job.calls.includes(p.scen)), "and none comes from outside the job's list");
ok(firePage(w) === w, "no page before its time");
const page = w.life.onShift.pages[0];
w = { ...w, life: { ...w.life, hour: page.t - w.life.day * 24 + 0.01 } };
w = firePage(w);
ok(w.life.pendingCall?.scen === page.scen && w.life.pendingCall.jobId === "eventMedic", "at its time the page becomes the pending call");
const done = closeCall(w, { callHours: 0.5 });
ok(!done.life.pendingCall && done.life.callsRun === (g.life.callsRun || 0) + 1, "closing the call counts it, as in 2D");
const ift = { ...g, level: "emt", life: { ...g.life, day, hour: JOBS.ift.start, location: JOBS.ift.location, jobs: ["ift"] } };
const iftE = placeEntries(ift, JOBS.ift.location).find((e) => e.id === "shift_now");
ok(!JOBS.ift.days.includes(weekday(day)) || (iftE && /not.*3D|3D yet/.test(iftE.reason ?? "")), "an IFT shift says its calls are not in 3D yet");

// Fast travel.
const restore2 = applyCityGeo(GEO_ALL, places, index);
const trips = tripChoices(g, "hospital");
const bus = trips.find((m) => m.mode === "bus");
ok(bus && bus.reason === null && bus.cost === 2, "the bus to the hospital costs the $2 fare");
ok(trips.find((m) => m.mode === "car").reason, "no car, no driving");
const rode = takeTrip(g, "hospital", "bus", rng);
ok(rode.life.location === "hospital" && rode.money === g.money - 2 && rode.life.hour > g.life.hour, "riding takes time and the fare and arrives");
restore2();

// The HUD's lines.
ok(Array.isArray(statusChips(g)), "status chips come from the hub's rules");
ok(nextUp({ ...w, life: { ...w.life } })?.startsWith("On shift"), "the HUD says when you are on shift");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
