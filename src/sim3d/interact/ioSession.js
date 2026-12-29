// ioSession.js: drilling an intraosseous needle in with the player's own hands. They look down on
// the shin, the point of the shoulder or the breastbone. The mouse carries what is in their fingers
// and the left button grips: leaning on the driver puts the needle through the skin onto bone, Space
// is the trigger, drawing the mouse back lifts the driver away, and the flush goes in while the
// button is held on it.
//
// The bone's own shape is there to see and nothing else marks the spot. Off it the tip skates; on
// it the cortex gives once, and a finger that stays on the trigger carries on out the far side. The
// rules are io.js.
import { Vector3, MeshBuilder } from "@babylonjs/core";
import { createCloseup, jointAt, limbFrame, surfaceAt, clamp, V } from "./closeup.js";
import { createDrive, IO_SITES, OFFSET_M, SKIN_DEPTH } from "./io.js";
import { playHand } from "../audio/handSounds.js";
import { HAND_POSES } from "../people/handPoses.js";

const MOUSE_M = 0.0003;       // metres of hand travel for a pixel of mouse [A]
const FLUSH_S = 2.5;
const NEEDLE_M = 0.04;

/**
 * The stretch of the patient being worked on: a point on the skin for `u` metres up and `v` across
 * from where the bone is, the way out of the skin, and where the needle belongs on it.
 */
export function ioGeometry(patient, site) {
  if (site === "sternum") {
    const chest = patient.joints.Chest, spine = patient.joints.Spine;
    chest.computeWorldMatrix(true); spine.computeWorldMatrix(true);
    const at = Vector3.TransformCoordinates(V(0, 0.22, 0.12), spine.getWorldMatrix()); // the chest's own front (people/handsOn.js)
    const up = jointAt(patient, "Head").subtract(at);
    let n = Vector3.TransformNormal(V(0, 0, 1), spine.getWorldMatrix()).normalize();
    const axis = up.subtract(n.scale(Vector3.Dot(up, n))).normalize();
    const right = Vector3.Cross(axis, n.scale(-1)).normalize();
    // Over the shirt: the bared patch is drawn just outside whatever the chest is wearing.
    const proud = Math.max(0.012, (surfaceAt(patient, at.add(axis.scale(0.04)), n, 0.04) ?? 0) + 0.008);
    const skin = (u, v, lift = 0) => at.add(axis.scale(u)).add(right.scale(v)).add(n.scale(proud - 2 * v * v - 1.2 * u * u + lift));
    // The notch at the top of the breastbone is felt and seen; the spot is a finger's width under it. [A]
    return { axis, n, right, skin, proud, land: { u: 0.04, v: 0 }, bump: { u: 0.058, v: 0, dip: true }, reach: { u: 0.1, v: 0.07 }, from: 0.35 };
  }
  const leg = site.startsWith("tibia"), side = site.endsWith("R") ? "R" : "L";
  const near = jointAt(patient, leg ? `Shin_${side}` : `UpperArm_${side}`); // the knee, or the shoulder
  const far = jointAt(patient, leg ? `Foot_${side}` : `LowerArm_${side}`);
  const frame = limbFrame(patient, far, near);
  const origin = near.subtract(frame.axis.scale(leg ? 0.045 : 0.035));
  // Wide enough to sit outside the trouser leg or sleeve there.
  const radius = clamp((surfaceAt(patient, origin, frame.n) ?? 0) + 0.005, leg ? 0.056 : 0.052, leg ? 0.095 : 0.1);
  const other = jointAt(patient, leg ? `Thigh_${side === "R" ? "L" : "R"}` : `UpperArm_${side === "R" ? "L" : "R"}`);
  const mine = jointAt(patient, leg ? `Thigh_${side}` : `UpperArm_${side}`);
  const medial = Math.sign(Vector3.Dot(other.subtract(mine), frame.right)) || 1;
  const skin = (u, v, lift = 0) => {
    const o = clamp(v, -radius * 0.92, radius * 0.92);
    return origin.add(frame.axis.scale(u)).add(frame.right.scale(v)).add(frame.n.scale(Math.sqrt(radius * radius - o * o) + lift));
  };
  // Shin: the bump below the knee, and the flat of the bone on its inner side. Shoulder: the knob of
  // the greater tubercle, on the outer front. [A] adult landmarks.
  const bump = leg ? { u: 0, v: 0 } : { u: 0, v: -medial * 0.012 };
  const land = leg ? { u: -0.008, v: medial * 0.022 } : bump;
  // Looked at from the outer side, so the driver in the hand does not stand between eye and bone.
  return { axis: frame.axis, n: frame.n, right: frame.right, skin, land, bump, radius, origin, reach: { u: 0.07, v: radius }, from: -medial };
}

