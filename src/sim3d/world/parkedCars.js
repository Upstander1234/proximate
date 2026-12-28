// parkedCars.js: draws the cars parked along the curbs. Where they are comes from
// world.street (buildWorld.js, planned in streetscape.js); their colliders are the world's.
// One thin-instanced mesh per model, so a street full of cars costs a few draw calls.
import { Matrix, TransformNode } from "@babylonjs/core";
import { loadCarMesh } from "../traffic/carModels.js";
import { VEHICLE_SIZE } from "./streetRules.js";

// Multiplied over the model's own colors, so one model does not read as one car copied.
const PAINT = [[1, 1, 1], [0.55, 0.62, 0.8], [0.34, 0.35, 0.38], [1, 0.62, 0.55], [0.66, 0.86, 0.72], [0.85, 0.82, 0.74]];

export async function createParkedCars(scene, world) {
  const root = new TransformNode("parked", scene);
  const kinds = {};
  for (const k of Object.keys(VEHICLE_SIZE)) kinds[k] = await loadCarMesh(scene, k, `parked_${k}`, root);
  let version = -1;
  const m = new Matrix();
  function sync() {
    if (world.street.version === version) return;
    version = world.street.version;
    const cars = world.street.cars();
    for (const [k, mesh] of Object.entries(kinds)) {
      const list = cars.filter((c) => c.kind === k);
      mesh.setEnabled(list.length > 0);
      if (!list.length) continue;
      const mats = new Float32Array(16 * list.length), cols = new Float32Array(4 * list.length);
      list.forEach((c, i) => {
        Matrix.RotationYToRef(c.yaw, m);
        m.setTranslationFromFloats(c.x, 0, c.z);
        m.copyToArray(mats, i * 16);
        cols.set([...PAINT[c.tint % PAINT.length], 1], i * 4);
      });
      mesh.thinInstanceSetBuffer("matrix", mats, 16, false);
      mesh.thinInstanceSetBuffer("color", cols, 4, false);
    }
  }
  sync();
  return { root, sync };
}
