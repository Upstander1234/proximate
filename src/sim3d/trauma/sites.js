// sites.js: where a wound is on the patient's body, in the world, however they are lying or
// sitting. Offsets and limb thickness are approximate adult anatomy.
import { Vector3, Ray, VertexBuffer } from "@babylonjs/core";

const V = (x, y, z) => new Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Limbs: the two joints, how far from the upper one, and the radius of the limb there (m). */
const LIMB = {
  legR: ["Thigh_R", "Shin_R", 0.55, 0.075], legL: ["Thigh_L", "Shin_L", 0.55, 0.075],
  armR: ["UpperArm_R", "LowerArm_R", 0.55, 0.045], armL: ["UpperArm_L", "LowerArm_L", 0.55, 0.045],
  ankleR: ["Shin_R", "Foot_R", 0.86, 0.045],
};
/** Trunk, head and neck: joint, offset in its frame (x to the patient's left), outward direction. */
const TRUNK = {
  torso: ["Spine", [0.075, 0.2, 0.125], [0, 0, 1]], abdo: ["Spine", [0.07, 0.02, 0.115], [0, 0, 1]],
  head: ["Head", [0.075, 0.13, 0.035], [1, 0.4, 0.2]], neck: ["Neck", [0.045, 0.02, 0.05], [0.7, 0, 0.7]],
};

// How far out the body reaches from a point inside it, along `n`, as drawn: the outermost triangle
// of the posed, clothed model that the line crosses. Null when it crosses nothing.
const DEEPEST_M = 0.22;
export const surfaceDepth = (patient, from, n) => surfaceDepths(patient, [from], n)[0];
/** The same along parallel lines, posing the model once for all of them. */
export const surfaceDepths = (patient, froms, n) => surfaceHits(patient, froms, froms.map(() => n)).map((h) => h && h.distance);

/**
 * What each line from `froms[k]` along `dirs[k]` last crosses: { distance, mesh, uv } or null. The
 * uv is where on that mesh's picture the crossing is (null for a mesh with none).
 */
export function surfaceHits(patient, froms, dirs) {
  const best = froms.map(() => null);
  const rays = froms.map((from, k) => new Ray(from, dirs[k], DEEPEST_M)), a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (const m of patient.root.getChildMeshes(false)) {
    if (!m.isEnabled() || !m.isVisible || !m.getTotalVertices?.()) continue;
    const pos = m.getPositionData?.(true, true), idx = m.getIndices?.();
    if (!pos || !idx) continue;
    const world = m.computeWorldMatrix(true), at = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 3) {
      Vector3.TransformCoordinatesFromFloatsToRef(pos[i], pos[i + 1], pos[i + 2], world, a);
      at[i] = a.x; at[i + 1] = a.y; at[i + 2] = a.z;
    }
    for (let i = 0; i < idx.length; i += 3) {
      Vector3.FromArrayToRef(at, idx[i] * 3, a); Vector3.FromArrayToRef(at, idx[i + 1] * 3, b); Vector3.FromArrayToRef(at, idx[i + 2] * 3, c);
      for (let k = 0; k < rays.length; k++) {
        const hit = rays[k].intersectsTriangle(a, b, c);
        if (hit && hit.distance <= DEEPEST_M && (best[k] == null || hit.distance > best[k].distance))
          best[k] = { distance: hit.distance, mesh: m, tri: i, bu: hit.bu, bv: hit.bv };
      }
    }
  }
  for (const h of best) {
    if (!h) continue;
    const uv = h.mesh.getVerticesData(VertexBuffer.UVKind), idx = h.mesh.getIndices();
    h.uv = uv ? [0, 1].map((j) => (1 - h.bu - h.bv) * uv[2 * idx[h.tri] + j] + h.bu * uv[2 * idx[h.tri + 1] + j] + h.bv * uv[2 * idx[h.tri + 2] + j]) : null;
  }
  return best;
}

// Measured once for each wound on each body: the joints carry it from there.
const measured = new WeakMap();
function depthFor(patient, wound, from, n, guess) {
  let seen = measured.get(patient);
  if (!seen) measured.set(patient, seen = new Map());
  const key = `${wound.loc}:${wound.side}`;
  if (!seen.has(key)) seen.set(key, surfaceDepth(patient, from, n) ?? guess);
  return seen.get(key) + raisedBy(patient, wound);
}

