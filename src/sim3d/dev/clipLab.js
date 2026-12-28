// clipLab.js: dev page for looking at a pose or a baked clip as a strip of people (/sim3d-clips.html).
//   ?pose=walk|sit|floorSit|stand|<any basePose name>   &n=8 people at phases 0, 1/n, ...   &view=side|front
//   &build=a|b
// The page sets window.__clipLabReady when the strip is drawn, so a script can take the screenshot.
import { Engine, Scene, FreeCamera, Vector3, Color4, HemisphericLight, DirectionalLight } from "@babylonjs/core";
import { spawnPerson } from "../people/person.js";

const q = new URLSearchParams(location.search);
const canvas = document.getElementById("c");
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true }, true);
const scene = new Scene(engine);
scene.clearColor = new Color4(0.36, 0.38, 0.4, 1);
const hemi = new HemisphericLight("h", new Vector3(0.2, 1, 0.3), scene); hemi.intensity = 0.9;
const sun = new DirectionalLight("s", new Vector3(-0.4, -0.7, -0.6), scene); sun.intensity = 0.8;
const pose = q.get("pose") ?? "walk", n = Number(q.get("n") ?? 8), view = q.get("view") ?? "side", build = q.get("build") ?? "a";
const GAP = 1.3;
const look = { build, skin: "#c68863", hair: "#2b1d14", eyes: "#3a2a1c", top: "#26344F", bottom: "#1F2A40", shoes: "#16161A", hairStyle: "Hair_Short" };
for (let i = 0; i < n; i++) {
  const p = await spawnPerson(scene, look, { name: `lab${i}` });
  p.root.position.set(view === "side" ? 0 : (i - (n - 1) / 2) * GAP, 0, view === "side" ? (i - (n - 1) / 2) * GAP : 0);
  p.root.rotation.y = view === "side" ? Math.PI / 2 : 0;
  p.setPose(pose, i / n);
}
const cam = new FreeCamera("cam", new Vector3(0, 1, 0), scene);
const span = (n - 1) * GAP + 1.4;
cam.fov = 0.5;
const dist = Math.max(4, (span / 2) / Math.tan(cam.fov / 2) / (canvas.clientWidth / canvas.clientHeight) * 1.0);
if (view === "side") { cam.position.set(-dist, 1, 0); } else cam.position.set(0, 1, -dist);
cam.setTarget(new Vector3(0, 0.95, 0));
cam.minZ = 0.1; cam.maxZ = 200;
scene.activeCamera = cam;
engine.runRenderLoop(() => scene.render());
await new Promise((r) => setTimeout(r, 600));
window.__clipLabReady = true;
