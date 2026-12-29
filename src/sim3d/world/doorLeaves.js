// doorLeaves.js: what hangs on a door leaf: a lever handle on each face of a swinging door, and the
// glazed, framed leaf of an automatic sliding door. Each is built in the frame of the leaf's pivot:
// `alongZ` is the way the wall runs, `along` meters from the pivot along the wall.
import { Mesh, MeshBuilder } from "@babylonjs/core";

export const HANDLE_Y = 0.95;       // [A] US lever handles sit 36 to 40 in up; code allows 34 to 48 in
const BACKSET = 0.07;               // [A] 2-3/4 in from the latch edge to the middle of the rose
const LEVER = 0.12;                 // [A] lever length, about 4.75 in

function boxAt(scene, name, alongZ, along, across, y, len, h, deep) {
  const m = MeshBuilder.CreateBox(name, { width: alongZ ? deep : len, height: h, depth: alongZ ? len : deep }, scene);
  m.position.set(alongZ ? across : along, y, alongZ ? along : across);
  return m;
}

/**
 * Lever handles for a swinging leaf of width `w` and thickness `thick`, whose latch edge lies
 * `dir` (+1 or -1) along the wall from the pivot. One merged mesh, hung on the pivot.
 */
export function leverHandles(scene, name, { pivot, alongZ, dir, w, thick, material }) {
  const at = dir * (w - BACKSET), parts = [];
  for (const face of [-1, 1]) {
    const skin = (face * thick) / 2;
    parts.push(boxAt(scene, "rose", alongZ, at, skin + face * 0.006, HANDLE_Y, 0.055, 0.055, 0.012));
    parts.push(boxAt(scene, "stem", alongZ, at, skin + face * 0.032, HANDLE_Y, 0.022, 0.022, 0.042));
    // The lever points back toward the hinge.
    parts.push(boxAt(scene, "lever", alongZ, at - (dir * (LEVER - 0.022)) / 2, skin + face * 0.06, HANDLE_Y, LEVER, 0.022, 0.018));
  }
  const m = Mesh.MergeMeshes(parts, true, true);
  m.name = `${name}_handles`; m.material = material; m.parent = pivot; m.isPickable = false;
  return m;
}

const STILE = 0.06, TOP_RAIL = 0.09, BOTTOM_RAIL = 0.2; // [A] an aluminum storefront sliding door

/** A sliding leaf: aluminum stiles and rails round one pane. Returns the pane; the frame is its sibling. */
export function glazedLeaf(scene, name, { pivot, alongZ, dir, w, height, frame, glass }) {
  const mid = (dir * w) / 2;
  const parts = [
    boxAt(scene, "stile", alongZ, dir * (STILE / 2), 0, height / 2, STILE, height, 0.045),
    boxAt(scene, "stile", alongZ, dir * (w - STILE / 2), 0, height / 2, STILE, height, 0.045),
    boxAt(scene, "rail", alongZ, mid, 0, height - TOP_RAIL / 2, w, TOP_RAIL, 0.045),
    boxAt(scene, "rail", alongZ, mid, 0, BOTTOM_RAIL / 2, w, BOTTOM_RAIL, 0.045),
  ];
  const f = Mesh.MergeMeshes(parts, true, true);
  f.name = `${name}_frame`; f.material = frame; f.parent = pivot; f.isPickable = false;
  const pane = boxAt(scene, `${name}_leaf`, alongZ, mid, 0, (height - TOP_RAIL + BOTTOM_RAIL) / 2, w - 2 * STILE, height - TOP_RAIL - BOTTOM_RAIL, 0.012);
  pane.material = glass; pane.parent = pivot;
  return pane;
}
