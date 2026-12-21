// trafficView.js: Babylon side of traffic.js. One CC0 Kenney Car Kit model per car
// (public/models/vehicles, see its README), with an animated physics
// box so the ambulance collides with it. Every car of a model is a thin instance of
// ONE merged mesh, so a model costs one draw call however many cars are on the road
// (the proposal's budget is about 300 draw calls; per-car meshes spent about 14 each). Map x -> Babylon x, map y -> Babylon z.
import { LoadAssetContainerAsync, Matrix, Mesh, PhysicsAggregate, PhysicsShapeType, PhysicsMotionType, TransformNode, Vector3 } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";

const MODEL = { sedan: "sedan", suv: "suv", suv2: "suv2", truck: "truck" };
// Real lengths the models are scaled to: mid-size sedan 4.8 m, mid-size SUV 4.9 m,
// full-size pickup 5.9 m. [A]
const LENGTH_M = { sedan: 4.8, suv: 4.9, suv2: 4.9, truck: 5.9 };

export async function createTrafficView(scene, traffic) {
  const root = new TransformNode("traffic", scene);
  // One merged, scaled mesh per model kind. The Kenney models are 5 meshes each (body and four
  // wheels) on one material; merging bakes the real-length scale and the wheels-on-y=0 lift in.
  const kinds = {};
  for (const k of new Set(Object.values(MODEL))) {
    const container = await LoadAssetContainerAsync(`/models/vehicles/${k}.glb`, scene);
    const inst = container.instantiateModelsToScene((n) => `${n}_${k}`, false, { doNotInstantiate: true });
    const model = inst.rootNodes[0];
    model.computeWorldMatrix(true);
    const { min, max } = model.getHierarchyBoundingVectors(true);
    const len = Math.max(max.z - min.z, max.x - min.x);
    const s = LENGTH_M[k] / len;
    const meshes = model.getChildMeshes(false).filter((m) => m.getTotalVertices() > 0);
    // Bake the scale and lift into each mesh, then detach it from the glTF root (which carries a handedness flip).
    const lift = -min.y * s;
    for (const m of meshes) {
      m.computeWorldMatrix(true);
      m.bakeTransformIntoVertices(m.getWorldMatrix().multiply(Matrix.Scaling(s, s, s)).multiply(Matrix.Translation(0, lift, 0)));
      m.parent = null;
      m.position.setAll(0); m.rotationQuaternion = null; m.rotation.setAll(0); m.scaling.setAll(1);
    }
    const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
    model.dispose();
    merged.name = `traffic_${k}`;
    merged.parent = root;
    merged.isPickable = false;
    merged.alwaysSelectAsActiveMesh = true;   // instances span the map; the GPU culls what is off screen
    const b = merged.getBoundingInfo().boundingBox;
    kinds[k] = { mesh: merged, w: b.maximum.x - b.minimum.x, h: b.maximum.y - b.minimum.y, cars: [], buf: null };
  }
  const views = traffic.cars.map((car) => {
    const kind = MODEL[car.kind] ?? "sedan";
    const K = kinds[kind];
    car.len = LENGTH_M[kind];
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
