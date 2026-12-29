// aspirinSession.js: giving tablets from the drug box with the player's own hands (rules in
// aspirin.js). They kneel by the patient's chest with four bottles in front of them. A number key
// takes a bottle (the same key puts it back). With the left button held, dragging sideways twists
// the cap off and dragging down tips the bottle over the other hand; letting go stands it up again.
// R drops one tablet back. With the bottle put down, the mouse carries the tablets to the mouth and
// a click hands them over. Space is what the player says: chew them. Escape or the right button
// puts everything down.
//
// Nothing says which bottle, how many tablets, or to ask about allergies or to say chew. The labels
// are on the bottles, the tablets are in the palm, and the patient does what they are told.
import { DynamicTexture, MeshBuilder, Vector3 } from "@babylonjs/core";
import { createCloseup, V, clamp } from "./closeup.js";
import { BOTTLES, SWALLOW_S, createBottle, tally } from "./aspirin.js";
import { playHand } from "../audio/handSounds.js";
import { onKeysLost } from "../player/keyGuard.js";

const BODY_M = 0.046, HIGH_M = 0.082, CAP_M = 0.018; // a 36 to 125 tablet bottle
const ROW_X = [0.015, 0.085, 0.155, 0.225]; // right of the middle: the call's log covers the lower left
const MAX_PALM = 12;

