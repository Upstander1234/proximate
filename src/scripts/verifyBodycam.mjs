// The body camera look in first person (sim3d/render/bodycam.js): how the view moves, the stamp, the
// settings, and that the pass goes on and comes off a camera cleanly. The picture itself needs a GPU.
//   node src/scripts/verifyBodycam.mjs
import { NullEngine, Scene, UniversalCamera, Vector3 } from "@babylonjs/core";
import { createMotion, createBodycam, stampText, BODYCAM } from "../sim3d/render/bodycam.js";
import { createSettings, SPEC } from "../sim3d/ui/settings.js";

let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name} ${extra}`); if (!ok) failed++; };

const walk = (shake, seconds = 4) => {
  const m = createMotion();
  let span = { y: [0, 0], roll: [0, 0] };
  for (let i = 0; i < seconds * 60; i++) {
    const o = m.step(1 / 60, { x: 0, z: (i / 60) * 1.4, yaw: 0, shake });
    span = { y: [Math.min(span.y[0], o.y), Math.max(span.y[1], o.y)], roll: [Math.min(span.roll[0], o.roll), Math.max(span.roll[1], o.roll)] };
  }
  return { bob: span.y[1] - span.y[0], roll: span.roll[1] - span.roll[0] };
};
const full = walk(1), still = walk(0);
check("walking bobs a few centimeters", full.bob > 0.015 && full.bob < 0.08, full.bob.toFixed(3));
check("walking rolls under two degrees", full.roll > 0.005 && full.roll < 0.035, full.roll.toFixed(3));
check("shake at zero holds the view still", still.bob === 0 && still.roll === 0);

{
  const m = createMotion();
  let low = 0;
  m.step(1 / 60, {});
  m.settle();
  for (let i = 0; i < 60; i++) low = Math.min(low, m.step(1 / 60, {}).y);
  check("a kneel dips the camera", low < -0.04, low.toFixed(3));
  let last = 0;
  for (let i = 0; i < 60; i++) last = m.step(1 / 60, {}).y;
  check("and it settles", Math.abs(last) < 0.006, last.toFixed(4));
}
check("stamp", stampText(10.5 * 3600 + 7) === `${BODYCAM.date}  10:30:07`, stampText(10.5 * 3600 + 7));
check("on by default", SPEC.bodyCam.def === true && SPEC.bodyCamShake.def === 1);

// The pass and the view matrix, on a headless engine.
const engine = new NullEngine();
const scene = new Scene(engine);
const camera = new UniversalCamera("c", new Vector3(0, 1.62, 0), scene);
camera.fov = 1.05;
camera.setTarget(new Vector3(0, 1.62, 5));
const nodes = new Set();
const doc = { createElement: () => ({ dataset: {}, style: {}, remove() { nodes.delete(this); } }), body: { append: (n) => nodes.add(n) } };
const settings = createSettings({ storage: null, prefersReducedMotion: false });
const cam = createBodycam(scene, { settings, doc });
const eyeY = () => { const v = camera.getViewMatrix().clone(); v.invert(); return v.m[13]; };
const frame = () => cam.update(1 / 60, { camera, mode: "foot", base: 1.05 });
frame(); frame();
check("the view sits at the chest", Math.abs(eyeY() - (1.62 - BODYCAM.drop.foot)) < 0.02, eyeY().toFixed(3));
check("the player's eye has not moved", camera.position.y === 1.62);
check("wider lens", Math.abs(camera.fov - (1.05 + BODYCAM.widen)) < 1e-9);
check("pass on the camera, stamp shown", camera._postProcesses.filter(Boolean).length === 1 && nodes.size === 1);
settings.set("bodyCam", false);
check("turned off: eye, lens, pass and stamp back", Math.abs(eyeY() - 1.62) < 1e-6 && camera.fov === 1.05
  && camera._postProcesses.filter(Boolean).length === 0 && [...nodes][0].style.display === "none", eyeY().toFixed(3));
settings.set("bodyCam", true); frame(); frame();
check("turned back on", Math.abs(eyeY() - (1.62 - BODYCAM.drop.foot)) < 0.02 && camera._postProcesses.filter(Boolean).length === 1);
cam.dispose();
check("disposed", nodes.size === 0 && Math.abs(eyeY() - 1.62) < 1e-6);
engine.dispose();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
