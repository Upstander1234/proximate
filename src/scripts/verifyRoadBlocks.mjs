// verifyRoadBlocks.mjs: barricades on closed roads (world/roadBlocks.js, world/roadBlockView.js).
// A closed edge stops traffic at its entrance with a barricade row between the kerbs facing the
// traffic; a building fire closes the street it fronts while it burns and releases it when out;
// the 3D view builds one batched mesh, a ROAD CLOSED board and a flashing lamp per row.
// node src/scripts/verifyRoadBlocks.mjs
import { NullEngine, Scene, Vector3 } from "@babylonjs/core";
import { createIncident } from "../incident/incident.js";
import { closedEdges, bothWays } from "../incident/domains/roads.js";
import { buildRoadGraph, route } from "../sim3d/traffic/traffic.js";
import { roadRuns } from "../sim3d/world/hydrants.js";
import { makeBatch } from "../sim3d/world/detailMesh.js";
import {
  planRoadBlocks, edgeRun, frontEdge, frontEdges, buildingPlace, watchFireClosures,
  barricadePieces, signOf, BARRICADE_COLORS, BLOCK_INSET_M, KERB_CLEAR_M,
} from "../sim3d/world/roadBlocks.js";
import { createRoadBlockView, paintRoadClosed } from "../sim3d/world/roadBlockView.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const sortIds = (a) => [...a].sort().join(",");

// A 3 x 3 grid: Main Street is a 14 m arterial through d-e-f, the rest 9 m local streets.
const MAP = (() => {
  const nodes = [["a", 0, 200], ["b", 200, 200], ["c", 400, 200], ["d", 0, 0], ["e", 200, 0], ["f", 400, 0], ["g", 0, -200], ["h", 200, -200], ["i", 400, -200]]
    .map(([id, x, y]) => ({ id, x, y }));
  const edges = [];
  const road = (from, to, type, name, widthM) => {
    const base = { type, name, speedMph: type === "arterial" ? 30 : 25, ...(widthM ? { widthM } : {}) };
    edges.push({ id: `${from}>${to}`, from, to, ...base }, { id: `${to}>${from}`, from: to, to: from, ...base });
  };
  road("a", "b", "local", "Second Street"); road("b", "c", "local", "Second Street");
  road("d", "e", "arterial", "Main Street", 14); road("e", "f", "arterial", "Main Street", 14);
  road("g", "h", "local", "Third Street"); road("h", "i", "local", "Third Street");
  road("a", "d", "local", "Oak Avenue"); road("d", "g", "local", "Oak Avenue");
  road("b", "e", "local", "Pine Avenue"); road("e", "h", "local", "Pine Avenue");
  road("c", "f", "local", "Elm Avenue"); road("f", "i", "local", "Elm Avenue");
  const buildings = [
    { id: "house1", type: "house", name: "1 Main Street", node: "d", pos: { x: 90, y: 12 } },
    { id: "house1b", type: "house", name: "3 Main Street", node: "d", pos: { x: 100, y: 14 } },
    { id: "house2", type: "house", name: "2 Pine Avenue", node: "e", pos: { x: 200, y: 90 } },
    { id: "corner", type: "business", name: "1 Elm Avenue", node: "c", pos: { x: 410, y: 190 } },
  ];
  return { id: "block-test", nodes, edges, buildings };
})();
const FIRE = { t0: 0, floor: 0, floors: 2, areaM2: 120, ventM: 16, loadMJm2: 420 };
const burn = (incident, id, at, t = 1) => incident.post("fire.started", { id, at, ...FIRE }, t);

