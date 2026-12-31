// icePack.js: a cold pack wrapped in cloth, laid over the outside of the right ankle. A small prop
// in the trauma care set, like the splint board: made once when the treatment is given, then kept
// on the ankle. No physiology is written here.
import { MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { woundSite, faceAlong } from "./sites.js";

const WOUND = { loc: "ankleR", side: "right" };

export function createIcePack({ scene, patient }) {
  const mats = [];
  const mat = (hex) => {
    const m = new StandardMaterial("ice", scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.emissiveColor = m.diffuseColor.scale(0.2);
    m.specularColor = new Color3(0.12, 0.12, 0.12);
    mats.push(m);
    return m;
  };
  const gel = mat("#2F7FB8"), cloth = mat("#E8E4D6");
  const make = (name, size, material) => {
    const mesh = MeshBuilder.CreateBox(name, size, scene);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    return mesh;
  };
  // +y is out of the skin, z runs along the leg; the gel pad sits on the skin under a cloth band.
  const pad = make("ice_pad", { width: 0.095, height: 0.026, depth: 0.14 }, gel);
  const wrap = make("ice_wrap", { width: 0.11, height: 0.014, depth: 0.055 }, cloth);
  let placed = false;

  function site() {
    return woundSite(patient, WOUND);
  }

  function settle() {
    if (!placed) return;
    const s = site();
    if (!s) { pad.setEnabled(false); wrap.setEnabled(false); return; }
    const out = s.n.add(s.side).normalize();
    const at = s.at.add(out.scale(0.014));
    pad.setEnabled(true); wrap.setEnabled(true);
    pad.position.copyFrom(at); faceAlong(pad, out, s.along);
    wrap.position.copyFrom(at.add(out.scale(0.02))); faceAlong(wrap, out, s.along);
  }

  return {
    /** Put the pack on the ankle and keep it there as the patient moves. */
    place() { placed = true; settle(); },
    update() { settle(); },
    get placed() { return placed; },
    dispose() { pad.dispose(); wrap.dispose(); for (const m of mats) m.dispose(); },
  };
}
