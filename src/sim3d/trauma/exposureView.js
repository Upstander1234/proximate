// exposureView.js: what the patient's clothing looks like after the crew cut or remove it by hand.
// The clothes are one solid skinned mesh, so an opening is bare skin laid just over it with the
// cloth edges turned back (the same approach as shears.js). Shoes are real separate meshes, so the
// removed foot's triangles are taken out and the foot itself is left uncovered.
import { Mesh, VertexData, Vector3, PBRMaterial, Color3 } from "@babylonjs/core";
import { skinTone } from "../interact/closeup.js";
import { woundSite, faceAlong, raise } from "./sites.js";
import { regionSite } from "./exposure.js";

const SIZE = {
  torso: { length: 0.23, half: 0.09 },
  armR: { length: 0.21, half: 0.055 }, armL: { length: 0.21, half: 0.055 },
  legR: { length: 0.24, half: 0.07 }, legL: { length: 0.24, half: 0.07 },
};
const ROWS = 14, COLS = 8, LIFT_M = 0.007;

function sample(patient, site, size) {
  const y = site.n.normalizeToNew(), x = Vector3.Cross(y, site.along).normalize(), z = Vector3.Cross(x, y).normalize();
  const origin = site.at;
  const depth = Vector3.Dot(origin.subtract(site.core), y);
  const half = (i) => size.half * Math.max(0.16, Math.sqrt(Math.max(0, 1 - (2 * i / ROWS - 1) ** 2))) * (1 + 0.1 * Math.sin(i * 7.3));
  const froms = [], dirs = [];
  for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= COLS; j++) {
    const s = (i / ROWS - 0.5) * size.length, u = (2 * j / COLS - 1) * half(i);
    const up = site.core.add(z.scale(s));
    if (site.radius) {
      const a = u / Math.max(0.03, depth);
      froms.push(up); dirs.push(y.scale(Math.cos(a)).add(x.scale(Math.sin(a))));
    } else { froms.push(up.add(x.scale(u))); dirs.push(y); }
  }
  return froms.map((from, k) => {
    const p = from.add(dirs[k].scale(depth + LIFT_M)).subtract(origin);
    return {
      p: [Vector3.Dot(p, x), Vector3.Dot(p, y), Vector3.Dot(p, z)],
      out: [Vector3.Dot(dirs[k], x), Vector3.Dot(dirs[k], y), Vector3.Dot(dirs[k], z)],
    };
  });
}

