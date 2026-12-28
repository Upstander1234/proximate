// verifyIncident.mjs: the shared incident state (src/incident/) and the closed roads it gives
// the router. node src/scripts/verifyIncident.mjs
import { createIncident } from "../incident/incident.js";
import { closedEdges, bothWays } from "../incident/domains/roads.js";
import { unitsOf } from "../incident/domains/units.js";
import { inbound } from "../incident/domains/casualties.js";
import { buildRoadGraph, route } from "../sim3d/traffic/traffic.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };

const inc = createIncident();
check("starts with no closed roads, units or casualties", closedEdges(inc).size === 0 && unitsOf(inc).length === 0 && inbound(inc, "h").length === 0);

// Roads: closed by cause.
check("closing changes the state", inc.post("road.closed", { edge: "a", by: "fire" }, 1) === true);
check("the same fact again changes nothing and is not logged", inc.post("road.closed", { edge: "a", by: "fire" }, 2) === false && inc.log.length === 1);
inc.post("road.closed", { edge: "a", by: "police" }, 3);
inc.post("road.opened", { edge: "a", by: "fire" }, 4);
check("a road stays closed while any cause remains", closedEdges(inc).has("a"));
inc.post("road.opened", { edge: "a", by: "police" }, 5);
check("it opens when the last cause goes", !closedEdges(inc).has("a"));

// Listeners: a collapse closes the road and calls fire, without knowing who listens.
const heard = [];
const world = createIncident();
world.on("road", (e, api) => { if (e.type === "road.closed") api.post("unit.status", { id: "engine1", agency: "fire", status: "requested" }, e.t); });
const off = world.on("road", (e) => heard.push(e.type));
world.on("unit.status", (e) => heard.push(e.type));
world.post("road.closed", { edge: "a", by: "collapse" }, 10);
check("a listener's own fact is heard after the one it answered", heard.join(",") === "road.closed,unit.status", heard.join(","));
check("another system reads the result", unitsOf(world, { agency: "fire", status: "requested" }).length === 1);
off();
world.post("road.opened", { edge: "a" }, 11);
check("an undone listener hears nothing more", heard.length === 2);

// Units and casualties.
inc.post("unit.status", { id: "medic1", agency: "ems", status: "enroute", at: "house" }, 0);
inc.post("unit.status", { id: "medic1", status: "onscene" }, 60);
check("a status change keeps agency and place", unitsOf(inc, { id: "medic1" })[0].agency === "ems" && unitsOf(inc, { id: "medic1" })[0].at === "house");
check("unknown facts, statuses and casualties are refused", throws(() => inc.post("fire.lit", {})) && throws(() => inc.post("unit.status", { id: "medic1", status: "lunch" })) && throws(() => inc.post("casualty.aboard", { id: "nobody", unit: "medic1" })));
inc.post("casualty.found", { id: "p1", at: "house", scen: "od" }, 61);
inc.post("casualty.aboard", { id: "p1", unit: "medic1" }, 300);
inc.post("casualty.bound", { id: "p1", hospital: "general" }, 310);
check("a hospital sees who is coming", inbound(inc, "general").length === 1 && inbound(inc, "other").length === 0);
inc.post("casualty.delivered", { id: "p1" }, 600);
check("and no longer once they are there", inbound(inc, "general").length === 0);

// Saving and restoring.
const saved = JSON.parse(JSON.stringify(inc.snapshot()));
const back = createIncident({ saved });
check("a snapshot restores through JSON", JSON.stringify(back.snapshot()) === JSON.stringify(saved));
back.post("road.closed", { edge: "z", by: "fire" }, 700);
check("a restored incident carries on without touching the save", back.log.at(-1).seq === saved.seq + 1 && !saved.data.road.closed.z);
check("a snapshot of another version is ignored", createIncident({ saved: { ...saved, version: 0 } }).log.length === 0);

// The router goes round closed roads.
const g = buildRoadGraph(SLICE_MAP);
const names = (p) => p?.map((r) => r.e.id).join(",") ?? null;
const open = route(g, "m1", "m2");
check("open: straight along Main Street", names(open) === "m1>m2", names(open));
check("both directions of a segment are found", bothWays(SLICE_MAP, "m1>m2").sort().join(",") === "m1>m2,m2>m1");
const city = createIncident();
for (const edge of bothWays(SLICE_MAP, "m1>m2")) city.post("road.closed", { edge, by: "collapse" });
const round = route(g, "m1", "m2", closedEdges(city));
check("closed: round by Elm Street and Oak Lane", names(round) === "m1>e1,e1>o1,o1>m2", names(round));
for (const edge of bothWays(SLICE_MAP, "m2>h1")) city.post("road.closed", { edge, by: "fire" });
check("cut off: no route", route(g, "m1", "h2", closedEdges(city)) === null);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
