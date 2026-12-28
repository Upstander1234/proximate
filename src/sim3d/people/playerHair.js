// playerHair.js: the player's hair style, loaded on its own (public/models/player_<body>_hair_<style>.glb,
// written by tools/blender/patient_mh.py) and hung on the head joint. The file is in the head joint's
// frame, so the meshes sit on the Head node with no offset and follow it.
import { LoadAssetContainerAsync, Quaternion, Vector3, Color3 } from "@babylonjs/core";
import { dressHair } from "./hairSwing.js";
import { publicUrl } from "../../publicUrl.js";

const files = new WeakMap(); // scene -> Map(url -> Promise<AssetContainer>)

function load(scene, url) {
  if (!files.has(scene)) files.set(scene, new Map());
  const m = files.get(scene);
  if (!m.has(url)) m.set(url, LoadAssetContainerAsync(url, scene));
  return m.get(url);
}

/** One head's hair: wear(body, style, color) swaps the style in; meshes is what is worn now. */
export function createHairSlot(scene, head) {
  const worn = new Map(); // url -> meshes
  let now = null, want = null;
  return {
    async wear(body, style, color) {
      const url = publicUrl(`/models/player_${body}_hair_${style}.glb`);
      want = url;
      const c = worn.has(url) ? null : await load(scene, url);
      if (head.isDisposed()) return [];
      // Checked again after the wait: two calls while a style loads must not hang two of it on the head.
      if (!worn.has(url)) {
        const inst = c.instantiateModelsToScene((n) => `hair_${n}`, false, { doNotInstantiate: true });
        const meshes = inst.rootNodes.flatMap((r) => r.getChildMeshes(false));
        for (const m of meshes) {
          m.parent = head;
          m.position.setAll(0);
          m.rotationQuaternion = Quaternion.Identity();
          m.scaling = new Vector3(1, 1, 1);
          m.isPickable = false;
          m.setEnabled(false);
        }
        for (const r of inst.rootNodes) r.dispose(true);
        worn.set(url, meshes);
      }
      if (want !== url) return now ?? [];
      for (const [u, ms] of worn) for (const m of ms) m.setEnabled(u === url);
      now = worn.get(url);
      for (const m of now) {
        if (!/^MH_Hair/.test(m.material?.name ?? "")) continue;
        if (/^MH_Hair$/.test(m.material.name)) dressHair(m.material);
        m.material.albedoColor = Color3.FromHexString(color).toLinearSpace();
      }
      return now;
    },
    get meshes() { return now ?? []; },
    hide() { want = null; for (const ms of worn.values()) for (const m of ms) m.setEnabled(false); now = null; },
    dispose() { for (const ms of worn.values()) for (const m of ms) m.dispose(); worn.clear(); now = null; },
  };
}
