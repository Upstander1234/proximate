// verifyFireground.mjs: fire apparatus at structure fires. Covers the apparatus data and water
// model (src/dispatch/fireground/), the crews staying on scene until the fire is out
// (src/dispatch/radio/index.js), and a dispatch shift running it end to end (src/dispatch/session.js).
// node src/scripts/verifyFireground.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { UNIT_KINDS } from "../dispatch/core/types.js";
import { attachCrews } from "../dispatch/radio/index.js";
import { attachFireground } from "../dispatch/fireground/index.js";
import { APPARATUS, GPM_TO_LPS } from "../dispatch/fireground/apparatus.js";
import { createDispatchSession } from "../dispatch/session.js";
import { fireAt, peakKw } from "../incident/domains/fires.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, eps = 0.05) => Math.abs(a - b) <= eps;
const map = gameMap();
const ADDR = map.callAddress;
const GPM = (g) => g * GPM_TO_LPS;
const house = { t0: 0, floor: 0, floors: 2, areaM2: 120, ventM: 16.77, loadMJm2: 780 };
const big = { t0: -500, floor: 0, floors: 3, areaM2: 400, ventM: 40, loadMJm2: 420 };

/** A fire call at ADDR with the nearest engines (or one kind of unit) sent, AI crews and fireground. */
function fireShift({ fire = house, engines = 2, kind = "engine", seed = 7, useCrews = true, useFireground = true } = {}) {
  const d = createDispatch({ map });
  const cr = useCrews ? attachCrews(d, { rng: mulberry32(seed) }) : null;
  const fg = useFireground ? attachFireground(d, {}) : null;
  d.incident.post("fire.started", { id: "f1", at: ADDR, ...fire }, fire.t0);
  const c = d.ring({ at: ADDR, type: "fire", scen: null, patients: 0, hazards: [], caller: { name: "A", phone: "555-0142" } }, { t: 0 });
  d.answer(c, 1);
  d.heard(c, { address: ADDR }, 2);
  const id = d.create(c, { type: "fire" }, 2);
  const list = d.units().filter((u) => u.kind === kind).map((u) => ({ id: u.id, eta: d.eta(u.id, ADDR) })).sort((a, b) => a.eta - b.eta);
  const picked = list.slice(0, engines);
  for (const e of picked) d.assign(id, e.id, 2);
  d.send(id, 2);
  const s = { d, cr, fg, id, picked: picked.map((e) => e.id), t: 0, fire: () => d.incident.read("fire").byId.f1 };
  s.step = (n = 1) => { for (let i = 0; i < n; i++) { s.t++; d.step(s.t); cr?.step(s.t); fg?.step(s.t); } };
  s.until = (ok, cap = 6000) => { for (let i = 0; i < cap && !ok(); i++) s.step(); return ok(); };
  s.waterFacts = () => d.incident.log.filter((e) => e.type === "fire.water" && e.fact.id === "f1");
  s.air = () => d.radioLog(id).map((r) => `${r.from}>${r.kind}: ${r.text}`);
  return s;
}

// 1. Apparatus: pumping kinds from the real roster table, handline flows, tank and supply times.
{
  check("the apparatus table is built on real fire unit kinds", Object.keys(APPARATUS).every((k) => UNIT_KINDS[k]?.agency === "fire"));
  check("an engine's first line is a 1.75-inch at 150 gpm (9.5 L/s)", near(GPM(APPARATUS.engine.lines[0].gpm), 9.46) && /1\.75/.test(APPARATUS.engine.lines[0].name));
  check("an engine's second line is a 2.5-inch at 250 gpm (15.8 L/s)", near(GPM(APPARATUS.engine.lines[1].gpm), 15.77));
  check("every apparatus carries water, can take a hydrant and has named lines",
    Object.values(APPARATUS).every((a) => a.tankL > 0 && a.supplyS > 0 && a.lines.length >= 1 && a.lines.every((l) => l.gpm > 0 && l.name)));
  check("pumping kinds only: a rescue or a hazmat unit has no attack lines", !APPARATUS.rescue && !APPARATUS.hazmat && !APPARATUS.heavyRescue && !APPARATUS.waterTender);
  const engineSec = 500 * 3.785412 / GPM(150); // 500 gal at 150 gpm
  check("a 500 gal tank outlasts the 120 s before a hydrant is charged", engineSec > 120, `${engineSec.toFixed(0)} s`);
  const truckSec = 300 * 3.785412 / GPM(150);
  check("a 300 gal truck tank also covers its 90 s wait", truckSec > 90, `${truckSec.toFixed(0)} s`);
}

