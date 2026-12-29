// epiSession.js: an epinephrine auto-injector in the player's own hands (the injector's rules are
// in epi.js, the circles in circles.js). The player looks across the patient's right thigh. Circles
// sit on the blue cap, the barrel and the orange end: the cap pulls off along the injector and goes
// back on if it is let go on its seat, the barrel is what it is carried by, and the orange end is
// where a thumb can go. Q or E turns it end for end. Pushing down past the leg with the barrel held
// is the jab; keeping hold keeps it in; drawing it up or letting go takes it out. Escape or the
// right button puts it down.
//
// Nothing says which end, how hard, where or how long.
import { MeshBuilder, Vector3 } from "@babylonjs/core";
import { createCloseup, limbFrame, jointAt, clamp } from "./closeup.js";
import { createCircles } from "./circles.js";
import { createInjector, PUSH_M } from "./epi.js";
import { playHand } from "../audio/handSounds.js";
import { onKeysLost } from "../player/keyGuard.js";

const BARREL_M = 0.11, BARREL_D = 0.024, ORANGE_M = 0.028, CAP_M = 0.022; // a 15 cm auto-injector
const LOW_M = BARREL_M / 2 + ORANGE_M;   // from its middle to the orange end
const CAP_SEAT = BARREL_M / 2 + CAP_M / 2;
const THIGH_HALF = 0.085;                // half the thigh's width: further out than this is past the leg
const DEPTH = 0.44, THUMB_M = 0.03;

