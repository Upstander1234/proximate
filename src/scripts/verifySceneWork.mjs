// verifySceneWork.mjs: scene jobs around the patient on a 3D call (call/sceneWork.js).
// Roads close and reopen through the incident; crowd reactions come from existing behaviour;
// witness accounts, evacuation, shelter, escorts and the access route all leave a record.
// node src/scripts/verifySceneWork.mjs
import { createIncident } from "../incident/incident.js";
import { closedEdges } from "../incident/domains/roads.js";
import { buildRoadGraph, route } from "../sim3d/traffic/traffic.js";
import { frontEdges, buildingPlace } from "../sim3d/world/roadBlocks.js";
import { createSceneWork, crowdResponse, SCENE_CAUSES, PERIMETER_RADIUS_M } from "../sim3d/call/sceneWork.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const sortIds = (a) => [...a].sort().join(",");

const MAP = {
  id: "scene-test",
  nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 200, y: 0 }, { id: "c", x: 0, y: 200 }, { id: "d", x: 200, y: 200 }].map((n) => ({ ...n })),
  edges: [
    { id: "a>b", from: "a", to: "b", type: "local", speedMph: 25 },
    { id: "b>a", from: "b", to: "a", type: "local", speedMph: 25 },
    { id: "a>c", from: "a", to: "c", type: "local", speedMph: 25 },
    { id: "c>a", from: "c", to: "a", type: "local", speedMph: 25 },
    { id: "b>d", from: "b", to: "d", type: "local", speedMph: 25 },
    { id: "d>b", from: "d", to: "b", type: "local", speedMph: 25 },
    { id: "c>d", from: "c", to: "d", type: "local", speedMph: 25 },
    { id: "d>c", from: "d", to: "c", type: "local", speedMph: 25 },
  ],
  buildings: [{ id: "house", type: "house", name: "1 Main Street", node: "a", pos: { x: 20, y: 8 } }],
};
const edges = frontEdges(MAP, buildingPlace(MAP, "house"));
check("the scene's street is the existing frontEdges", sortIds(edges) === "a>b,b>a", sortIds(edges));

const notes = [], records = [];
let t = 10;
const incident = createIncident();
const sw = createSceneWork({ incident, edges, now: () => t, note: (x) => notes.push(x), record: (k, extra) => records.push({ t, kind: k, ...extra }) });

// Perimeter
{
  const r = sw.setPerimeter(true);
  check("a perimeter is set and says its radius", r.ok && sw.state.perimeter === true && /perimeter/.test(r.text) && new RegExp(String(PERIMETER_RADIUS_M)).test(r.text));
  check("a second perimeter request is refused", sw.setPerimeter(true).ok === false && sw.state.perimeter === true);
  check("the perimeter appears in the notes and record", notes.some((n) => /perimeter/.test(n)) && records.some((r) => r.kind === "sceneWork" && r.action === "perimeter"));
}

// Traffic diversion and roadblock, through incident roads.
{
  const r = sw.divertTraffic();
  check("traffic diversion closes both ways of the block", r.ok && closedEdges(incident).has("a>b") && closedEdges(incident).has("b>a"));
  check("the closure is held under the scene traffic cause", (incident.read("road").closed["a>b"] ?? []).includes(SCENE_CAUSES.traffic));
  const g = buildRoadGraph(MAP);
  const direct = route(g, "a", "b", closedEdges(incident));
  check("a route around the closed block does not use the closed edge", direct && !direct.some((r) => closedEdges(incident).has(r.e.id)));
  const road = sw.setRoadblock();
  check("a roadblock replaces the diversion cause", road.ok && sw.state.traffic === "roadblock"
    && (incident.read("road").closed["a>b"] ?? []).join() === SCENE_CAUSES.roadblock
    && !(incident.read("road").closed["a>b"] ?? []).includes(SCENE_CAUSES.traffic));
  // A fire closure survives reopening the scene block.
  incident.post("road.closed", { edge: "a>b", by: "fire:x" }, t);
  const open = sw.reopenRoad();
  check("reopening the road clears the scene causes", open.ok && sw.state.traffic === "none" && closedEdges(incident).has("b>a") === false);
  check("reopening leaves the fire's closure in place", closedEdges(incident).has("a>b") && (incident.read("road").closed["a>b"] ?? []).join() === "fire:x");
  check("the road actions are recorded with their result", records.some((r) => r.action === "divertTraffic") && records.some((r) => r.action === "roadblock") && records.some((r) => r.action === "reopenRoad"));
  check("a second reopen is refused when the scene holds no cause", (() => { const i = createIncident(); const s = createSceneWork({ incident: i, edges }); return s.reopenRoad().ok === false; })());
  check("a road closure with no road is refused", createSceneWork({ incident: createIncident(), edges: [] }).divertTraffic().ok === false);
}