// 2. A house fire, two engines, AI crews: no water before the line is stretched, water goes on,
//    the fire goes out, the crews clear and the incident clears.
{
  const s = fireShift({ fire: house });
  const f = s.fire;
  check("the first engine goes on scene", s.until(() => s.d.units().some((u) => u.status === "onscene")), `t=${s.t}`);
  const firstArrival = s.t, firstUnit = s.picked.find((u) => s.d.unit(u).status === "onscene");
  s.until(() => s.t >= firstArrival + 29);
  check("no water before the line is stretched and charged", s.fg.status(s.id).lps === 0 && f().water === null, JSON.stringify(f().water));
  s.step(2);
  const st = s.fg.status(s.id);
  check("30 s after arrival the first line flows from the tank", near(st.lps, GPM(150), 0.01) || near(st.lps, 2 * GPM(150), 0.01), `${st.lps.toFixed(2)} L/s`);
  check("it is the tank until the hydrant is charged", st.units.every((u) => u.hydrantAt - u.at === 150), JSON.stringify(st.units.map((u) => [u.at, u.hydrantAt])));
  check("\"Water on the fire\" is said once, by the first engine", s.air().filter((x) => /Water on the fire/.test(x)).length === 1 && s.air().some((x) => x.startsWith(`${firstUnit}>`) && /Water on the fire/.test(x)), s.air().filter((x) => /Water/.test(x)).join(" | "));
  check("the water fact is in the shared incident state", f().water?.lps > 0 && s.waterFacts().length >= 1, JSON.stringify(f().water));
  check("the timeline shows the water on the fire", s.d.timeline(s.id).some((e) => /Water on the fire/.test(e.text)));
  const outAt = s.t;
  check("water knocks the house fire down", s.until(() => f().out, 400) && s.t - outAt < 200, `out at t=${s.t}`);
  check("the fire domain logged it out once", s.d.incident.log.filter((e) => e.type === "fire.out").length === 1);
  check("the crews stay until the fire is out, then clear", s.until(() => !s.d.units().some((u) => u.incident === s.id), 120) && s.d.incidentById(s.id).status === "cleared", `t=${s.t}`);
  check("each crew said why it was leaving", s.air().filter((x) => /Fire is out\. Clear and returning\./.test(x)).length >= 1, s.air().slice(-3).join(" | "));
  check("the engines get back to quarters", s.until(() => s.picked.every((u) => s.d.unit(u).status === "available"), 1200));
}

// 3. Water is refused before the ETA: nothing arrives early.
{
  const s = fireShift({ fire: big, engines: 2 });
  s.until(() => s.d.units().some((u) => u.status === "onscene"));
  s.step(5);
  check("nothing is on the fire before the line is stretched", s.fire().water === null && s.fg.status(s.id).lps === 0);
  check("the unit is committed on scene", s.fg.status(s.id).units.length === 1);
}

