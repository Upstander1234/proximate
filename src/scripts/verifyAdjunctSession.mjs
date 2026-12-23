// verifyAdjunctSession.mjs: the player's own hands on an airway adjunct
// (src/sim3d/interact/adjunctSession.js), driven headlessly. Babylon's NullEngine builds a real
// scene with no GPU, so the REAL session runs here: its camera, its models, its event listeners and
// its per-frame update, with a stand-in only for the handful of browser objects it reaches for.
// That matters because every browser check in this project is blocked on Playwright, and the rules
// under a session (adjuncts.js) can be right while the session hands them the wrong picture, which
// is exactly the defect this file was written for.
//
// What it was written for: the session used to hand adjuncts.js `lubricated: 1` unconditionally,
// so the dry-NPA rule, built and checked in verifyAirwayAdjuncts.mjs, could never fire in play. The
// device now comes out of the bag dry and L draws the tip through the jelly packet beside it.
import { NullEngine, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { createAdjunctSession } from "../sim3d/interact/adjunctSession.js";
import { insertion, LUBE_MIN, NPA_LEN_MM } from "../sim3d/interact/adjuncts.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- the browser, as much of it as this session touches ---------------------------------------
const handlers = new Map();
globalThis.addEventListener = (type, fn) => { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); };
globalThis.removeEventListener = () => {};
// A canvas with no pixels behind it. The adjunct models draw a label atlas on one; nothing is
// rendered in this check, so every drawing call is a no-op and the few values the atlas reads back
// are the plausible ones. Anything not named here answers with a no-op function.
const ctx2d = (c) => new Proxy({
  canvas: c, measureText: () => ({ width: 8 }),
  createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  createPattern: () => null, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
}, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
globalThis.document = {
  pointerLockElement: null,
  addEventListener() {}, removeEventListener() {},
  createElement: (tag) => {
    const el = { tagName: tag, width: 256, height: 256, style: {}, getContext: () => ctx2d(el),
      toDataURL: () => "data:,", addEventListener() {}, removeEventListener() {} };
    return el;
  },
};
const fire = (type, ev = {}) => (handlers.get(type) ?? []).forEach((fn) => fn({
  stopImmediatePropagation() {}, preventDefault() {}, repeat: false, ...ev,
}));

const engine = new NullEngine();
// NullEngine has no GL context, and the adjunct models build a reflection cube map. Nothing is
// rendered here, so the texture is a stand-in for the GPU, which is what NullEngine is for.
engine.createRawCubeTexture = () => ({ isReady: true, isCube: true, _lodTextureHigh: null, dispose() {} });
const scene = new Scene(engine);
const head = new TransformNode("Head", scene);
head.position = new Vector3(0, 0.2, 0);
let held = null;
const session = createAdjunctSession({
  scene,
  canvas: { requestPointerLock: () => ({ catch: () => {} }) },
  patient: { joints: { Head: head } },
  handsOn: { hold: (h) => { held = h; } },
  sceneUi: { adjunctPlaced: () => {} },
  signal: new AbortController().signal,
});

const STEP = 1 / 60;
/** Run the session's own update for a stretch of seconds. */
const run = (seconds) => { for (let t = 0; t < seconds - 1e-9; t += STEP) session.update(STEP); };
/** Pick a device up fresh. */
const take = (kind, size) => { session.end(); session.start(kind, size); };
const npaSize = Number(Object.keys(NPA_LEN_MM).sort((a, b) => Math.abs(a - 7) - Math.abs(b - 7))[0]);

// ---- IT COMES OUT OF THE BAG DRY ---------------------------------------------------------------
console.log("[OUT OF THE BAG]");
take("npa", npaSize);
check("a nasal airway is dry when it comes out of the bag", session.state().lubricated === 0,
  `lubricated ${session.state().lubricated}`);
run(0.5);
check("and time alone does not wet it", session.state().lubricated === 0);

// ---- L DRAWS IT THROUGH THE JELLY --------------------------------------------------------------
console.log("\n[THE PACKET BESIDE IT]");
fire("keydown", { code: "KeyL" });
run(0.2);
const brief = session.state().lubricated;
check("a brief press leaves only a trace", brief > 0 && brief < LUBE_MIN, `lubricated ${brief.toFixed(3)}`);
check("and a trace is still a dry insertion", insertion({ ...session.state(), depth: 1, lubricated: brief }).fault === "epistaxis");
run(0.4);
const enough = session.state().lubricated;
check("holding it longer passes the coat the rule asks for", enough >= LUBE_MIN, `lubricated ${enough.toFixed(3)}`);
run(1.2);
check("and it stops at a full coat", session.state().lubricated === 1);
fire("keyup", { code: "KeyL" });
run(0.3);
check("letting go leaves the coat on", session.state().lubricated === 1);

// ---- A COATED ONE GOES IN WITHOUT BLEEDING ------------------------------------------------------
console.log("\n[WHAT THE PATIENT GETS]");
const wet = insertion({ ...session.state(), depth: 1, roll: 0, pitch: 0 });
check("a coated nasal airway goes in without tearing the mucosa", !wet.traumaFluid, `trauma ${wet.traumaFluid ?? 0}`);
take("npa", npaSize);
const dryOne = insertion({ ...session.state(), depth: 1, roll: 0, pitch: 0 });
check("a dry one bleeds", dryOne.traumaFluid > 0 && dryOne.fault === "epistaxis", `trauma ${dryOne.traumaFluid.toFixed(3)}`);
check("which is blood the suction can find", dryOne.traumaFluid > 0);

// ---- TOO LATE ONCE IT IS IN ---------------------------------------------------------------------
console.log("\n[TOO LATE]");
take("npa", npaSize);
fire("mousedown", { button: 0 });
run(1.0);
const depth = session.moves.state.depth;
check("pushing it in advances it", depth > 0.1, `depth ${depth.toFixed(3)}`);
const before = session.state().lubricated;
fire("keydown", { code: "KeyL" });
run(1.0);
check("the hand cannot reach the tip once it is in the nose", session.state().lubricated === before,
  `lubricated ${session.state().lubricated} at depth ${session.moves.state.depth.toFixed(3)}`);
fire("keyup", { code: "KeyL" });
fire("mouseup", { button: 0 });

// ---- A SECOND DEVICE IS A SECOND PACKET ----------------------------------------------------------
console.log("\n[A FRESH ONE]");
take("npa", npaSize);
fire("keydown", { code: "KeyL" });
run(1.5);
check("a coated device is coated", session.state().lubricated === 1);
fire("keyup", { code: "KeyL" });
take("npa", npaSize);
check("but the next one out of the bag is dry again", session.state().lubricated === 0);

// ---- THE HAND THAT DOES IT -----------------------------------------------------------------------
console.log("\n[THE OTHER HAND]");
take("npa", npaSize);
run(STEP);
const steadying = held?.poseL;
fire("keydown", { code: "KeyL" });
run(STEP * 2);
check("coating it takes the other hand off the head", held?.poseL === "pinch", `${steadying} -> ${held?.poseL}`);
fire("keyup", { code: "KeyL" });
run(STEP * 2);
check("and the hand goes back to steadying it", held?.poseL === steadying, `poseL ${held?.poseL}`);

// ---- AN ORAL AIRWAY IS NOT LUBRICATED -------------------------------------------------------------
console.log("\n[AN ORAL AIRWAY]");
take("opa", 4);
check("an oral airway carries no jelly either", session.state().lubricated === 0);
// Inverted on the way in, rotated 180 at the palate: the technique, with no jelly anywhere in it.
const opa = insertion({ kind: "opa", lenMm: 90, measureMm: 90, depth: 1, roll: 0, rollAtPalate: 180, lubricated: 0 });
check("and the oral rule does not ask for any", !opa.fault && opa.seated, `fault ${opa.fault ?? "none"}`);

session.dispose();
scene.dispose();
engine.dispose();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
