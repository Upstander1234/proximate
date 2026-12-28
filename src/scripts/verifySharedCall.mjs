// verifySharedCall.mjs: the 3D patient runtime following a shared call (overlay/sharedCall.js):
// what the hands do in 3D lands in the owner's state, and what the owner does shows in 3D.
import { createPatientRuntime } from "../sim3d/call/patientRuntime.js";
import { loadScenario } from "../sim3d/call/scenario3d.js";
import { physio, giveDose } from "../physiology.js";

let pass = 0, fail = 0;
const check = (n, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${n} ${extra}`); } };

const sc = loadScenario("od");
// The owner, as App.jsx is: it holds the state, replaces the object on each tick and steps the engine.
let g = { scen: "od", t: 200, doses: [], given: {}, done: {}, activePatientId: null, phase: "scene", onSceneAt: 200, fired: {}, ...(sc.S.seed?.() ?? {}) };
physio(g);
let arrived = 0;
const host = { state: () => g, set: (k, v) => { g[k] = v; }, arrive: () => { arrived++; } };
const tick = (s = 1) => { for (let i = 0; i < s * 10; i++) { g = { ...g, t: +(g.t + 0.1).toFixed(3) }; physio(g); } };
const rt = createPatientRuntime(sc, { host });

tick(2); rt.update(2);
check("the 3D side reads the owner's vitals", rt.vitals.rr === g.patient._lastVitals.rr && rt.patient === g.patient);
const t0 = g.t; rt.update(5);
check("the 3D side does not step the engine", g.t === t0);
rt.arrive(); rt.arrive();
check("arriving is told to the owner once", arrived === 1);
rt.give("naloxone_in", 4);
check("a 3D dose lands in the owner's state", g.doses.some((d) => d.id === "naloxone_in") && g.given.naloxone_in === 1);
rt.bvm(1, 1, 1);
check("3D bagging lands too", g.doses.some((d) => d.id === "bvm"));
tick(1); rt.stopBvm();
check("and comes off", !g.doses.some((d) => d.id === "bvm") && g.doses.some((d) => d.id === "naloxone_in"));
giveDose(g, { id: "o2nrb", at: g.t });
tick(120); rt.update(1);
check("what the owner does shows in 3D", rt.vitals.rr > 8 && rt.state.doses.some((d) => d.id === "o2nrb"), `rr ${rt.vitals.rr}`);
check("the debrief verdict reads the shared state", !!rt.conclude(sc.S.imps[0])?.truth);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
