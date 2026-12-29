// session.js: intranasal naloxone in the player's own hands (the carton's rules are in naloxone.js,
// the circles in circles.js). The player kneels at the face with the carton. Circles sit on its
// flap, on each card inside it, on a card's foil tab and blister, and on a freed sprayer's body and
// plunger. Holding the button on one takes hold of that part. A sealed blister moves as one piece;
// a peeled one gives up its sprayer. The nozzle goes into whichever nostril it is brought to, or
// none, and the plunger (its circle, or Space) fires wherever the nozzle then is. A fired sprayer
// carried down and let go is set aside. Escape or the right button puts everything down.
//
// Nothing says what to do next, and no nostril is marked.
import { MeshBuilder, Vector3 } from "@babylonjs/core";
import { createCloseup, readNose, clamp } from "./closeup.js";
import { createCircles } from "./circles.js";
import { createCarton } from "./naloxone.js";
import { HAND_POSES } from "../people/handPoses.js";
import { mixPose } from "../people/handsOn.js";
import { playHand } from "../audio/handSounds.js";
import { onKeysLost } from "../player/keyGuard.js";

// Positions are meters across and up the view from the nose.
const BOX = { x: 0.175, y: -0.1 }, BOX_W = 0.084, BOX_H = 0.13, BOX_TOP = BOX.y + BOX_H / 2;
const CARD_REST = [{ x: 0.008, y: -0.13 }, { x: 0.092, y: -0.13 }];
const SET_DOWN_Y = -0.165;  // a fired sprayer let go below this is set aside
const TIP_M = 0.041;        // from the sprayer's grips to the end of its nozzle
const PLUNGER_M = 0.036;
const NEAR = 0.86;          // held things are drawn this far along the sight line, clear of the face
const NOSTRIL_X = 0.009;

