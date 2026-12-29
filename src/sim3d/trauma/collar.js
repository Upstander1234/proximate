// collar.js: a cervical collar, by hand. It comes to the neck at its smallest setting: dragging
// toward the head draws the chin support out, a click slides it round the neck, and the strap is
// pulled toward yourself. It holds when it is the neck's own size and snug without cutting. Nothing
// says which size or how tight: the gap or the push at the chin shows it. The 2D game's own
// procedure is given once it holds.
import { Vector3, MeshBuilder, Mesh, StandardMaterial, Color3 } from "@babylonjs/core";
import { faceAlong, surfaceDepth, kneelingSide } from "./sites.js";
import { createCollar, COLLAR_HEIGHTS, COLLAR_SNUG_MAX } from "./rules.js";
import { playHand } from "../audio/handSounds.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const STEPS = 48;
// A press that moves less than this is a click, pixels.
const CLICK_PX = 8;

/** onWrap: it went round the neck. onHold: it now holds. */
export function createCollarTool({ scene, patient, handsOn, need, onWrap, onHold, say }) {
  const mats = [];
  const mat = (name, hex) => { const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.FromHexString(hex); m.emissiveColor = m.diffuseColor.scale(0.22); m.specularColor = new Color3(0.08, 0.08, 0.08); m.backFaceCulling = false; m.twoSidedLighting = true; mats.push(m); return m; };
  const shell = mat("cc_shell", "#E9E6DF"), foam = mat("cc_foam", "#2B2E33"), strap = mat("cc_strap", "#1F5FA8");
  const tail = MeshBuilder.CreateBox("cc_tail", { width: 0.038, height: 0.004, depth: 1 }, scene);
  tail.material = strap; tail.isPickable = false; tail.setEnabled(false);
  let body = null, edge = null, shape = "";

  let collar = createCollar(need);
  let held = false, moved = 0, given = false, site = null;

  /** The front of the neck: `along` toward the head, `n` out of the throat, `base` where a collar rests. */
  function neck() {
    const j = patient.joints;
    if (!j.Neck || !j.Head) return null;
    j.Neck.computeWorldMatrix(true); j.Head.computeWorldMatrix(true);
    const low = j.Neck.getAbsolutePosition();
    const along = j.Head.getAbsolutePosition().subtract(low).normalize();
    const front = Vector3.TransformNormal(new Vector3(0, 0, 1), j.Neck.getWorldMatrix());
    const n = front.subtract(along.scale(Vector3.Dot(front, along))).normalize();
    // The chin, where the head frame has it (people/handsOn.js). The shoulders are one right-sized
    // collar's height below it.
    const chin = Vector3.TransformCoordinates(new Vector3(0, -0.065, 0.085), j.Head.getWorldMatrix());
    const base = low.add(along.scale(Vector3.Dot(chin.subtract(low), along) - COLLAR_HEIGHTS[need]));
    return { along, n, base };
  }

  let radius = 0;
  function view() {
    const s = neck();
    if (!s) return null;
    const core = s.base.add(s.along.scale(COLLAR_HEIGHTS[need] / 2));
    if (!radius) radius = clamp(surfaceDepth(patient, core, s.n) ?? 0.062, 0.05, 0.072);
    const side = kneelingSide(patient, { loc: "neck", side: "left" }, s.n, s.along);
    return { at: core.add(s.n.scale(radius)), n: s.n, along: s.along, side, core, base: s.base, radius };
  }

  /** The shell as two paths round the neck. Local frame: y toward the head, z out of the throat. */
  function paths(r, h, half) {
    const bottom = [], top = [];
    for (let i = 0; i <= STEPS; i++) {
      const a = half * (2 * i / STEPS - 1), c = Math.cos(a), f = Math.max(0, c);
      // High under the chin, dipped at the sides, a little higher again behind.
      const y = h * (0.6 + 0.4 * f ** 3 + (c < 0 ? 0.15 * -c : 0));
      const lip = 0.022 * f ** 6; // the chin support reaches forward under the jaw
      bottom.push(new Vector3(r * Math.sin(a), 0, r * c));
      top.push(new Vector3((r + lip) * Math.sin(a), y, (r + lip) * c));
    }
    return [bottom, top];
  }

  function draw(s, hands) {
    const on = collar.wrapped;
    // In the hands it is the front half, standing off the throat; on, it closes and draws in.
    const r = on ? s.radius + 0.018 - 0.014 * Math.min(1, collar.snug / 0.5) - 0.006 * Math.max(0, collar.snug - COLLAR_SNUG_MAX) : s.radius + 0.022;
    const half = on ? Math.PI * 0.97 : Math.PI * 0.42;
    const show = on || hands;
    const key = `${r.toFixed(3)}:${collar.height}:${half.toFixed(2)}`;
    if (key !== shape) {
      body?.dispose(); edge?.dispose(); shape = key;
      const [bottom, top] = paths(r, collar.height, half);
      body = MeshBuilder.CreateRibbon("cc_body", { pathArray: [bottom, top], sideOrientation: Mesh.DOUBLESIDE }, scene);
      body.material = shell; body.isPickable = false;
      edge = MeshBuilder.CreateTube("cc_edge", { path: top, radius: 0.005, tessellation: 8, cap: Mesh.CAP_ALL }, scene);
      edge.material = foam; edge.isPickable = false;
    }
    const at = on ? s.base : s.base.add(s.n.scale(0.012));
    for (const m of [body, edge]) { m.setEnabled(show); m.position.copyFrom(at); faceAlong(m, s.along, s.n); }
    tail.setEnabled(on);
    if (!on) return null;
    // The loose end of the strap, out toward the player, shorter as it is pulled through.
    const from = s.core.add(s.side.scale(r)).add(s.n.scale(r * 0.5));
    const end = from.add(s.side.scale(0.11 - 0.07 * collar.snug)).add(s.n.scale(0.01));
    tail.position.copyFrom(from.add(end).scale(0.5)); tail.scaling.z = Vector3.Distance(from, end); tail.lookAt(end);
    return { end };
  }

  /** What shows when the strap is let go. */
  function settled() {
    if (collar.holds) { if (!given) { given = true; onHold?.(collar); } return; }
    if (collar.snug > COLLAR_SNUG_MAX) say?.("The veins in the neck stand out above the collar.");
    else if (collar.snug >= 0.2 && !collar.fits) say?.(collar.size < need ? "The chin drops down inside the collar." : "The collar pushes the chin up and tips the head back.");
  }

  return {
    site: () => { site = view(); return site; },
    begin() {},
    end() {
      held = false;
      if (!given) collar = createCollar(need); // put down before it held: it comes off
    },
    grip(down) {
      if (down) { held = true; moved = 0; return; }
      if (!held) return;
      held = false;
      if (collar.wrapped) { settled(); return; }
      if (moved < CLICK_PX) { collar.wrap(); playHand("knock"); onWrap?.(); }
    },
    drag(dx, dy) {
      if (!held) return;
      if (collar.wrapped) { // toward the player is down the screen
        const was = collar.snug;
        collar.pull(dy);
        if (collar.snug !== was) playHand("strap");
        return;
      }
      moved += Math.hypot(dx, dy);
      // Toward the head, as it lies on the screen. The mouse can move before the first frame has
      // said which way that is.
      if (site?.right) {
        const was = collar.size;
        collar.adjust(dx * Vector3.Dot(site.along, site.right) - dy * Vector3.Dot(site.along, site.away));
        if (collar.size !== was) playHand("ratchet");
      }
    },
    update(dt, v) {
      site = { ...site, ...v };
      const drawn = draw(site, true);
      const mid = site.base.add(site.along.scale(collar.height / 2));
      // A hand on each side of the neck: the right hand on the near side, the left reaching over
      // from the chest end, so neither forearm crosses the chin, where the fit is read.
      let flank = Vector3.Cross(site.along, site.n).normalize();
      if (Vector3.Dot(flank, site.side) < 0) flank = flank.scale(-1);
      const edgeAt = (s) => mid.add(flank.scale(s * (site.radius + 0.03))).add(site.n.scale(0.015));
      const elbow = (toHead) => site.at.add(site.n.scale(0.17)).add(site.side.scale(0.38)).add(v.right.scale(toHead));
      handsOn.hold({ R: drawn && held ? drawn.end.add(v.n.scale(0.01)) : edgeAt(1), pose: drawn ? "pinch" : "wrap", grip: held ? 1 : 0.6,
        L: edgeAt(-1), poseL: "wrap", gripL: 0.6, elbowL: elbow(-0.3), elbowR: elbow(0) });
    },
    /** A fitted collar stays on the neck after the hands leave it. One that does not hold comes off. */
    settle() {
      const s = given && patient.root.isEnabled() ? view() : null;
      if (s) { draw(s, false); return; }
      body?.setEnabled(false); edge?.setEnabled(false); tail.setEnabled(false);
    },
    get done() { return given; },
    /** For checks. */
    get state() { return { size: collar.size, need, wrapped: collar.wrapped, snug: collar.snug, holds: collar.holds, given }; },
    dispose() { body?.dispose(); edge?.dispose(); tail.dispose(); for (const m of mats) m.dispose(); },
  };
}