// Skin drawn over the clothes where they are cut open: everything worked at that wound goes on top of it.
const raised = new WeakMap();
export const raisedBy = (patient, wound) => raised.get(patient)?.get(wound.loc) ?? 0;
export function raise(patient, wound, meters) {
  if (!raised.has(patient)) raised.set(patient, new Map());
  raised.get(patient).set(wound.loc, meters);
}

/** The body has moved (rolled, sat up, lifted): measure again. */
export const remeasure = (patient) => measured.delete(patient);

/** Away from the middle of the body, on the wound's side: where the rescuer kneels. */
export function kneelingSide(patient, wound, n, along) {
  const spine = patient.joints.Spine, right = wound.side === "right" || /R$/.test(wound.loc);
  spine.computeWorldMatrix(true);
  let out = Vector3.TransformNormal(V(right ? -1 : 1, 0, 0), spine.getWorldMatrix());
  out = out.subtract(n.scale(Vector3.Dot(out, n)));
  out = out.subtract(along.scale(Vector3.Dot(out, along)));
  return out.lengthSquared() < 1e-4 ? Vector3.Cross(n, along).normalize() : out.normalize();
}

/**
 * The skin over a wound: `at` the point, `n` straight out of the skin, `along` toward the head end
 * of that part, `side` toward the rescuer, `radius` of the limb (0 on the trunk), and
 * `room` the meters of a limb between here and the joint above. Null when the model has no such joint.
 */
export function woundSite(patient, wound) {
  const j = patient.joints, dirOf = (node, d) => { node.computeWorldMatrix(true); return Vector3.TransformNormal(V(...d), node.getWorldMatrix()).normalize(); };
  const limb = LIMB[wound.loc];
  if (limb) {
    const [a, b, t, radius] = limb;
    if (!j[a] || !j[b]) return null;
    j[a].computeWorldMatrix(true); j[b].computeWorldMatrix(true);
    const top = j[a].getAbsolutePosition(), low = j[b].getAbsolutePosition();
    const along = top.subtract(low).normalize();
    // Out of the limb, on the side that faces up or forward: the side a kneeling rescuer can reach.
    const front = j.Spine ? dirOf(j.Spine, [0, 0, 1]) : UP;
    const reach = UP.add(front.scale(0.6));
    let n = reach.subtract(along.scale(Vector3.Dot(reach, along)));
    n = n.lengthSquared() < 1e-4 ? front : n.normalize();
    const core = Vector3.Lerp(top, low, t);
    return { at: core.add(n.scale(depthFor(patient, wound, core, n, radius))), n, along, side: kneelingSide(patient, wound, n, along), core, radius,
      room: Vector3.Distance(top, core) };
  }
  const trunk = TRUNK[wound.loc];
  const node = trunk && j[trunk[0]];
  if (!node) return null;
  const [, [x, y, z], out] = trunk, s = wound.side === "right" ? -1 : 1;
  const n = dirOf(node, [out[0] * s, out[1], out[2]]);
  const skin = Vector3.TransformCoordinates(V(x * s, y, z), node.getWorldMatrix());
  // Start a hand's depth inside the body and come out to the surface.
  const core = skin.subtract(n.scale(0.08));
  const along = dirOf(node, [0, 1, 0]);
  return { at: core.add(n.scale(depthFor(patient, wound, core, n, 0.08))), n, along, side: kneelingSide(patient, wound, n, along), core, radius: 0 };
}

/** Turn a mesh so its +y points along `dir`. */
export function faceAlong(mesh, dir, along) {
  const y = dir.normalizeToNew();
  let x = Vector3.Cross(y, along ?? (Math.abs(y.y) > 0.9 ? V(0, 0, 1) : UP));
  x = x.lengthSquared() < 1e-4 ? V(1, 0, 0) : x.normalize();
  mesh.rotationQuaternion = null;
  mesh.rotation = Vector3.RotationFromAxis(x, y, Vector3.Cross(x, y).normalize());
}
