// aspirinSession.js: tablets from the drug box in the player's own hands (the bottles' rules are in
// aspirin.js, the circles in circles.js). The player kneels by the patient's chest with four bottles
// in front of them and the other hand held out. A circle on a cap twists it off (drag sideways) and
// carries it, and lets it go back on over its bottle. A circle on a bottle picks it up and carries
// it; let go down by the others, it is set down. The circle on the base of the bottle in the hand
// tips it. The palm's circle carries the handful, to the mouth or anywhere; a circle on the top
// tablet takes one off, into the mouth, back into a bottle or onto the floor. T is what the player
// says. Escape or the right button puts everything down.
//
// Nothing says which bottle, how many tablets, to ask about allergies or to say chew. The labels are
// on the bottles, the tablets are in the palm, and the patient does what they are told.
import { MeshBuilder, Vector3 } from "@babylonjs/core";
import { createCloseup, faceFrame, readNose, clamp } from "./closeup.js";
import { createCircles } from "./circles.js";
import { BOTTLES, SWALLOW_S, CHEW_S, OVER_PALM_M, createBottle, tally } from "./aspirin.js";
import { playHand } from "../audio/handSounds.js";
import { onKeysLost } from "../player/keyGuard.js";

const BODY_M = 0.046, HIGH_M = 0.082, CAP_M = 0.018; // a 36 to 125 tablet bottle
const SEAT_M = HIGH_M / 2 + 0.008 + CAP_M / 2;
const DEPTH = 0.42, MAX_PALM = 12;
// Across the view, meters from its middle. The bottles stand right of the middle: the call's log
// covers the lower left.
const ROW_X = [0.015, 0.085, 0.155, 0.225], ROW_Y = -0.125;
const PALM_REST = { x: -0.012, y: -0.035 };
const MOUTH_M = 0.045; // let go this near the mouth, tablets go in [G]