export function createEpiSession({ scene, canvas, patient, handsOn, sceneUi, signal }) {
  let injector = null, x = 0, h = 0, pushed = false, thumbed = 0, capAt = null, capPull = null, frame = null;

  const hands = createCloseup({
    scene, canvas, signal, name: "epi",
    onDown: () => ring.down(),
    onUp: () => ring.up(),
    onKey: key,
    onMove: (dx, dy, dt) => ring.move(dx, dy, dt),
    onEnd: () => { takeOut(); ring.hide(); show(false); handsOn.hold(null); },
  });
  onKeysLost(() => { ring.up(); hands.keys.clear(); }, { signal });

  // ---- the injector -----------------------------------------------------------
  const body = hands.mat("#e8d24a"), orange = hands.mat("#e8701c"), blue = hands.mat("#1f63b5");
  const pen = hands.node();
  hands.cyl(BARREL_M, BARREL_D, BARREL_D, body, pen, 0, 0, 0);
  const tip = hands.cyl(ORANGE_M, BARREL_D * 0.9, BARREL_D * 0.75, orange, pen, 0, -BARREL_M / 2 - ORANGE_M / 2, 0);
  const cap = hands.cyl(CAP_M, BARREL_D * 0.8, BARREL_D * 0.8, blue);
  const label = MeshBuilder.CreatePlane("epi_label", { width: 0.022, height: 0.084 }, scene);
  hands.part(label, hands.print(192, 736, "#e8d24a", (line) => {
    line("EPINEPHRINE", 200, 32);
    line("auto-injector", 240, 26, "normal");
    line("0.3 mg", 320, 56);
    line("For allergic", 410, 24, "normal");
    line("emergencies", 440, 24, "normal");
    line("Intramuscular", 500, 24, "normal");
    line("EXP 04/2028", 640, 22, "normal", "#3c4246");
  }), pen, 0, 0.004, -BARREL_D / 2 - 0.0008);
  function show(on) { for (const m of [pen, ...pen.getChildMeshes(), cap]) m.setEnabled(on); }
  show(false);

  const inView = (vx, vy) => frame.center.add(frame.right.scale(vx)).add(frame.up.scale(vy));
  const onPen = (y) => { pen.computeWorldMatrix(true); return Vector3.TransformCoordinates(new Vector3(0, y, -BARREL_D / 2), pen.getWorldMatrix()); };
  const onThigh = () => Math.abs(x) <= THIGH_HALF;
  /** The injector's middle, in meters across the view from the skin under it. */
  const middle = () => ({ x, y: (onThigh() ? Math.max(h, -0.004) : h) + LOW_M });
  const seat = () => { const m = middle(); return { x: m.x, y: m.y + (injector.state.down === "orange" ? CAP_SEAT : -CAP_SEAT) }; };

  const ring = createCircles({
    scene, canvas, cam: hands.cam,
    circles: () => [
      { id: "cap", part: "blue cap", at: cap.position.clone() },
      { id: "barrel", part: "barrel", at: onPen(0) },
      { id: "tip", part: "orange end", at: onPen(-BARREL_M / 2 - ORANGE_M / 2) },
    ],
    onGrab: (id) => { if (id === "tip") thumbed = 0; if (id === "cap" && injector.state.safety) capPull = { x: 0, y: 0 }; },
    onDrag: drag,
    onDrop: drop,
  });

  const perPixel = () => (2 * DEPTH * Math.tan(hands.cam.fov / 2)) / Math.max(1, canvas.getBoundingClientRect().height);

  function drag(id, dx, dy) {
    const k = perPixel(), mx = dx * k, my = -dy * k;
    if (id === "barrel") {
      x = clamp(x + mx, -0.2, 0.2);
      h = clamp(h + my, -0.06, 0.22);
      if (h > 0.005) pushed = false;
      else if (onThigh() && -h >= PUSH_M && !pushed) { pushed = true; jab(); }
      if (h > 0.015 || !onThigh()) takeOut();
    } else if (id === "tip") {
      // Into the barrel is up with the orange end down, and down with it up.
      thumbed = Math.max(0, thumbed + (injector.state.down === "orange" ? my : -my));
      if (thumbed >= THUMB_M) { thumbed = -1; thumbIn(); }
    } else if (id === "cap") {
      if (!injector.state.safety) { capAt.x += mx; capAt.y += my; return; }
      if (!capPull) return;
      capPull.x += mx; capPull.y += my;
      const along = capPull.y * (injector.state.down === "orange" ? 1 : -1);
      // It comes off straight along the injector; dragged sideways it stays.
      if (along > 0.022 && along > Math.abs(capPull.x)) {
        injector.uncap(); playHand("click");
        const s = seat();
        capAt = { x: s.x + capPull.x, y: s.y + capPull.y };
        capPull = null;
      }
    }
  }
  function drop(id) {
    if (id === "barrel") takeOut();
    if (id !== "cap") return;
    if (injector.state.safety) { capPull = null; return; }
    const s = seat();
    if (Math.hypot(capAt.x - s.x, capAt.y - s.y) <= 0.018) { injector.recap(); playHand("click"); }
    else capAt = { x: clamp(capAt.x, -0.24, 0.24), y: 0.012 };
  }

  function jab() {
    const what = injector.push();
    if (what === "fired") { playHand("lancet"); playHand("click"); sceneUi.epiFired?.(); return; }
    playHand("press", 0.6);
    if (what !== "blunt") sceneUi.epiDud?.(what);
  }
  function thumbIn() {
    const what = injector.thumb();
    if (what === "thumb") { playHand("lancet"); sceneUi.epiThumb?.(); } else playHand("press", 0.4);
  }
  function takeOut() {
    const out = injector?.withdraw();
    if (out) sceneUi.epiOut?.(out);
  }

  function key(code) {
    if (!hands.live || (code !== "KeyQ" && code !== "KeyE")) return;
    injector.flip();
  }

  /**
   * The right thigh, seen from past the knee looking up it: the one view a seated patient's arms
   * stay out of. The skin point is on its front, a little to the outer side, nearer the knee.
   */
  function thigh() {
    const hip = jointAt(patient, "Thigh_R"), knee = jointAt(patient, "Shin_R"), other = jointAt(patient, "Thigh_L");
    const f = limbFrame(patient, knee, hip);
    const lateral = Vector3.Dot(f.right, hip.subtract(other)) < 0 ? f.right.scale(-1) : f.right;
    const up = f.n.add(lateral.scale(0.2)).normalize();
    const mid = Vector3.Lerp(knee, hip, 0.38);
    return { skin: mid.add(up.scale(0.082)), up, along: f.axis };
  }

  function start() {
    if (!hands.open()) return;
    // A fired injector stays fired for the call; a fresh one comes out of the box next time.
    if (!injector || injector.state.spent) { injector = createInjector(); capAt = null; }
    pushed = false; thumbed = 0; capPull = null;
    const t = thigh(), cam = hands.cam;
    cam.position = t.skin.add(t.along.scale(-0.36)).add(t.up.scale(0.26));
    cam.upVector = t.up;
    cam.setTarget(t.skin.add(t.up.scale(0.08)));
    cam.computeWorldMatrix(true);
    const fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(t.up, fwd).normalize();
    // `toward` is level, out of the screen at the player.
    frame = { center: t.skin, up: t.up, right, toward: Vector3.Cross(right, t.up).normalize() };
    if (Vector3.Dot(frame.toward, fwd) > 0) frame.toward.scaleInPlace(-1);
    x = 0.11; h = 0.035;
    show(true);
    ring.reset();
    hands.showItems([{ key: "Q E", label: "Turn it over" }], null);
    place();
  }
  const end = () => hands.close();

  function place() {
    const m = middle(), flipped = injector.state.down === "blue";
    const axis = flipped ? frame.up.scale(-1) : frame.up;
    const at = inView(m.x, m.y);
    pen.position.copyFrom(at);
    const side = Vector3.Cross(axis, frame.toward.scale(-1)).normalize();
    const z = Vector3.Cross(side, axis).normalize();
    pen.rotationQuaternion = null;
    pen.rotation = Vector3.RotationFromAxis(side, axis, z);
    // Once it has been fired and drawn out, the needle cover stands out further.
    const out = injector.state.spent && !injector.state.inside;
    tip.scaling.y = out ? 1.5 : 1;
    tip.position.y = -BARREL_M / 2 - (ORANGE_M * tip.scaling.y) / 2;
    let c;
    if (injector.state.safety) { const s = seat(); c = capPull ? { x: s.x + capPull.x * 0.25, y: s.y + capPull.y * 0.25 } : s; }
    else c = capAt ?? { x: 0.16, y: 0.012 };
    cap.position.copyFrom(inView(c.x, c.y));
    cap.rotationQuaternion = null;
    cap.rotation = Vector3.RotationFromAxis(side, axis, z);
    return at;
  }

  function update(dt) {
    injector?.tick(dt);
    if (!hands.live) return;
    const at = place();
    handsOn.hold({
      R: at.add(frame.right.scale(0.042)), pose: "wrap", grip: 1,
    });
    ring.draw();
  }

  return {
    start, end, update,
    get active() { return hands.live; },
    /** For checks and the scene. */
    get injector() { return injector; },
    get circles() { return ring; },
    get at() { return { x, h }; },
    dispose() { hands.dispose(); ring.hide(); },
  };
}
