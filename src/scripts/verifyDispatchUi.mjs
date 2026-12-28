// verifyDispatchUi.mjs: the workstation's pure parts (src/dispatch/ui/view.js and mapView.js).
// node src/scripts/verifyDispatchUi.mjs
import { createDispatchSession } from "../dispatch/session.js";
import { viewOf, clockText, elapsed, reportedText } from "../dispatch/ui/view.js";
import { prepareMap, fitView, createView, toScreen, toWorld, zoomAt, panBy, pick } from "../dispatch/ui/mapView.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const near = (a, b) => Math.abs(a - b) < 1e-6;

const s = createDispatchSession({ rng: () => 0.5 }), d = s.dispatch;
for (let t = 1; t <= 10; t++) s.step(t);
let v = viewOf(d);
check("a ringing line shows with its phone ping", v.live.length >= 1 && v.live[0].state === "ringing" && v.phones.length >= 1);

const call = v.live[0].id;
d.answer(call);
d.heard(call, { address: d.map.callAddress, type: "overdose" });
const id = d.create(call);
v = viewOf(d);
const inc = v.incidents.find((i) => i.id === id);
check("an incident shows where it is, in words", inc.x != null && inc.addressName.length > 0 && inc.typeLabel === "Overdose or poisoning" && inc.waiting);
check("a call with an incident no longer shows as a bare ping", !v.phones.some((p) => p.label === call));

d.assign(id, "medic1");
d.send(id);
// The crew copies and turns out before it rolls.
for (let t = 11; t <= 200 && d.unit("medic1").status !== "enroute"; t++) s.step(t);
v = viewOf(d);
const medic = v.units.find((u) => u.id === "medic1");
check("a driving unit has a route and time left", medic.route?.length > 0 && medic.etaS > 0 && medic.bound.length > 0);
check("no view holds the truth about the patient", !JSON.stringify(v).includes('"scen"') && !JSON.stringify(v).includes('"persona"'));

check("the shift clock runs from its start hour", clockText(14, 3661) === "15:01:01" && clockText(23, 3600, false) === "00:00" && elapsed(75) === "1:15");
check("reported values read in words", reportedText(d, "type", "overdose")[1] === "Overdose or poisoning" && reportedText(d, "address", d.map.callAddress)[1] === inc.addressName);

const prepared = prepareMap(d.map);
check("the map has its streets once each, stations and hospitals", prepared.roads.arterial.length > 500 && prepared.facilities.some((f) => f.type === "hospital") && prepared.facilities.some((f) => f.id === "ems-1"));
const view = createView({ x: 1200, y: 950, scale: 0.5, width: 800, height: 600 });
const [sx, sy] = toScreen(view, 1300, 1050), [wx, wy] = toWorld(view, sx, sy);
check("north is up and screen to world goes back", sx === 450 && sy === 250 && near(wx, 1300) && near(wy, 1050));
const z = zoomAt(view, sx, sy, 2);
check("zooming keeps the point under the pointer", near(toScreen(z, 1300, 1050)[0], sx) && near(toScreen(z, 1300, 1050)[1], sy) && z.scale === 1);
check("dragging moves the map with the hand", near(toScreen(panBy(view, 10, -20), 1300, 1050)[0], sx + 10) && near(toScreen(panBy(view, 10, -20), 1300, 1050)[1], sy - 20));
const all = fitView(prepared.bounds, 800, 600);
check("the whole city fits", toScreen(all, 0, 0).every((n) => n >= 0) && toScreen(all, prepared.bounds.width, prepared.bounds.height).every((n, i) => n <= [800, 600][i]));
const hits = [{ kind: "facility", id: "a", x: 10, y: 10, r: 8 }, { kind: "unit", id: "b", x: 12, y: 10, r: 20 }];
check("a click takes the topmost thing, or nothing", pick(hits, 11, 10).id === "b" && pick(hits, 200, 200) === null);

s.dispose();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