export function createAspirinSession({ scene, canvas, patient, handsOn, runtime, sceneUi, signal }) {
  let bottles = null, held = null, palm = [], palmAt = { ...PALM_REST }, loose = null, mouth = null;
  let time = 0, falling = [], told = false, frame = null, spilling = false;

  const hands = createCloseup({
    scene, canvas, signal, name: "pills",
    onDown: () => ring.down(),
    onUp: () => ring.up(),
    onKey: (code) => { if (hands.live && code === "KeyT") sayChew(); },
    onMove: (dx, dy, dt) => ring.move(dx, dy, dt),
    onEnd: () => {
      // What is still in the hand goes back in the box; bottles stay as they were left.
      ring.hide(); palm = []; loose = null; falling = []; held = null;
      show(false);
      handsOn.hold(null);
    },
  });
  onKeysLost(() => { ring.up(); hands.keys.clear(); }, { signal });

  // ---- the props ------------------------------------------------------------
  const white = hands.mat("#efeee9"), capWhite = hands.mat("#f7f7f4");
  const labelMat = (def) => hands.print(320, 384, def.band, (line) => {
    line(def.title, 112, 52);
    line(def.strength, 170, 60);
    line(def.form, 226, 30);
    line(def.note, 266, 24, "normal");
    line(def.count, 300, 24, "normal");
    line(def.exp, 334, 22, "normal", "#3c4246");
  });
  const props = BOTTLES.map((def) => {
    const root = hands.node();
    hands.cyl(HIGH_M, BODY_M, BODY_M, white, root, 0, 0, 0);
    hands.cyl(0.008, BODY_M * 0.66, BODY_M * 0.66, white, root, 0, HIGH_M / 2 + 0.004, 0);
    const cap = hands.cyl(CAP_M, BODY_M * 0.74, BODY_M * 0.74, capWhite);
    // The label faces the player, just proud of the bottle.
    const label = MeshBuilder.CreatePlane("pills_label", { width: 0.043, height: 0.052 }, scene);
    hands.part(label, labelMat(def), root, 0, -0.006, -BODY_M / 2 - 0.0008);
    return { root, cap, mat: hands.mat(def.tablet) };
  });
  // Tablets are drawn from a small pool per bottle.
  const pools = BOTTLES.map((def, i) => Array.from({ length: MAX_PALM + 2 }, () => hands.cyl(0.004, def.tabletM, def.tabletM, props[i].mat)));
  function show(on) {
    for (const p of props) for (const m of [p.root, ...p.root.getChildMeshes(), p.cap]) m.setEnabled(on);
    for (const pool of pools) for (const t of pool) t.setEnabled(false);
  }
  show(false);

  // ---- where things are, across the view ------------------------------------
  const inView = (x, y, d = DEPTH) => frame.eye.add(frame.fwd.scale(d)).add(frame.right.scale(x)).add(frame.top.scale(y));
  const perPixel = () => (2 * DEPTH * Math.tan(hands.cam.fov / 2)) / Math.max(1, canvas.getBoundingClientRect().height);
  function mouthInView() {
    const v = faceFrame(patient).mouth.subtract(frame.eye);
    const d = Math.max(0.05, Vector3.Dot(v, frame.fwd)), k = DEPTH / d;
    return { x: Vector3.Dot(v, frame.right) * k, y: Vector3.Dot(v, frame.top) * k, d };
  }
  const near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) <= r;
  /** A bottle's long axis across the view: tipped, its top goes to the left. */
  const axisOf = (i) => { const t = (bottles[i].rules.state.tilt * Math.PI) / 180; return { x: -Math.sin(t), y: Math.cos(t) }; };
  const along = (i, m) => { const b = bottles[i], a = axisOf(i); return { x: b.pos.x + a.x * m, y: b.pos.y + a.y * m }; };
  const spout = (i) => along(i, HIGH_M / 2 + 0.012);
  const tabletTop = () => ({ x: palmAt.x + 0.012, y: palmAt.y + 0.022 });

  const ring = createCircles({
    scene, canvas, cam: hands.cam,
    circles: () => {
      const out = [];
      bottles.forEach((b, i) => {
        out.push({ id: `cap${i}`, part: "cap", at: props[i].cap.position.clone() });
        const body = along(i, 0);
        out.push({ id: `body${i}`, part: "bottle", at: inView(body.x, body.y, DEPTH - BODY_M / 2) });
        if (i === held) { const base = along(i, -HIGH_M / 2); out.push({ id: `base${i}`, part: "base", at: inView(base.x, base.y, DEPTH - BODY_M / 2) }); }
      });
      out.push({ id: "palm", part: "your palm", at: inView(palmAt.x - 0.03, palmAt.y + 0.004) });
      if (palm.length || loose) { const p = loose ?? tabletTop(); out.push({ id: "tablet", part: "a tablet", at: inView(p.x, p.y) }); }
      return out;
    },
    onGrab: grab,
    onDrag: drag,
    onDrop: drop,
  });

  function grab(id) {
    const i = Number(id.slice(-1));
    if (id.startsWith("body") && held !== i) {
      if (held != null) setDown(held);
      held = i;
      playHand("pills", 0.4);
    } else if (id === "tablet" && !loose && palm.length) {
      loose = { id: palm.pop(), ...tabletTop() };
      falling = falling.filter((d) => d.slot < palm.length);
    }
  }

  function drag(id, dx, dy, dt) {
    const k = perPixel(), mx = dx * k, my = -dy * k;
    const slide = (p) => { p.x = clamp(p.x + mx, -0.22, 0.26); p.y = clamp(p.y + my, -0.15, 0.2); };
    if (id === "palm") { slide(palmAt); return; }
    if (id === "tablet") { if (loose) slide(loose); return; }
    const i = Number(id.slice(-1)), b = bottles[i];
    if (id.startsWith("body")) slide(b.pos);
    // Drawing the base one way swings the top the other.
    else if (id.startsWith("base")) catchOrSpill(i, b.rules.tip(dx, dt));
    else if (id.startsWith("cap")) {
      if (!b.rules.state.capped) { slide(b.cap); b.away ||= !near(b.cap, along(i, SEAT_M), 0.03); return; }
      if (b.rules.twist(dx)) { playHand("capoff"); b.cap = along(i, SEAT_M); b.away = false; }
      else if (Math.abs(dx) > 2) playHand("ratchet", 0.4);
    }
  }

  /** A bottle goes down on the floor where it is let go, in line with the others. */
  function setDown(i) {
    const b = bottles[i];
    b.pos.y = ROW_Y;
    b.rules.tick(1, false); // and stands
    if (held === i) held = null;
  }

  function drop(id) {
    if (id === "palm") {
      if (near(palmAt, mouthInView(), MOUTH_M)) { const all = palm; palm = []; falling = []; intoMouth(all); palmAt = { ...PALM_REST }; }
      return;
    }
    if (id === "tablet") { dropTablet(); return; }
    const i = Number(id.slice(-1)), b = bottles[i];
    if (id.startsWith("body")) { if (b.pos.y < ROW_Y + 0.035) setDown(i); }
    else if (id.startsWith("base")) b.rules.tick(1, false); // let go, it stands up in the hand
    else if (id.startsWith("cap") && !b.rules.state.capped) {
      // Brought back onto its bottle it goes on; only just twisted off, or anywhere else, it is set down.
      if (b.away && near(b.cap, along(i, SEAT_M), 0.022)) { b.rules.recap(); playHand("click"); }
      else b.cap = { x: clamp(b.cap.x, -0.2, 0.26), y: ROW_Y - HIGH_M / 2 + CAP_M / 2 };
    }
  }

  function dropTablet() {
    if (!loose) return;
    const t = loose;
    loose = null;
    if (near(t, mouthInView(), MOUTH_M)) { intoMouth([t.id]); return; }
    if (bottles.some((b, i) => !b.rules.state.capped && near(t, spout(i), 0.03))) { playHand("pills", 0.5); return; }
    if (near(t, palmAt, 0.06)) { palm.push(t.id); return; }
    spilled(1);
  }

  /** Tablets leaving a bottle: into the palm if the spout is over it, or onto the floor. */
  function catchOrSpill(i, n) {
    if (!n) { if (bottles[i].rules.state.tilt <= 0) spilling = false; return; }
    const s = spout(i), over = Math.abs(s.x - palmAt.x) <= OVER_PALM_M && s.y >= palmAt.y;
    playHand("pills", 0.8);
    if (!over) { spilled(n); return; }
    for (let k = 0; k < n && palm.length < MAX_PALM; k++) {
      falling.push({ slot: palm.length, t: 0, bottle: i });
      palm.push(BOTTLES[i].id);
    }
  }
  function spilled() {
    if (spilling) return;
    spilling = true;
    sceneUi.tabletsSpilled?.();
  }

  // ---- the patient -----------------------------------------------------------
  const awake = () => !runtime.vitals?._cons || runtime.vitals._cons === "awake";
  function intoMouth(ids) {
    if (!ids.length) return;
    const up = awake();
    sceneUi.tabletsInMouth?.(tally(ids), up);
    if (!up) return;
    // Already told: they chew as the tablets arrive.
    mouth = { ids: [...(mouth?.ids ?? []), ...ids], at: told ? time - SWALLOW_S + CHEW_S : time };
  }
  function swallow() {
    const t = tally(mouth.ids), chewed = told;
    mouth = null;
    if (chewed) playHand("crunch");
    sceneUi.tabletsTaken?.({ ...t, chewed });
  }
  function sayChew() {
    const up = awake();
    if (up) told = true;
    sceneUi.toldToChew?.();
    if (mouth && up) mouth.at = Math.min(mouth.at, time - SWALLOW_S + CHEW_S);
  }

  function start() {
    if (!hands.open()) return;
    // The same bottles for the whole call: what was opened or moved stays so.
    bottles ??= BOTTLES.map((b, i) => ({ rules: createBottle(b.id), pos: { x: ROW_X[i], y: ROW_Y }, cap: null }));
    held = null; palm = []; loose = null; falling = []; spilling = false;
    palmAt = { ...PALM_REST };
    readNose(patient);
    const f = faceFrame(patient), cam = hands.cam;
    cam.position = f.mouth.add(f.out.scale(0.56)).add(f.up.scale(-0.2));
    cam.upVector = f.up;
    cam.setTarget(f.mouth.add(f.up.scale(-0.12)));
    cam.computeWorldMatrix(true);
    const fwd = cam.getForwardRay(1).direction;
    const right = Vector3.Cross(cam.upVector, fwd).normalize(), top = Vector3.Cross(fwd, right).normalize();
    frame = { eye: cam.position.clone(), fwd, right, top };
    show(true);
    ring.reset();
    hands.showItems([{ key: "T", label: "Say: chew them" }], null);
    place(0);
  }
  const end = () => hands.close();

  const stand = (node, at, roll) => {
    node.position.copyFrom(at);
    node.rotationQuaternion = null;
    const c = Math.cos(roll), s = Math.sin(roll);
    node.rotation = Vector3.RotationFromAxis(frame.right.scale(c).add(frame.top.scale(s)), frame.top.scale(c).subtract(frame.right.scale(s)), frame.fwd);
  };

  /** Put every prop where the state says. Returns the hands' places. */
  function place(dt) {
    const m = mouthInView();
    // Brought to the face, things go in to a finger's width short of the lips.
    const depthAt = (p) => DEPTH + (Math.max(0.2, m.d - 0.03) - DEPTH) * Math.max(0, 1 - Math.hypot(p.x - m.x, p.y - m.y) / 0.14);
    const seen = (p, d) => inView(p.x * (d / DEPTH), p.y * (d / DEPTH), d);
    let handR = seen({ x: 0.17, y: -0.14 }, DEPTH);
    props.forEach((p, i) => {
      const b = bottles[i], tilt = (b.rules.state.tilt * Math.PI) / 180;
      const at = inView(b.pos.x, b.pos.y);
      stand(p.root, at, tilt);
      // The cap turns as it is twisted; off, it is where it was put.
      const s = along(i, SEAT_M);
      if (b.rules.state.capped) { b.cap = s; stand(p.cap, inView(s.x, s.y), tilt); p.cap.rotate(frame.top, b.rules.state.twist * 6); }
      else stand(p.cap, inView(b.cap.x, b.cap.y), 0);
      if (i === held) handR = at.add(frame.right.scale(0.03)).add(frame.top.scale(-0.012)).add(frame.fwd.scale(0.01));
    });

    const palmDepth = depthAt(palmAt), palmWorld = seen(palmAt, palmDepth);
    const used = BOTTLES.map(() => 0);
    for (const d of falling) d.t += dt / 0.22;
    falling = falling.filter((d) => d.t < 1 && d.slot < palm.length);
    const lay = (id, at) => {
      const i = BOTTLES.findIndex((b) => b.id === id), t = pools[i][used[i]++];
      if (!t) return;
      t.setEnabled(true); t.position.copyFrom(at);
      t.rotationQuaternion = null;
      t.rotation = Vector3.RotationFromAxis(frame.right, frame.fwd.scale(-1).add(frame.top.scale(1.4)).normalize(), frame.fwd.add(frame.top.scale(0.7)).normalize());
    };
    palm.forEach((id, slot) => {
      const a = slot * 2.4, r = 0.0058 * Math.sqrt(slot);
      let at = palmWorld.add(frame.right.scale(Math.cos(a) * r)).add(frame.fwd.scale(Math.sin(a) * r - 0.012)).add(frame.top.scale(0.008));
      const fall = falling.find((d) => d.slot === slot);
      if (fall) { const s = spout(fall.bottle); at = Vector3.Lerp(inView(s.x, s.y), at, fall.t * fall.t); }
      lay(id, at);
    });
    if (loose) lay(loose.id, seen(loose, depthAt(loose)));
    if (mouth) { const lips = faceFrame(patient); mouth.ids.slice(0, 4).forEach((id, k) => lay(id, lips.mouth.add(frame.right.scale((k - 1.5) * 0.006)).add(lips.out.scale(0.004)))); }
    pools.forEach((pool, i) => { for (let k = used[i]; k < pool.length; k++) pool[k].setEnabled(false); });
    return { handR, palmWorld };
  }

  function update(dt) {
    time += dt;
    // Left in the mouth, they go down whether or not the player is looking.
    if (mouth && time - mouth.at >= SWALLOW_S) swallow();
    if (!hands.live) return;
    bottles.forEach((b, i) => { if (ring.held === `base${i}`) catchOrSpill(i, b.rules.tick(dt, true)); });
    const { handR, palmWorld } = place(dt);
    handsOn.hold({
      R: handR, pose: held != null ? "wrap" : "pinch", grip: held != null ? 1 : 0.3,
      // The hand's own palm sits below the point it is sent to, so it is sent higher.
      L: palmWorld.add(frame.right.scale(-0.022)).add(frame.top.scale(0.022)), poseL: "cradle",
    });
    ring.draw();
  }

  return {
    start, end, update,
    get active() { return hands.live; },
    /** For checks and the scene. */
    get palm() { return [...palm]; },
    get held() { return held; },
    get mouth() { return mouth ? [...mouth.ids] : null; },
    get circles() { return ring; },
    bottle(i) { return bottles?.[i]?.rules ?? null; },
    /** Where things are across the view, for checks. */
    where() { return { palm: { ...palmAt }, mouth: mouthInView(), bottles: bottles.map((b) => ({ ...b.pos })), perPixel: perPixel() }; },
    dispose() { hands.dispose(); ring.hide(); },
  };
}
