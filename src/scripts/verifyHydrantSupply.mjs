// verifyHydrantSupply.mjs: hydrants on the kerb (world/hydrants.js) and the fireground's water
// supply from them (dispatch/fireground/): an engine takes the nearest hydrant within hose reach,
// and with none in reach it fights from its tank, runs dry and says so.
// node src/scripts/verifyHydrantSupply.mjs
import { hydrantIndex, nearestHydrant, roadRuns, HYDRANT_REACH_M } from "../sim3d/world/hydrants.js";
import { createDispatch } from "../dispatch/core/index.js";
import { attachFireground } from "../dispatch/fireground/index.js";
import { APPARATUS, GPM_TO_LPS } from "../dispatch/fireground/apparatus.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, eps = 0.05) => Math.abs(a - b) <= eps;
const GPM = (g) => g * GPM_TO_LPS;

// One straight local road (the map's own 9 m default curb to curb) with a fire station at its west
// end, a house near the kerb, and a house set well back with no hydrant inside hose reach.
const W = 9, HALF = W / 2;
const TEST_MAP = {
  id: "hydrant-test", bounds: { width: 400, height: 400 },
  nodes: [{ id: "w", x: 0, y: 0 }, { id: "e", x: 300, y: 0 }],
  edges: [
    { id: "w>e", from: "w", to: "e", type: "local", name: "Test Street", speedMph: 25 },
    { id: "e>w", from: "e", to: "w", type: "local", name: "Test Street", speedMph: 25 },
  ],
  buildings: [
    { id: "fs9", type: "fireStation", name: "Fire Station 9", node: "w", pos: { x: 30, y: 14 }, vehicles: { engine: 1 } },
    { id: "near", type: "house", name: "10 Test Street", node: "e", pos: { x: 150, y: 22 } },
    { id: "far", type: "house", name: "20 Back Lane", node: "w", pos: { x: 150, y: 200 } },
  ],
};

// 1. Hydrants stand at the kerbs: on the sidewalk, just off the curb, spaced down the block.
{
  const idx = hydrantIndex(TEST_MAP);
  check("a block gets hydrants", idx.length >= 3, `${idx.length} hydrants`);
  check("every hydrant stands 0.45 m in from the curb, on the sidewalk",
    idx.every((h) => near(Math.abs(h.y), HALF + 0.45, 0.01)), idx.map((h) => Math.abs(h.y).toFixed(2)).join(" "));
  check("every hydrant is on the block, clear of the junction ends", idx.every((h) => h.x > 7 && h.x < 293));
  check("they alternate sides of the street", new Set(idx.map((h) => Math.sign(h.y))).size === 2);
  const along = idx.map((h) => h.x).sort((a, b) => a - b);
  check("no two hydrants stand closer than 45 m", along.every((x, i) => i === 0 || x - along[i - 1] >= 45), along.map((x) => x.toFixed(0)).join(","));
  check("every hydrant has finite numbers and a kerb width", idx.every((h) => [h.x, h.y, h.z, h.rotY, h.width].every(Number.isFinite) && h.width === W && h.road));
  check("the same map plans the same hydrants", JSON.stringify(hydrantIndex(TEST_MAP)) === JSON.stringify(idx));
  check("the map's hydrant list is made once and kept", hydrantIndex(TEST_MAP) === hydrantIndex(TEST_MAP));
  check("road runs read like buildWorld: one untrimmed run end to end",
    roadRuns(TEST_MAP).length === 1 && roadRuns(TEST_MAP)[0].s0 === 0 && near(roadRuns(TEST_MAP)[0].s1, 300, 0.01));
}

