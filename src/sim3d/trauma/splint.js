// splint.js: immobilizing a limb by hand. A padded splint is laid along the limb where the player
// puts it, then tied: a click makes a tie at that place, dragging toward yourself snugs it and
// pushing away slackens it. It holds when it reaches past the injury both ways and is tied snugly
// above and below. The 2D game's own procedure is given once it holds.
import { Vector3, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { woundSite, faceAlong, surfaceDepth } from "./sites.js";
import { createSplint, splintLength, SNUG_MAX } from "./rules.js";
import { playHand } from "../audio/handSounds.js";

const PER_PIXEL = 0.0008, WIDTH = 0.1, THICK = 0.014;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createSplintTool({ scene, patient, handsOn, wound, onHold, say }) {
  const made = [], mats = [];
  const mat = (hex) => { const m = new StandardMaterial("sp", scene); m.diffuseColor = Color3.FromHexString(hex); m.emissiveColor = m.diffuseColor.scale(0.2); m.specularColor = new Color3(0.08, 0.08, 0.08); mats.push(m); return m; };
  const foam = mat("#D9822B"), cloth = mat("#E8E4D6");
  const piece = (mesh, material) => { mesh.material = material; mesh.isPickable = false; mesh.setEnabled(false); made.push(mesh); return mesh; };
  const length = splintLength(wound.loc);
  const board = piece(MeshBuilder.CreateBox("sp_board", { width: WIDTH, height: THICK, depth: length }, scene), foam);
  const splint = createSplint(length);
  const rings = new Map(); // a tie and the ring drawn for it

  let x = -0.1, y = -0.08, held = null, site = null, given = false, warned = false;

  /** Out of the limb on the rescuer's side, halfway between the top and the side. */
  const outward = (s) => s.n.add(s.side).normalize();
  const girth = (s) => Vector3.Distance(s.at, s.core);
  const alongOf = (p) => Vector3.Dot(p.subtract(site.core), site.along);

  function ringFor(t, s) {
    let r = rings.get(t);
    if (!r) {
      const mesh = piece(MeshBuilder.CreateTorus("sp_tie", { diameter: 1, thickness: 0.07, tessellation: 36 }, scene), cloth);
      // The limb is thinner at some places than at the injury: measured where the tie goes.
      const core = s.core.add(s.along.scale(t.d));
      rings.set(t, r = { mesh, radius: surfaceDepth(patient, core, s.n) ?? girth(s) });
    }
    return r;
  }

  function draw(s, hands) {
    const out = outward(s), laid = splint.laid;
    board.setEnabled(laid || hands);
    const center = laid ? s.core.add(s.along.scale(splint.at)).add(out.scale(girth(s) + THICK / 2)) : null;
    if (laid) { board.position.copyFrom(center); faceAlong(board, out, s.along); }
    for (const t of splint.ties) {
      const r = ringFor(t, s);
      r.mesh.setEnabled(true);
      r.mesh.position.copyFrom(s.core.add(s.along.scale(t.d)));
      faceAlong(r.mesh, s.along, s.n);
      // Slack it stands off the limb and the splint; snug it lies on them.
      const d = 2 * (r.radius + THICK) + 0.05 * (1 - Math.min(1, t.snug / 0.4)) - 0.012 * Math.max(0, t.snug - SNUG_MAX);
      r.mesh.scaling.set(d, 0.5, d); // 0.07 thick as made, so the cravat is 35 mm wide
    }
  }

  function settled() {
    if (given || !splint.holds) return;
    given = true;
    onHold?.(splint);
  }

  return {
    site: () => { const s = woundSite(patient, wound); if (s) s.far = wound.loc.startsWith("arm") ? 1.15 : 1.5; return s; },
    begin() {},
    end() { held = null; },
    grip(down) {
      if (!down) { if (held) { held = null; settled(); } return; }
      if (!site) return;
      const p = site.point(x, y);
      if (!splint.laid) { splint.lay(clamp(alongOf(p), -length / 2, length / 2)); playHand("knock"); return; }
      held = splint.tie(alongOf(p));
      if (held) playHand("strap");
    },
    drag(dx, dy) {
      if (held) {
        const was = held.snug;
        splint.pull(held, dy); // toward the player is down the screen
        if (held.snug !== was) playHand("strap");
        if (held.snug > SNUG_MAX && !warned) { warned = true; say?.("The skin below the tie turns pale and waxy."); }
        if (held.snug <= SNUG_MAX) warned = false;
        return;
      }
      x = clamp(x + dx * PER_PIXEL, -0.55, 0.55);
      y = clamp(y - dy * PER_PIXEL, -0.2, 0.2);
    },
    update(dt, view) {
      site = view;
      draw(view, true);
      const hand = view.point(x, y, 0.03);
      const grips = { elbowL: view.elbowL, elbowR: view.elbowR };
      if (!splint.laid) {
        const out = outward(view);
        board.position.copyFrom(view.point(x, y, 0.07)); faceAlong(board, out, view.along);
        const end = view.along.scale(Math.min(0.2, length * 0.3));
        handsOn.hold({ R: hand.add(end), pose: "wrap", grip: 0.7, L: hand.subtract(end), poseL: "wrap", gripL: 0.7, ...grips });
        return;
      }
      handsOn.hold({ R: hand, pose: "pinch", grip: held ? 1 : 0.4, L: hand.add(view.away.scale(0.1)), poseL: "pinch", ...grips });
    },
    /** The splint stays on the limb after the hands leave it. */
    settle() {
      const s = splint.laid ? woundSite(patient, wound) : null;
      if (s && patient.root.isEnabled()) draw(s, false);
      else { board.setEnabled(false); for (const r of rings.values()) r.mesh.setEnabled(false); }
    },
    /** For checks. */
    get state() { return { at: splint.at, covers: splint.covers, holds: splint.holds, ties: splint.ties.map((t) => ({ ...t })), given }; },
    aim(nx, ny) { x = nx; y = ny; },
    reach(d) { const t = site.along.scale(d).add(site.core.subtract(site.at)); return { x: Vector3.Dot(t.add(site.n.scale(girth(site))), site.right), y: Vector3.Dot(t.add(site.n.scale(girth(site))), site.away) }; },
    dispose() { for (const m of made) m.dispose(); for (const m of mats) m.dispose(); },
  };
}