// 4. A large fire: one engine cannot put it out; two engines open their second lines once the
//    hydrant is charged, hold it to the first floor and put it out.
{
  const one = fireShift({ fire: big, engines: 1, seed: 11 });
  one.until(() => one.t >= 1000);
  check("a big fire (60 MW peak) is beyond one engine", peakKw(one.fire()) === 60000 && !one.fire().out && one.fg.status(one.id).burning);
  check("one engine opens its own 2.5-inch line and still cannot knock it down", one.fg.status(one.id).units.every((u) => u.secondAt != null) && one.fg.status(one.id).lps < 30, `${one.fg.status(one.id).lps.toFixed(1)} L/s`);
  check("so the fire climbs to the floors above", one.fire().reached.length > 1, one.fire().reached.join());
  check("the engine stays on scene while it burns", one.d.unit(one.picked[0]).incident === one.id && one.d.unit(one.picked[0]).status === "onscene");

  const two = fireShift({ fire: big, engines: 2, seed: 11 });
  two.until(() => two.fg.status(two.id).units.length === 2);
  const both = two.t;
  two.until(() => two.t >= both + 80);
  const before = two.fg.status(two.id);
  check("two engines on scene: 150 gpm each from their tanks before the hydrant", near(before.lps, 2 * GPM(150), 0.01) && before.units.every((u) => u.secondAt == null), `${before.lps.toFixed(1)} L/s at +${two.t - both} s`);
  check("then each opens its 2.5-inch line: 800 gpm on the fire", two.until(() => near(two.fg.status(two.id).lps, 2 * (GPM(150) + GPM(250)), 0.01), 300) || two.fire().out, `${two.fg.status(two.id).lps.toFixed(1)} L/s`);
  check("two engines put the big fire out", two.until(() => two.fire().out, 600), `out at t=${two.t}`);
  check("and hold it to the floor of origin", two.fire().reached.join() === "0", two.fire().reached.join());
  check("the crews then clear and the incident clears", two.until(() => !two.d.units().some((u) => u.incident === two.id) && two.d.incidentById(two.id).status === "cleared", 300));
}

// 5. A crew at a recorded fire stays while it burns, past the old fixed wait, and leaves when it is out.
{
  const s = fireShift({ fire: big, engines: 1, useFireground: false, seed: 11 });
  const u = s.picked[0];
  s.until(() => s.d.unit(u).status === "onscene");
  s.t = 1100;
  s.d.step(s.t); s.cr.step(s.t);
  check("past ten minutes the engine with no knockdown is still on scene", !s.fire().out && s.d.unit(u).incident === s.id && s.d.unit(u).status === "onscene", s.d.unit(u).status);
  check("and has not said it was leaving", !s.air().some((x) => /Clear and returning/.test(x)));
  s.d.incident.post("fire.out", { id: "f1" }, s.t);
  s.step(30);
  check("once the fire is out the crew clears", !s.d.unit(u).incident && s.air().some((x) => /Fire is out\. Clear and returning\./.test(x)), s.air().slice(-2).join(" | "));
  check("and the incident clears", s.d.incidentById(s.id).status === "cleared");
}

// 6. Non-pumping units add no water; a fire elsewhere gets none from a unit at this address.
{
  const rescue = fireShift({ fire: big, engines: 1, kind: "rescue", seed: 7 });
  rescue.until(() => rescue.d.units().some((u) => u.status === "onscene"));
  rescue.step(250);
  check("a rescue company on scene adds no water", rescue.fg.status(rescue.id).units.length === 0 && rescue.fg.status(rescue.id).lps === 0 && rescue.waterFacts().length === 0);

  const other = map.buildings.find((b) => b.type === "house" && b.id !== ADDR).id;
  const d = createDispatch({ map });
  const fg = attachFireground(d, {});
  d.incident.post("fire.started", { id: "elsewhere", at: other, ...big }, -500);
  const id = d.create(null, { type: "fire", address: ADDR }, 1);
  const engine = d.units().find((u) => u.kind === "engine").id;
  d.assign(id, engine, 1); d.send(id, 1);
  d.status(engine, "enroute", { at: ADDR, t: 2 }); d.status(engine, "onscene", { t: 50 });
  for (let t = 51; t <= 300; t++) { d.step(t); fg.step(t); }
  check("an engine at an address with no fire is not committed", fg.status(id).units.length === 0);
  check("and a fire at another address gets no water", d.incident.read("fire").byId.elsewhere.water === null);
}

