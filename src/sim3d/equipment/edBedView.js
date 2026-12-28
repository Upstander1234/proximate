// edBedView.js: the receiving bay's stretcher (public/models/ed_bed.glb, tools/blender/ed_bed.py) driven by
// the bed's state (createEdBed in call/edBay.js). The state owns the rules; this only shows them.
// Nodes: BedDeck translates in y for the height, BedBase scales in y from the ground, BedRailL / BedRailR fold.
import "@babylonjs/loaders/glTF";
import { ImportMeshAsync, TransformNode } from "@babylonjs/core";
import { applyToon } from "../render/toon.js";
import { BED_BUILT_H, bedParts } from "./edBedParts.js";
import { publicUrl } from "../../publicUrl.js";

export { BED_BUILT_H, bedParts };

export async function createEdBedView(scene, { url = publicUrl("/models/ed_bed.glb"), lightDir } = {}) {
  const res = await ImportMeshAsync(url, scene);
  const root = res.meshes[0];
  const host = new TransformNode("edBed", scene);
  root.parent = host;
  root.position.set(0, 0, 0);
  applyToon(root, scene, lightDir ? { lightDir } : {});
  const find = (n) => scene.getNodeByName(n) ?? scene.getNodeById(n);
  const deck = find("BedDeck"), base = find("BedBase"), railL = find("BedRailL"), railR = find("BedRailR");
  for (const n of [deck, base, railL, railR]) if (n) n.rotationQuaternion = null;
  function place(x, z, yaw = 0, y = 0) { host.position.set(x, y, z); host.rotation.y = yaw; }
  /** Show the bed's state. Call it every frame; it reads, it never writes. */
  function sync(state) {
    const p = bedParts(state);
    if (deck) deck.position.y = p.deckY;
    if (base) base.scaling.y = p.baseScale;
    if (railL) railL.rotation.z = p.railL;
    if (railR) railR.rotation.z = p.railR;
  }
  function dispose() { try { host.dispose(false, true); } catch { /* already gone */ } }
  return { host, place, sync, dispose };
}
