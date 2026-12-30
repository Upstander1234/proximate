// verifyDispatch.mjs: the dispatch core (src/dispatch/core/) on the city map.
// node src/scripts/verifyDispatch.mjs
import { createIncident } from "../incident/incident.js";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch, CORE_STATIONS } from "../dispatch/core/index.js";
import { createDispatchSession } from "../dispatch/session.js";
import { attachCaller } from "../dispatch/caller/index.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const map = gameMap();

const d = createDispatch({ map });
const units = d.units();
check("the roster comes off the map's stations", units.some((u) => u.callsign === "Medic 1" && u.home === "ems-1") && units.some((u) => u.callsign === "Engine 7") && units.every((u) => u.status === "available" && u.pos && u.personnel.length));
check("unit ids are unique", new Set(units.map((u) => u.id)).size === units.length, String(units.length));
const DRIVEN = units.map((u) => u.kind);
const parked = map.buildings.filter((b) => Object.keys(b.vehicles ?? {}).some((k) => !["helicopter", "rescueBoat", "cart"].includes(k)));
check("every station with vehicles that drive is on the books", parked.length > 30 && parked.every((b) => units.some((u) => u.home === b.id)), `${parked.length} stations, ${units.length} units`);
check("every driving vehicle listed is a unit", parked.every((b) => Object.entries(b.vehicles).every(([k, n]) => ["helicopter", "rescueBoat", "cart"].includes(k) || DRIVEN.filter((x, i) => x === k && units[i].home === b.id).length === n)));
const old = createDispatch({ map, stations: CORE_STATIONS });
check("the core stations keep their unit numbers", old.units().every((u) => units.some((x) => x.id === u.id && x.home === u.home)), old.units().map((u) => u.id).join(" "));
const oldId = old.create(null, { type: "fall", address: map.callAddress }, 1);
old.assign(oldId, "medic1", 2);
const topped = createDispatch({ map, saved: JSON.parse(JSON.stringify(old.save())) });
check("a shift saved with fewer stations gets the rest, and keeps what it had", topped.units().length === units.length && topped.unit("medic1").incident === oldId && topped.units().every((u) => u.pos));

const truth = { at: map.callAddress, type: "overdose", scen: "od", caller: { name: "Marcus Webb", phone: "555-0142" } };
const c = d.ring(truth, { t: 1 });
d.answer(c, 4);
check("no view of a call holds the truth", !JSON.stringify(d.call(c)).includes("\"od\"") && d.truth(c).scen === "od");
d.heard(c, { address: map.callAddress }, 12);
const id = d.create(c, { type: "overdose" }, 20);
let inc = d.incidentById(id);
check("an incident takes what the call established and its type's priority", id === "NW-0001" && inc.address === map.callAddress && inc.priority === 1 && inc.status === "pending");
check("an address or type that does not exist is refused", throws(() => d.report(id, { address: "nowhere" })) && throws(() => d.report(id, { type: "nope" })));

const rec = d.recommend(id);
const als = rec.needs.find((n) => n.need === "als");
check("it recommends ALS units with an ETA, best first", als.options.length >= 2 && als.options.every((o) => o.etaS > 0) && als.options[0].score <= als.options[1].score);
check("it does not assign by itself", d.units().every((u) => !u.incident));

check("assigning marks the unit and the incident", d.assign(id, "medic1", 25) && d.unit("medic1").status === "assigned" && d.incidentById(id).status === "assigned");
const other = d.create(null, { type: "fall", address: map.callAddress }, 26);
check("a unit cannot be on two incidents", d.assign(other, "medic1", 27) === false);
check("sending pages it", d.send(id, 30).join() === "medic1" && d.incidentById(id).status === "dispatched" && d.unit("medic1").status === "dispatched");

// The field side: whoever posts the unit's status, the incident follows.
d.step(30);
d.incident.post("unit.status", { id: "medic1", status: "enroute", at: map.callAddress }, 40);
const trip = d.drive("medic1", map.callAddress);
check("it drives the roads", trip.etaS > 10 && trip.distM > 100, JSON.stringify(trip));
let arrived = [], t = 30;
while (!arrived.length && t < 2000) arrived = d.step(t += 5);
const at = d.placeOf(map.callAddress), pos = d.position("medic1");
check("and arrives at the address", arrived[0]?.unit === "medic1" && Math.hypot(pos.x - at.x, pos.y - at.y) < 1, `t=${t}`);
for (const [status, when] of [["onscene", t], ["patientContact", t + 30], ["transporting", t + 300], ["atHospital", t + 600]]) d.status("medic1", status, { t: when });
d.radio({ from: "medic1", kind: "findings", text: "Pinpoint pupils, slow breathing.", info: { breathing: "slow" } }, t + 60);
check("radio is filed with the unit's incident", d.radioLog(id).length === 1);
check("the crew sees what it was told and no truth", d.fieldView("medic1").incident === id && !JSON.stringify(d.fieldView("medic1")).includes("\"scen\""));
d.status("medic1", "clear", { t: t + 900 });
inc = d.incidentById(id);
check("clearing releases the unit and clears the incident", inc.status === "cleared" && !d.unit("medic1").incident && inc.times.cleared === t + 900);

