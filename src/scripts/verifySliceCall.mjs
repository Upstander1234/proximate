// verifySliceCall.mjs: dispatch, routing and arrival logic of src/sim3d/call/sliceCall.js
// (no MDT mesh, no audio). node src/scripts/verifySliceCall.mjs
import { NullEngine, Scene } from "@babylonjs/core";
import { createSliceCall } from "../sim3d/call/sliceCall.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const scene = new Scene(new NullEngine());
const call = createSliceCall(scene, { map: SLICE_MAP, scenario: SCEN.od, address: "slice-house1", dispatchAt: 5 });
const st = SLICE_MAP.nodes.find((n) => n.id === "st");
let amb = { x: st.x + 25, y: st.y - 1.8, vx: 0, vy: 0 };
call.update(0.1, 1, amb);
check("available before dispatch time", call.state.phase === "available");
call.update(0.1, 5, amb);
check("dispatched at dispatchAt", call.state.phase === "enroute" && call.state.dispatchedAt === 5);
check("dispatch log quotes the scenario's dispatch lines, not its title", call.log[0].text.includes(SCEN.od.dispatch[0]) && !call.log[0].text.includes("pinpoint"));
call.update(0.1, 8, amb);
check("route goes st -> m0 -> m1 -> e1 -> e2", call.state.routeNodes?.join(",") === "st,m0,m1,e1,e2", call.state.routeNodes?.join(","));
// Driving past the address without stopping is not arrival.
amb = { x: call.target.x + 10, y: call.target.y, vx: 10, vy: 0 };
call.update(0.1, 60, amb);
check("passing at speed is not arrival", call.state.phase === "enroute");
amb = { ...amb, vx: 0 };
call.update(0.1, 61, amb);
check("stopped within 45 m is arrival", call.state.phase === "onScene" && call.state.arrivedAt === 61);
check("arrival logged with response time", /Response 0:56/.test(call.log.at(-1).text), call.log.at(-1).text);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