export function createAspirinSession({ scene, canvas, patient, handsOn, runtime, sceneUi, signal }) {
  let bottles = null, held = null, grip = false, palm = [], mouth = null, lift = 0, time = 0, falling = [];

  const hands = createCloseup({
    scene, canvas, signal, name: "pills",
    onDown: () => { if (held == null && palm.length && lift > 0.85) give(); else grip = true; },
    onUp: () => { grip = false; },
    onKey: key,
    onMove: move,
    onEnd: () => {
      // What is still in the hand goes back in the box; what is in a mouth stays there.
      grip = false; held = null; palm = []; lift = 0; falling = [];
      show(false);
      handsOn.hold(null);
    },
  });
  onKeysLost(() => { grip = false; hands.keys.clear(); }, { signal });

  // ---- the props ------------------------------------------------------------
  const white = hands.mat("#efeee9"), capWhite = hands.mat("#f7f7f4");
  const textures = [];
  function labelMat(def) {
    const tex = new DynamicTexture(`label_${def.id}`, { width: 320, height: 384 }, scene, true);
    const g = tex.getContext();
    g.fillStyle = "#fbfaf5"; g.fillRect(0, 0, 320, 384);
    g.fillStyle = def.band; g.fillRect(0, 0, 320, 70); g.fillRect(0, 354, 320, 30);
    g.textAlign = "center"; g.textBaseline = "middle";
    const line = (text, y, px, weight = "bold", color = "#15181a") => {
      let size = px;
      do { g.font = `${weight} ${size}px sans-serif`; size -= 2; } while (g.measureText(text).width > 300 && size > 10);
      g.fillStyle = color; g.fillText(text, 160, y);
    };
    line(def.title, 112, 52);
    line(def.strength, 170, 60);
    line(def.form, 226, 30);
    line(def.note, 266, 24, "normal");
    line(def.count, 300, 24, "normal");
    line(def.exp, 334, 22, "normal", "#3c4246");
    tex.update();
    textures.push(tex);
    const m = hands.mat("#ffffff");
    m.albedoTexture = tex; m.emissiveTexture = tex; m.emissiveColor.set(0.35, 0.35, 0.35);
    return m;
  }
  const props = BOTTLES.map((def) => {
    const root = hands.node();
    hands.cyl(HIGH_M, BODY_M, BODY_M, white, root, 0, 0, 0);
    hands.cyl(0.008, BODY_M * 0.66, BODY_M * 0.66, white, root, 0, HIGH_M / 2 + 0.004, 0);
    const cap = hands.cyl(CAP_M, BODY_M * 0.74, BODY_M * 0.74, capWhite, root, 0, HIGH_M / 2 + 0.008 + CAP_M / 2, 0);
    // The label faces the player, just proud of the bottle.
    const label = MeshBuilder.CreatePlane("pills_label", { width: 0.043, height: 0.052 }, scene);
    hands.part(label, labelMat(def), root, 0, -0.006, -BODY_M / 2 - 0.0008);
    return { root, cap, mat: hands.mat(def.tablet) };
  });
  // Tablets are drawn from a small pool per bottle.
  const pools = BOTTLES.map((def, i) => Array.from({ length: MAX_PALM }, () => hands.cyl(0.004, def.tabletM, def.tabletM, props[i].mat)));
  function show(on) {
    for (const p of props) for (const m of [p.root, ...p.root.getChildMeshes()]) m.setEnabled(on);
    for (const pool of pools) for (const t of pool) t.setEnabled(false);
  }
  show(false);

  /** The face in world space: the mouth, and which way is up the face and out of it. */
  function face() {
    const head = patient.joints.Head; head.computeWorldMatrix(true);
    const m = head.getWorldMatrix();
    const [, ny, nz] = patient.face?.nose ?? [0, 0.034, 0.104];
    const dir = (x, y, z) => Vector3.TransformNormal(V(x, y, z), m).normalize();
    return { mouth: Vector3.TransformCoordinates(V(0, ny - 0.038, nz - 0.012), m), up: dir(0, 1, 0), out: dir(0, 0, 1) };
  }

  function start() {
    if (!hands.open()) return;
    bottles = BOTTLES.map((b) => createBottle(b.id));
    held = null; grip = false; palm = []; lift = 0; falling = [];
    const f = face(), cam = hands.cam;
    cam.position = f.mouth.add(f.out.scale(0.56)).add(f.up.scale(-0.2));
    cam.upVector = f.up;
    cam.setTarget(f.mouth.add(f.up.scale(-0.12)));
    show(true);
    strip();
  }
  const end = () => hands.close();

  function strip() {
    hands.showItems(BOTTLES.map((b, i) => ({ key: String(i + 1), label: "Bottle" })), held == null ? null : String(held + 1));
  }

  /** Take bottle i, or put it back if it is the one in the hand. */
  function take(i) {
    if (!bottles[i]) return;
    grip = false; lift = 0;
    held = held === i ? null : i;
    playHand("pills", 0.5);
    strip();
  }

  function key(code) {
    if (!hands.live) return;
    const n = /^Digit([1-4])$/.exec(code)?.[1];
    if (n) take(Number(n) - 1);
    else if (code === "KeyQ" || code === "KeyE") take(((held ?? (code === "KeyE" ? -1 : 0)) + (code === "KeyE" ? 1 : BOTTLES.length - 1)) % BOTTLES.length);
    else if (code === "KeyR") putBack();
    else if (code === "Space") sayChew();
  }

  /** One tablet from the palm back into the bottle. */
  function putBack() {
    if (!palm.length) return;
    palm.pop(); falling = falling.filter((d) => d.slot < palm.length);
    playHand("pills", 0.4);
  }

  function move(dx, dy, dt) {
    if (!hands.live) return;
    if (held == null) { if (palm.length) lift = clamp(lift - dy / 420, 0, 1); return; }
    if (!grip) return;
    const b = bottles[held];
    if (b.state.capped) {
      if (b.twist(dx)) playHand("capoff");
      else if (Math.abs(dx) > 2) playHand("ratchet", 0.4);
      return;
    }
    pour(b.tip(dy, dt));
  }

  function pour(n) {
    for (let k = 0; k < n && palm.length < MAX_PALM; k++) {
      falling.push({ slot: palm.length, t: 0 });
      palm.push(BOTTLES[held].id);
      playHand("pills", 0.8);
    }
  }

  /** Tablets at the lips: someone awake takes them into their mouth. */
  function give() {
    if (runtime.vitals?._cons && runtime.vitals._cons !== "awake") { sceneUi.tabletsRefused?.(); return; }
    if (mouth) return;
    mouth = { ids: palm, at: time };
    palm = []; lift = 0;
    sceneUi.tabletsInMouth?.(tally(mouth.ids));
  }
  function swallow(chewed) {
    const t = tally(mouth.ids);
    mouth = null;
    if (chewed) playHand("crunch");
    sceneUi.tabletsTaken?.({ ...t, chewed });
  }
  function sayChew() {
    sceneUi.toldToChew?.();
    if (mouth) swallow(true);
  }

  function update(dt) {
    time += dt;
    // Left in the mouth with nothing said, they go down whole, whether or not the player is looking.
    if (mouth && time - mouth.at >= SWALLOW_S) swallow(false);
    if (!hands.live) return;
    const cam = hands.cam;
    cam.computeWorldMatrix(true);
    const eye = cam.position, fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(cam.upVector, fwd).normalize(), top = Vector3.Cross(fwd, right).normalize();
    const inView = (x, y, d) => eye.add(fwd.scale(d)).add(right.scale(x)).add(top.scale(y));
    const stand = (node, at, roll) => {
      node.position.copyFrom(at);
      node.rotationQuaternion = null;
      const c = Math.cos(roll), s = Math.sin(roll);
      node.rotation = Vector3.RotationFromAxis(right.scale(c).add(top.scale(s)), top.scale(c).subtract(right.scale(s)), fwd);
    };

    if (held != null) pour(bottles[held].tick(dt, grip));
    // The other hand, under the lip; carried up to the mouth once the bottle is down.
    const rest = inView(-0.005, -0.045, 0.38); // above the bottles' caps
    const f = face();
    const palmAt = Vector3.Lerp(rest, f.mouth.add(f.out.scale(0.03)).add(f.up.scale(-0.028)), lift);
    let handR = inView(0.16, -0.13, 0.42), neck = null;
    props.forEach((p, i) => {
      const b = bottles[i];
      if (i !== held) b.tick(dt, false);
      const tilt = (b.state.tilt * Math.PI) / 180;
      // Tipped, the bottle turns about its neck, which stays over the palm.
      const atNeck = inView(0.04, 0.012, 0.39);
      const upright = inView(0.11, -0.055, 0.4);
      const axis = top.scale(Math.cos(tilt)).subtract(right.scale(Math.sin(tilt)));
      const at = i !== held ? inView(ROW_X[i], -0.125, 0.47)
        : Vector3.Lerp(upright, atNeck.subtract(axis.scale(HIGH_M / 2)), clamp(tilt / 1.2, 0, 1));
      stand(p.root, at, i === held ? tilt : 0);
      // The cap turns as it is twisted, then sits on the floor beside its own bottle.
      if (b.state.capped) { p.cap.position.set(0, HIGH_M / 2 + 0.008 + CAP_M / 2 + b.state.twist * 0.004, 0); p.cap.rotation.y = b.state.twist * 9; }
      // Off, it is out of the way while the bottle is in the hand, then set down beside it.
      else p.cap.position.set(0.028, -HIGH_M / 2 + CAP_M / 2, 0);
      p.cap.setEnabled(b.state.capped || i !== held);
      if (i === held) { handR = at.add(right.scale(0.03)).add(top.scale(-0.012)).add(fwd.scale(0.01)); neck = at.add(axis.scale(HIGH_M / 2 + 0.014)); }
    });

    // Tablets: falling from the lip, or lying in the palm.
    const used = BOTTLES.map(() => 0);
    for (const d of falling) d.t += dt / 0.22;
    falling = falling.filter((d) => d.t < 1 && d.slot < palm.length);
    const place = (id, at) => {
      const i = BOTTLES.findIndex((b) => b.id === id), t = pools[i][used[i]++];
      if (!t) return;
      t.setEnabled(true); t.position.copyFrom(at);
      t.rotationQuaternion = null; t.rotation = Vector3.RotationFromAxis(right, fwd.scale(-1).add(top.scale(1.4)).normalize(), fwd.add(top.scale(0.7)).normalize());
    };
    palm.forEach((id, slot) => {
      const a = slot * 2.4, r = 0.0058 * Math.sqrt(slot);
      let at = palmAt.add(right.scale(Math.cos(a) * r)).add(fwd.scale(Math.sin(a) * r - 0.012)).add(top.scale(0.022 - 0.018 * lift));
      const fall = falling.find((d) => d.slot === slot);
      if (fall && neck) at = Vector3.Lerp(neck, at, fall.t * fall.t);
      place(id, at);
    });
    pools.forEach((pool, i) => { for (let k = used[i]; k < pool.length; k++) pool[k].setEnabled(false); });

    handsOn.hold({
      R: handR, pose: held != null ? "wrap" : "pinch", grip: held != null ? 1 : 0.3,
      // The hand's own palm sits below the point it is sent to, so it is sent higher while it holds them.
      L: palmAt.add(right.scale(-0.022)).add(top.scale(0.036 - 0.048 * lift)), poseL: "cradle",
    });
  }

  return {
    start, end, update,
    get active() { return hands.live; },
    /** For checks and the scene. */
    get palm() { return [...palm]; },
    get held() { return held; },
    get lift() { return lift; },
    get mouth() { return mouth ? [...mouth.ids] : null; },
    bottle(i) { return bottles?.[i] ?? null; },
    dispose() { hands.dispose(); for (const t of textures) t.dispose(); },
  };
}