// 1. Rows stand at the closed entrances, between the kerbs, facing the traffic they stop.
{
  check("no closed edges, no barricades", planRoadBlocks(MAP, []) .length === 0 && planRoadBlocks(MAP, new Set()).length === 0);
  const runs = roadRuns(MAP);
  const seg = edgeRun(MAP, "b>c", runs);
  check("an edge is found on its undirected road, with its direction", seg && seg.forward === true && seg.run.e.from === "b");
  check("the reverse edge runs against the road", edgeRun(MAP, "c>b", runs)?.forward === false && edgeRun(MAP, "nope>nope", runs) === null);

  const two = planRoadBlocks(MAP, ["b>c", "c>b"]);
  check("a block closed both ways gets a row at each end", two.length === 2 && two.map((r) => r.end).join() === "a,b");
  const atB = two.find((r) => r.from === "b"), atC = two.find((r) => r.from === "c");
  // Junctions b and c: 9 m roads, so a pad of 4.5 + 1 = 5.5 m each end of the 200 m block.
  check("the b-end row stands 2.2 m inside the pad, near the kerb line", near(atB.x, 200 + 5.5 + BLOCK_INSET_M, 1e-9) && near(atB.y, 200, 1e-9), `(${atB.x.toFixed(1)}, ${atB.y})`);
  check("the c-end row stands 2.2 m inside the other end", near(atC.x, 400 - 5.5 - BLOCK_INSET_M, 1e-9) && near(atC.y, 200, 1e-9), `(${atB.x.toFixed(1)}, ${atC.y})`);
  check("each row faces the junction its traffic comes from", near(atB.face.x, -1) && near(atB.face.y, 0) && near(atC.face.x, 1) && near(atC.face.y, 0));
  check("rotY turns the row's +z to its face", near(Math.sin(atB.rotY), -1) && near(Math.cos(atB.rotY), 0) && near(Math.sin(atC.rotY), 1));
  check("a row spans the road less 0.5 m at each kerb", near(atB.cover, 9 - 2 * KERB_CLEAR_M) && atB.width === 9 && atB.units === 4 && atB.edge === "b>c" && atC.edge === "c>b");
  check("rows have stable ids, one per road end", atB.id === "b|c@a" && atC.id === "b|c@b" && new Set(two.map((r) => r.id)).size === 2);

  const oneWay = planRoadBlocks(MAP, ["b>c"]);
  check("a one-way closure blocks only the way in", oneWay.length === 1 && oneWay[0].from === "b" && oneWay[0].edge === "b>c");

  // Both roads out of corner c closed: nobody can drive in at c, so no row stands there.
  const sealed = planRoadBlocks(MAP, ["c>b", "c>f"]);
  check("no row stands at a junction with every road out of it closed", sealed.length === 0, sealed.map((r) => r.id).join(" "));
  const mixed = planRoadBlocks(MAP, ["b>c", "c>b", "c>f"]);
  check("the far end still gets its row", mixed.length === 1 && mixed[0].from === "b" && mixed[0].id === "b|c@a");
  check("a 14 m arterial row spans 13 m in 6 barricade units", (() => { const r = planRoadBlocks(MAP, ["d>e"])[0]; return near(r.cover, 13) && r.units === 6 && near(r.width, 14) && near(r.x, 8 + BLOCK_INSET_M, 1e-9); })());
  check("an unknown edge id is ignored", planRoadBlocks(MAP, ["ghost>edge"]).length === 0);
}

