// gloveHand.js: the gloved hand mesh (tools/blender/hand_mh.py), skinned here from the 20 bone
// directions of a finger pose. Each bone turns by the shortest arc from where its parent left it, so
// the glove never twists around a finger. Presentation only.
import { Mesh, VertexData, Vector3, Quaternion, Matrix } from "@babylonjs/core";
import { publicUrl } from "../../publicUrl.js";

let data = null;
/** The hand data, fetched once. */
export const loadGlove = () => (data ??= fetch(publicUrl("/models/glove_hand.json")).then((r) => r.json()));

export function createGlove(scene, glove, side) {
  // side -1 mirrors the right hand into a left one.
  const flip = (p) => new Vector3(p[0] * side, p[1], p[2]);
  const bones = glove.bones.map(([a, b]) => { const head = flip(a), dir = flip(b).subtract(head); return { head, len: dir.length(), rest: dir.normalize() }; });
  const n = glove.skin.length, rest = new Float32Array(glove.pos), pos = new Float32Array(n * 3), normals = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) rest[3 * i] *= side;
  const indices = side > 0 ? glove.tris.slice() : glove.tris.map((_, i) => glove.tris[i - (i % 3) + [0, 2, 1][i % 3]]);
  const mesh = new Mesh("glove", scene);
  const vd = new VertexData();
  vd.positions = Array.from(rest); vd.indices = indices; vd.normals = [];
  VertexData.ComputeNormals(vd.positions, indices, vd.normals);
  vd.applyToMesh(mesh, true);

  const turn = bones.map(() => new Quaternion()), rot = bones.map(() => new Matrix()), head = bones.map(() => new Vector3());
  const arc = new Quaternion(), from = new Vector3(), v = new Vector3(), moved = new Vector3();
  /** dirs: 20 unit vectors, already mirrored for this hand. */
  function pose(dirs) {
    for (let i = 0; i < 20; i++) {
      const first = i % 4 === 0, b = bones[i];
      if (first) head[i].copyFrom(b.head);
      else head[i].copyFrom(dirs[i - 1]).scaleInPlace(bones[i - 1].len).addInPlace(head[i - 1]);
      if (first) from.copyFrom(b.rest); else b.rest.rotateByQuaternionToRef(turn[i - 1], from);
      Quaternion.FromUnitVectorsToRef(from, dirs[i], arc);
      if (first) turn[i].copyFrom(arc); else arc.multiplyToRef(turn[i - 1], turn[i]);
      turn[i].toRotationMatrix(rot[i]);
    }
    for (let k = 0; k < n; k++) {
      let x = 0, y = 0, z = 0;
      for (const [j, w] of glove.skin[k]) {
        v.set(rest[3 * k], rest[3 * k + 1], rest[3 * k + 2]);
        if (j < 20) { v.subtractInPlace(bones[j].head); Vector3.TransformNormalToRef(v, rot[j], moved); moved.addInPlace(head[j]); } else moved.copyFrom(v);
        x += moved.x * w; y += moved.y * w; z += moved.z * w;
      }
      pos[3 * k] = x; pos[3 * k + 1] = y; pos[3 * k + 2] = z;
    }
    VertexData.ComputeNormals(pos, indices, normals);
    mesh.updateVerticesData("position", pos);
    mesh.updateVerticesData("normal", normals);
    mesh.refreshBoundingInfo();
  }
  return { mesh, pose };
}
