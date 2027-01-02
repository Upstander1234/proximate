// bodyFindingView.js: the small physical marks for body findings on the 3D patient. A healed
// cardiac device scar under the left collarbone and a dialysis fistula bump on the left
// forearm. Each mesh sits on the body surface at its region site and shows only when the
// clothing over it is opened or when the area has been checked and found.
import { MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { woundSite, faceAlong, remeasure } from "../trauma/sites.js";
import { regionSite } from "../trauma/exposure.js";

const COLOR = { dialysisFistula: "#7C5A8A", cardiacDeviceScar: "#B56A67" };

export function createBodyFindingView({ scene, patient, findings = [] }) {
  const mats = [], items = [], revealed = new Set();
  for (const f of findings) {
    const mat = new StandardMaterial(`body_finding_${f.id}_mat`, scene);
    mat.diffuseColor = Color3.FromHexString(COLOR[f.id] ?? "#9A6A6A");
    mat.specularColor = new Color3(0.05, 0.05, 0.05);
    mats.push(mat);
    const mesh = f.region === "torso"
      ? MeshBuilder.CreateBox(`body_finding_${f.id}`, { width: 0.034, height: 0.004, depth: 0.013 }, scene)
      : MeshBuilder.CreateSphere(`body_finding_${f.id}`, { diameterX: 0.032, diameterY: 0.012, diameterZ: 0.044 }, scene);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    items.push({ f, mesh, spec: regionSite(f.region) });
  }

  function place(item) {
    const site = woundSite(patient, item.spec);
    if (!site) return false;
    item.mesh.position.copyFrom(site.at).addInPlace(site.n.scale(0.003));
    if (item.f.region === "torso") faceAlong(item.mesh, site.n, site.along);
    return true;
  }

  function update(exposed = {}) {
    const on = patient.root.isEnabled?.() !== false;
    for (const item of items) {
      const visible = on && (!!exposed[item.f.region] || revealed.has(item.f.id));
      if (visible) place(item);
      item.mesh.setEnabled(visible);
    }
  }

  return {
    update,
    reveal(id) { revealed.add(id); },
    has(id) { return revealed.has(id); },
    dispose() { for (const it of items) it.mesh.dispose(); for (const m of mats) m.dispose(); remeasure(patient); },
  };
}