// Crowd control from existing behaviour.
{
  check("a willing watcher moves", crowdResponse({ temper: "watcher", trust: 0.7, risk: 0.6, distance: 2 }) === "move");
  check("a wary or low-trust person refuses", crowdResponse({ temper: "watcher", wary: true, trust: 0.8, risk: 0.6, distance: 2 }) === "refuse");
  check("a low-trust person argues", crowdResponse({ temper: "watcher", trust: 0.35, risk: 0.6, distance: 2 }) === "argue");
  check("a minder helps", crowdResponse({ temper: "minder", trust: 0.2, risk: 0.1, distance: 2 }) === "help");
  check("someone far from the scene is not given an order", crowdResponse({ temper: "watcher", distance: 20 }) === "none");
  const r = sw.orderCrowd([
    { id: "p0", temper: "watcher", trust: 0.8, risk: 0.6, distance: 2 },
    { id: "p1", temper: "watcher", trust: 0.35, risk: 0.6, distance: 3 },
    { id: "p2", temper: "filmer", wary: true, distance: 4 },
    { id: "p3", temper: "minder", distance: 2 },
    { id: "p4", temper: "watcher", distance: 30 },
  ], "back");
  const got = Object.fromEntries(r.responses.map((x) => [x.id, x.response]));
  check("an order gives each nearby bystander a move, argue, refuse or help result", r.ok
    && got.p0 === "move" && got.p1 === "argue" && got.p2 === "refuse" && got.p3 === "help" && !("p4" in got));
  check("the crowd order is noted and recorded", sw.state.crowdOrder === "back" && notes.some((n) => /crowd/.test(n)) && records.some((r) => r.action === "crowdBack"));
  const move = sw.orderCrowd([{ id: "p0", temper: "watcher", trust: 0.9, distance: 1 }], "move");
  check("moving a crowd that is pressing in records its own action", move.ok && sw.state.crowdOrder === "move" && records.some((r) => r.action === "crowdMove"));
  check("an order with nobody near is refused", sw.orderCrowd([{ temper: "watcher", distance: 40 }]).ok === false);
}

// Witness, building order, escorts, access route.
{
  const w = sw.interviewWitness({ who: "neighbor", sighting: "He went down by the step about ten minutes ago." });
  check("a witness account is recorded as history", w.ok && sw.state.witnesses.length === 1 && records.some((r) => r.kind === "sceneWork" && r.action === "witness" && r.who === "neighbor" && /ten minutes/.test(r.sighting)));
  check("the witness account appears in the notes", notes.some((n) => /neighbor/.test(n) && /ten minutes/.test(n)));
  check("an empty witness account is refused", sw.interviewWitness({ who: "neighbor", sighting: "  " }).ok === false);
  const evac = sw.orderBuilding("evacuate", { people: 4 });
  check("an evacuation order is sent and recorded", evac.ok && sw.state.buildingOrder === "evacuate" && /4 people/.test(evac.text) && records.some((r) => r.action === "evacuate"));
  const shelter = sw.orderBuilding("shelter", { people: 2 });
  check("a shelter order replaces it and is recorded", shelter.ok && sw.state.buildingOrder === "shelter" && records.some((r) => r.action === "shelter"));
  check("the same building order twice is refused", sw.orderBuilding("shelter").ok === false);
  const ein = sw.escort("in"), eout = sw.escort("out");
  check("escort in and out are both recorded", ein.ok && eout.ok && sw.state.escorts.join() === "in,out" && records.some((r) => r.action === "escortIn") && records.some((r) => r.action === "escortOut"));
  const routeR = sw.pointAccessRoute();
  check("the access route is pointed out and recorded", routeR.ok && sw.state.accessRoute === true && records.some((r) => r.action === "accessRoute"));
  check("the ring actions list covers every scene job", sw.actions.length === 12 && sw.actions.every((a) => a.id && a.label));
  check("the history is kept in order", sw.history.length === records.length && sw.history.every((h, i) => h.action === records[i].action));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
