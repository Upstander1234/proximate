// ivSession.js: putting an IV in with the player's own hands. They look down along the limb. The
// mouse moves whatever is in their fingers and the left button grips: the band is drawn across and
// let go of, the swab is rubbed over the skin, the needle is pushed in by moving forward and drawn
// back by moving toward themselves. Q and E lay the needle flatter or stand it up, Space slides the
// catheter off, and the flush goes in while the button is held on it.
//
// Nothing marks a target or says what to do next. The veins show as much as this patient's veins
// would, a finger can find one the eye cannot, and the only confirmation is blood in the chamber
// and what the skin does when the line is flushed. The rules are iv.js.
import { Vector3, MeshBuilder } from "@babylonjs/core";
import { createCloseup, jointAt, limbFrame, surfaceAt, clamp } from "./closeup.js";
import { createStick, veinShows, subsitesFor, GAUGE_COLOR, VEIN_OFF, DEPTH_M, FLUSH_S } from "./iv.js";
import { playHand } from "../audio/handSounds.js";
import { ivSubsiteFor } from "../../access.js";
import { HAND_POSES } from "../people/handPoses.js";

const MOUSE_M = 0.0003;               // metres of hand travel for a pixel of mouse [A]
const ANGLE_PER_S = 20, ANGLE_MAX = 45;
const UPPER_M = 0.13;                 // how much of the limb above the elbow or knee is in reach

/** The bones a limb's close-up is laid along. */
const BONES = {
  armR: ["Hand_R", "LowerArm_R", "UpperArm_R"], armL: ["Hand_L", "LowerArm_L", "UpperArm_L"],
  legR: ["Foot_R", "Shin_R", "Thigh_R"], legL: ["Foot_L", "Shin_L", "Thigh_L"],
};
/** Radius of the bared limb from the hand or foot end to above the joint. [G] */
const RADII = { arm: [0.028, 0.035, 0.046, 0.05], leg: [0.046, 0.054, 0.07, 0.078] };
/** The stretch of the limb each vein is drawn over, as fractions of hand-to-elbow. */
const SPAN = { hand: [0.03, 0.26], forearm: [0.28, 0.74], ac: [0.72, 1.0], foot: [0.03, 0.28], saphenous: [0.3, 1.0] };

/** Where a limb lies in the world, and the way round it. Shared by the line that stays on the patient. */
export function limbGeometry(patient, limb) {
  const [endName, midName, topName] = BONES[limb];
  const end = jointAt(patient, endName), mid = jointAt(patient, midName), top = jointAt(patient, topName);
  const beyond = end.add(end.subtract(mid).normalize().scale(0.07));
  const frame = limbFrame(patient, beyond, mid);
  const above = top.subtract(mid).normalize();
  const radii = RADII[limb.startsWith("arm") ? "arm" : "leg"];
  const axisAt = (along) => (along <= frame.len ? frame.distal.add(frame.axis.scale(along)) : mid.add(above.scale(along - frame.len)));
  // A sleeve or trouser leg wider than the limb would hide it: the bared stretch is drawn outside.
  const worn = [0.3, 1].map((f, i) => {
    const out = surfaceAt(patient, axisAt(frame.len * f), frame.n, 0.02);
    return out === null ? radii[i + 1] : clamp(out + 0.003, radii[i + 1], radii[i + 1] + 0.025);
  });
  const radius = (along) => {
    const stops = [[0, radii[0]], [frame.len * 0.3, worn[0]], [frame.len, worn[1]], [frame.len + UPPER_M, Math.max(radii[3], worn[1])]];
    for (let i = 1; i < stops.length; i++) {
      if (along <= stops[i][0]) {
        const [a, ra] = stops[i - 1], [b, rb] = stops[i];
        return ra + (rb - ra) * clamp((along - a) / (b - a), 0, 1);
      }
    }
    return radii[3];
  };
  /** A point on the skin `along` metres up the limb and `off` metres across it. */
  const skin = (along, off = 0, lift = 0) => {
    const r = radius(along), o = clamp(off, -r * 0.92, r * 0.92);
    return axisAt(along).add(frame.right.scale(off)).add(frame.n.scale(Math.sqrt(r * r - o * o) + lift));
  };
  return { ...frame, axisAt, radius, skin, top: frame.len + UPPER_M };
}

