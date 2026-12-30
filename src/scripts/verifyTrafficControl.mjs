// verifyTrafficControl.mjs: police traffic control and road closures at scenes
// (src/dispatch/police/traffic.js), their effect on routing through the dispatch core, their
// refusal when a block would wall the scene off, and save and reload in a dispatch shift.
// node src/scripts/verifyTrafficControl.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { attachCrews } from "../dispatch/radio/index.js";
import { attachFireground } from "../dispatch/fireground/index.js";
import { attachTrafficControl, needsTraffic } from "../dispatch/police/traffic.js";
import { createDispatchSession } from "../dispatch/session.js";
import { closedEdges, bothWays } from "../incident/domains/roads.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const map = gameMap();
const ADDR = map.callAddress;
const ADDR_NODE = map.buildings.find((b) => b.id === ADDR).node;
const nodeAt = new Map(map.nodes.map((n) => [n.id, n]));
const bigFire = { t0: -500, floor: 0, floors: 3, areaM2: 400, ventM: 40, loadMJm2: 420 };

// 1. Which incidents call for the road to be shut. What was reported only; two-sided.
{
  const rep = (hazards) => ({ reported: { hazards: { value: hazards } } });
  check("a vehicle collision needs the road shut", needsTraffic({ type: "mvc", reported: {} }));
  check("a structure fire needs the road shut", needsTraffic({ type: "fire", reported: {} }));
  check("an overdose does not", !needsTraffic({ type: "overdose", reported: {} }));
  check("a fall with nothing on the road does not", !needsTraffic(rep(["none"])) && !needsTraffic({ type: "fall", reported: {} }));
  check("reported traffic or a fuel spill does, even on a medical call", needsTraffic({ type: "sick", ...rep(["traffic", "fuel"]) }) && needsTraffic({ type: "fall", ...rep("gas leak") }));
  check("no incident, no closure", !needsTraffic(null));
}

/** A dispatch shift with AI crews and traffic control, no call generator. */
function shift({ fire = false, traffic = true, seed = 7 } = {}) {
  const d = createDispatch({ map });
  const cr = attachCrews(d, { rng: mulberry32(seed) });
  const fg = fire ? attachFireground(d, {}) : null;
  const tr = traffic ? attachTrafficControl(d, { rng: mulberry32(seed + 50) }) : null;
  if (fire) d.incident.post("fire.started", { id: "f1", at: ADDR, ...bigFire }, bigFire.t0);
  const s = { d, cr, fg, tr, t: 0 };
  s.call = (type, fields = {}) => {
    const c = d.ring({ at: ADDR, type, scen: null, patients: 0, hazards: [], caller: { name: "A", phone: "555-0142" } }, { t: 0 });
    d.answer(c, 1); d.heard(c, { address: ADDR }, 2);
    return d.create(c, { type, ...fields }, 2);
  };
  s.step = (n = 1) => { for (let i = 0; i < n; i++) { s.t++; d.step(s.t); cr.step(s.t); fg?.step(s.t); tr?.step(s.t); } };
  s.until = (ok, cap = 6000) => { for (let i = 0; i < cap && !ok(); i++) s.step(); return ok(); };
  s.air = (id) => d.radioLog(id).map((r) => `${r.from}>${r.kind}: ${r.text}`);
  return s;
}

