// trafficView.js: Babylon side of traffic.js. One CC0 Kenney Car Kit model per car
// (public/models/vehicles, see its README), with an animated physics
// box so the ambulance collides with it. Every car of a model is a thin instance of
// ONE merged mesh, so a model costs one draw call however many cars are on the road
// (the proposal's budget is about 300 draw calls; per-car meshes spent about 14 each). Map x -> Babylon x, map y -> Babylon z.
import { Matrix, PhysicsAggregate, PhysicsShapeType, PhysicsMotionType, TransformNode, Vector3 } from "@babylonjs/core";
import { loadCarMesh } from "./carModels.js";
import { CAR_SIZE } from "../world/streetRules.js";

const MODEL = { sedan: "sedan", suv: "suv", suv2: "suv2", truck: "truck" };

export async function createTrafficView(scene, traffic) {
  const root = new TransformNode("traffic", scene);
  // One merged, scaled mesh per model kind (./carModels.js).
  const kinds = {};
  for (const k of new Set(Object.values(MODEL))) {
    const mesh = await loadCarMesh(scene, k, `traffic_${k}`, root);
    const b = mesh.getBoundingInfo().boundingBox;
    kinds[k] = { mesh, w: b.maximum.x - b.minimum.x, h: b.maximum.y - b.minimum.y, cars: [], buf: null };
  }
  const views = traffic.cars.map((car) => {
    const kind = MODEL[car.kind] ?? "sedan";
    const K = kinds[kind];
    car.len = CAR_SIZE[kind].len;
    // Collider: an animated box the size of the body, on its own collision group so
    // the ambulance's wheel rays (ground mask 1) do not ride on roofs.
    const box = new TransformNode(`car${car.id}_col`, scene);
    const agg = new PhysicsAggregate(box, PhysicsShapeType.BOX, { mass: 0, extents: new Vector3(K.w, K.h, car.len), center: new Vector3(0, K.h / 2, 0) }, scene);
    agg.body.setMotionType(PhysicsMotionType.ANIMATED);
    agg.body.disablePreStep = false;
    agg.shape.filterMembershipMask = 4;
    const view = { car, box, kind, slot: K.cars.length };
    K.cars.push(view);
    return view;
  });
  for (const K of Object.values(kinds)) {
    K.buf = new Float32Array(16 * Math.max(1, K.cars.length));
    K.mesh.thinInstanceSetBuffer("matrix", K.buf, 16, false);
    K.mesh.setEnabled(K.cars.length > 0);
  }

  const m = new Matrix();
  function sync() {
    for (const v of views) {
      const c = v.car;
      const yaw = Math.atan2(c.hx, c.hy);
      Matrix.RotationYToRef(yaw, m);
      m.setTranslationFromFloats(c.x, 0, c.y);
      m.copyToArray(kinds[v.kind].buf, v.slot * 16);
      v.box.position.set(c.x, 0, c.y);
      v.box.rotationQuaternion = null;
      v.box.rotation.y = yaw;
    }
    for (const K of Object.values(kinds)) if (K.cars.length) K.mesh.thinInstanceBufferUpdated("matrix");
  }
  sync();
  return { root, views, sync };
}