export function createIvSession({ scene, canvas, patient, handsOn, runtime, signal, note, onPlaced, onFailed, onEnd, onSpent }) {
  let limb = "armR", gauge = 18, geo = null, stick = null, held = "5";
  let along = 0, off = 0, angle = 32, gripping = false;
  let band = null, bandCarried = false, needleOut = false, flush = 0, swell = 0, done = false, resisted = false;
  let swabbed = [], wet = [], since = 0, said = new Set();
  const kit = createCloseup({ scene, canvas, signal, name: "iv",
    onDown: down, onUp: up, onKey: key, onMove: move, onEnd: finish });
  const { mat, part, box, cyl, ball, node, aim } = kit;

  // ---- what is on the tray ----------------------------------------------------
  const strap = mat("#3B6FB0"), pad = mat("#F4F6F2"), steel = mat("#B8C0C6", { glow: 0.15 }), clear = mat("#E8EEF2", { alpha: 0.45 }),
    venous = mat("#5E0F16", { glow: 0.2 }), arterial = mat("#D3141C", { glow: 0.45 }), bruise = mat("#6E3550", { alpha: 0.8 }),
    puff = mat("#E3AE93", { alpha: 0.9 }), sheen = mat("#CFE8F2", { alpha: 0.28 }), saline = mat("#DDEAF2", { alpha: 0.7 }), tip = mat("#D9A684");
  const bandMesh = part(MeshBuilder.CreateTorus("iv_band", { diameter: 1, thickness: 0.16, tessellation: 24 }, scene), strap);
  const swab = box(0.028, 0.006, 0.028, pad);
  const finger = part(MeshBuilder.CreateCapsule("iv_finger", { height: 0.05, radius: 0.0085, tessellation: 10 }, scene), tip);
  // The catheter: a needle, the clear flash chamber, the colored hub and the soft catheter over it.
  const needle = cyl(1, 0.0011, 0.0011, steel), sleeve = cyl(1, 0.0021, 0.0024, clear);
  const chamber = cyl(0.022, 0.0075, 0.0075, clear), blood = cyl(0.02, 0.0055, 0.0055, venous);
  const hubs = Object.fromEntries(Object.entries(GAUGE_COLOR).map(([g, [, hex]]) => [g, cyl(0.014, 0.008, 0.006, mat(hex))]));
  const syringe = node();
  const barrel = cyl(0.06, 0.016, 0.016, clear, syringe, 0, 0.04, 0), fill = cyl(0.055, 0.013, 0.013, saline, syringe, 0, 0.04, 0);
  const plunger = cyl(0.05, 0.006, 0.006, pad, syringe, 0, 0.09, 0), luer = cyl(0.012, 0.004, 0.006, clear, syringe, 0, 0.004, 0);
  const lump = ball(1, puff), bruised = ball(1, bruise);
  let limbMesh = null, veins = [];
  const all = () => [bandMesh, swab, finger, needle, sleeve, chamber, blood, ...Object.values(hubs), barrel, fill, plunger, luer, lump, bruised, limbMesh, ...veins.map((v) => v.mesh), ...wet.map((w) => w.mesh)];
  for (const m of all()) m?.setEnabled(false);

  /** The bared limb and its veins, built where this patient's limb actually is. */
  function build() {
    limbMesh?.dispose(); for (const v of veins) v.mesh.dispose();
    const path = [];
    for (let i = 0; i <= 24; i++) path.push(geo.axisAt((geo.top * i) / 24));
    limbMesh = part(MeshBuilder.CreateTube("iv_limb", { path, radiusFunction: (i) => geo.radius((geo.top * i) / 24), tessellation: 28, cap: 3 }, scene), kit.skin(patient));
    veins = [];
    const vein = (site, spanFrom, spanTo, offFrom, offTo, thick) => {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const u = i / 10, a = geo.len * (spanFrom + (spanTo - spanFrom) * u);
        pts.push(geo.skin(a, offFrom + (offTo - offFrom) * u + 0.0012 * Math.sin(u * 9), -0.0011));
      }
      const mesh = part(MeshBuilder.CreateTube("iv_vein", { path: pts, radius: thick, tessellation: 8 }, scene), mat("#4F7688"));
      veins.push({ mesh, site });
    };
    for (const raw of subsitesFor(limb)) {
      const site = ivSubsiteFor(raw, runtime.patient), [a, b] = SPAN[raw.id], at = VEIN_OFF[raw.id], thick = 0.0024 * site.widthMod;
      vein(site, a, b, at, at, thick);
      // The other side of the fossa, and the hand's second branch: anatomy, not a second target.
      if (raw.id === "ac") vein(site, 0.66, 0.98, 0.016, 0.014, thick * 0.6);
      if (raw.id === "hand") vein(site, 0.05, 0.26, -0.008, 0.004, thick * 0.7);
    }
  }
  /** Whether the band is tied above where the needle is, or would be. */
  const banded = () => band != null && band > (stick ? stick.state.x * geo.len : along) + 0.015;

  function showVeins() {
    for (const v of veins) v.mesh.material.alpha = 0.08 + 0.42 * veinShows(runtime.patient, v.site, band != null && band > geo.len * v.site.x + 0.015).eye;
  }

  // ---- the hands --------------------------------------------------------------
  const once = (id, text) => { if (!said.has(id)) { said.add(id); note(text); } };
  const awake = () => ["awake", "confused"].includes(runtime.vitals?._cons);
  const { pr, Subj } = runtime.scenario;

  function down() {
    gripping = true;
    if (held === "1") {
      if (band != null && Math.abs(along - band) < 0.035) { band = null; kit.hiss(0.25, 0.25, 900); note("You pull the band free."); showVeins(); }
      else bandCarried = true;
    }
  }
  function up() {
    gripping = false;
    if (stick && stick.state.maxDepth <= 0) stick = null; // the tip never broke the skin
    if (held === "1" && bandCarried) {
      bandCarried = false;
      if (Math.abs(off) <= 0.05) { band = along; kit.hiss(0.18, 0.3, 500); note("You draw the band tight round the limb."); showVeins(); }
    }
  }
  function key(code) {
    const pick = { Digit1: "1", Digit2: "2", Digit3: "3", Digit4: "4", Digit5: "5" }[code];
    // A needle that is in somebody is not put down for something else, except to release the band
    // or, once the catheter is in, to pick up the flush.
    if (pick && (!stick || pick === "1" || pick === "3" || stick.seated)) { held = pick; gripping = false; bandCarried = false; }
  }
  function move(dx, dy) {
    if (done) return;
    const du = dx * MOUSE_M, dv = -dy * MOUSE_M;
    if (held === "3" && stick) {
      // The needle only goes in and out; the band's tool can still be moved freely.
      if (!gripping) return;
      if (stick.seated) { if (dv < -0.001) withdrawNeedle(); return; }
      const flashed = stick.state.flash, latched = stick.state.latched;
      stick.move(dv / DEPTH_M);
      if (stick.state.flash && !flashed) {
        kit.tone(520, 0.05, 0.05);
        note(stick.state.flash === "artery" ? "Bright red blood jumps into the chamber, in time with the pulse." : "Dark blood fills the flash chamber.");
      }
      if (stick.state.latched && !latched) {
        note(stick.state.latched === "rolled" ? "The vein slides away from the needle."
          : stick.state.latched === "artery" ? "A tense swelling rises round the needle." : "A dark swelling rises under the skin.");
      }
      // Only a needle that was in and has come back out; a twitch sideways at the skin is nothing.
      if (stick.state.maxDepth > 0 && stick.state.depth <= 0) pulledOut();
      return;
    }
    off = clamp(off + du, -0.08, 0.08);
    along = clamp(along + dv, 0.01, geo.top - 0.02);
    if (held === "3" && gripping && dv > 0) touchSkin();
    if (held === "2" && gripping && Math.abs(off) < geo.radius(along)) rub();
  }
  function touchSkin() {
    stick = createStick({ limb, gauge, pat: runtime.patient, x: along / geo.len, off, angle, banded: banded() });
    stick.cleaned = swabbed.some((s) => Math.hypot(s.along - along, s.off - off) < 0.022);
    needleOut = false;
    onSpent?.("wrapper"); // a fresh catheter, out of its pack
    if (awake()) once("wince", `${Subj} wince${pr.plural ? "" : "s"} as the needle goes in.`);
  }
  function rub() {
    if (swabbed.some((s) => Math.hypot(s.along - along, s.off - off) < 0.008)) return;
    swabbed.push({ along, off });
    const mesh = part(MeshBuilder.CreateDisc("iv_wet", { radius: 0.014, tessellation: 14 }, scene), sheen);
    aim(mesh, geo.skin(along, off, 0.0006), geo.n);
    mesh.rotate(new Vector3(1, 0, 0), Math.PI / 2);
    wet.push({ mesh, at: since });
    if (wet.length === 1) kit.hiss(0.12, 0.08, 3500);
  }
  /** Back out of the skin with nothing left behind. */
  function pulledOut() {
    if (stick.marked) onFailed({ limb, mark: stick.marked, why: stick.state.latched ?? "out" });
    if (stick.state.flash === "artery") note("You pull the needle out and hold pressure on the spot.");
    else if (stick.state.maxDepth > 0.2) note("You draw the needle back out.");
    onSpent?.("sharp");
    stick = null; gripping = false;
  }
  function withdrawNeedle() {
    if (needleOut) return;
    needleOut = true; gripping = false; kit.tone(1900, 0.03, 0.04);
    note("You draw the needle out of the catheter and drop it in the sharps box.");
    onSpent?.("sharp");
    held = "4";
  }

  // ---- every frame -------------------------------------------------------------
  function update(dt) {
    if (!kit.live) return;
    since += dt;
    if (!stick || stick.state.depth <= 0 || !stick.seated) {
      if (kit.keys.has("KeyQ")) angle = clamp(angle - ANGLE_PER_S * dt, 5, ANGLE_MAX);
      if (kit.keys.has("KeyE")) angle = clamp(angle + ANGLE_PER_S * dt, 5, ANGLE_MAX);
    }
    if (stick) {
      stick.tick(dt);
      stick.state.angle = angle;
      if (kit.keys.has("Space") && !stick.seated && held === "3") {
        const was = stick.state.thread, blown = stick.state.latched;
        stick.thread(dt);
        if (was === 0 && stick.state.thread > 0 && !["solid", "marginal", "oversize", "artery"].includes(stick.state.verdict)) {
          once("catch", "The catheter will not slide. It is catching in the tissue.");
        }
        if (stick.state.latched === "blown" && !blown) note("The vein tears as the catheter goes in, and a bruise spreads.");
        if (stick.seated) { playHand("click", 0.5); note("The catheter slides off the needle up to its hub."); }
      }
      // Resting a needle that has not fed and is all the way back out ends this stick.
      if (stick.state.maxDepth > 0 && stick.state.depth <= 0) pulledOut();
    }
    if (held === "4" && gripping && stick?.seated && needleOut && !done) doFlush(dt);
    draw(dt);
  }
  function doFlush(dt) {
    const tight = banded();
    if (tight && !resisted) { resisted = true; note("The flush barely moves. The limb above is tight and dusky."); }
    const was = flush;
    flush = Math.min(1, flush + (dt / FLUSH_S) * (tight ? 0.12 : 1));
    if (was === 0) kit.hiss(0.4, 0.06, 1200);
    const result = stick.flush();
    if (result === "swelling") { swell = Math.max(swell, flush); if (flush > 0.35) once("puff", "The skin over the catheter tip puffs up as you push."); }
    if (result === "arterial" && flush > 0.15) once("back", "Bright blood pushes back up the line in pulses.");
    if (flush < 1) return;
    done = true; gripping = false;
    if (result === "clean") {
      note("The flush goes in easily and the skin stays flat. You tape the line down.");
      playHand("peel");
      onPlaced({ limb, gauge, x: stick.state.x, along: stick.state.x, off: stick.state.off, cleaned: !!stick.cleaned });
    } else {
      note("You take the catheter back out and hold pressure.");
      onFailed({ limb, mark: stick.state.site ? { limb, x: stick.state.site.x } : null, why: result });
    }
  }

  function draw(dt) {
    const s = stick?.state;
    const look = geo.skin(s ? s.x * geo.len : along, 0);
    const eye = look.add(geo.n.scale(0.25)).subtract(geo.axis.scale(0.1));
    kit.cam.position = Vector3.Lerp(kit.cam.position, eye, Math.min(1, dt * 8));
    kit.cam.upVector = geo.axis;
    kit.cam.setTarget(kit.cam.position.add(look.subtract(eye)));

    // The band: round the limb where it was tied, or carried in the hand.
    const bandAt = bandCarried ? along : band;
    bandMesh.setEnabled(held === "1" || bandAt != null);
    if (bandMesh.isEnabled()) {
      const loose = bandAt == null;
      const a = loose ? along : bandAt;
      const r = geo.radius(a) * (loose ? 1.5 : 1.06);
      aim(bandMesh, loose || bandCarried ? geo.skin(a, off, 0.03) : geo.axisAt(a), geo.axis);
      bandMesh.scaling.set(r * 2, loose || bandCarried ? r : 0.08, r * 2);
    }
    for (const w of wet) w.mesh.setEnabled(since - w.at < 14); // alcohol dries [A]

    swab.setEnabled(held === "2");
    if (held === "2") aim(swab, geo.skin(along, off, gripping ? 0.003 : 0.016), geo.n);

    finger.setEnabled(held === "5");
    if (held === "5") {
      const found = subsitesFor(limb).map((r) => ivSubsiteFor(r, runtime.patient)).find((v) => {
        const [a, b] = SPAN[v.id];
        return along >= geo.len * a && along <= geo.len * b && Math.abs(off - VEIN_OFF[v.id]) < 0.007;
      });
      // A full vein gives back under a finger that presses on it.
      const spring = found && gripping ? 0.004 * veinShows(runtime.patient, found, banded()).finger * (1 + Math.sin(since * 14)) / 2 : 0;
      aim(finger, geo.skin(along, off, (gripping ? 0.024 : 0.032) + spring), geo.n.add(geo.axis.scale(-0.7)));
      for (const v of veins) if (found && gripping && v.site.id === found.id) v.mesh.material.alpha = Math.min(0.75, 0.1 + 0.6 * veinShows(runtime.patient, found, banded()).finger);
      if (!gripping) showVeins();
    }

    // The catheter and its needle, along the line they are held at.
    const showCath = held === "3" || !!s?.depth;
    const rad = (angle * Math.PI) / 180;
    const dir = geo.axis.scale(Math.cos(rad)).subtract(geo.n.scale(Math.sin(rad)));
    const entry = geo.skin(s ? s.x * geo.len : along, s ? s.off : off, s ? 0 : 0.008);
    const point = entry.add(dir.scale((s?.depth ?? 0) * DEPTH_M));
    const thread = s?.thread ?? 0;
    const slid = thread * 0.022; // the needle stays put while the catheter goes on ahead of it
    needle.setEnabled(showCath && !needleOut);
    needle.scaling.y = 0.034; aim(needle, point.subtract(dir.scale(0.017 + slid)), dir);
    sleeve.setEnabled(showCath);
    sleeve.scaling.y = 0.028; aim(sleeve, point.subtract(dir.scale(0.016)), dir);
    const hubAt = point.subtract(dir.scale(0.036));
    for (const [g, hub] of Object.entries(hubs)) { hub.setEnabled(showCath && Number(g) === gauge); if (hub.isEnabled()) aim(hub, hubAt, dir); }
    const chamberAt = point.subtract(dir.scale(0.054 + slid));
    chamber.setEnabled(showCath && !needleOut); aim(chamber, chamberAt, dir);
    blood.setEnabled(showCath && !needleOut && !!s?.flash);
    if (blood.isEnabled()) {
      blood.material = s.flash === "artery" ? arterial : venous;
      aim(blood, chamberAt, dir);
      blood.scaling.y = s.flash === "artery" ? 0.75 + 0.25 * Math.sin(since * (runtime.vitals?.hr ?? 80) / 60 * Math.PI * 2) : 1;
    }

    const flushing = held === "4";
    for (const m of [barrel, fill, plunger, luer]) m.setEnabled(flushing);
    if (flushing) {
      const at = stick?.seated ? hubAt.subtract(dir.scale(0.008)) : geo.skin(along, off, 0.02);
      aim(syringe, at, dir.scale(-1));
      fill.scaling.y = Math.max(0.04, 1 - flush); fill.position.y = 0.04 - 0.027 * flush;
      plunger.position.y = 0.09 - 0.05 * flush;
    }

    // What the skin does: a pale puff where flush went under it, a dark one where a vein was torn.
    const tipAt = geo.skin(s ? s.x * geo.len + 0.018 : along, s ? s.off : off, -0.002);
    lump.setEnabled(swell > 0.02);
    if (lump.isEnabled()) { lump.position.copyFrom(tipAt); lump.scaling.setAll(0.006 + 0.02 * swell); }
    const torn = !!s?.latched && s.latched !== "rolled";
    bruised.setEnabled(torn);
    if (torn) { bruised.position.copyFrom(tipAt); bruised.scaling.setAll(Math.min(0.022, bruised.scaling.x + dt * 0.008)); }
    else bruised.scaling.setAll(0.006);

    handsOn.hold({
      // Held back behind what they carry, so the fingers do not cover the site.
      R: (showCath ? chamberAt : geo.skin(along, off, 0.02)).add(geo.n.scale(0.02)).subtract(geo.axis.scale(0.1)).add(geo.right.scale(0.03)),
      pose: HAND_POSES.pinch, grip: 1,
      L: geo.axisAt((s ? s.x * geo.len : along) - 0.08).subtract(geo.right.scale(geo.radius(along) + 0.07)), poseL: "cradle",
    });
    const tilt = `<svg width="34" height="16" viewBox="0 0 34 16" style="vertical-align:middle"><line x1="1" y1="15" x2="33" y2="15" stroke="#8a908a"/><line x1="${30 - 26 * Math.cos(rad)}" y1="${15 - 26 * Math.sin(rad)}" x2="30" y2="15" stroke="#eef" stroke-width="2"/></svg>`;
    kit.showItems([
      { key: "1", label: "Band" }, { key: "2", label: "Alcohol swab" },
      { key: "3", label: `${gauge} g catheter (${GAUGE_COLOR[gauge][0]})` }, { key: "4", label: "Saline flush" }, { key: "5", label: "Fingers" },
    ], held, held === "3" ? tilt : "");
  }

  function start(at, size = 18) {
    if (kit.live) return;
    limb = at; gauge = size; geo = limbGeometry(patient, limb);
    stick = null; held = "5"; along = geo.len * 0.55; off = 0; angle = 32;
    band = null; bandCarried = false; needleOut = false; flush = 0; swell = 0; done = false; resisted = false;
    gripping = false; swabbed = []; for (const w of wet) w.mesh.dispose(); wet = []; said = new Set();
    build(); showVeins();
    limbMesh.setEnabled(true); for (const v of veins) v.mesh.setEnabled(true);
    bruised.scaling.setAll(0.006);
    kit.cam.position = geo.skin(along, 0).add(geo.n.scale(0.25)).subtract(geo.axis.scale(0.1));
    kit.open();
  }
  function finish() {
    if (stick && !done) {
      if (stick.state.depth > 0.05) note("You pull the needle out and put everything down.");
      onFailed({ limb, mark: stick.marked, why: "left" });
      if (!needleOut && stick.state.maxDepth > 0) onSpent?.("sharp");
    }
    stick = null;
    if (swabbed.length) onSpent?.("swab");
    swabbed = [];
    for (const m of all()) m?.setEnabled(false);
    handsOn.hold(null);
    onEnd?.();
  }

  return {
    start, update, end: () => kit.close(),
    get active() { return kit.live; },
    /** For checks: the hands, and the stick in progress. */
    get probe() { return { limb, gauge, held, along, off, angle, band, stick: stick?.state ?? null, target: stick?.target ?? null, needleOut, flush, len: geo?.len }; },
    hand: { down, up, key, move, setAngle(a) { angle = a; }, at(a, o) { along = a; off = o; } },
    dispose() { kit.close(); kit.dispose(); },
  };
}