// 2. The pieces of a row: striped rails, steel frame, reflectors, a sign board, all within the road.
{
  const row = planRoadBlocks(MAP, ["d>e"]).at(0); // d end of Main Street, x = 10.2, y = 0
  const pieces = barricadePieces(row);
  const allFinite = pieces.every((p) => p.b && p.b.every(Number.isFinite) && typeof p.c === "string");
  check("every piece is a finite box with a color", allFinite && pieces.every((p) => p.k === "roadblock"));
  const maxX = Math.max(...pieces.map((p) => Math.max(Math.abs(p.b[0]), Math.abs(p.b[1]))));
  const minY = Math.min(...pieces.map((p) => p.b[2])), maxY = Math.max(...pieces.map((p) => p.b[3]));
  const maxZ = Math.max(...pieces.map((p) => Math.abs(p.b[4])), ...pieces.map((p) => Math.abs(p.b[5])));
  check("the whole row fits between the kerbs with the kerb clearance kept", maxX <= row.width / 2 - KERB_CLEAR_M + 0.08 && maxX < row.width / 2, `|x| <= ${maxX.toFixed(2)} of ${(row.width / 2).toFixed(1)}`);
  check("the row stands on the road and is lower than a person", near(minY, 0) && maxY <= 2.0 && maxZ <= 0.45, `y ${minY.toFixed(2)}..${maxY.toFixed(2)}, |z| <= ${maxZ.toFixed(2)}`);
  const stripes = pieces.filter((p) => p.c === BARRICADE_COLORS.orange || p.c === BARRICADE_COLORS.white);
  // Stripes: 6 units x 8 x 3 rails, alternating orange and white, plus the white sign board.
  const orange = pieces.filter((p) => p.c === BARRICADE_COLORS.orange).length, white = pieces.filter((p) => p.c === BARRICADE_COLORS.white).length;
  check("three rails of alternating orange and white stripes on every unit", orange === 72 && white === 73 && stripes.length >= 144, `orange ${orange}, white ${white}`);
  check("the rails are level stripes, orange on the left of each unit", (() => {
    const railsY = [...new Set(stripes.map((p) => +((p.b[2] + p.b[3]) / 2).toFixed(2)))].filter((y) => y < 1.2).sort((a, b) => a - b);
    if (railsY.length !== 3) return false;
    const top = pieces.filter((p) => near((p.b[2] + p.b[3]) / 2, 1.10, 1e-9) && (p.c === BARRICADE_COLORS.orange || p.c === BARRICADE_COLORS.white));
    return top.length === 48 && top[0].c === BARRICADE_COLORS.orange && top[1].c === BARRICADE_COLORS.white && top[2].c === BARRICADE_COLORS.orange;
  })());
  check("amber reflectors face the traffic on the top rail", pieces.filter((p) => p.c === BARRICADE_COLORS.amber).length === 12 && pieces.filter((p) => p.c === BARRICADE_COLORS.amber).every((p) => p.b[4] >= 0.035));
  check("steel uprights and a foot at every unit joint", pieces.filter((p) => p.c === BARRICADE_COLORS.steel && p.b[2] === 0).length === 7 && pieces.filter((p) => p.c === BARRICADE_COLORS.steel && p.b[2] === 0.06).length === 7);
  const sg = signOf(row);
  const board = pieces.find((p) => p.b[2] === 1.22 && p.b[3] === 1.86);
  check("a white sign board stands above the rails, centered", board?.c === BARRICADE_COLORS.white && near((board.b[0] + board.b[1]) / 2, 0) && near(sg.w + 0.12, board.b[1] - board.b[0]) && near(sg.y, 1.54) && sg.h === 0.56);

  // Through detailMesh: the row lands in map coordinates inside the traffic lanes of its block.
  const batch = makeBatch();
  batch.add(pieces, { x: row.x, y: row.y }, row.rotY);
  const list = batch.lists.get("roadblock");
  const n = list.positions.length / 3;
  let inLanes = true;
  for (let i = 0; i < n; i++) {
    const wx = list.positions[3 * i], wz = list.positions[3 * i + 2];
    if (Math.abs(wz - row.y) > 7 || wx < 8 || wx > 192) inLanes = false;
  }
  check("in the map frame the row lies across the lanes, inside the trimmed block", inLanes && n === pieces.length * 24, `${n} vertices`);
  check("the vertex lists are complete (normals, colors, indices)", list.normals.length === 3 * n && list.colors.length === 4 * n && list.indices.length % 3 === 0 && Math.max(...list.indices) < n);
  check("it is one batch: a single material bucket", batch.lists.size === 1 && list.key === "roadblock");
}

