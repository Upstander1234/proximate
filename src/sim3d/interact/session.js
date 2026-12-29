// session.js: intranasal naloxone in the scene. The player kneels at the face and works the
// package and device with their own hands: the mouse moves what is held, the left button
// grips and pushes, Space is the thumb on the plunger, Escape or right click puts it down.
// No prompts and no targets are drawn. The dose that counts is what reaches a nostril.
import { Vector3, FreeCamera, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { createMoves } from "./moves.js";
import { NALOXONE, delivered } from "./naloxone.js";
import { HAND_POSES } from "../people/handPoses.js";
import { mixPose } from "../people/handsOn.js";

const V = (x, y, z) => new Vector3(x, y, z);

export function createNaloxoneSession({ scene, canvas, patient, handsOn, signal, onFired, onEnd, onSpent }) {
  const made = [], mats = [];
  const mat = (hex, alpha = 1, glow = 0) => {
    const m = new StandardMaterial("nx", scene); m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = new Color3(0.15, 0.15, 0.15); m.emissiveColor = m.diffuseColor.scale(glow); m.alpha = alpha; mats.push(m); return m;
  };
  const part = (mesh, material, parent, x = 0, y = 0, z = 0) => { mesh.material = material; mesh.parent = parent; mesh.position.set(x, y, z); mesh.isPickable = false; made.push(mesh); return mesh; };
  const box = (w, h, d) => MeshBuilder.CreateBox("nx", { width: w, height: h, depth: d }, scene);
  const tube = (height, top, bottom = top) => MeshBuilder.CreateCylinder("nx", { height, diameterTop: top, diameterBottom: bottom, tessellation: 16 }, scene);
  const node = () => { const n = MeshBuilder.CreateBox("nx", { size: 0.001 }, scene); n.isVisible = false; n.isPickable = false; made.push(n); return n; };

  // Our own device design, to the size of a single-dose nasal spray: nozzle up (+y).
  const white = mat("#ECEAE4"), red = mat("#B4303A"), foil = mat("#C9CDD2");
  const device = node();
  part(box(0.05, 0.012, 0.018), white, device, 0, 0.003, 0);           // top of the inverted U
  for (const side of [-1, 1]) {
    part(box(0.01, 0.026, 0.018), white, device, side * 0.02, -0.016, 0); // its legs
    for (let i = 0; i < 4; i++) part(box(0.0022, 0.0014, 0.017), white, device, side * (0.01 + i * 0.0038), 0.0097, 0); // finger ridges
  }
  part(tube(0.032, 0.0095, 0.012), white, device, 0, 0.025, 0);         // nozzle
  part(MeshBuilder.CreateSphere("nx", { diameter: 0.0095, segments: 10 }, scene), white, device, 0, 0.041, 0);
  const plunger = part(tube(0.028, 0.011), red, device, 0, -0.018, 0);  // plunger, between the legs
  const tray = node();
  part(box(0.072, 0.092, 0.002), foil, tray, 0, 0, 0.012);              // silver blister card
  part(box(0.058, 0.082, 0.014), mat("#E6F0F4", 0.22), tray, 0, 0, 0.001); // the clear dome over the device
  // The carton: a plain white box about twice the device's height, end flap hinged at its back edge.
  const carton = node(), board = mat("#F1F0EC"), band = mat("#5A6E8C");
  part(box(0.084, 0.13, 0.03), board, carton, 0, 0, 0);
  part(box(0.085, 0.03, 0.031), band, carton, 0, -0.03, 0);               // a printed band, no words
  const flap = node(); flap.parent = carton; flap.position.set(0, 0.065, 0.015);
  part(box(0.084, 0.0012, 0.03), board, flap, 0, 0, -0.015);             // closed, it lies across the top
  const film = node(); film.parent = tray;
  part(box(0.06, 0.09, 0.0008), foil, film, -0.03, 0, 0);              // hinged along its right edge
  film.position.set(0.03, 0, -0.012);
  const mist = [];
  for (let i = 0; i < 9; i++) mist.push(part(MeshBuilder.CreateSphere("nx", { diameter: 0.004, segments: 6 }, scene), mat("#DCEBF5", 0.55, 0.4), null));
  const nostril = [-1, 1].map(() => part(MeshBuilder.CreateSphere("nx", { diameter: 0.008, segments: 8 }, scene), mat("#3A1F1C"), null));
  const show = (n, on) => { n.setEnabled(on); };

  // Sound: the foil, the click of the plunger and the spray, made here (no recordings).
  let audio = null, noise = null;
  function hiss(seconds, gain, band) {
    try {
      audio ??= new AudioContext();
      noise ??= (() => { const b = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
      const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain(), t = audio.currentTime;
      src.buffer = noise; f.type = "bandpass"; f.frequency.value = band;
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      src.connect(f).connect(g).connect(audio.destination); src.start(t, Math.random() * 0.5, seconds);
    } catch { /* no audio device */ }
  }

  let moves = null, live = false, before = null, locked = false, since = 0, spray = 0, pressed = 0, rustle = 0;
  const cam = new FreeCamera("kneel", V(0, 1, 0), scene);
  cam.minZ = 0.02; cam.fov = 0.85;

  /** The face in world space: where the nostrils are and which way is up the face and out of it. */
  function face() {
    const head = patient.joints.Head; head.computeWorldMatrix(true);
    const m = head.getWorldMatrix(), at = (x, y, z) => Vector3.TransformCoordinates(V(x, y, z), m);
    const [, ny, nz] = patient.face?.nose ?? [0, 0.034, 0.104];
    const nose = at(0, ny - 0.008, nz - 0.008); // the nostrils, just under and behind the nose tip
    const dir = (x, y, z) => Vector3.TransformNormal(V(x, y, z), m).normalize();
    return { nose, side: dir(1, 0, 0), up: dir(0, 1, 0), out: dir(0, 0, 1) };
  }

  function start() {
    if (live) return;
    if (!moves || moves.state.spent) moves = createMoves(NALOXONE);
    live = true; since = 0; spray = 0; pressed = 0;
    before = scene.activeCamera;
    const f = face();
    // Kneeling at the chest side of the face: looking down onto the nostrils.
    cam.position = f.nose.add(f.out.scale(0.5)).add(f.up.scale(-0.27));
    cam.upVector = f.up;
    cam.setTarget(f.nose.add(f.up.scale(-0.03)));
    scene.activeCamera = cam;
    canvas.requestPointerLock?.()?.catch?.(() => {});
    for (const n of nostril) show(n, !patient.face); // the simple doll has no nostrils of its own
  }

  function end() {
    if (!live) return;
    live = false; moves.grip(false);
    scene.activeCamera = before;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    locked = false;
    for (const n of [device, tray, carton, ...mist, ...nostril]) show(n, false);
    handsOn.hold(null);
    if (moves.state.spent) onSpent?.("sprayer");
    onEnd?.();
  }

  function press() {
    const fired = moves.trigger();
    pressed = 0.5;
    if (!fired) return;
    spray = 0.6;
    hiss(0.05, 0.5, 2500); hiss(0.35, 0.18, 6500);
    onFired?.({ ...fired, mg: delivered(fired) });
  }

  // Captured first, so walking, the ring and the pause menu do not also act on these.
  const listen = (type, fn) => addEventListener(type, (e) => { if (!live) return; e.stopImmediatePropagation(); e.preventDefault(); fn(e); }, { capture: true, signal });
  listen("mousemove", (e) => { moves.drag(e.movementX, e.movementY, Math.max(1 / 240, (e.timeStamp - (rustle || e.timeStamp - 16)) / 1000)); rustle = e.timeStamp; });
  listen("mousedown", (e) => { if (e.button === 0) moves.grip(true); else end(); });
  listen("mouseup", () => moves.grip(false));
  listen("contextmenu", () => {});
  listen("click", () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  listen("keydown", (e) => { if (e.code === "Space" && !e.repeat) press(); else if (e.code === "Escape") end(); });
  // Key releases are not swallowed: a key held when the close-up opened (W, Shift) must
  // still come up for the feet, or the player walks off on their own afterward.
  addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) locked = true; else if (live && locked) end();
  }, { signal });

  function update(dt) {
    for (const n of nostril) if (!live) show(n, false);
    if (!live) return;
    since += dt; spray = Math.max(0, spray - dt); pressed = Math.max(0, pressed - dt);
    moves.tick(dt);
    for (const e of moves.take()) {
      if (e.type === "done" && e.step === "out") onSpent?.("carton"); // the card is out: the box is finished with
      if (e.type === "done" && e.step === "lift") onSpent?.("wrapper"); // and the blister with the spray out of it
      if (e.type === "done") hiss(0.18, 0.25, e.step === "peel" ? 4200 : e.step === "open" ? 900 : 1500);
      if (e.type === "slip") hiss(0.08, 0.2, 3000);
    }
    const s = moves.state, f = face();
    nostril.forEach((n, i) => n.position.copyFrom(f.nose.add(f.side.scale(i ? 0.009 : -0.009)).add(f.out.scale(-0.001))));
    const eye = cam.position, fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(f.up, fwd).normalize(), top = Vector3.Cross(fwd, right).normalize();
    // d + 0.12: what is held sits at a working distance, about 40 cm, not up against the eyes.
    const inView = (x, y, d) => eye.add(fwd.scale(d + 0.12)).add(right.scale(x)).add(top.scale(y));
    const shake = s.rush > 0.6 ? (s.rush - 0.6) * 0.012 * Math.sin(since * 40) : 0;
    const orient = (n) => { n.rotationQuaternion = null; n.rotation = Vector3.RotationFromAxis(right, top, fwd); };

    let want;
    const kind = moves.step;
    show(carton, kind === "open" || kind === "out");
    if (kind === "open" || kind === "out") {
      // The left hand holds the carton upright; the right lifts the flap, then draws the card up out of it.
      const boxAt = inView(-0.03 + shake, -0.075, 0.28);
      carton.position.copyFrom(boxAt); orient(carton);
      flap.rotation.x = kind === "open" ? -s.progress * 2.2 : -2.2;
      const out = kind === "out" ? s.progress : 0;
      show(tray, true); show(device, true);
      tray.position.copyFrom(boxAt.add(top.scale(0.02 + out * 0.1))); orient(tray);
      film.rotation.y = 0;
      device.position.copyFrom(tray.position.add(fwd.scale(-0.004))); orient(device);
      const grab = kind === "open" ? boxAt.add(top.scale(0.066 + s.progress * 0.02)).add(fwd.scale(-0.012)) : tray.position.add(top.scale(0.046));
      want = {
        L: boxAt.add(right.scale(-0.045)).add(top.scale(-0.02)), poseL: "packet",
        R: grab, pose: s.grip ? "pinch" : mixPose(HAND_POSES.pinch, HAND_POSES.open, 0.45), grip: 1,
      };
    } else if (kind === "peel" || kind === "lift") {
      const trayAt = inView(-0.035 + shake, -0.045, 0.27);
      const k = kind === "peel" ? s.progress : 1;
      show(tray, true); tray.position.copyFrom(trayAt); orient(tray);
      film.rotation.y = k * 2.6;                                       // the backing folds away from the loose corner
      const rise = kind === "lift" ? s.progress * 0.07 : 0;
      show(device, true);
      device.position.copyFrom(trayAt.add(top.scale(rise)).add(fwd.scale(-0.004)));
      orient(device);
      const corner = inView(-0.06 + 0.07 * (kind === "peel" ? k : 0.6) + shake, -0.005 - 0.075 * (kind === "peel" ? k : 0.5), 0.26);
      want = {
        L: trayAt.add(right.scale(-0.035)).add(top.scale(-0.035)), poseL: "packet",
        R: kind === "peel" ? corner : device.position.add(right.scale(0.022)).add(top.scale(-0.01)),
        pose: s.grip ? "pinch" : mixPose(HAND_POSES.pinch, HAND_POSES.open, 0.45),
        grip: 1,
      };
    } else {
      show(tray, false); show(device, true);
      // Nozzle up into the nose from below: along the face and slightly in.
      const axis = f.up.scale(0.82).add(f.out.scale(-0.57)).normalize();
      const tip = f.nose.add(f.side.scale(s.x + shake)).add(f.up.scale(s.y)).add(axis.scale(-0.03 * (1 - s.depth)));
      device.position.copyFrom(tip.subtract(axis.scale(0.034)));
      device.rotationQuaternion = null;
      const z = Vector3.Cross(f.side, axis).normalize(), x = Vector3.Cross(axis, z).normalize();
      device.rotation = Vector3.RotationFromAxis(x, axis, z);
      plunger.position.y = s.spent ? -0.008 : -0.018 + (pressed > 0 ? 0.006 : 0);
      // Thumb under the plunger, fingers either side of the nozzle; the other hand steadies the forehead.
      want = {
        R: device.position.add(axis.scale(-0.012)).add(right.scale(0.012)),
        pose: mixPose(HAND_POSES.syringe, HAND_POSES.wrap, pressed > 0 ? 0.45 : 0), grip: 1,
        // Beside and under the head, clear of the face and of the view of the nostrils.
        L: f.nose.add(f.up.scale(0.06)).add(right.scale(-0.115)).add(f.out.scale(-0.085)), poseL: "cradle",
      };
    }
    handsOn.hold(want);

    for (const [i, d] of mist.entries()) {
      const on = spray > 0; show(d, on);
      if (!on) continue;
      const a = i * 2.4, k = 1 - spray / 0.6;
      // Seated, only a trace shows at the nostril; otherwise it fans out over the face.
      const reach = moves.state.depth >= 0.75 && moves.lined ? 0.004 : 0.035;
      const from = device.position.add(f.up.scale(0.034));
      d.position.copyFrom(from.add(f.side.scale(Math.cos(a) * reach * k)).add(f.up.scale(0.6 * reach * k)).add(f.out.scale(Math.sin(a) * reach * k * 0.5)));
      d.scaling.setAll(1 + k * 1.5);
    }
  }

  for (const n of [device, tray, carton, ...mist, ...nostril]) show(n, false);

  return {
    start, end, update, press,
    get active() { return live; },
    /** For checks only: the rules, and the same inputs the mouse makes. */
    get moves() { return moves; },
    dispose() { end(); for (const n of made) n.dispose(); for (const m of mats) m.dispose(); cam.dispose(); audio?.close(); },
  };
}