// 2. A collision: the officer shuts one block after a short setup, routes leave by another
//    street, the address stays reachable, and the street opens again when the officer clears.
{
  const s = shift(), d = s.d;
  const id = s.call("mvc", { hazards: ["traffic"] });
  const patrol = d.units().filter((u) => u.agency === "police").map((u) => ({ id: u.id, eta: d.eta(u.id, ADDR) })).sort((a, b) => a.eta - b.eta)[0].id;
  // A probe on each street corner by the address, to see the route change around the closed block.
  const corners = map.edges.filter((e) => e.from === ADDR_NODE).map((e) => e.to);
  const before = {};
  for (const n of corners) { d.place("medic2", nodeAt.get(n)); before[n] = d.eta("medic2", ADDR); }
  const elsewhere = new Map(d.units().filter((u) => u.id !== "medic2").map((u) => [u.id, d.eta(u.id, ADDR)]));
  d.assign(id, patrol, 2); d.send(id, 2);
  s.until(() => d.unit(patrol).status === "onscene");
  const onScene = s.t;
  s.step(2);
  check("nothing is shut the moment the officer arrives", closedEdges(d.incident).size === 0 && s.tr.status(id)?.closed === false, JSON.stringify(s.tr.status(id)));
  check("the officer gets no closure on a plain medical call", (() => {
    const o = shift(); const j = o.call("overdose"); const p = o.d.units().find((u) => u.agency === "police").id;
    o.d.assign(j, p, 2); o.d.status(p, "enroute", { at: ADDR, t: 3 }); o.d.status(p, "onscene", { t: 10 }); o.step(120);
    return closedEdges(o.d.incident).size === 0 && o.tr.status(j) === null;
  })());
  check("the block is shut after the setup", s.until(() => closedEdges(d.incident).size > 0) && s.t - onScene >= 25 && s.t - onScene <= 47, `+${s.t - onScene} s`);
  const st = s.tr.status(id);
  const shut = [...closedEdges(d.incident)].sort();
  check("one street, both directions", st.closed && shut.length === 2 && shut.join() === bothWays(map, shut[0]).sort().join(), shut.join(" "));
  check("the closure is filed under this incident's traffic cause", st.by === `traffic:${id}` && d.incident.read("road").closed[shut[0]].includes(`traffic:${id}`));
  check("the officer says so on the radio", s.air(id).some((x) => x.startsWith(`${patrol}>`) && /Traffic control set up at .+\. The street is closed\./.test(x)) && d.timeline(id).some((e) => /Traffic control set up/.test(e.text)), s.air(id).find((x) => /Traffic control/.test(x)));
  // Routing: the corner behind the closed block has to go around it.
  const farEnd = shut[0].split(">").find((n) => n !== ADDR_NODE);
  d.place("medic2", nodeAt.get(farEnd));
  const after = d.eta("medic2", ADDR);
  check("a unit on the far side of the closed block is rerouted and still gets in", before[farEnd] != null && after != null && after > before[farEnd] + 5, `${before[farEnd]?.toFixed(1)} s -> ${after?.toFixed(1)} s`);
  check("a unit already on the scene side is not delayed", (() => { d.place("medic2", nodeAt.get(corners.find((n) => n !== farEnd))); return d.eta("medic2", ADDR) != null; })());
  check("no station or county route that could reach the scene was cut off", [...elsewhere].every(([u, e]) => e == null || d.eta(u, ADDR) != null));
  check("the block stays shut while the officer is on scene", s.until(() => !d.unit(patrol).incident, 600) && s.t - onScene > 60);
  check("the officer releases the block on clearing, and says so", closedEdges(d.incident).size === 0 && s.tr.status(id) === null && s.air(id).some((x) => /Traffic control released at .+\. The street is open\./.test(x)));
  check("the incident is cleared", d.incidentById(id).status === "cleared");
  d.place("medic2", nodeAt.get(farEnd));
  const reopened = d.eta("medic2", ADDR);
  check("the rerouted corner is back near its old time (traffic differs by the hour)", reopened != null && Math.abs(reopened - before[farEnd]) < 2, `${before[farEnd]?.toFixed(1)} s -> ${after?.toFixed(1)} s -> ${reopened?.toFixed(1)} s`);
}

// 3. A fire: the street stays shut while it burns and opens once the fire is out and police clear.
{
  const s = shift({ fire: true }), d = s.d;
  const id = s.call("fire");
  const engines = d.units().filter((u) => u.kind === "engine").map((u) => ({ id: u.id, eta: d.eta(u.id, ADDR) })).sort((a, b) => a.eta - b.eta).slice(0, 2).map((e) => e.id);
  const patrol = d.units().filter((u) => u.agency === "police").map((u) => ({ id: u.id, eta: d.eta(u.id, ADDR) })).sort((a, b) => a.eta - b.eta)[0].id;
  for (const e of engines) d.assign(id, e, 2);
  d.assign(id, patrol, 2);
  d.send(id, 2);
  const fire = () => d.incident.read("fire").byId.f1;
  check("police close the block at the fire", s.until(() => closedEdges(d.incident).size > 0, 400) && s.tr.status(id)?.closed);
  let heldWhileBurning = true;
  while (!fire().out && s.t < 2000) { s.step(); if (!fire().out && closedEdges(d.incident).size === 0) heldWhileBurning = false; }
  check("the fireground puts the fire out", fire().out, `t=${s.t}`);
  check("the street stayed shut the whole time it burned", heldWhileBurning);
  check("after the fire is out the crews clear and the street reopens", s.until(() => closedEdges(d.incident).size === 0 && !d.units().some((u) => u.incident === id), 300) && s.tr.status(id) === null, `t=${s.t}`);
  check("the incident clears", d.incidentById(id).status === "cleared");
}

