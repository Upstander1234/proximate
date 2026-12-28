// headWeights.js: make the whole head fold with the neck. The body model blends parts of the chin, mouth
// and throat with the Chest bone, so folding the neck (thirdPerson.js, first person) left those parts
// hanging in front of the player's own eyes. Every vertex the Head bone moves is shared between Head and
// Neck only. The bind pose is unchanged; only how these vertices follow a bent chest differs.
import { VertexBuffer } from "@babylonjs/core";

/** Rewrite, in place, skin weights (4 per vertex) so vertices touched by `head` use only `head` and `neck`. */
export function moveHeadWeightsToNeck(indices, weights, head, neck) {
  let changed = 0;
  for (let v = 0; v < weights.length; v += 4) {
    let onHead = false, other = 0, slot = -1;
    for (let i = v; i < v + 4; i++) {
      if (!(weights[i] > 0)) continue;
      if (indices[i] === head) onHead = true;
      else if (indices[i] !== neck) other += weights[i];
    }
    if (!onHead || !other) continue;
    for (let i = v; i < v + 4; i++) {
      if (indices[i] === neck && weights[i] > 0) slot = i;
      else if (weights[i] > 0 && indices[i] !== head) { weights[i] = 0; if (slot < 0) slot = i; }
    }
    indices[slot] = neck;
    weights[slot] += other;
    changed++;
  }
  return changed;
}

export function keepHeadOnNeck(mesh) {
  const bones = mesh.skeleton?.bones;
  if (!bones) return;
  const at = (name) => bones.find((b) => b.name === name || b.name.endsWith(`_${name}`))?.getIndex();
  const head = at("Head"), neck = at("Neck");
  const indices = mesh.getVerticesData(VertexBuffer.MatricesIndicesKind);
  const weights = mesh.getVerticesData(VertexBuffer.MatricesWeightsKind);
  if (head === undefined || neck === undefined || !indices || !weights) return;
  const i = Float32Array.from(indices), w = Float32Array.from(weights);
  if (!moveHeadWeightsToNeck(i, w, head, neck)) return;
  mesh.setVerticesData(VertexBuffer.MatricesIndicesKind, i, false);
  mesh.setVerticesData(VertexBuffer.MatricesWeightsKind, w, false);
}
