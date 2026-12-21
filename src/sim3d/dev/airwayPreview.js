// airwayPreview.js: dev page for the airway adjuncts (/sim3d-airway.html).
//   ?item=npa|opa|supraglottic|etTube|laryngoscope|bvm  &view=side|front|quarter|top
//   &seat=1 puts the item on a person's face; &build=b, &supine=1, &turn=0.6
//   (head rolled after seating, to show the adjunct follows).
// Without item: every adjunct side by side.
import { Engine, Scene, FreeCamera, Vector3, Color3, Color4, TransformNode, Camera, DirectionalLight, Quaternion, ImageProcessingConfiguration } from "@babylonjs/core";
import { AIRWAY_FACTORIES, seatAdjunct, airwayEnvironment } from "../equipment/airwayAdjuncts.js";
import { spawnPerson } from "../people/person.js";

const q = new URLSearchParams(location.search);
const canvas = document.getElementById("c");
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.36, 0.38, 0.4, 1);
scene.environmentTexture = airwayEnvironment(scene);
const sun = new DirectionalLight("key", new Vector3(-0.45, -0.65, -0.6), scene);
sun.intensity = 1.1;
sun.diffuse = new Color3(1, 0.97, 0.92);
scene.imageProcessingConfiguration.toneMappingEnabled = true;
scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
const cam = new FreeCamera("cam", new Vector3(1, 0, 0), scene);
cam.minZ = 0.02;
cam.maxZ = 20; // as tight as the preview needs: ink sits under 0.1 mm off its surface

const view = q.get("view") ?? "side";
const look = (at, dir, dist, up) => {
  cam.upVector = up;
  cam.position = at.add(dir.normalizeToNew().scale(dist));
  cam.setTarget(at);
};

function frame(meshes, pad = 1.08) {
  let min = new Vector3(Infinity, Infinity, Infinity), max = min.scale(-1);
  for (const m of meshes) {
    m.computeWorldMatrix(true);
    const b = m.getBoundingInfo().boundingBox;
    min = Vector3.Minimize(min, b.minimumWorld); max = Vector3.Maximize(max, b.maximumWorld);
  }
  const c = min.add(max).scale(0.5), d = max.subtract(min);
  const dir = { side: [1, 0, 0], front: [0, 0, 1], quarter: [0.7, 0.3, 0.7], top: [0, 1, 0.001] }[view];
  look(c, new Vector3(...dir), 2, Vector3.Up());
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  const aspect = engine.getRenderWidth() / engine.getRenderHeight();
  const across = view === "side" ? d.z : view === "quarter" ? (d.x + d.z) * 0.75 : d.x;
  const tall = view === "top" ? d.z : d.y * (view === "quarter" ? 1.2 : 1);
  const half = pad * Math.max(across / 2, (tall / 2) * aspect);
  Object.assign(cam, { orthoLeft: -half, orthoRight: half, orthoTop: half / aspect, orthoBottom: -half / aspect });
}

const item = q.get("item");
if (item && q.get("seat")) {
  const build = q.get("build") ?? "a";
  const person = await spawnPerson(scene, { build, skin: "#D9A47E", hair: "#3A2A24", eyes: "#3F6FA8", top: "#5B7FA6", bottom: "#2E3440", shoes: "#2A2A2E" });
  if (q.get("supine")) {
    const bed = new TransformNode("bed", scene);
    person.root.parent = bed;
    bed.rotation.x = -Math.PI / 2;
  }
  const a = AIRWAY_FACTORIES[item](scene);
  const head = person.joints.Head;
  seatAdjunct(a, head, item === "npa" ? "nostrilR" : item === "bvm" ? "mask" : "mouth", { scale: build === "b" ? 1.65 / 1.75 : 1 });
  const turn = Number(q.get("turn") ?? 0);
  if (turn) head.rotationQuaternion = head.rotationQuaternion.multiply(Quaternion.RotationAxis(Vector3.Up(), turn));
  await scene.whenReadyAsync();
  scene.render();
  const wm = a.computeWorldMatrix(true);
  const [right, up, fwd] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => Vector3.TransformNormal(new Vector3(...v), wm).normalize());
  const dir = view === "front" ? fwd : view === "side" ? right.scale(-1).add(fwd.scale(0.25)) : fwd.subtract(right.scale(0.8)).add(up.scale(0.25));
  look(a.getAbsolutePosition().clone(), dir, item === "bvm" ? 0.9 : 0.34, up);
} else if (item) {
  const a = AIRWAY_FACTORIES[item](scene);
  frame(a.getChildMeshes());
} else {
  // A row of everything, each turned to show its profile to the camera.
  const spot = { npa: [0.06, 0.1], opa: [0.28, 0.1], supraglottic: [0.52, 0.1], etTube: [0.1, -0.08], laryngoscope: [0.52, -0.13], bvm: [0.2, -0.32] };
  const all = [];
  for (const [n, create] of Object.entries(AIRWAY_FACTORIES)) {
    const holder = new TransformNode(`h_${n}`, scene);
    const a = create(scene);
    a.parent = holder;
    holder.position.set(0, spot[n][1], -spot[n][0]);
    if (n === "bvm") holder.rotation.y = Math.PI / 2;
    all.push(...a.getChildMeshes());
  }
  await scene.whenReadyAsync();
  frame(all, 1.04);
}

engine.runRenderLoop(() => scene.render());
addEventListener("resize", () => engine.resize());
await scene.whenReadyAsync();
window.__proximate3d = { scene };