// 2. The nearest hydrant within reach.
{
  const idx = hydrantIndex(TEST_MAP);
  const byHand = idx.map((h) => ({ h, d: Math.hypot(h.x - 150, h.y - 22) })).sort((a, b) => a.d - b.d)[0];
  const found = nearestHydrant(idx, { x: 150, y: 22 }, HYDRANT_REACH_M);
  check("the nearest hydrant inside hose reach is taken", found?.hydrant.id === byHand.h.id && near(found.distM, byHand.d, 1e-9), found ? `${found.distM.toFixed(1)} m` : "none");
  check("the house set back from the road has none in reach", nearestHydrant(idx, { x: 150, y: 200 }, HYDRANT_REACH_M) === null);
  check("without a reach limit the same hydrant is still nearest", nearestHydrant(idx, { x: 150, y: 22 })?.hydrant.id === byHand.h.id);
  check("no hydrants, no answer", nearestHydrant([], { x: 0, y: 0 }, HYDRANT_REACH_M) === null && nearestHydrant(null, { x: 0, y: 0 }) === null);
  check("hose reach is a documented 120 m", HYDRANT_REACH_M === 120);
}

// [A] A two-floor, 400 m2 commercial building well alight (60 MW peak): one 150 gpm line cannot
// put it out, so the tank versus hydrant difference shows.
const FIRE = { t0: -500, floor: 0, floors: 2, areaM2: 400, ventM: 40, loadMJm2: 420 };

// A fire call at `address` with the station's engine sent and on scene at t = 50 s.
function fireShift(address, hydrants = undefined) {
  const d = createDispatch({ map: TEST_MAP });
  const fg = attachFireground(d, hydrants === undefined ? {} : { hydrants });
  d.incident.post("fire.started", { id: "f1", at: address, ...FIRE }, FIRE.t0);
  const id = d.create(null, { type: "fire", address }, 1);
  const engine = d.units().find((u) => u.kind === "engine").id;
  d.assign(id, engine, 1); d.send(id, 1);
  d.status(engine, "enroute", { at: address, t: 2 }); d.status(engine, "onscene", { t: 50 });
  let clock = 50;
  const step = (n = 1) => { for (let i = 0; i < n; i++) { clock++; d.step(clock); fg.step(clock); } };
  const until = (t) => { while (clock < t) step(); };
  const unit = () => fg.status(id).units[0];
  const air = () => d.radioLog(id).map((r) => `${r.from}>${r.kind}: ${r.text}`);
  return { d, fg, id, engine, step, until, unit, air, fire: () => d.incident.read("fire").byId.f1, get clock() { return clock; } };
}

// 3. A hydrant in reach: tank first, hydrant supply at 150 s, then the second line.
{
  const s = fireShift("near");
  const first = GPM(APPARATUS.engine.lines[0].gpm), second = GPM(APPARATUS.engine.lines[1].gpm);
  s.until(79);
  check("no water before the line is stretched", s.fg.status(s.id).lps === 0 && s.unit() !== undefined);
  s.until(81);
  const u = s.unit();
  check("a kerb hydrant inside hose reach is taken", !!u.hydrant && u.hydrant.distM <= HYDRANT_REACH_M, JSON.stringify(u.hydrant));
  check("it is the nearest one, and its road is named", u.hydrant && near(u.hydrant.distM, Math.hypot(150 - u.hydrant.x, 22 - u.hydrant.y), 0.11) && u.hydrant.road === "w|e", JSON.stringify(u.hydrant));
  check("first line flows from the tank at 150 gpm", near(u.lps, first, 0.01), `${u.lps.toFixed(2)} L/s`);
  check("the hydrant is charged 150 s after arrival", u.hydrantAt - u.at === APPARATUS.engine.supplyS, JSON.stringify([u.at, u.hydrantAt]));
  s.until(205);
  check("still only the first line until the second is opened", near(s.unit().lps, first, 0.01), `${s.unit().lps.toFixed(2)} L/s`);
  s.until(225);
  check("supply charged and the second line open: 150 + 250 gpm", near(s.unit().lps, first + second, 0.01), `${s.unit().lps.toFixed(2)} L/s`);
  check("\"Water on the fire\" is said once", s.air().filter((x) => /Water on the fire/.test(x)).length === 1, s.air().filter((x) => /Water/.test(x)).join(" | "));
  check("no dry-tank call while the hydrant feeds it", !s.air().some((x) => /dry/.test(x)));
  // Saved while on the tank, restored, and the supply still comes at the same second.
  const savedD = JSON.parse(JSON.stringify(s.d.save())), savedF = JSON.parse(JSON.stringify(s.fg.save()));
  const d2 = createDispatch({ map: TEST_MAP, saved: savedD }), fg2 = attachFireground(d2, { saved: savedF });
  for (let now = 226; now <= 230; now++) { d2.step(now); fg2.step(now); }
  const back = fg2.status(s.id).units[0];
  check("a reloaded shift keeps the hydrant, its charge time and the flow", back.hydrant?.road === u.hydrant.road && back.hydrantAt === u.hydrantAt && near(back.lps, first + second, 0.01), JSON.stringify([back.hydrantAt, back.lps]));
}