// 4. An unfought fire keeps the block shut past the old fixed wait; it opens when the fire is out.
{
  const s = shift({ fire: true }), d = s.d;
  const id = s.call("fire");
  const patrol = d.units().filter((u) => u.agency === "police").map((u) => ({ id: u.id, eta: d.eta(u.id, ADDR) })).sort((a, b) => a.eta - b.eta)[0].id;
  d.assign(id, patrol, 2); d.send(id, 2);
  check("the block is shut", s.until(() => closedEdges(d.incident).size > 0, 400));
  s.until(() => s.t >= 900);
  check("after 15 minutes of fire the officer is still holding the block", d.unit(patrol).incident === id && closedEdges(d.incident).size === 2, `${d.unit(patrol).status} at t=${s.t}`);
  d.incident.post("fire.out", { id: "f1" }, s.t);
  check("once the fire is out the officer clears and the street opens", s.until(() => closedEdges(d.incident).size === 0 && !d.unit(patrol).incident, 120) && s.tr.status(id) === null, `t=${s.t}`);
}

// 5. A block that would wall the scene off is refused: the roads go back as they were.
{
  // Learn which street the officer shuts at this address.
  const probe = shift(), pd = probe.d;
  const pj = probe.call("mvc");
  const p1 = pd.units().find((u) => u.agency === "police").id;
  pd.assign(pj, p1, 2); pd.status(p1, "enroute", { at: ADDR, t: 3 }); pd.status(p1, "onscene", { t: 10 });
  for (let t = 11; t <= 90; t++) probe.tr.step(t);
  const front = probe.tr.status(pj)?.edges ?? [];

  // Pre-close every other street at that corner: shutting the front street now would cut the address off.
  const d = createDispatch({ map });
  const tr = attachTrafficControl(d, { rng: () => 0 });
  const pre = [];
  for (const e of map.edges.filter((x) => x.from === ADDR_NODE)) {
    for (const w of bothWays(map, e.id)) if (!front.includes(w) && !pre.includes(w)) { pre.push(w); d.incident.post("road.closed", { edge: w, by: "test" }, 1); }
  }
  const id = d.create(null, { type: "mvc", address: ADDR }, 2);
  const patrol = d.units().find((u) => u.agency === "police").id;
  d.assign(id, patrol, 2); d.status(patrol, "enroute", { at: ADDR, t: 3 }); d.status(patrol, "onscene", { t: 10 });
  for (let t = 11; t <= 120; t++) tr.step(t);
  const posts = () => d.incident.log.filter((e) => e.fact.by === `traffic:${id}`).length;
  const tried = posts();
  check("a closure that would cut the address off is refused", tr.status(id) === null && [...closedEdges(d.incident)].sort().join() === pre.sort().join(), `${closedEdges(d.incident).size} edges, ${pre.length} test edges`);
  check("and nothing is claimed on the radio", !d.radioLog(id).some((r) => /Traffic control set up/.test(r.text)));
  check("the trial closure was posted once and taken straight back", tried === front.length * 2, `${tried} posts for ${front.length} edges`);
  for (let t = 121; t <= 300; t++) tr.step(t);
  check("it is not retried", posts() === tried && tr.status(id) === null);
}

// 6. A dispatch shift saves with the block shut and picks it up, then opens the street.
{
  const s1 = createDispatchSession({ map, rng: mulberry32(7) });
  const d = s1.dispatch;
  const c = d.ring({ at: ADDR, type: "mvc", scen: null, patients: 0, hazards: ["traffic"], caller: { name: "A", phone: "555-0142" } }, { t: 0 });
  d.answer(c, 1); d.heard(c, { address: ADDR, hazards: ["traffic"] }, 2);
  const id = d.create(c, { type: "mvc" }, 2);
  const patrol = d.units().filter((u) => u.agency === "police").map((u) => ({ id: u.id, eta: d.eta(u.id, ADDR) })).sort((a, b) => a.eta - b.eta)[0].id;
  d.assign(id, patrol, 2); d.send(id, 2);
  let t = 0; s1.step(t);
  while (!s1.traffic.status(id)?.closed && t < 400) s1.step(++t);
  check("the block is shut before the save", s1.traffic.status(id)?.closed && closedEdges(d.incident).size === 2, `t=${t}`);
  const s2 = createDispatchSession({ map, rng: mulberry32(9), saved: JSON.parse(JSON.stringify(s1.save())) });
  check("the saved shift comes back with the block still shut", s2.traffic.status(id)?.closed && s2.dispatch.incident.read("road").closed && closedEdges(s2.dispatch.incident).size === 2);
  let t2 = t;
  while (closedEdges(s2.dispatch.incident).size && t2 < t + 900) s2.step(++t2);
  check("the resumed shift opens the street on clearing", closedEdges(s2.dispatch.incident).size === 0 && s2.traffic.status(id) === null && s2.dispatch.incidentById(id).status === "cleared", `t=${t2}`);
  check("with one set-up and one release on the radio", s2.dispatch.radioLog(id).filter((r) => /Traffic control set up/.test(r.text)).length === 1 && s2.dispatch.radioLog(id).filter((r) => /Traffic control released/.test(r.text)).length === 1);
  s1.dispose(); s2.dispose();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
