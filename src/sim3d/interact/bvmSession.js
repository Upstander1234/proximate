// bvmSession.js: the bag-valve-mask in the scene, with the player's own hands. The player kneels
// at the crown and looks down the face. The mouse carries the mask over the face, the left button
// presses it on (and must stay held: a mask nobody presses seals nothing), B squeezes the bag in
// the other hand, R hands the bag to the partner and takes both hands to the mask (and back), and
// Escape or the right button takes the mask off. No prompts, no targets, no seal meter: the chest,
// the hiss of a leak and the devices are the feedback.
import { Vector3, FreeCamera } from "@babylonjs/core";
import { createMoves } from "./moves.js";
import { BVM_MASK, sealFraction } from "./bvm.js";
import { HAND_POSES } from "../people/handPoses.js";
import { mixPose } from "../people/handsOn.js";

const V = (x, y, z) => new Vector3(x, y, z);
const flat = (v, n) => v.subtract(n.scale(Vector3.Dot(v, n))).normalize();

/**
 * sceneUi: the call's overlay (it owns the bag, the breaths and the record).
 * helperReason: () => why the partner cannot take the bag now, or null.
 */
export function createBvmSession({ scene, canvas, patient, handsOn, sceneUi, helperReason, signal }) {
  let moves = null, mode = "one", live = false, before = null, locked = false, since = 0, hissAt = 0, last = 0;
  const cam = new FreeCamera("kneelHead", V(0, 1, 0), scene);
  cam.minZ = 0.02; cam.fov = 0.9;

  // A leak is heard, not shown: band-passed noise while a squeeze goes out round the cushion.
  let audio = null, noise = null;
  function hiss(seconds, gain) {
    try {
      audio ??= new AudioContext();
      noise ??= (() => { const b = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
      const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), t = audio.currentTime;
      src.buffer = noise; f.type = "bandpass"; f.frequency.value = 3200;
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      src.connect(f).connect(g).connect(audio.destination); src.start(t, Math.random() * 0.5, seconds);
    } catch { /* no audio device */ }
  }

  /** The face in world space: the center of the nose-to-chin oval and its own axes. */
  function face() {
    const head = patient.joints.Head; head.computeWorldMatrix(true);
    const m = head.getWorldMatrix(), at = (x, y, z) => Vector3.TransformCoordinates(V(x, y, z), m);
    const nose = at(...(patient.face?.nose ?? [0, 0.034, 0.104])), mouth = at(...(patient.face?.mouth ?? [0, 0, 0.1]));
    const dir = (x, y, z) => Vector3.TransformNormal(V(x, y, z), m).normalize();
    return { center: Vector3.Center(nose, mouth), side: dir(1, 0, 0), up: dir(0, 1, 0), out: dir(0, 0, 1) };
  }

  const seal = () => (live && moves ? sealFraction(moves.state, moves.pressing) : 0);

  function setGrip(m) {
    // The mask stays where it is on the face when the grip changes; the press starts over.
    const keep = moves?.state;
    mode = m; moves = createMoves(BVM_MASK[m]);
    if (keep) { moves.state.x = keep.x; moves.state.y = keep.y; moves.state.fatigue = m === "two" ? keep.fatigue * 0.5 : keep.fatigue; }
  }

  function start() {
    if (live) return;
    live = true; since = 0;
    moves = null; setGrip("one");
    before = scene.activeCamera;
    const f = face();
    // Kneeling above the head: the eye over the forehead, looking down the face toward the chin.
    cam.position = f.center.add(f.up.scale(0.42)).add(f.out.scale(0.36));
    cam.upVector = f.out;
    cam.setTarget(f.center.add(f.up.scale(-0.04)));
    scene.activeCamera = cam;
    sceneUi.mask.setSeal(seal);
    canvas.requestPointerLock?.()?.catch?.(() => {});
  }

  function end() {
    if (!live) return;
    live = false; moves.grip(false);
    scene.activeCamera = before;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    locked = false;
    handsOn.hold(null);
    sceneUi.mask.setSeal(null);
    sceneUi.mask.off();
  }

  function swapBag() {
    if (mode === "one") {
      const why = helperReason?.();
      if (why) { sceneUi.note(why); return; }
      if (sceneUi.mask.helper(true)) setGrip("two");
    } else if (sceneUi.mask.helper(false)) setGrip("one");
  }

  // Captured first, so walking, the ring and the pause menu do not also act on these.
  // Key releases pass on: a key held or let go during the close-up must still come up for the feet, the
  // free look and the microphone.
  const listen = (type, fn) => addEventListener(type, (e) => { if (!live) return; if (type !== "keyup") e.stopImmediatePropagation(); e.preventDefault(); fn(e); }, { capture: true, signal });
  listen("mousemove", (e) => { moves.drag(e.movementX, e.movementY, Math.max(1 / 240, (e.timeStamp - (last || e.timeStamp - 16)) / 1000)); last = e.timeStamp; });
  listen("mousedown", (e) => { if (e.button === 0) moves.grip(true); else end(); });
  listen("mouseup", (e) => { if (e.button === 0) moves.grip(false); });
  listen("contextmenu", () => {});
  listen("click", () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  listen("keydown", (e) => {
    if (e.code === "KeyB" && !e.repeat) sceneUi.squeeze.down();
    else if (e.code === "KeyR" && !e.repeat) swapBag();
    else if (e.code === "Escape") end();
  });
  listen("keyup", (e) => { if (e.code === "KeyB") sceneUi.squeeze.up(); });
  addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) locked = true; else if (live && locked) end();
  }, { signal });

  function update(dt) {
    if (!live) return;
    if (!sceneUi.bagging) { end(); return; } // taken off some other way
    since += dt;
    moves.tick(dt);
    const s = moves.state, f = face();
    const k = sceneUi.hands.squeezing ? 1 : 0;
    // A squeeze going out round the cushion: heard while it lasts, not drawn.
    if (k && seal() < 0.5 && since - hissAt > 0.25) { hissAt = since; hiss(0.3, 0.12 * (1 - seal())); }
    // The screen's right and top, laid on the face, carry the mask's offset.
    const fwd = cam.getForwardRay(1).direction;
    const right = flat(Vector3.Cross(cam.upVector, fwd), f.out), top = flat(Vector3.Cross(fwd, right), f.out);
    const press = moves.pressing;
    const lift = 0.012 * (1 - Math.min(1, press / 0.4)); // unpressed, it rests a little off the skin
    const maskAt = f.center.add(right.scale(s.x)).add(top.scale(s.y)).add(f.out.scale(lift - 0.006 * press));
    // The bag hangs off the mask's elbow toward the crown, at the player's hand height.
    const bagAt = maskAt.add(f.up.scale(0.24)).add(f.out.scale(0.07));
    const want = { maskAt, maskPress: press, bagAt, bag: k };
    if (mode === "one") {
      // E-C: thumb and index round the mask's neck, the other fingers along the jaw; the right
      // hand works the bag.
      Object.assign(want, {
        L: maskAt.add(f.out.scale(0.045)).add(right.scale(-0.02)), poseL: mixPose(HAND_POSES.pinch, HAND_POSES.cradle, 0.5 + 0.4 * Math.min(1, press)),
        R: bagAt.add(f.out.scale(0.05)), pose: mixPose(HAND_POSES.open, HAND_POSES.bagSqueeze, 0.45 + 0.55 * k), grip: k,
      });
    } else {
      // Two hands: thumbs and thenar eminences down each side of the mask, fingers lifting the jaw.
      Object.assign(want, {
        L: maskAt.add(right.scale(-0.05)).add(f.out.scale(0.03)), poseL: mixPose(HAND_POSES.cradle, HAND_POSES.wrap, Math.min(1, press)),
        R: maskAt.add(right.scale(0.05)).add(f.out.scale(0.03)), pose: mixPose(HAND_POSES.cradle, HAND_POSES.wrap, Math.min(1, press)), grip: Math.min(1, press),
      });
    }
    handsOn.hold(want);
  }

  return {
    start, end, update,
    get active() { return live; },
    get mode() { return mode; },
    /** For checks only: the rules, the same inputs the mouse makes, and the seal they add up to. */
    get moves() { return moves; },
    seal,
    swapBag,
    dispose() { end(); cam.dispose(); audio?.close(); },
  };
}
