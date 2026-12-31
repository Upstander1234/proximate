// tourniquet.js: a windlass tourniquet, by hand. The band goes where the player wraps it, the strap
// is pulled as tight as they pull it, the rod turns as far as they wind it, and it stays only if it
// is let go lying in its clip. Nothing says where, how tight or how far: the wound stops welling
// when the artery is closed. The 2D game's own procedure is given once it is clipped and working.
import { Vector3, MeshBuilder, StandardMaterial, Color3, DynamicTexture } from "@babylonjs/core";
import { woundSite, faceAlong } from "./sites.js";
import { createTourniquet } from "./rules.js";
import { playHand } from "../audio/handSounds.js";

// How near the rod a hand has to be to take hold of it, meters. [A]
const ROD_REACH = 0.035;
const PER_PIXEL = 0.0004;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createTourniquetTool({ scene, patient, handsOn, wound, onClip }) {
  const made = [], mats = [];
  const mat = (hex, shine = 0.08) => { const m = new StandardMaterial("tq", scene); m.diffuseColor = Color3.FromHexString(hex); m.emissiveColor = m.diffuseColor.scale(0.2); m.specularColor = new Color3(shine, shine, shine); mats.push(m); return m; };
  const webbing = mat("#141414"), plastic = mat("#232323", 0.4), red = mat("#8E1F1F");
  const piece = (mesh, material) => { mesh.material = material; mesh.isPickable = false; mesh.setEnabled(false); made.push(mesh); return mesh; };
  const band = piece(MeshBuilder.CreateTorus("tq_band", { diameter: 1, thickness: 0.09, tessellation: 40 }, scene), webbing);
  const flat = piece(MeshBuilder.CreateBox("tq_flat", { width: 0.038, height: 0.004, depth: 0.2 }, scene), webbing); // folded, in the hands
  const rod = piece(MeshBuilder.CreateCylinder("tq_rod", { height: 0.12, diameter: 0.014, tessellation: 12 }, scene), plastic);
  const clip = piece(MeshBuilder.CreateBox("tq_clip", { width: 0.022, height: 0.012, depth: 0.03 }, scene), red);
  const tail = piece(MeshBuilder.CreateBox("tq_tail", { width: 0.036, height: 0.003, depth: 1 }, scene), webbing);
  // The marker time on a white tape label clipped beside the windlass, readable after the hands leave.
  const labelTex = new DynamicTexture("tq_label_tex", { width: 256, height: 96 }, scene, true);
  const labelMat = new StandardMaterial("tq_label_mat", scene);
  labelMat.diffuseTexture = labelTex; labelMat.emissiveTexture = labelTex;
  labelMat.specularColor = Color3.Black(); labelMat.backFaceCulling = false;
  mats.push(labelMat);
  const label = piece(MeshBuilder.CreatePlane("tq_label", { width: 0.052, height: 0.02 }, scene), labelMat);

  let tq = createTourniquet(), x = -0.12, y = -0.04, holding = null, site = null, labelText = "";

  function writeLabel(text) {
    const ctx = labelTex.getContext();
    ctx.fillStyle = "#f4f1e6"; ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = "#171717"; ctx.font = "bold 58px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 50);
    labelTex.update();
  }

  /** Where the band sits on the limb `d` meters above the wound. */
  const around = (s, d) => {
    const girth = Vector3.Distance(s.at, s.core);
    const center = s.core.add(s.along.scale(d));
    return { center, top: center.add(s.n.scale(girth + 0.004)), girth };
  };

  function draw(s, hands) {
    const on = tq.wrapped;
    for (const m of [band, rod, clip, tail]) m.setEnabled(on);
    label.setEnabled(on && !!labelText);
    flat.setEnabled(!on && !!hands);
    if (!on) return null;
    const { center, top, girth } = around(s, tq.at);
    band.position.copyFrom(center); faceAlong(band, s.along, s.n);
    // The strap sinks a little into the limb as the slack comes out and the rod winds.
    const d = (girth * 2 + 0.014) * (1.06 - 0.05 * tq.tight - 0.004 * tq.angle);
    band.scaling.set(d, 0.42, d); // 0.09 thick as made, so the band is 38 mm wide
    const across = Vector3.Cross(s.along, s.n).normalize();
    const dir = s.along.scale(Math.cos(tq.angle)).add(across.scale(Math.sin(tq.angle)));
    rod.position.copyFrom(top.add(s.n.scale(0.012))); faceAlong(rod, dir, s.n);
    clip.position.copyFrom(top.add(s.along.scale(0.05)).add(s.n.scale(0.004))); faceAlong(clip, s.n, s.along);
    if (labelText) {
      label.position.copyFrom(top.add(s.along.scale(0.05)).add(s.n.scale(0.008)));
      const z = s.n.normalizeToNew(), y = s.along.normalizeToNew(), x = Vector3.Cross(y, z).normalize();
      label.rotationQuaternion = null;
      label.rotation = Vector3.RotationFromAxis(x, y, z);
    }
    // The loose end of the strap, toward the player, shorter as it is pulled through.
    const free = 0.14 - 0.08 * tq.tight;
    const from = center.add(s.side.scale(girth * 0.6)).add(s.n.scale(girth * 0.8));
    const end = from.add(s.side.scale(free)).add(s.n.scale(0.01));
    tail.position.copyFrom(from.add(end).scale(0.5)); tail.scaling.z = Vector3.Distance(from, end); tail.lookAt(end);
    return { top, dir, end };
  }

  return {
    site: () => woundSite(patient, wound),
    begin() {},
    end() {
      holding = null;
      // Put down before it was clipped, or clipped somewhere it does nothing: it comes off.
      if (!tq.locked || !tq.occluding) tq = createTourniquet();
      flat.setEnabled(false);
    },
    grip(down) {
      if (down) {
        if (!site) return;
        if (!tq.wrapped) {
          const p = site.point(x, y);
          tq.wrap(Vector3.Dot(p.subtract(site.at), site.along), site.room);
          holding = "wrap";
          playHand("strap");
          return;
        }
        const p = site.point(x, y), top = around(site, tq.at).top;
        const near = p.subtract(top), off = near.subtract(site.n.scale(Vector3.Dot(near, site.n))).length();
        holding = off <= ROD_REACH ? "rod" : "strap";
        if (holding === "rod") tq.grab();
        return;
      }
      if (holding === "rod") { tq.release(); if (tq.locked) playHand("clip"); if (tq.locked && tq.occluding) onClip?.(tq); }
      holding = null;
    },
    drag(dx, dy) {
      if (holding === "rod") {
        const was = tq.angle;
        tq.wind(dx, dy);
        if (Math.floor(tq.angle / 0.35) !== Math.floor(was / 0.35)) playHand("ratchet");
        return;
      }
      if (holding === "strap") { // toward the player is down the screen
        const was = tq.tight;
        tq.pull(dy);
        if (tq.tight !== was) playHand("strap");
        return;
      }
      x = clamp(x + dx * PER_PIXEL, -0.25, 0.25);
      y = clamp(y - dy * PER_PIXEL, -0.1, 0.1);
    },
    update(dt, view) {
      site = view;
      const hand = view.point(x, y, 0.02);
      const drawn = draw(view, true);
      const grips = { elbowL: view.elbowL, elbowR: view.elbowR };
      if (!drawn) {
        flat.position.copyFrom(view.point(x, y, 0.012)); faceAlong(flat, view.n, view.away);
        handsOn.hold({ R: hand, pose: "pinch", grip: 1, L: view.point(x - 0.02, y - 0.09, 0.03), poseL: "pinch", ...grips });
        return;
      }
      const R = holding === "rod" ? drawn.top.add(drawn.dir.scale(0.05)).add(view.n.scale(0.025))
        : holding === "strap" ? drawn.end.add(view.n.scale(0.01)) : hand;
      handsOn.hold({ R, pose: holding ? "wrap" : "pinch", grip: holding ? 1 : 0.4,
        L: drawn.top.add(view.right.scale(-0.08)).add(view.n.scale(0.01)), poseL: "rest", gripL: 0.6, ...grips });
    },
    /** Write the time on the clipped tourniquet. */
    mark(clockText) {
      labelText = String(clockText ?? "").trim();
      if (labelText) writeLabel(labelText);
      const s = tq.locked ? woundSite(patient, wound) : null;
      if (s && patient.root.isEnabled()) draw(s, false);
      else label.setEnabled(false);
      return labelText;
    },
    /** A clipped tourniquet stays on the limb after the hands leave it. */
    settle() {
      const s = tq.locked ? woundSite(patient, wound) : null;
      if (s && patient.root.isEnabled()) draw(s, false);
      else for (const m of [band, flat, rod, clip, tail, label]) m.setEnabled(false);
    },
    get occluding() { return tq.occluding; },
    /** For checks: the rules' own state and where the hand is along the limb. */
    get state() { return { wrapped: tq.wrapped, at: tq.at, tight: tq.tight, angle: tq.angle, locked: tq.locked, placed: tq.placed, occluding: tq.occluding, holding }; },
    /** For checks: put the hand at a place on the skin. */
    aim(nx, ny) { x = nx; y = ny; },
    /** For checks: where the hand has to be, in the player's own x and y, to be `d` up the limb. */
    reach(d, out = 0) { const t = site.along.scale(d).add(site.n.scale(out)); return { x: Vector3.Dot(t, site.right), y: Vector3.Dot(t, site.away) }; },
    dispose() { for (const m of made) m.dispose(); for (const m of mats) m.dispose(); labelTex.dispose(); },
  };
}