const tl = d.timeline(id).map((x) => x.text);
for (const want of ["Call received", "Call answered", "Location established", `Incident ${id} created`, "Medic 1 assigned", "Medic 1: Dispatched", "Medic 1: Responding", "Medic 1: On scene", "Medic 1: Patient contact", "Medic 1: Transporting", "Medic 1: At hospital", "Medic 1: Returning"]) {
  check(`timeline: ${want}`, tl.some((x) => x.startsWith(want)));
}
check("timeline is in time order", d.timeline(id).every((e, i, a) => !i || a[i - 1].t <= e.t));

const aid = d.mutualAid("ambALS", t);
check("mutual aid joins the roster", d.unit(aid)?.mutualAid === true && d.unit(aid).status === "available");
const edge = map.region?.bounds ?? map.bounds, from = d.unit(aid).pos;
check("and starts at the edge of the map", Math.min(from.x, from.y, edge.width - from.x, edge.height - from.y) <= 500, JSON.stringify(from));
check("from the county line", d.placeOf(d.unit(aid).home)?.name === "the county line", d.unit(aid).home);
d.assign(other, aid, t);
d.close(other, "Caller cancelled", t + 1);
check("closing an incident frees its units", d.incidentById(other).status === "closed" && !d.unit(aid).incident);

const saved = JSON.parse(JSON.stringify(d.incident.snapshot()));
const back = createDispatch({ map, incident: createIncident({ saved }) });
check("a shift restores from a snapshot", back.incidentById(id).status === "cleared" && back.units().length === d.units().length && back.timeline(id).length === d.timeline(id).length);

// The stand-in modules take one call to the scene.
const s = createDispatchSession({ map });
for (let i = 1; i <= 10; i++) s.step(i);
const call = s.dispatch.calls()[0];
s.dispatch.answer(call.id, 10);
// A rattled or unsure caller may need asking again, or have to go and find the number.
let now = 11;
for (let k = 0; k < 8 && !s.dispatch.call(call.id).reported.address; k++) {
  s.caller.say(call.id, "What is the address?", now);
  for (let j = 0; j < 8; j++) s.step(++now);
}
s.caller.say(call.id, "Repeat the address for me.", now);
s.caller.say(call.id, "Tell me what happened.", now);
const n = s.dispatch.create(call.id, {}, now);
s.dispatch.assign(n, "medic1", now);
s.dispatch.send(n, now);
for (let i = now + 1; i < now + 800; i++) s.step(i);
check("a session runs a call from ring to on scene", s.dispatch.incidentById(n).times.onscene != null, s.dispatch.incidentById(n).status);

// A caller still on the line says so and hangs up when a crew walks in, and only at their address.
const h = createDispatch({ map });
attachCaller(h, { rng: () => 0.5 });
const elsewhere = map.buildings.find((b) => b.type === "house" && b.id !== map.callAddress).id;
const waiting = (address) => {
  const call = h.ring({ at: map.callAddress, type: "overdose", scen: "od", caller: { relation: "friend", persona: "calm" } }, { t: h.time });
  h.answer(call);
  const job = h.create(call, { address, type: "overdose" });
  const free = h.units().find((u) => u.kind === "ambALS" && !u.incident).id;
  h.assign(job, free);
  h.send(job);
  h.status(free, "onscene", { at: address });
  return h.call(call);
};
const there = waiting(map.callAddress);
check("the caller hangs up when the crew arrives", there.state === "ended" && there.endedBy === "caller" && there.lines.at(-1).text.startsWith("They're here"));
check("not when the crew went to the wrong address", waiting(elsewhere).state === "active");

// Out of service, and back.
{
  const d = createDispatch({ map });
  const id = d.create(null, { type: "fall", address: map.callAddress }, 1);
  check("a free unit can be taken out of service", d.outOfService("medic2", 2) && d.unit("medic2").status === "unavailable" && !d.outOfService("medic2", 2));
  check("an out of service unit cannot be assigned or recommended", d.assign(id, "medic2", 3) === false && !d.recommend(id).needs.some((n) => n.options.some((o) => o.unit === "medic2")));
  check("put back in quarters it is available", d.inService("medic2", 4) && d.unit("medic2").status === "available" && !d.inService("medic2", 4));
  d.assign(id, "medic2", 5);
  check("a unit on a call stays in service", d.outOfService("medic2", 6) === false && d.unit("medic2").status === "assigned");
}
{
  const s = createDispatchSession({ map, rng: () => 0.5 }), d = s.dispatch;
  const id = d.create(null, { type: "fall", address: map.callAddress }, 1);
  d.assign(id, "medic2", 1);
  d.send(id, 1);
  let t = 1;
  const until = (ok) => { while (!ok() && t < 3000) s.step(++t); return ok(); };
  until(() => d.unit("medic2").status === "enroute");
  for (let i = 0; i < 20; i++) s.step(++t);
  d.unassign(id, "medic2", t);
  for (let i = 0; i < 20; i++) s.step(++t);
  d.outOfService("medic2", t);
  d.inService("medic2", t);
  check("put back while still out it is returning, not available", d.unit("medic2").status === "clear");
  d.outOfService("medic2", t);
  const home = d.unit("medic2").home;
  until(() => d.unit("medic2").at === home && !d.tripOf("medic2"));
  check("taken out on the way home it gets there and stays out", d.unit("medic2").status === "unavailable" && d.unit("medic2").at === home);
  check("and is available once put back", d.inService("medic2", t) && d.unit("medic2").status === "available");
  s.dispose();
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
