// playerOutfit.js: the outfits that are not built into the player model. tools/blender/outfit_files.py cuts
// each one from the player's own skin into public/models/player_<body>_outfit_<id>.glb, with the player's rig;
// here it is loaded when worn and its garments are skinned to the person's own skeleton (by bone name), so it
// bends, poses and takes the body sliders as the body does. The player model's "hide2" mask (glTF TEXCOORD_2,
// Babylon "uv3") says which skin each of these outfits covers: index j of MORE_OUTFITS is bit j of u (j < 24)
// or bit j - 24 of v. That mask is full: an outfit in CARRIED_OUTFITS brings its own, in its file's extras.
import { LoadAssetContainerAsync, VertexBuffer } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";

export { MORE_OUTFITS, MORE_INDEX, SAME_AS, coversMore } from "./outfitIds.js";
import { MORE_INDEX, boneRemap } from "./outfitIds.js";
import { publicUrl } from "../../publicUrl.js";
import { createAccessorySlot } from "./accessories.js";

// A bone's matrix slot, which skin vertices name: the glTF joint index the loader gave it.
const slotOf = (bone, i) => (bone._index == null || bone._index === -1 ? i : bone._index);
const bonesOf = (skel, strip = "") => skel.bones.map((b, i) => ({ name: b.name.slice(b.name.startsWith(strip) ? strip.length : 0), index: slotOf(b, i) }));

const files = new WeakMap(); // scene -> Map(url -> Promise<AssetContainer>)
function load(scene, url) {
  if (!files.has(scene)) files.set(scene, new Map());
  const m = files.get(scene);
  if (!m.has(url)) m.set(url, LoadAssetContainerAsync(url, scene));
  return m.get(url);
}

/**
 * One person's file outfits. body: the person's skinned body mesh (its skeleton, parent and placement are used).
 * wear(sex, id, shapes) swaps the outfit in and resolves with its meshes ([] for an id with no file);
 * opts.load(url) overrides the loader (the node checks hand it a file reader).
 */
export function createOutfitSlot(scene, body, { load: loader = (url) => load(scene, url), prefix = "" } = {}) {
  const worn = new Map(); // url -> meshes
  const covers = new Map(); // url -> the file's own cover mask, if it has one
  let now = null, want = null, on = null;
  const skel = body.skeleton;
  const accessories = createAccessorySlot(scene, body, prefix);
  const loading = new Map(); // url -> Promise, while a file is on its way
  async function fetchIn(url) {
    const c = await loader(url);
    if (body.isDisposed()) return;
    const carried = [...(c.meshes ?? []), ...(c.transformNodes ?? [])].find((n) => n.metadata?.gltf?.extras?.cover);
    if (carried) covers.set(url, carried.metadata.gltf.extras.cover);
    const inst = c.instantiateModelsToScene((n) => `${prefix}outfit_${n}`, false, { doNotInstantiate: true });
    const own = inst.skeletons[0];
    const map = own ? boneRemap(bonesOf(own, `${prefix}outfit_`), bonesOf(skel, prefix)) : [];
    const meshes = inst.rootNodes.flatMap((r) => r.getChildMeshes(false)).filter((m) => m.getTotalVertices() > 0);
    for (const m of meshes) {
      for (const kind of [VertexBuffer.MatricesIndicesKind, VertexBuffer.MatricesIndicesExtraKind]) {
        const idx = m.getVerticesData(kind);
        if (!idx) continue;
        const out = Array.from(idx, (k) => Math.max(0, map[k] ?? 0));
        m.setVerticesData(kind, out, false, 4);
      }
      m.skeleton = skel;
      m.parent = body.parent;
      m.position.copyFrom(body.position);
      m.rotationQuaternion = body.rotationQuaternion?.clone() ?? null;
      m.rotation.copyFrom(body.rotation);
      m.scaling.copyFrom(body.scaling);
      m.isPickable = false;
      m.setEnabled(false);
    }
    for (const r of inst.rootNodes) r.dispose(false); // the file's own rig: the garments have left it
    own?.dispose();
    worn.set(url, meshes);
  }
  return {
    async wear(sex, id, shapes = {}) {
      if (!MORE_INDEX.has(id)) { this.hide(); return []; }
      const url = publicUrl(`/models/player_${sex}_outfit_${id}.glb`);
      want = url;
      if (!worn.has(url)) {
        // One load a file: a second call while it loads (a slider being dragged) must not make a second set of
        // garments, which nothing would ever take off again.
        if (!loading.has(url)) loading.set(url, fetchIn(url).finally(() => loading.delete(url)));
        await loading.get(url);
        if (body.isDisposed()) return [];
      }
      if (want !== url) return now ?? [];
      for (const [u, ms] of worn) for (const m of ms) m.setEnabled(u === url);
      now = worn.get(url);
      on = url;
      this.shape(shapes);
      return now;
    },
    /** Body sliders: the garment's shape keys carry the body's names. */
    shape(shapes = {}) {
      for (const m of now ?? []) {
        const mm = m.morphTargetManager;
        for (let i = 0; i < (mm?.numTargets ?? 0); i++) { const t = mm.getTarget(i); t.influence = shapes[t.name] ?? 0; }
      }
    },
    get meshes() { return now ?? []; },
    /** What the worn file hides of the body, by mesh name ({ body, base_0, base_1 }), or null. */
    coverFor(sex, id) { const url = publicUrl(`/models/player_${sex}_outfit_${id}.glb`); return on === url ? covers.get(url) ?? null : null; },
    /** Accessories and legwear over what is on now (accessories.js); meshes: the person's meshes as dressed. */
    accessorize(list, meshes) { return accessories.wear(list, meshes); },
    hide() { accessories.clear(); want = null; on = null; for (const ms of worn.values()) for (const m of ms) m.setEnabled(false); now = null; },
    dispose() { accessories.clear(); for (const ms of worn.values()) for (const m of ms) m.dispose(); worn.clear(); covers.clear(); now = null; on = null; },
  };
}
