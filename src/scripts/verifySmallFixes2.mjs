// verifySmallFixes2.mjs: small first-call fixes that can be checked in Node.
//   W005 letting go of Q with nothing under the mouse closes the interaction menu
//   W004 closing the menu calls onClosed so the call can take the mouse back
//   W003 aim near the patient counts as aiming at the patient (src/sim3d/call/aimAssist.js)
//   W015 the hall bins scale evenly and are tinted (src/sim3d/world/walkUpPropModels.js)
//   W016 the walk-up floor finishes cover their full rectangles, with no seams of ground
//   plus the call3d handoff patch and workflow shipped for the runner.
//   node src/scripts/verifySmallFixes2.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { rayBoxT, pointOnRay, PATIENT_AIM_MARGIN, PATIENT_AIM_RANGE } from "../sim3d/call/aimAssist.js";
import { MODELS } from "../sim3d/world/walkUpPropModels.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const eq = (n, got, want) => check(n, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---- W003: aim close to the patient -------------------------------------------
{
  const min = { x: -0.3, y: 0, z: -0.9 }, max = { x: 0.3, y: 0.25, z: 0.9 };
  const origin = { x: 0, y: 0.12, z: 3 };
  const forward = { x: 0, y: 0, z: -1 };
  // Dead on the box.
  check("a ray through the patient box hits it", rayBoxT(origin, forward, min, max, 0) !== null);
  // Slightly off to the side: misses the box itself, hits the grown box.
  const offOrigin = { x: 0.45, y: 0.12, z: 3 };
  const straight = rayBoxT(offOrigin, forward, min, max, 0);
  const helped = rayBoxT(offOrigin, forward, min, max, PATIENT_AIM_MARGIN);
  check("a ray just off the body misses the bare box", straight === null, String(straight));
  check("and the same ray hits with aim help", helped !== null && helped > 0, String(helped));
  // Clear miss stays a miss.
  const away = { x: 0, y: 0, z: 1 };
  check("aiming the other way is still a miss", rayBoxT(origin, away, min, max, PATIENT_AIM_MARGIN) === null);
  // Behind the camera is not a hit.
  check("a box behind the ray is not a hit", rayBoxT({ x: 0, y: 0.12, z: -5 }, forward, min, max, PATIENT_AIM_MARGIN) === null);
  check("the hit point is on the ray at that distance", (() => {
    const p = pointOnRay(offOrigin, forward, helped);
    return Math.abs((p.x - offOrigin.x) * forward.x + (p.y - offOrigin.y) * forward.y + (p.z - offOrigin.z) * forward.z - helped) < 1e-9;
  })());
  check("the aim margin is small enough to stay near the patient", PATIENT_AIM_MARGIN > 0.1 && PATIENT_AIM_MARGIN <= 0.5, String(PATIENT_AIM_MARGIN));
  check("the aim help reach is a few steps at most", PATIENT_AIM_RANGE >= 2 && PATIENT_AIM_RANGE <= 5, String(PATIENT_AIM_RANGE));
}