/** A standing opening on a body region, shown by skin and the cloth edges turned back. */
export function createClothingOpening({ scene, patient, region, removed = false }) {
  const size = SIZE[region] ?? SIZE.torso;
  const siteW = regionSite(region);
  const grid = sample(patient, woundSite(patient, siteW), size);
  const at = (i, j) => grid[i * (COLS + 1) + j];
  const mats = [], made = [];
  const skin = new PBRMaterial(`tr_expose_skin_${region}`, scene);
  skin.albedoColor = Color3.FromHexString("#D9A684").toLinearSpace();
  skin.metallic = 0; skin.roughness = 0.6; skin.backFaceCulling = false;
  const body = patient.root.getChildMeshes(false).find((m) => /skin$/i.test(m.material?.name ?? ""));
  skinTone(patient).then((h) => {
    const tone = Color3.FromHexString(h).toLinearSpace();
    skin.albedoColor.copyFrom(tone);
    const b = body?.material;
    if (b?.albedoColor) skin.albedoColor.multiplyInPlace?.(b.albedoColor);
    if (b?.emissiveColor) skin.emissiveColor.copyFrom(b.emissiveColor);
  });
  mats.push(skin);
  const cloth = new PBRMaterial(`tr_expose_cloth_${region}`, scene);
  cloth.albedoColor = Color3.FromHexString("#3A4150").toLinearSpace();
  cloth.metallic = 0; cloth.roughness = 0.7; cloth.backFaceCulling = false;
  mats.push(cloth);

  function mesh(name, positions, indices, material, uvs) {
    const m = new Mesh(name, scene), data = new VertexData(), normals = [];
    VertexData.ComputeNormals(positions, indices, normals);
    Object.assign(data, { positions, indices, normals }, uvs && { uvs });
    data.applyToMesh(m, true);
    m.material = material; m.isPickable = false; made.push(m); return m;
  }
  const skinPos = [], edgePos = [];
  for (let i = 0; i <= ROWS; i++) for (let j = 0; j <= COLS; j++) skinPos.push(...at(i, j).p);
  for (const side of [-1, 1]) for (let i = 0; i <= ROWS; i++) {
    const j = side < 0 ? 0 : COLS, e = at(i, j), p = e.p;
    // A hand removal leaves the cloth folded further back than a shears cut, showing more skin.
    const turn = removed ? 0.026 : 0.014, lift = removed ? 0.017 : 0.01;
    edgePos.push(p[0], p[1] + 0.001, p[2]);
    edgePos.push(p[0] + side * turn + e.out[0] * lift, p[1] + e.out[1] * lift, p[2] + e.out[2] * lift);
  }
  const skinIdx = [], edgeIdx = [], uvs = [];
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) {
    const a = i * (COLS + 1) + j, b = a + COLS + 1;
    skinIdx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i <= ROWS; i++) uvs.push(0, i / ROWS, 0, i / ROWS + 0.01);
    for (let i = 0; i < ROWS; i++) {
      const a = side * (ROWS + 1) * 2 + i * 2;
      if (side) edgeIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      else edgeIdx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
    }
  }
  const patch = mesh(`tr_expose_patch_${region}`, skinPos, skinIdx, skin);
  const edges = mesh(`tr_expose_edges_${region}`, edgePos, edgeIdx, cloth, uvs);

  function place(site) {
    if (!site) return;
    for (const m of [patch, edges]) { m.position.copyFrom(site.at); faceAlong(m, site.n, site.along); }
  }
  place(woundSite(patient, siteW));
  raise(patient, siteW, LIFT_M);

  return {
    region,
    update() {
      if (!patient.root.isEnabled()) { patch.setEnabled(false); edges.setEnabled(false); return; }
      const site = woundSite(patient, siteW);
      if (!site) return;
      place(site); patch.setEnabled(true); edges.setEnabled(true);
    },
    dispose() { for (const m of made) m.dispose(); for (const m of mats) m.dispose(); },
  };
}

/** Removes the shoe mesh triangles for the foot the crew took a shoe from. */
export function createShoeView({ patient }) {
  const meshes = patient.root.getChildMeshes(false).filter((m) => /shoe/i.test(m.name) || /shoe/i.test(m.material?.name ?? ""));
  const rest = [];
  for (const m of meshes) {
    try { m.makeGeometryUnique?.(); } catch { /* already unique */ }
    const idx = Array.from(m.getIndices() ?? []);
    const pos = m.getVerticesData("position");
    const side = [];
    for (let i = 0; i < idx.length; i += 3) {
      const x = pos ? (pos[idx[i] * 3] + pos[idx[i + 1] * 3] + pos[idx[i + 2] * 3]) / 3 : 0;
      side.push(x > 0 ? "legL" : "legR"); // the skinned model's own left is at +x
    }
    rest.push({ m, idx, side });
  }
  function apply(shoesOff = {}) {
    const offL = !!shoesOff.legL, offR = !!shoesOff.legR;
    for (const { m, idx, side } of rest) {
      if (offL && offR) { m.setEnabled(false); continue; }
      if (!offL && !offR) { m.setEnabled(true); m.setIndices(idx, m.getTotalVertices()); continue; }
      const keep = [];
      for (let t = 0; t < side.length; t++) {
        const gone = (side[t] === "legL" && offL) || (side[t] === "legR" && offR);
        if (!gone) keep.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
      }
      if (!keep.length) { m.setEnabled(false); continue; }
      m.setEnabled(true); m.setIndices(keep, m.getTotalVertices());
    }
  }
  apply();
  return { apply, count: meshes.length, dispose() {} };
}