// 3. Which street a place fronts.
{
  const p1 = buildingPlace(MAP, "house1");
  check("the front street is the one whose middle is nearest the address", frontEdge(MAP, p1)?.id === "d>e", frontEdge(MAP, p1)?.id);
  check("its both ways are the edges to close", sortIds(frontEdges(MAP, p1)) === "d>e,e>d");
  check("a corner building fronts the street nearer its side", frontEdge(MAP, buildingPlace(MAP, "corner"))?.id === "c>f" && sortIds(frontEdges(MAP, buildingPlace(MAP, "corner"))) === "c>f,f>c");
  check("a building off the grid is not a place", buildingPlace(MAP, "ghost") === null && frontEdges(MAP, { node: "ghost", x: 0, y: 0 }).length === 0);
  check("frontEdges uses bothWays of the map", bothWays(MAP, "d>e").join() === "d>e,e>d");
}

// 4. A closed block sends routes around it.
{
  const g = buildRoadGraph(MAP);
  check("the open block is the direct road d>e", route(g, "d", "e", null).map((r) => r.e.id).join() === "d>e");
  const inc = createIncident();
  const w = watchFireClosures(inc, MAP);
  burn(inc, "fire@house1", "house1", 10);
  const closed = closedEdges(inc);
  check("the fire closes the street it fronts, both ways", closed.has("d>e") && closed.has("e>d") && closed.size === 2, [...closed].join(" "));
  const detour = route(g, "d", "e", closed);
  check("a route through the closed block goes around it", detour && detour.length >= 2 && detour.every((r) => !closed.has(r.e.id)), detour?.map((r) => r.e.id).join(" -> "));
  const back = route(g, "e", "d", closed);
  check("both directions detour", back && back.every((r) => !closed.has(r.e.id)));
  check("one way closed, the other way still drives straight through", route(g, "e", "d", new Set(["d>e"])).map((r) => r.e.id).join() === "e>d");
  check("barricades stand at both entrances of the closed block", planRoadBlocks(MAP, closed).length === 2);
  w.dispose();
}