export function createIoSession({ scene, canvas, patient, handsOn, runtime, signal, note, onPlaced, onFailed, onEnd, onSpent }) {
  let site = "tibiaR", geo = null, drive = null, held = "4", u = 0, v = 0, gripping = false;
  let standing = false, flush = 0, swell = 0, done = false, since = 0, buzz = 0, pull = 0, wet = [], said = new Set(), unpacked = false;
  const kit = createCloseup({ scene, canvas, signal, name: "io", onDown: down, onUp: up, onKey: key, onMove: move, onEnd: finish });
  const { mat, part, box, cyl, ball, aim } = kit;
  const steel = mat("#B8C0C6", { glow: 0.15 }), hubMat = mat("#3A78C8"), body = mat("#2B3238"), trim = mat("#D8B03A"), pad = mat("#F4F6F2"),
    clear = mat("#E8EEF2", { alpha: 0.45 }), saline = mat("#DDEAF2", { alpha: 0.7 }), puff = mat("#E3AE93", { alpha: 0.9 }),
    sheen = mat("#CFE8F2", { alpha: 0.28 }), tip = mat("#D9A684"), shade = mat("#8E6A57", { alpha: 0.45 });
  // The driver: a pistol body with its grip, the chuck, and the needle with its hub.
  const driver = kit.node();
  driver.scaling.setAll(0.75);
  box(0.042, 0.075, 0.05, body, driver, 0, 0.07, 0);
  box(0.03, 0.04, 0.085, body, driver, 0, 0.05, -0.05).rotation.x = 0.5;
  box(0.044, 0.012, 0.052, trim, driver, 0, 0.1, 0);
  cyl(0.016, 0.02, 0.014, steel, driver, 0, 0.026, 0);
  const needle = cyl(NEEDLE_M, 0.0022, 0.0022, steel), hub = cyl(0.014, 0.012, 0.009, hubMat);
  const swab = box(0.03, 0.006, 0.03, pad);
  const finger = part(MeshBuilder.CreateCapsule("io_finger", { height: 0.05, radius: 0.009, tessellation: 10 }, scene), tip);
  const syringe = kit.node();
  cyl(0.06, 0.017, 0.017, clear, syringe, 0, 0.04, 0);
  const fill = cyl(0.055, 0.014, 0.014, saline, syringe, 0, 0.04, 0), plunger = cyl(0.05, 0.006, 0.006, pad, syringe, 0, 0.09, 0);
  const lump = ball(1, puff), bump = ball(1, puff), dip = ball(1, shade);
  let patch = null;
  const groups = () => [driver, ...driver.getChildMeshes(), needle, hub, swab, finger, syringe, ...syringe.getChildMeshes(), lump, bump, dip, patch, ...wet.map((w) => w.mesh)];
  for (const m of groups()) m?.setEnabled(false);

  const once = (id, text) => { if (!said.has(id)) { said.add(id); note(text); } };
  const awake = () => ["awake", "confused"].includes(runtime.vitals?._cons);
  const { pr, Subj } = runtime.scenario;
  const verb = (w) => (pr.plural ? w : `${w}s`);
  const distance = () => Math.hypot(u - geo.land.u, v - geo.land.v);
  const inSkin = () => !!drive && drive.state.depth > 0;

  function build() {
    patch?.dispose();
    const skin = kit.skin(patient);
    if (site === "sternum") {
      patch = ball(1, skin);
      patch.position.copyFrom(geo.skin(0, 0, -0.022));
      patch.scaling.set(0.17, 0.044, 0.22);
      patch.rotationQuaternion = null;
      patch.rotation = Vector3.RotationFromAxis(geo.right, geo.n, geo.axis);
    } else {
      const path = [];
      for (let i = 0; i <= 14; i++) path.push(geo.origin.add(geo.axis.scale(-0.12 + (0.17 * i) / 14)));
      patch = part(MeshBuilder.CreateTube("io_limb", { path, radius: geo.radius, tessellation: 28, cap: 3 }, scene), skin);
    }
    bump.material = skin;
    bump.setEnabled(!geo.bump.dip); dip.setEnabled(!!geo.bump.dip);
    const m = geo.bump.dip ? dip : bump;
    m.position.copyFrom(geo.skin(geo.bump.u, geo.bump.v, geo.bump.dip ? -0.003 : -0.006));
    m.rotationQuaternion = null;
    m.rotation = Vector3.RotationFromAxis(geo.right, geo.n, geo.axis);
    m.scaling.set(0.026, geo.bump.dip ? 0.008 : 0.02, geo.bump.dip ? 0.014 : 0.032);
    patch.setEnabled(true);
  }

  function down() {
    gripping = true; pull = 0;
    if (held === "2" && !done) {
      if (!drive) drive = createDrive({ pat: runtime.patient, distance: distance() });
      if (!unpacked) { unpacked = true; onSpent?.("wrapper"); } // the needle set out of its pack
      standing = false; // the driver is back on the needle
    }
  }
  function up() {
    gripping = false;
    if (drive && drive.state.depth < SKIN_DEPTH * 0.5) drive = null; // never through the skin
  }
  function key(code) {
    const pick = { Digit1: "1", Digit2: "2", Digit3: "3", Digit4: "4" }[code];
    if (!pick || (inSkin() && !standing)) return; // the driver is on a needle that is in somebody
    held = pick; gripping = false;
  }
  function move(dx, dy) {
    if (done) return;
    const du = -dy * MOUSE_M, dv = dx * MOUSE_M;
    if (inSkin() && gripping && (held === "2" || held === "4")) {
      pull = Math.max(0, pull - du); // drawn back toward themselves
      if (pull > 0.025) liftOff();
      return;
    }
    if (inSkin()) { if (!standing) return; }
    u = clamp(u + du, -geo.reach.u, geo.reach.u);
    v = clamp(v + dv, -geo.reach.v, geo.reach.v);
    if (held === "1" && gripping) rub();
  }
  /** Lift what is held off the needle, or the needle out. */
  function liftOff() {
    gripping = false; pull = 0;
    if (held === "4") {
      if (!standing) return;
      note("You twist the needle back out.");
      onSpent?.("sharp");
      drive = null; standing = false;
      return;
    }
    if (drive.state.depth <= SKIN_DEPTH + 0.01) { drive = null; note("You lift the needle back off the bone."); return; }
    standing = true; held = "3";
    kit.tone(1500, 0.03, 0.04);
    note(drive.state.gave ? "You lift the driver off. The needle stands up on its own." : "You lift the driver off. The needle leans over in the skin.");
  }
  function rub() {
    if (wet.some((w) => Math.hypot(w.u - u, w.v - v) < 0.009)) return;
    const mesh = part(MeshBuilder.CreateDisc("io_wet", { radius: 0.015, tessellation: 14 }, scene), sheen);
    aim(mesh, geo.skin(u, v, 0.001), geo.n);
    mesh.rotate(new Vector3(1, 0, 0), Math.PI / 2);
    wet.push({ mesh, u, v, at: since });
    playHand("wipe");
  }

  function update(dt) {
    if (!kit.live) return;
    since += dt; buzz -= dt;
    if (drive && held === "2" && gripping && !done) {
      drive.press(dt);
      if (kit.keys.has("Space") && drive.state.depth >= SKIN_DEPTH) {
        const skating = drive.skating;
        const gave = drive.drill(dt);
        if (buzz <= 0) { buzz = 0.07; kit.tone(skating ? 140 : drive.state.gave ? 260 : 190, 0.09, 0.05, "sawtooth"); }
        if (skating) once("skate", "The tip skates on the bone.");
        else if (awake()) once("drill", `${Subj} ${verb("yell")} as the driver runs.`);
        if (gave) { kit.hiss(0.05, 0.4, 700); note("You feel it give."); }
      }
    }
    if (held === "3" && gripping && standing && !done) doFlush(dt);
    draw(dt);
  }
  function doFlush(dt) {
    const result = drive.verdict;
    const was = flush;
    if (was === 0) { kit.hiss(0.4, 0.06, 1200); if (awake() && result === "success") note(`${Subj} ${verb("cry")} out as the flush goes into the bone.`.replace("crys", "cries")); }
    flush = Math.min(1, flush + (dt / FLUSH_S) * (result === "shallow" ? 0.1 : 1));
    if (result === "shallow" && flush > 0.03) once("stiff", "The flush will not go.");
    if (result === "through") { swell = flush; if (flush > 0.3) once("puff", site === "sternum" ? "The skin round the needle swells as you push." : "The far side of the limb swells as you push."); }
    if (flush < 1) return;
    done = true; gripping = false;
    if (result === "success") {
      note("The flush goes in against a firm push and the skin stays flat. You secure the needle.");
      playHand("peel");
      onPlaced({ site });
    } else {
      note("You take the needle out and hold pressure.");
      onSpent?.("sharp");
      onFailed({ site, why: result });
    }
  }

  /** Where the eyes are for a point looked at: above it, toward their own side. */
  const eyeFor = (look) => look.add(geo.n.scale(0.25)).subtract(geo.axis.scale(0.1)).add(geo.right.scale(0.24 * geo.from));
  function draw(dt) {
    const look = geo.skin(inSkin() ? geo.land.u * 0.5 + u * 0.5 : u * 0.5, v * 0.5);
    const eye = eyeFor(look);
    kit.cam.position = Vector3.Lerp(kit.cam.position, eye, Math.min(1, dt * 8));
    kit.cam.upVector = geo.axis;
    kit.cam.setTarget(kit.cam.position.add(look.subtract(eye)));
    for (const w of wet) w.mesh.setEnabled(since - w.at < 14);

    swab.setEnabled(held === "1");
    if (held === "1") aim(swab, geo.skin(u, v, gripping ? 0.004 : 0.018), geo.n);
    finger.setEnabled(held === "4");
    if (held === "4") aim(finger, geo.skin(u, v, gripping ? 0.022 : 0.032), geo.n.add(geo.axis.scale(-0.7)));

    // The needle stands where it went in; a skating tip wanders while the trigger is down.
    const depth = drive?.state.depth ?? 0;
    const skate = drive?.skating && kit.keys.has("Space") && gripping ? 0.0025 * Math.sin(since * 60) : 0;
    const base = geo.skin(u + skate, v + skate * 0.6);
    const lean = standing && !drive?.state.gave ? geo.right.scale(0.5) : V(0, 0, 0);
    const out = geo.n.add(lean).normalize();
    const onSkin = depth > 0 || held === "2";
    const sink = Math.max(0, depth - SKIN_DEPTH) / (1 - SKIN_DEPTH) * 0.028;
    const rest = depth > 0 ? -0.004 - sink : 0.014;
    needle.setEnabled(onSkin); aim(needle, base.add(out.scale(rest + NEEDLE_M / 2)), out);
    hub.setEnabled(onSkin); aim(hub, base.add(out.scale(rest + NEEDLE_M + 0.006)), out);
    const onDriver = held === "2" && !standing;
    driver.setEnabled(onDriver); for (const m of driver.getChildMeshes()) m.setEnabled(onDriver);
    if (onDriver) aim(driver, base.add(out.scale(rest + NEEDLE_M)), out);

    const flushing = held === "3";
    syringe.setEnabled(flushing); for (const m of syringe.getChildMeshes()) m.setEnabled(flushing);
    const top = base.add(out.scale(rest + NEEDLE_M + 0.012));
    if (flushing) {
      aim(syringe, standing ? top : geo.skin(u, v, 0.03), out);
      fill.scaling.y = Math.max(0.04, 1 - flush); fill.position.y = 0.04 - 0.027 * flush;
      plunger.position.y = 0.09 - 0.05 * flush;
    }
    lump.setEnabled(swell > 0.02);
    if (lump.isEnabled()) { lump.position.copyFrom(geo.skin(u - 0.03, v, -0.008)); lump.scaling.setAll(0.01 + 0.035 * swell); }

    handsOn.hold({
      // The hand is on the driver's grip or the syringe's end, behind what it holds.
      R: (held === "2" ? base.add(out.scale(rest + NEEDLE_M + 0.09)).subtract(geo.axis.scale(0.08))
        : held === "3" ? top.add(out.scale(0.11)).subtract(geo.axis.scale(0.04)) : geo.skin(u, v, 0.05).subtract(geo.axis.scale(0.08))),
      pose: held === "2" || held === "3" ? HAND_POSES.wrap : HAND_POSES.pinch, grip: 1,
      // The other hand steadies the limb, well clear of the drill.
      L: geo.skin(-0.09, -geo.reach.v * 0.8, 0), poseL: "cradle",
    });
    kit.showItems([
      { key: "1", label: "Alcohol swab" }, { key: "2", label: "IO driver" }, { key: "3", label: "Saline flush" }, { key: "4", label: "Fingers" },
    ], held);
  }

  function start(at) {
    if (kit.live || !IO_SITES[at]) return;
    site = at; geo = ioGeometry(patient, site);
    drive = null; held = "4"; u = geo.land.u + 0.03; v = geo.land.v + 0.025; standing = false; flush = 0; swell = 0; done = false;
    gripping = false; said = new Set(); for (const w of wet) w.mesh.dispose(); wet = []; unpacked = false;
    build();
    kit.cam.position = eyeFor(geo.skin(0, 0));
    kit.open();
  }
  function finish() {
    if (inSkin() && !done) { note("You pull the needle out and put everything down."); onFailed({ site, why: "left" }); }
    drive = null;
    if (wet.length) onSpent?.("swab");
    for (const w of wet) w.mesh.dispose();
    wet = [];
    for (const m of groups()) m?.setEnabled(false);
    handsOn.hold(null);
    onEnd?.();
  }

  return {
    start, update, end: () => kit.close(),
    get active() { return kit.live; },
    /** For checks: the hands, and the drill in progress. */
    get probe() { return { site, held, u, v, land: geo?.land, drive: drive?.state ?? null, standing, flush, offsetUnit: OFFSET_M }; },
    hand: { down, up, key, move, at(a, b) { u = a; v = b; } },
    dispose() { kit.close(); kit.dispose(); },
  };
}
