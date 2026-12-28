// undershirt.js: in first person you look straight down into your own collar, and with the neck folded away the
// skin at a uniform's open neck fills the gap between the shoulders. While in first person, that skin is drawn
// as an undershirt (the base layer's cloth). Only under clothes that cover the chest: a low-cut top keeps skin.
import { MultiMaterial, SubMesh, VertexBuffer } from "@babylonjs/core";

const LOW = 0.7, CHEST_TOP = 0.79, OPEN = 0.6; // heights as fractions of the body's; how much chest skin shows

/**
 * Sort a body's drawn triangles. all: the body's full index list; shown: what is drawn now (the outfit's covered
 * skin taken out); y(v): bind height of a vertex; weight(v, names): its summed weight on bones named so.
 * Returns { rest, top } index lists, top being the upper torso and neck skin, or null when the clothes leave the
 * chest mostly bare.
 */
export function splitUpper(all, shown, y, weight) {
  let H = 0;
  for (const v of all) H = Math.max(H, y(v));
  const memo = (test) => { const m = new Map(); return (v) => { if (!m.has(v)) m.set(v, test(v)); return m.get(v); }; };
  const upper = memo((v) => y(v) > LOW * H && weight(v, /^(UpperArm|LowerArm|Hand)/) < 0.5);
  const chest = memo((v) => y(v) > LOW * H && y(v) < CHEST_TOP * H && weight(v, /^Chest/) > 0.5);
  const count = (list) => { let n = 0; for (let t = 0; t < list.length; t += 3) if (chest(list[t]) && chest(list[t + 1]) && chest(list[t + 2])) n++; return n; };
  if (count(shown) > OPEN * count(all)) return null;
  const rest = [], top = [];
  for (let t = 0; t < shown.length; t += 3) {
    const tri = [shown[t], shown[t + 1], shown[t + 2]];
    (tri.every(upper) ? top : rest).push(...tri);
  }
  return { rest, top };
}

/** body: the player's skinned body mesh; cloth: the base layer mesh whose material the undershirt takes. */
export function createUndershirt(body, cloth) {
  const full = Array.from(body.getIndices());
  const skin = body.material;
  const names = [];
  for (const b of body.skeleton?.bones ?? []) names[b.getIndex()] = b.name.replace(/^self_/, "");
  const pos = body.getVerticesData(VertexBuffer.PositionKind);
  const bone = body.getVerticesData(VertexBuffer.MatricesIndicesKind), w = body.getVerticesData(VertexBuffer.MatricesWeightsKind);
  let multi = null, before = null;
  const y = (v) => pos[3 * v + 1];
  const weight = (v, re) => { let s = 0; for (let i = 4 * v; i < 4 * v + 4; i++) if (w[i] > 0 && re.test(names[bone[i]] ?? "")) s += w[i]; return s; };
  return {
    /** Take it off (before the clothes change, which redraws the body from its full index list). */
    off() {
      if (!before) return;
      body.setIndices(before);
      body.material = skin;
      before = null;
    },
    on() {
      if (before || !cloth?.material || !pos || !bone || !w) return;
      const shown = Array.from(body.getIndices());
      const split = splitUpper(full, shown, y, weight);
      if (!split) return;
      before = shown;
      multi ??= Object.assign(new MultiMaterial(`${body.name}_undershirt`, body.getScene()), { subMaterials: [skin, cloth.material] });
      body.setIndices([...split.rest, ...split.top]);
      const n = body.getTotalVertices();
      body.subMeshes = [];
      new SubMesh(0, 0, n, 0, split.rest.length, body);
      new SubMesh(1, 0, n, split.rest.length, split.top.length, body);
      body.material = multi;
    },
  };
}