// 5. Fires hold their street closed while they burn; other causes are kept separate.
{
  const inc = createIncident();
  inc.post("road.closed", { edge: "e>d", by: "traffic:call-7" }, 5);
  const w = watchFireClosures(inc, MAP);
  burn(inc, "fire@house1", "house1", 10);
  check("the fire adds its own cause to the road", JSON.stringify(inc.read("road").closed["e>d"]) === JSON.stringify(["traffic:call-7", "fire:fire@house1"]));
  check("and closes the other way under its cause alone", JSON.stringify(inc.read("road").closed["d>e"]) === JSON.stringify(["fire:fire@house1"]));
  check("the watcher knows the fire it holds", w.status().length === 1 && w.status()[0].fire === "fire@house1");
  inc.post("fire.out", { id: "fire@house1" }, 600);
  check("the fire out releases only the fire's cause", JSON.stringify(inc.read("road").closed) === JSON.stringify({ "e>d": ["traffic:call-7"] }));
  check("police closure alone leaves a one-way row at the e end", planRoadBlocks(MAP, closedEdges(inc)).map((r) => r.id).join() === "d|e@b");
  inc.post("road.opened", { edge: "e>d", by: "traffic:call-7" }, 700);
  check("with every cause gone the road is open", Object.keys(inc.read("road").closed).length === 0 && planRoadBlocks(MAP, closedEdges(inc)).length === 0);

  // Two fires on the same street: the road opens only when the last one is out.
  inc.post("road.closed", { edge: "e>d", by: "traffic:call-7" }, 5); // clean slate below
  for (const e of ["d>e", "e>d"]) inc.post("road.opened", { edge: e }, 6);
  burn(inc, "fire:one", "house1", 10); burn(inc, "fire:two", "house1b", 11);
  check("two fires on one street each hold it", JSON.stringify(inc.read("road").closed["d>e"]) === JSON.stringify(["fire:fire:one", "fire:fire:two"]));
  inc.post("fire.out", { id: "fire:one" }, 300);
  check("the first fire out leaves the street closed for the second", JSON.stringify(inc.read("road").closed["d>e"]) === JSON.stringify(["fire:fire:two"]) && planRoadBlocks(MAP, closedEdges(inc)).length === 2);
  inc.post("fire.out", { id: "fire:two" }, 400);
  check("the second fire out opens the street", Object.keys(inc.read("road").closed).length === 0);
  w.dispose();

  // Fires already burning when the watcher starts, a fire at no known building, and a saved shift.
  const inc2 = createIncident();
  burn(inc2, "fire@house2", "house2", 20);
  const w2 = watchFireClosures(inc2, MAP);
  check("a fire already burning is closed at once", sortIds(Object.keys(inc2.read("road").closed)) === "b>e,e>b" && inc2.read("road").closed["b>e"].join() === "fire:fire@house2");
  const snap = JSON.parse(JSON.stringify(inc2.snapshot()));
  inc2.post("fire.out", { id: "fire@house2" }, 500);
  check("the road opens again after the save was taken", Object.keys(inc2.read("road").closed).length === 0);
  const inc3 = createIncident({ saved: snap });
  check("a reloaded incident still has the street closed", sortIds(Object.keys(inc3.read("road").closed)) === "b>e,e>b");
  const w3 = watchFireClosures(inc3, MAP);
  check("the reloaded watcher does not add its cause twice", inc3.read("road").closed["b>e"].length === 1 && w3.status().length === 1);
  inc3.post("fire.out", { id: "fire@house2" }, 500);
  check("and the reloaded fire clears the road when it goes out", Object.keys(inc3.read("road").closed).length === 0);
  w2.dispose(); w3.dispose();

  const inc4 = createIncident();
  const w4 = watchFireClosures(inc4, MAP, { by: "burn" });
  burn(inc4, "fire@x", "ghost-building", 1);
  check("a fire at no known building closes nothing", Object.keys(inc4.read("road").closed).length === 0 && w4.status().length === 0);
  burn(inc4, "fire@y", "house1", 2);
  check("the closure names the cause it was given", inc4.read("road").closed["d>e"].join() === "burn:fire@y");
  w4.dispose();
  const inc5 = createIncident();
  const w5 = watchFireClosures(inc5, MAP);
  w5.dispose();
  burn(inc5, "fire@z", "house1", 3);
  check("a disposed watcher closes nothing", Object.keys(inc5.read("road").closed).length === 0);
}

