// verifyCallSave.mjs: saving and resuming a 3D call in progress (W044).
// Pure checks over the saved shape in browser storage, the sim clock, call state, cot, stair chair,
// pileup care state and equipment state; plus source wiring for the call scene, the physiology
// session copy and the Resume call / Start new call prompt. It imports no protected physiology.
import { CALL_SAVE_KEY, CALL_SAVE_VERSION, loadCallSave, keepCallSave, dropCallSave, makeCallSave, validCallSave,
  snapshotPileup, restorePileup, restoreCallState, restoreCot, restoreStairChair, restoreKitState } from "../sim3d/call/callSave.js";
import { createSimClock } from "../call/simClock.js";
import { createStretcher } from "../sim3d/equipment/stretcher.js";
import { createStairChair } from "../sim3d/equipment/stairChair.js";
import { createStairChairCall } from "../sim3d/equipment/stairChairCall.js";
import { createPileupPatients } from "../sim3d/call/pileupPatients.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

let pass = 0, fail = 0;
const ok = (n, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// Storage: plain JSON in the browser's localStorage, its own key, valid shape only.
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
const core = { scen: "od", params: { scen: "od", partner: "partner", crewRole: "driver" }, clock: 123.4,
  call: { state: { phase: "onScene", t: 123.4 }, log: [{ t: 1, text: "Dispatched." }] } };
const made = makeCallSave(core, 1700000000000);
ok("a call save is plain JSON with a version", made.version === CALL_SAVE_VERSION && JSON.parse(JSON.stringify(made)).clock === 123.4);
ok("the saved shape validates", validCallSave(made) && !validCallSave({ ...made, version: 0 }) && !validCallSave(null));
ok("kept in browser storage under its own key", keepCallSave(made) && CALL_SAVE_KEY === "proximate_3d_call" && store.has(CALL_SAVE_KEY));
const loaded = loadCallSave();
ok("loads back the same clock and scenario", loaded && loaded.clock === 123.4 && loaded.scen === "od" && loaded.savedAt === 1700000000000);
store.set(CALL_SAVE_KEY, JSON.stringify({ ...made, version: 99 }));
ok("a save from another version is refused", loadCallSave() === null);
dropCallSave();
ok("dropping removes the saved call", !store.has(CALL_SAVE_KEY) && loadCallSave() === null);

// Clock: resume at the saved time and carry on from there.
const clock = createSimClock({ step: 0.1 });
clock.advance(0.8); clock.advance(0.8);
ok("the clock advances before saving", Math.abs(clock.simTime - 1.6) < 1e-6);
clock.setTime(123.4);
ok("the clock jumps to the saved time", clock.simTime === 123.4);
clock.advance(0.1);
ok("and carries on from the saved time", Math.abs(clock.simTime - 123.5) < 1e-6, String(clock.simTime));

// Call state and log.
const call = { state: { phase: "available", dispatchedAt: null, arrivedAt: null, routeNodes: null, dispatchAt: Infinity }, log: [] };
restoreCallState(call, { state: { phase: "onScene", dispatchedAt: 10, arrivedAt: 55, routeNodes: ["a", "b"], dispatchAt: 8 }, log: [{ t: 10, text: "Dispatched." }] });
ok("call phase, times, route and log come back", call.state.phase === "onScene" && call.state.arrivedAt === 55 && call.state.routeNodes.length === 2 && call.log.length === 1);

// Cot state and stair chair state.
const cot = createStretcher({ site: "mount" });
const savedCot = { heightIndex: 5, moving: null, railL: "down", railR: "up", backrestDeg: 30, patient: { massKg: 70, cons: "awake" }, strapped: true, locked: false, site: "ground", loadProgress: 0, brake: true };
restoreCot(cot, JSON.parse(JSON.stringify(savedCot)));
ok("the cot comes back as saved", cot.state.site === "ground" && cot.state.railL === "down" && cot.state.strapped && cot.state.patient.massKg === 70 && cot.state.backrestDeg === 30);
const chair = createStairChair({ rise: 0.19, run: 0.25 });
const chairCall = createStairChairCall({ chair, steps: 8, rise: 0.19, run: 0.25 });
restoreStairChair(chair, chairCall, { chair: { ...JSON.parse(JSON.stringify(chair.state)), open: true, patient: { massKg: 75, cons: "awake" }, straps: { chest: true, legs: true }, topHandle: "extended", tracks: "deployed" }, call: { phase: "strapped", leg: 1, seated: true } });
ok("the stair chair comes back as saved", chair.state.patient.massKg === 75 && chair.state.straps.chest && chairCall.state.phase === "strapped" && chairCall.state.leg === 1);

// Pileup care state and second unit.
const pileup = createPileupPatients({ ids: ["yellow", "green"], names: { yellow: "yellow", green: "green" }, now: () => 10 });
pileup.dispatch(10);
pileup.update(50);
ok("the second unit arrives before saving", pileup.unit.phase === "here");
pileup.move("yellow", "board");
pileup.read("yellow");
pileup.note("yellow", "A note.");
pileup.move("green", "cot");
const savedPileup = JSON.parse(JSON.stringify(snapshotPileup(pileup)));
const fresh = createPileupPatients({ ids: ["yellow", "green"], names: { yellow: "yellow", green: "green" }, now: () => 0 });
restorePileup(fresh, savedPileup);
ok("pileup patients and the second unit come back", fresh.unit.phase === "here" && fresh.get("yellow").status === "board" && fresh.get("yellow").notes.includes("A note.") && fresh.get("green").status === "cot");

// Equipment state (extrication or fluids share one plain state object).
const kit = { state: { bag: "none", primed: false, hung: false, attached: false } };
restoreKitState(kit, { bagId: "ns", primed: true, hung: true, attached: true });
ok("equipment state comes back", kit.state.bagId === "ns" && kit.state.primed && kit.state.attached);

// Wiring: storage in localStorage, periodic save, pagehide and dispose, resume restore, UI prompt.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const save = read("src/sim3d/call/callSave.js");
const patientSave = read("src/sim3d/call/callPatientSession.js");
const call3d = read("src/sim3d/game/call3d.js");
const sim3d = read("src/sim3d/Sim3dMode.jsx");
const dispatchStore = read("src/dispatch/store.js");
ok("call save uses the same browser storage as dispatch shifts", /localStorage\.setItem/.test(save) && /localStorage\.getItem/.test(dispatchStore) && /proximate_dispatch_shift/.test(dispatchStore));
ok("the call saves its patient session and rebuilds prototypes", /savePatientSession\(patientRt\.state\)/.test(call3d) && /restorePatientSession\(patientRt\.state/.test(call3d)
  && /activePatient\(temp\)/.test(patientSave) && /seedPastDose/.test(patientSave) && /new Set/.test(patientSave));
ok("the call captures who is on scene and their state", /patientRt \? savePatientSession/.test(call3d) && /snapshotPileup\(pileup\)/.test(call3d)
  && /stairChair\.state/.test(call3d) && /cot \? JSON\.parse\(JSON\.stringify\(cot\.state\)\)/.test(call3d) && /apartmentPatient/.test(call3d));
ok("the call captures the bags, monitor, kits and unit", /bagStates/.test(call3d) && /monitor: monitor \?/.test(call3d)
  && /extrication: extrication \?/.test(call3d) && /fluids: fluids \?/.test(call3d) && /veh\.body\.setTargetTransform/.test(call3d) && /foot\.enter/.test(call3d));
ok("the call saves every few seconds, on pagehide and on dispose", /setInterval\(saveCallNow, 5000\)/.test(call3d) && /on\("pagehide", saveCallNow\)/.test(call3d) && /saveCallNow\(\)/.test(call3d));
ok("the call restores on resume and clears when finished", /if \(savedCall\)/.test(call3d) && /restoreCallSave\(savedCall\)/.test(call3d) && /if \(result\) dropCallSave\(\)/.test(sim3d));
ok("the 3D screen offers Resume call and Start new call", /loadCallSave/.test(sim3d) && /Resume call/.test(sim3d) && /Start new call/.test(sim3d) && /savedCall: resume/.test(sim3d) && /saveCall: !picked/.test(sim3d));
ok("the call save module imports no protected physiology", !/from\s+["'][^"']*(physiology|physio\/|data\/drugs|data\/procedures)/.test(save));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