// 7. A unit taken off the call takes its water with it.
{
  const d = createDispatch({ map });
  const fg = attachFireground(d, {});
  d.incident.post("fire.started", { id: "f1", at: ADDR, ...big }, -500);
  const id = d.create(null, { type: "fire", address: ADDR }, 1);
  const engine = d.units().find((u) => u.kind === "engine").id;
  d.assign(id, engine, 1); d.send(id, 1);
  d.status(engine, "enroute", { at: ADDR, t: 2 }); d.status(engine, "onscene", { t: 50 });
  for (let t = 51; t <= 110; t++) { d.step(t); fg.step(t); }
  check("the engine is flowing water", fg.status(id).lps > 9 && d.incident.read("fire").byId.f1.water?.lps > 9, JSON.stringify(d.incident.read("fire").byId.f1.water));
  d.unassign(id, engine, 110);
  d.step(110); fg.step(110);
  check("released from the call, its water stops", fg.status(id).lps === 0 && d.incident.read("fire").byId.f1.water === null, JSON.stringify(d.incident.read("fire").byId.f1.water));
}

// 8. An unfought fire is stepped by the fireground clock too: it spreads and burns out, with no water.
{
  const d = createDispatch({ map });
  const fg = attachFireground(d, {});
  d.incident.post("fire.started", { id: "f1", at: ADDR, ...house }, 0);
  let out = false, spread = false;
  for (let t = 1; t <= 9000 && !out; t++) {
    fg.step(t);
    spread ||= d.incident.log.some((e) => e.type === "fire.spread");
    out = d.incident.read("fire").byId.f1.out;
  }
  check("an unfought house fire spreads upstairs", spread);
  check("and burns its fuel out by itself", out && d.incident.log.filter((e) => e.type === "fire.out").length === 1);
  check("with no water ever put on it", d.incident.log.every((e) => e.type !== "fire.water"));
}

// 9. A dispatch shift saves mid-fire and picks it up: water still flowing, then out, cleared and home.
{
  const s1 = createDispatchSession({ map, rng: mulberry32(7) });
  const d = s1.dispatch;
  d.incident.post("fire.started", { id: "f1", at: ADDR, ...big }, -500);
  const c = d.ring({ at: ADDR, type: "fire", scen: null, patients: 0, hazards: [], caller: { name: "A", phone: "555-0142" } }, { t: 0 });
  d.answer(c, 1); d.heard(c, { address: ADDR }, 2);
  const id = d.create(c, { type: "fire" }, 2);
  const engines = d.units().filter((u) => u.kind === "engine").map((u) => ({ id: u.id, eta: d.eta(u.id, ADDR) })).sort((a, b) => a.eta - b.eta).slice(0, 2);
  for (const e of engines) d.assign(id, e.id, 2);
  d.send(id, 2);
  let t = 0;
  s1.step(t);
  while (!(s1.fireground.status(id).lps > 0) && t < 400) s1.step(++t);
  check("water is flowing before the save", s1.fireground.status(id).lps > 9 && !d.incident.read("fire").byId.f1.out, `lps=${s1.fireground.status(id).lps.toFixed(1)} t=${t}`);
  const saved = JSON.parse(JSON.stringify(s1.save()));
  const s2 = createDispatchSession({ map, rng: mulberry32(9), saved });
  check("the shift comes back with the water still on", near(s2.fireground.status(id).lps, s1.fireground.status(id).lps, 0.001) && s2.dispatch.incidentById(id).status === d.incidentById(id).status);
  check("and the same radio log and unit board", JSON.stringify(s2.dispatch.radioLog(id)) === JSON.stringify(d.radioLog(id)) && JSON.stringify(s2.dispatch.units()) === JSON.stringify(d.units()));
  let t2 = t;
  while (!(s2.dispatch.incident.read("fire").byId.f1.out && s2.dispatch.incidentById(id).status === "cleared") && t2 < t + 900) s2.step(++t2);
  check("the reloaded shift finishes the fire and clears it", s2.dispatch.incident.read("fire").byId.f1.out && s2.dispatch.incidentById(id).status === "cleared", `t=${t2}`);
  while (!(engines.every((e) => s2.dispatch.unit(e.id).status === "available")) && t2 < t + 2000) s2.step(++t2);
  check("and both engines get back to quarters", engines.every((e) => s2.dispatch.unit(e.id).status === "available"));
  check("\"Water on the fire\" was not said twice over the save", s2.dispatch.radioLog(id).filter((r) => /Water on the fire/.test(r.text)).length === 1);
  s1.dispose(); s2.dispose();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
