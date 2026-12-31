// blood.js: the bleeding the player can see: a stain soaking out from each wound, a welling bead
// on it, and a pool under a limb. It grows while the engine says the patient is bleeding and stops
// when the engine says they are not. It draws; it decides nothing.
import { Vector3, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { woundSite, faceAlong } from "./sites.js";
import { LIMBS } from "./rules.js";
import { bloodLook, graphicMode } from "../render/graphicContent.js";

// Below this the engine's bleed rate is nothing to see.
const WELLING = 0.005;
// Seconds of bleeding for the stain and the pool to reach full size. A look setting. [G]
const STAIN_S = 90, POOL_S = 240;

export function createBlood({ scene, patient, wounds, graphicContent = "full" }) {
  let look = bloodLook(graphicContent);
  const mat = (name, hex, alpha, shine) => {
    const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = new Color3(shine, shine, shine); m.emissiveColor = m.diffuseColor.scale(0.12); m.alpha = alpha; return m;
  };
  const soaked = mat("tr_soaked", look.stain, look.stainAlpha, 0.08), wet = mat("tr_wet", look.wet, 1, 0.5);
  /** Repaint the two blood materials for the chosen look (full or reduced). */
  function applyGraphic(mode) {
    look = bloodLook(mode);
    soaked.diffuseColor = Color3.FromHexString(look.stain); soaked.emissiveColor = soaked.diffuseColor.scale(0.12); soaked.alpha = look.stainAlpha;
    wet.diffuseColor = Color3.FromHexString(look.wet); wet.emissiveColor = wet.diffuseColor.scale(0.12);
    for (const d of drawn) {
      if (!look.bead) d.bead.setEnabled(false);
      if (!look.pool && d.pool) d.pool.setEnabled(false);
    }
  }
  const disc = (name, d, material) => {
    const m = MeshBuilder.CreateCylinder(name, { height: 0.0016, diameter: d, tessellation: 18 }, scene);
    m.material = material; m.isPickable = false; return m;
  };
  const drawn = wounds.map((w) => {
    // Three offset discs, so the edge of the stain is not a circle.
    const stain = [disc("tr_stain", 0.05, soaked), disc("tr_stain", 0.036, soaked), disc("tr_stain", 0.03, soaked)];
    const bead = MeshBuilder.CreateSphere("tr_bead", { diameter: 0.02, segments: 10 }, scene);
    bead.material = wet; bead.isPickable = false;
    const pool = LIMBS.includes(w.loc) ? disc("tr_pool", 0.2, wet) : null;
    return { w, stain, bead, pool, spread: 0, pooled: 0, covered: false, stopped: false };
  });
  let t = 0;

  function update(dt, { bleeding, visible }) {
    t += dt;
    for (const d of drawn) {
      const site = visible ? woundSite(patient, d.w) : null;
      for (const m of [...d.stain, d.bead, d.pool]) m?.setEnabled(!!site);
      if (!site) continue;
      const flowing = bleeding > WELLING && !d.covered && !d.stopped;
      if (flowing) {
        d.spread = Math.min(look.growth, d.spread + dt / STAIN_S);
        d.pooled = Math.min(1, d.pooled + dt / POOL_S);
      }
      const side = Vector3.Cross(site.n, site.along).normalize();
      const k = 1 + d.spread;
      for (const [i, m] of d.stain.entries()) {
        const off = side.scale([0, 0.018, -0.014][i] * k).add(site.along.scale([0, -0.012, -0.022][i] * k));
        m.position.copyFrom(site.at.add(off).add(site.n.scale(0.002 + i * 0.0006)));
        faceAlong(m, site.n, site.along); m.scaling.set(k, 1, k);
      }
      // A heartbeat in the welling; still once it has stopped.
      const beat = flowing ? 1 + 0.35 * Math.max(0, Math.sin(t * 11)) ** 6 : 0.45;
      d.bead.position.copyFrom(site.at.add(site.n.scale(0.003)));
      faceAlong(d.bead, site.n, site.along); d.bead.scaling.set(beat, 0.45 * beat, beat);
      d.bead.setEnabled(look.bead && !d.covered);
      if (d.pool) {
        // Out from under the limb on the rescuer's side, on whatever they are lying on.
        const out = site.core.add(site.side.scale(site.radius + 0.05));
        d.pool.position.set(out.x, site.core.y - site.radius + 0.004, out.z);
        const r = 0.25 + 1.4 * d.pooled;
        d.pool.scaling.set(r, 1, r * 0.75);
        d.pool.setEnabled(look.pool && d.pooled > 0.01);
      }
    }
  }

  return {
    update,
    /** Switch between the full and reduced blood looks without rebuilding the scene. */
    setGraphicContent(mode) { applyGraphic(graphicMode(mode)); },
    /** A dressing is on this wound: nothing wells from under it. */
    cover(loc) { const d = drawn.find((x) => x.w.loc === loc); if (d) d.covered = true; },
    /** Something is holding the blood back for now (a tourniquet being wound). */
    stop(loc, on) { const d = drawn.find((x) => x.w.loc === loc); if (d) d.stopped = on; },
    dispose() { for (const d of drawn) for (const m of [...d.stain, d.bead, d.pool]) m?.dispose(); soaked.dispose(); wet.dispose(); },
  };
}
