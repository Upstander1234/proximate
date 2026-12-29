// fittingBody.js: the player's own body standing in a story screen's room (clothesStage.js,
// characterStage.js), dressed with the same parts the walking player wears (ui/customize.js looks).
import { spawnPerson } from "../people/person.js";
import { applyLook, bodyMeshOf } from "../ui/customize.js";
import { createOutfitSlot } from "../people/playerOutfit.js";
import { createHairSlot } from "../people/playerHair.js";
import { createHairSwing } from "../people/hairSwing.js";
import { applyToon } from "../render/toon.js";

/** facing: the body's heading (radians about +y) when it faces the camera; at: [x, z] where it stands. */
export function createFittingBody(scene, { facing = 0, at = [0, 0], onSpawn = () => {} } = {}) {
  let person = null, outfits = null, hair = null, swing = null, built = null, wanted = null, busy = null, turn = 0;
  const toned = new WeakSet();

  function unload() {
    hair?.dispose(); outfits?.dispose(); person?.dispose();
    person = outfits = hair = swing = null; built = null;
  }
  async function dressBody() {
    while (wanted && !scene.isDisposed) {
      const look = wanted; wanted = null;
      if (look.body !== built) {
        unload();
        person = await spawnPerson(scene, { model: `player_${look.body}` }, { name: "fitting" });
        if (scene.isDisposed) return;
        const meshes = person.root.getChildMeshes(false);
        for (const m of meshes) m.isPickable = false;
        outfits = createOutfitSlot(scene, bodyMeshOf(meshes), { prefix: "fitting_" });
        hair = createHairSlot(scene, person.joints.Head);
        built = look.body;
        person.root.position.set(at[0], 0, at[1]);
        face(); // before the clothes and hair load, or you stand with your back to the camera meanwhile
        onSpawn(meshes);
      }
      const meshes = person.root.getChildMeshes(false).filter((m) => !outfits.meshes.includes(m));
      const worn = await applyLook(meshes, person.root, look, outfits);
      if (scene.isDisposed) return;
      for (const m of worn) { if (!toned.has(m)) { applyToon({ getChildMeshes: () => [m] }, scene); toned.add(m); } m.isPickable = false; }
      const strands = await hair.wear(look.body, look.hair, look.hairColor);
      if (scene.isDisposed) return;
      swing = createHairSwing(strands, person.joints.Head);
      face();
    }
  }
  function face() {
    if (!person) return;
    person.root.rotationQuaternion = null;
    person.root.rotation.set(0, facing + turn, 0);
  }
  /** Put a look on the body; the latest call wins. */
  function setLook(look) {
    wanted = look;
    busy ??= dressBody().catch((e) => console.warn("fitting body:", e)).finally(() => { busy = null; });
    return busy;
  }
  return {
    setLook,
    /** Turn a quarter turn at a time. */
    turn() { turn = (turn + Math.PI / 2) % (Math.PI * 2); face(); },
    update(dt) { swing?.update(dt); },
    get person() { return person; },
    dispose: unload,
  };
}