// ---- W005 and W004: the interaction ring --------------------------------------
{
  const listeners = {};
  const el = (tag) => {
    const e = {
      tag, style: { cssText: "" }, dataset: {}, children: [], textContent: "", type: "",
      clientWidth: 1600, clientHeight: 900, on: {}, parent: null,
      append(...c) { for (const x of c) { x.parent = e; e.children.push(x); } },
      remove() { const p = e.parent; if (p) p.children.splice(p.children.indexOf(e), 1); e.parent = null; },
      addEventListener(type, fn) { (e.on[type] ??= []).push(fn); },
      querySelector() { return { setAttribute() {} }; },
    };
    return e;
  };
  globalThis.document = { body: el("body"), createElement: el, pointerLockElement: null, exitPointerLock() {} };
  globalThis.addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
  const { createInteraction } = await import("../sim3d/ui/interact.js");

  let closed = 0, ran = 0, callsAfterClose = [];
  const ring = createInteraction({ host: globalThis.document.body, onClosed: () => { closed++; callsAfterClose.push(ran); } });
  ring.addProvider(() => [{ id: "horn", label: "Sound the air horn", run: () => { ran++; } },
    { id: "siren", label: "Siren: off", children: () => [{ id: "siren_off", label: "Off", run() {} }] }]);

  // W005: held open, nothing hovered, release -> closed.
  ring.open({}, "Light and siren head");
  const tookNothing = ring.release();
  check("releasing the key with nothing highlighted takes nothing", tookNothing === false);
  check("and closes the ring instead of leaving it open", !ring.isOpen);
  check("closing calls onClosed once", closed === 1, String(closed));

  // Hovering an entry still commits on release, and onClosed runs after the entry.
  ring.open({}, "Light and siren head");
  ring.hover("Sound the air horn");
  const took = ring.release();
  check("releasing the key on an entry still runs it", took === true && ran === 1 && !ring.isOpen);
  check("onClosed runs after the entry has run", callsAfterClose.at(-1) === 1, JSON.stringify(callsAfterClose));

  // A branch still pins until a child is chosen.
  ring.open({}, "Light and siren head");
  ring.hover("Siren");
  check("releasing over a branch leaves the ring open for its children", ring.release() === false && ring.isOpen);
  ring.close();
  check("closing a pinned ring calls onClosed too", closed === 3, String(closed));

  // A pinned ring (held false) does not close on a stray release call.
  ring.open({}, "Light and siren head", { held: false });
  check("a pinned ring stays open when release is called while not held", ring.release() === false && ring.isOpen);
  ring.close();

  // source: the call3d patch recaptures the mouse and has aim help.
  const patchFile = join(ROOT, "handoff-small-fixes-2/hook-edits-call3d.patch");
  const flowFile = join(ROOT, ".github/workflows/apply-small-fixes-2-wiring.yml");
  check("a small call3d patch and its workflow are shipped", existsSync(patchFile) && existsSync(flowFile));
  if (existsSync(patchFile)) {
    const p = readFileSync(patchFile, "utf8");
    check("the patch imports the aim helper", /import \{ rayBoxT, pointOnRay, PATIENT_AIM_MARGIN, PATIENT_AIM_RANGE \} from "\.\.\/call\/aimAssist\.js"/.test(p));
    check("the patch checks the patient box when the crosshair is near the patient",
      /rayBoxT\(ray\.origin, ray\.direction, b\.min, b\.max, PATIENT_AIM_MARGIN\)/.test(p)
      && /PATIENT_AIM_RANGE/.test(p) && /isUnder\(mesh, scenePeople\.patient\.root\)/.test(p));
    check("the patch passes onClosed to the ring and recaptures the pointer lock",
      /onClosed: \(\) => recaptureMouse\(\)/.test(p) && /requestPointerLock/.test(p)
      && /lockedBeforeMenu/.test(p));
    check("the patch records the lock before opening the ring", /lockedBeforeMenu = document\.pointerLockElement === canvas/.test(p));
  }
  if (existsSync(flowFile)) {
    const f = readFileSync(flowFile, "utf8");
    check("the workflow applies the patch on fix/small-fixes-2 and commits it",
      /handoff-small-fixes-2\/hook-edits-call3d\.patch/.test(f)
      && /ref: fix\/small-fixes-2/.test(f) && /git apply/.test(f) && /git push/.test(f));
  }
  ring.dispose();
}

// ---- W015: the hall bins ------------------------------------------------------
{
  const row = MODELS.binsHall;
  check("the hall bins use the uniform scale option", row?.[3]?.uniform === true);
  check("and a dark tint", row?.[3]?.tint === "#4A5054");
  const props = src("src/sim3d/world/walkUpProps.js");
  check("walkUpProps scales uniformly when asked", /style\.uniform \? Math\.min\(\.\.\.fitScale\)/.test(props));
  check("walkUpProps applies the tint to the model's material", /albedoColor = tint/.test(props));
}

// ---- W016: no seams in the walk-up floor --------------------------------------
{
  const walkUp = src("src/sim3d/world/walkUp.js");
  check("walk-up floor finishes span their whole plan rect",
    /box\("finish", f\.x0, f\.x1, f\.z0, f\.z1,/.test(walkUp)
    && !/box\("finish", f\.x0 \+ 0\.04/.test(walkUp));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