// 4. No hydrant in reach: tank only, dry at 200 s, one radio call, never a second line.
{
  const s = fireShift("far");
  const first = GPM(APPARATUS.engine.lines[0].gpm);
  const dryAt = 50 + 30 + APPARATUS.engine.tankL / first; // on scene + stretch + 500 gal at 150 gpm
  s.until(120);
  let u = s.unit();
  check("no hydrant is recorded for a fire beyond hose reach", u.hydrant === null && u.hydrantAt === null && u.secondAt === null, JSON.stringify(u));
  check("the tank still feeds the first line", near(u.lps, first, 0.01), `${u.lps.toFixed(2)} L/s`);
  s.until(Math.floor(dryAt) - 1);
  check("the tank still has water just before it runs dry", near(s.unit().lps, first, 0.01), `${s.unit().lps.toFixed(2)} L/s at t=${Math.floor(dryAt) - 1}`);
  s.until(Math.floor(dryAt) + 2);
  u = s.unit();
  check("the tank runs dry and the water stops", u.lps === 0 && s.fg.status(s.id).lps === 0, `dry at t=${Math.floor(dryAt)}`);
  check("it never opens a second line without a supply", u.secondAt === null);
  check("it says on the radio that no hydrant is in reach, once", s.air().filter((x) => /no hydrant is in reach/.test(x)).length === 1 && s.air().some((x) => x.startsWith(`${s.engine}>`) && /no hydrant is in reach/.test(x)), s.air().slice(-2).join(" | "));
  check("the fire gets no more water and keeps burning", s.fire().water === null && !s.fire().out);
  s.until(600);
  check("still dry and still burning a few minutes on", s.unit().lps === 0 && !s.fire().out && s.unit().secondAt === null);
  check("the dry call is not repeated", s.air().filter((x) => /no hydrant is in reach/.test(x)).length === 1);
  check("the engine stays on scene with no water to give", s.d.unit(s.engine).status === "onscene" && s.d.unit(s.engine).incident === s.id);

  // A JSON save after the tank ran dry restores as still dry, with no second dry call.
  const savedD = JSON.parse(JSON.stringify(s.d.save())), savedF = JSON.parse(JSON.stringify(s.fg.save()));
  const d2 = createDispatch({ map: TEST_MAP, saved: savedD }), fg2 = attachFireground(d2, { saved: savedF });
  check("reloaded: still no hydrant, still no supply time, still dry", fg2.status(s.id).units[0].hydrant === null && fg2.status(s.id).units[0].hydrantAt === null && fg2.status(s.id).lps === 0);
  for (let now = 601; now <= 620; now++) { d2.step(now); fg2.step(now); }
  check("reloaded: the water stays off and the dry call is not said again", fg2.status(s.id).lps === 0 && d2.radioLog(s.id).filter((r) => /no hydrant is in reach/.test(r.text)).length === 1);
}

// 5. An empty hydrant list models a district with no hydrants at all: the tank is all there is.
{
  const s = fireShift("near", []);
  s.until(120);
  check("with no hydrants on the map the near house is on tank water too", s.unit().hydrant === null && s.unit().hydrantAt === null && near(s.unit().lps, GPM(APPARATUS.engine.lines[0].gpm), 0.01));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