export function createNaloxoneSession({ scene, canvas, patient, handsOn, signal, onFired, onEnd, onSpent }) {
  let carton = null, boxDropped = false, frame = null, last = 0, pressed = 0, spray = 0, sprayed = null;
  let cards = CARD_REST.map((p) => ({ ...p })), sprayers = CARD_REST.map((p) => ({ ...p }));
  let drawn = null; // how far the hand has drawn on a peeled blister before the sprayer comes free

  const hands = createCloseup({
    scene, canvas, signal, name: "kneel",
    onDown: () => ring.down(),
    onUp: () => ring.up(),
    onKey: (code) => { if (code === "Space") press(); },
    onMove: (dx, dy, dt) => ring.move(dx, dy, dt),
    onEnd: putAway,
  });
  onKeysLost(() => { ring.up(); hands.keys.clear(); }, { signal });

  // ---- meshes -----------------------------------------------------------------
  // Our own device design, to the size of a single-dose nasal spray: nozzle up (+y).
  const white = hands.mat("#ECEAE4"), red = hands.mat("#B4303A"), foil = hands.mat("#9AA1A8"), board = hands.mat("#F1F0EC");
  const dome = hands.mat("#E6F0F4", { alpha: 0.22 }), mistMat = hands.mat("#DCEBF5", { alpha: 0.55, glow: 0.4 });
  const sticker = (name, w, h, material, parent, z, y = 0) => hands.part(MeshBuilder.CreatePlane(name, { width: w, height: h }, scene), material, parent, 0, y, z);

  const box = hands.node();
  hands.box(BOX_W, BOX_H, 0.03, board, box, 0, 0, 0);
  sticker("nx_label", 0.07, 0.1, hands.print(384, 548, "#5A6E8C", (line) => {
    line("NALOXONE HCl", 180, 46);
    line("nasal spray", 240, 38, "normal");
    line("4 mg", 330, 84);
    line("two single-dose sprays", 440, 30, "normal");
  }), box, -0.0156);
  const flap = hands.node(); flap.parent = box; flap.position.set(0, BOX_H / 2, 0.015);
  hands.box(BOX_W, 0.0012, 0.03, board, flap, 0, 0, -0.015); // shut, it lies across the top

  const backing = hands.print(288, 368, "#5A6E8C", (line) => { line("naloxone", 170, 44); line("4 mg", 230, 52); });
  const packs = [0, 1].map(() => {
    const card = hands.node();
    hands.box(0.072, 0.092, 0.002, foil, card, 0, 0, 0.012);
    hands.box(0.058, 0.082, 0.014, dome, card, 0, 0, 0.001);
    const film = hands.node(); film.parent = card; film.position.set(0.033, 0, -0.012);
    hands.box(0.066, 0.09, 0.0008, foil, film, -0.033, 0, 0); // hinged along its right edge
    sticker("nx_foil", 0.05, 0.062, backing, film, -0.0006).position.x = -0.033;
    return { card, film };
  });
  const devices = [0, 1].map(() => {
    const d = hands.node();
    hands.box(0.05, 0.012, 0.018, white, d, 0, 0.003, 0);              // top of the inverted U
    for (const side of [-1, 1]) {
      hands.box(0.01, 0.026, 0.018, white, d, side * 0.02, -0.016, 0); // its legs
      for (let i = 0; i < 4; i++) hands.box(0.0022, 0.0014, 0.017, white, d, side * (0.01 + i * 0.0038), 0.0097, 0);
    }
    hands.cyl(0.032, 0.0095, 0.012, white, d, 0, 0.025, 0);            // nozzle
    hands.ball(0.0095, white, d, 0, TIP_M, 0);
    const plunger = hands.cyl(0.028, 0.011, 0.011, red, d, 0, -0.018, 0);
    return { device: d, plunger };
  });
  const mist = Array.from({ length: 9 }, () => hands.ball(0.004, mistMat, null));
  const nostrils = [-1, 1].map(() => hands.ball(0.008, hands.mat("#3A1F1C"), null));
  const all = (node) => [node, ...node.getChildMeshes()];
  const show = (node, on) => { for (const m of all(node)) m.setEnabled(on); };
  function hideAll() { for (const n of [box, ...packs.map((p) => p.card), ...devices.map((d) => d.device), ...mist, ...nostrils]) show(n, false); }
  hideAll();

  // ---- where things are ---------------------------------------------------------
  /** The face in world space: where the nostrils are and which way is up the face and out of it. */
  function face() {
    const [nx, ny, nz] = readNose(patient);
    const head = patient.joints.Head; head.computeWorldMatrix(true);
    const m = head.getWorldMatrix(), at = (x, y, z) => Vector3.TransformCoordinates(new Vector3(x, y, z), m);
    const dir = (x, y, z) => Vector3.TransformNormal(new Vector3(x, y, z), m).normalize();
    return { nose: at(nx, ny - 0.008, nz - 0.008), side: dir(1, 0, 0), up: dir(0, 1, 0), out: dir(0, 0, 1) };
  }
  /** A point of the view plane, pulled a little toward the eye so nothing held sinks into the face. */
  const inView = (x, y, near = NEAR) => {
    const p = frame.f.nose.add(frame.right.scale(x)).add(frame.top.scale(y));
    return Vector3.Lerp(hands.cam.position, p, near);
  };
  /** Where a world point falls on the view plane. */
  function onPlane(p) {
    const eye = hands.cam.position, ray = p.subtract(eye);
    const q = eye.add(ray.scale(Vector3.Dot(frame.f.nose.subtract(eye), frame.fwd) / Vector3.Dot(ray, frame.fwd))).subtract(frame.f.nose);
    return { x: Vector3.Dot(q, frame.right), y: Vector3.Dot(q, frame.top) };
  }
  const nostrilAt = (side) => frame.f.nose.add(frame.f.side.scale(side === "left" ? NOSTRIL_X : -NOSTRIL_X));
  const tipOf = (i) => onPlane(inView(sprayers[i].x, sprayers[i].y).add(frame.axis.scale(TIP_M)));
  /** How far the nozzle's tip is from each nostril, as they look on the screen. */
  function away(i) {
    const tip = tipOf(i);
    const to = (side) => { const n = onPlane(nostrilAt(side)); return Math.hypot(tip.x - n.x, tip.y - n.y); };
    return { right: to("right"), left: to("left") };
  }
  const onDevice = (i, y) => {
    const d = devices[i].device; d.computeWorldMatrix(true);
    return Vector3.TransformCoordinates(new Vector3(0, y, -0.01), d.getWorldMatrix());
  };
  const tabAt = (i) => { const k = carton.state.units[i].peel; return { x: cards[i].x - 0.028 + 0.045 * k, y: cards[i].y + 0.038 - 0.05 * k }; };
  const inBoxAt = (i) => ({ x: BOX.x - 0.014 + 0.038 * i, y: BOX_TOP + 0.012 });

  function list() {
    const c = [];
    if (!boxDropped) {
      const lid = { x: BOX.x - 0.036, y: BOX_TOP + 0.028 * carton.state.flap };
      c.push({ id: "flap", part: "box flap", at: inView(lid.x, lid.y) });
    }
    carton.state.units.forEach((u, i) => {
      if (u.where === "box" && carton.open) { const p = inBoxAt(i); c.push({ id: `inbox${i}`, part: "card", at: inView(p.x, p.y) }); }
      if (u.where === "card") {
        c.push({ id: `blister${i}`, part: u.peel < 1 ? "blister pack" : "sprayer", at: inView(cards[i].x, cards[i].y - 0.008) });
        if (u.peel < 1) { const t = tabAt(i); c.push({ id: `tab${i}`, part: "foil tab", at: inView(t.x, t.y) }); }
      }
      if (u.where === "free") {
        c.push({ id: `sprayer${i}`, part: "sprayer", at: onDevice(i, 0) });
        c.push({ id: `plunger${i}`, part: "plunger", at: onDevice(i, -PLUNGER_M) });
      }
    });
    return c;
  }

  // ---- the hands ----------------------------------------------------------------
  const ring = createCircles({ scene, canvas, cam: hands.cam, circles: list, onGrab: grab, onDrag: drag, onDrop: drop });
  const parts = (id) => { const m = /^([a-z]+)(\d?)$/.exec(id); return { what: m[1], i: Number(m[2] || 0) }; };
  const perPixel = () => (2 * Vector3.Distance(hands.cam.position, frame.f.nose) * Math.tan(hands.cam.fov / 2)) / Math.max(1, canvas.getBoundingClientRect().height);
  const keepIn = (p) => { p.x = clamp(p.x, -0.21, 0.21); p.y = clamp(p.y, -0.2, 0.1); };

  function grab(id) {
    const { what, i } = parts(id);
    drawn = 0;
    if (what === "inbox" && carton.take(i)) {
      cards[i] = inBoxAt(i); cards[i].y -= 0.03;
      playHand("strap");
      if (carton.boxEmpty) show(box, true);
    } else if (what === "plunger") { last = i; press(); }
    else if (what === "sprayer") last = i;
  }
  function drag(id, dx, dy) {
    const { what, i } = parts(id), k = perPixel(), mx = dx * k, my = -dy * k;
    if (what === "flap") {
      const was = carton.open;
      carton.swing(my);
      if (was !== carton.open) playHand("click", 0.5);
    } else if (what === "tab") {
      // The foil comes away toward the far corner; pushing it back does not reseal it.
      const before = carton.state.units[i].peel;
      if (carton.peel(i, (mx * 0.67 - my * 0.74)) !== before) playHand("peel", 0.6);
    } else if (what === "inbox" || what === "blister") {
      const u = carton.state.units[i];
      if (u.where === "card" && (what === "inbox" || u.peel < 1)) { cards[i].x += mx; cards[i].y += my; keepIn(cards[i]); return; }
      if (u.where === "card") {
        drawn += Math.hypot(mx, my);
        if (drawn > 0.012 && carton.lift(i)) {
          sprayers[i] = { x: cards[i].x + mx, y: cards[i].y + my }; last = i;
          playHand("strap"); onSpent?.("wrapper"); // the emptied card
        }
      } else if (u.where === "free") move(i, mx, my);
    } else if (what === "sprayer") move(i, mx, my);
  }
  function move(i, mx, my) {
    sprayers[i].x += mx; sprayers[i].y += my; keepIn(sprayers[i]);
    carton.aim(i, away(i));
  }
  function drop(id) {
    const { what, i } = parts(id), u = carton.state.units[i];
    if (what === "flap") return;
    if (u?.where === "card" && !boxDropped && Math.abs(cards[i].x - BOX.x) < 0.05 && cards[i].y < BOX_TOP + 0.05 && carton.putBack(i)) { playHand("strap", 0.5); return; }
    if (u?.where === "free" && (what === "sprayer" || what === "blister" || what === "inbox") && sprayers[i].y < SET_DOWN_Y && carton.discard(i)) onSpent?.("sprayer");
    if (u?.where === "card" && what === "inbox" && Math.abs(cards[i].x - BOX.x) < 0.05) cards[i] = { ...CARD_REST[i] }; // drawn out, not carried off
  }

  /** The thumb on the plunger of the sprayer last handled, or any other loaded one. */
  function press() {
    if (!hands.live || !carton) return;
    const units = carton.state.units, ready = (i) => units[i].where === "free" && !units[i].spent;
    const i = units[last]?.where === "free" ? last : units.findIndex((_, k) => ready(k));
    if (i < 0) return;
    last = i; pressed = 0.5;
    const tip = tipOf(i);
    const fired = carton.press(i);
    if (!fired) { playHand("press", 0.4); return; } // already spent
    spray = 0.6; sprayed = { i, inside: fired.inside };
    playHand("click"); playHand("spray");
    onFired?.({ ...fired, where: fired.inside || Math.hypot(tip.x, tip.y) < 0.07 ? "face" : "air" });
  }

  function start() {
    if (!hands.open()) return;
    if (!carton || carton.used) {
      carton = createCarton(); boxDropped = false; last = 0;
      cards = CARD_REST.map((p) => ({ ...p })); sprayers = CARD_REST.map((p) => ({ ...p }));
    }
    pressed = 0; spray = 0; drawn = 0;
    const f = face(), cam = hands.cam;
    // Kneeling at the chest side of the face: looking down onto the nostrils.
    cam.position = f.nose.add(f.out.scale(0.38)).add(f.up.scale(-0.14));
    cam.upVector = f.up;
    cam.setTarget(f.nose.add(f.up.scale(-0.05)));
    cam.computeWorldMatrix(true);
    const fwd = cam.getForwardRay(1).direction.normalize();
    const right = Vector3.Cross(f.up, fwd).normalize();
    // Nozzle up into the nose from below: along the face and slightly in.
    frame = { f, fwd, right, top: Vector3.Cross(fwd, right).normalize(), axis: f.up.scale(0.82).add(f.out.scale(-0.57)).normalize() };
    ring.reset();
    place();
  }
  const end = () => hands.close();

  function putAway() {
    ring.hide();
    carton?.state.units.forEach((u, i) => {
      if (u.where !== "free") return;
      u.in = null; sprayers[i] = { ...CARD_REST[i] };
      if (carton.discard(i)) onSpent?.("sprayer");
    });
    if (carton?.boxEmpty && !boxDropped) { boxDropped = true; onSpent?.("carton"); }
    hideAll();
    handsOn.hold(null);
    onEnd?.();
  }

  function orient(node, x, y, z) { node.rotationQuaternion = null; node.rotation = Vector3.RotationFromAxis(x, y, z); }

  function place() {
    const { f, right, top, fwd, axis } = frame;
    nostrils.forEach((n, i) => { n.setEnabled(!patient.face); n.position.copyFrom(nostrilAt(i ? "left" : "right").add(f.out.scale(-0.001))); });
    show(box, !boxDropped);
    box.position.copyFrom(inView(BOX.x, BOX.y)); orient(box, right, top, fwd);
    flap.rotation.x = -carton.state.flap * 2.2;
    carton.state.units.forEach((u, i) => {
      const { card, film } = packs[i], { device, plunger } = devices[i];
      const stowed = u.where === "box" && carton.open && !boxDropped;
      show(card, u.where === "card" || stowed);
      show(device, u.where === "card" || u.where === "free");
      film.rotation.y = u.peel * 2.6;
      if (stowed) {
        // Standing in the open carton, their top edges showing.
        const p = inBoxAt(i);
        card.position.copyFrom(inView(p.x, BOX_TOP - 0.03).add(fwd.scale(0.006 * i - 0.003))); orient(card, right, top, fwd);
      } else if (u.where === "card") {
        card.position.copyFrom(inView(cards[i].x, cards[i].y)); orient(card, right, top, fwd);
        device.position.copyFrom(card.position.add(fwd.scale(-0.004))); orient(device, right, top, fwd);
        plunger.position.y = -0.018;
      } else if (u.where === "free") {
        const nose = u.in ? nostrilAt(u.in).add(axis.scale(0.004)) : null;
        device.position.copyFrom(nose ? nose.subtract(axis.scale(TIP_M)) : inView(sprayers[i].x, sprayers[i].y));
        const z = Vector3.Cross(right, axis).normalize();
        orient(device, Vector3.Cross(axis, z).normalize(), axis, z);
        plunger.position.y = u.spent ? -0.008 : -0.018 + (pressed > 0 && last === i ? 0.006 : 0);
      }
    });
  }

  function pose() {
    const held = ring.held ? parts(ring.held) : null, units = carton.state.units;
    const i = units[last]?.where === "free" ? last : units.findIndex((u) => u.where === "free");
    const side = boxDropped ? undefined : inView(BOX.x + 0.045, BOX.y - 0.02);
    const loose = mixPose(HAND_POSES.pinch, HAND_POSES.open, 0.45);
    if (held?.what === "flap") return { L: side, poseL: "packet", R: inView(BOX.x - 0.03, BOX_TOP + 0.028 * carton.state.flap + 0.006), pose: "pinch", grip: 1 };
    if (held && units[held.i].where === "card") {
      const at = held.what === "tab" ? tabAt(held.i) : cards[held.i];
      return { L: inView(cards[held.i].x - 0.035, cards[held.i].y - 0.035), poseL: "packet", R: inView(at.x, at.y), pose: "pinch", grip: 1 };
    }
    if (i < 0) return { L: side, poseL: "packet", R: inView(0.09, -0.2), pose: loose, grip: 1 };
    const d = devices[i].device, { axis, right, f } = frame;
    // Thumb under the plunger, fingers either side of the nozzle; the other hand steadies the head.
    return {
      R: d.position.add(axis.scale(-0.012)).add(right.scale(0.012)),
      pose: mixPose(HAND_POSES.syringe, HAND_POSES.wrap, pressed > 0 ? 0.45 : 0), grip: 1,
      L: units[i].in ? f.nose.add(f.up.scale(0.06)).add(right.scale(-0.115)).add(f.out.scale(-0.085)) : side,
      poseL: units[i].in ? "cradle" : "packet",
    };
  }

  function update(dt) {
    if (!hands.live) return;
    spray = Math.max(0, spray - dt); pressed = Math.max(0, pressed - dt);
    place();
    handsOn.hold(pose());
    const d = sprayed && devices[sprayed.i].device;
    for (const [n, m] of mist.entries()) {
      const on = spray > 0 && !!d; m.setEnabled(on);
      if (!on) continue;
      const a = n * 2.4, k = 1 - spray / 0.6, { axis, right, fwd } = frame;
      // In the nostril only a trace shows; otherwise it fans out from the tip.
      const reach = sprayed.inside ? 0.004 : 0.035;
      m.position.copyFrom(d.position.add(axis.scale(TIP_M + 0.6 * reach * k)).add(right.scale(Math.cos(a) * reach * k)).add(fwd.scale(Math.sin(a) * reach * k * 0.5)));
      m.scaling.setAll(1 + k * 1.5);
    }
    ring.draw();
  }

  return {
    start, end, update, press,
    get active() { return hands.live; },
    /** For checks only. */
    get carton() { return carton; },
    get circles() { return ring; },
    /** For checks only: where things are on the view plane, and meters for one screen pixel. */
    where: () => ({ cards, sprayers, perPixel: perPixel(), nostrils: ["right", "left"].map((n) => onPlane(nostrilAt(n))), tips: [0, 1].map(tipOf), away: (i) => away(i) }),
    dispose() { hands.dispose(); ring.hide(); },
  };
}