// 6. The sign face text.
{
  const calls = [];
  const ctx = new Proxy({ fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "", textBaseline: "" }, {
    get: (t, k) => (k in t ? t[k] : (...a) => calls.push([k, ...a])),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  paintRoadClosed(ctx, 256, 64);
  const text = calls.filter((c) => c[0] === "fillText").map((c) => c[1]);
  const fills = calls.filter((c) => c[0] === "fillRect").length, strokes = calls.filter((c) => c[0] === "strokeRect").length;
  check("the sign reads ROAD CLOSED", text.length === 1 && text[0] === "ROAD CLOSED", text.join("|"));
  check("the sign text has no em or en dash", !/[\u2013\u2014]/.test(text.join("")));
  check("white board with two orange bands, border and lettering", fills === 3 && strokes === 1 && /bold/.test(ctx.font) && ctx.textAlign === "center");
}

// 7. The 3D view: batched mesh, sign facing the traffic, flashing lamps.
{
  // No DOM here: a bare OffscreenCanvas stand-in lets DynamicTexture paint (or fall back cleanly).
  const prev = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; this.style = {}; } getContext() { return new Proxy({}, { get: () => () => {} }); } };
  const engine = new NullEngine(); engine.getRenderWidth = () => 640; engine.getRenderHeight = () => 480;
  const scene = new Scene(engine);
  const inc = createIncident();
  const watcher = watchFireClosures(inc, MAP);
  const view = createRoadBlockView(scene, MAP, inc, { hour: 21 });
  const named = (s) => scene.meshes.filter((m) => /^roadblock_/.test(m.name));
  check("no closed road, no meshes", named(scene).length === 0 && view.state.rows.length === 0);
  burn(inc, "fire@house1", "house1", 10);
  check("a fire puts two rows up on the scene at once", view.state.rows.length === 2 && view.state.closed.join() === "d>e,e>d");
  const batch = named(scene).find((m) => m.name === "roadblock_batch");
  const signs = scene.meshes.filter((m) => m.name === "roadblock_sign");
  const lamps = named(scene).find((m) => m.name === "roadblock_lamps");
  check("the rows are one merged mesh with the toon paint", !!batch && batch.getTotalVertices() > 2000 && batch.material?.name === "roadblock_paint" && batch.material.emissiveColor.r > 0.05, `verts ${batch?.getTotalVertices()}`);
  check("one ROAD CLOSED plane per row", signs.length === 2 && signs.every((m) => m.material?.name === "roadblock_sign"));
  check("one thin-instanced lamp mesh for the rows", !!lamps && lamps.thinInstanceCount === 2);
  const normals = signs.map((m) => {
    m.computeWorldMatrix(true);
    const n = Vector3.TransformNormal(new Vector3(0, 0, -1), m.getWorldMatrix());
    return { x: m.position.x, y: m.position.y, nx: +n.x.toFixed(3), nz: +n.z.toFixed(3) };
  }).sort((a, b) => a.x - b.x);
  check("the d-end board looks west at traffic coming along Main Street", near(normals[0].x, 10.2, 0.2) && near(normals[0].nx, -1, 1e-3) && near(normals[0].nz, 0, 1e-3) && near(normals[0].y, 1.54, 1e-9), JSON.stringify(normals[0]));
  check("the e-end board looks east", near(normals[1].x, 189.8, 0.2) && near(normals[1].nx, 1, 1e-3) && near(normals[1].nz, 0, 1e-3), JSON.stringify(normals[1]));
  check("lamps flash once a second", (() => {
    const mat = lamps.material;
    view.update(1.0); const on = mat.albedoColor.g; view.update(1.5); const off = mat.albedoColor.g; view.update(2.0); const again = mat.albedoColor.g;
    return on > 0.5 && off < 0.2 && near(again, on, 1e-9);
  })());
  inc.post("fire.out", { id: "fire@house1" }, 300);
  check("the fire out takes the barricades down", named(scene).length === 0 && view.state.rows.length === 0);
  inc.post("road.closed", { edge: "b>c", by: "test" }, 310);
  check("a closure from any cause puts up its row", view.state.rows.length === 1 && view.state.rows[0].id === "b|c@a" && scene.meshes.filter((m) => m.name === "roadblock_sign").length === 1);
  inc.post("road.closed", { edge: "c>b", by: "test" }, 311);
  check("closing the other way adds the second row", view.state.rows.length === 2 && named(scene).find((m) => m.name === "roadblock_lamps")?.thinInstanceCount === 2);
  view.dispose(); watcher.dispose();
  check("dispose leaves no barricade meshes behind", named(scene).length === 0);
  scene.dispose(); engine.dispose();

  // By day the paint is not lit from inside.
  const engine2 = new NullEngine();
  const scene2 = new Scene(engine2);
  const incD = createIncident();
  const viewD = createRoadBlockView(scene2, MAP, incD, { hour: 12 });
  incD.post("road.closed", { edge: "d>e", by: "test" }, 1);
  const dayBatch = scene2.meshes.find((m) => m.name === "roadblock_batch");
  check("by day the barricade paint has no glow", !!dayBatch && dayBatch.material.emissiveColor.r === 0);
  viewD.dispose(); scene2.dispose(); engine2.dispose();
  if (prev === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = prev;
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
