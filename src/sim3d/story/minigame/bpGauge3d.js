// bpGauge3d.js: the manual blood pressure gauge as a real 3D dial in the story scene.
// The flat SVG dial stays in the DOM for the interaction (manualBpHands reads its needle);
// these meshes are what the player sees: a cream face, raised tick marks and a red needle
// that turns from the reading the interaction reports.
import { MeshBuilder, StandardMaterial, Color3, TransformNode, Vector3 } from "@babylonjs/core";

const R = 0.115;          // dial radius in meters
const DEG = Math.PI / 180;

export function createBpGauge3d(scene, camera) {
  const root = new TransformNode("bpGauge3d", scene);
  root.parent = camera;
  root.position = new Vector3(0.42, -0.24, 0.86);

  const mat = (name, hex) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(hex).toLinearSpace();
    m.specularColor = Color3.Black();
    return m;
  };
  const faceMat = mat("bpGaugeFace", "#e9ecea");
  const edgeMat = mat("bpGaugeEdge", "#2d3a40");
  const tickMat = mat("bpGaugeTick", "#1b2226");
  const needleMat = mat("bpGaugeNeedle", "#b3261e");

  const add = (mesh) => { mesh.parent = root; mesh.renderingGroupId = 1; return mesh; };

  const edge = add(MeshBuilder.CreateCylinder("bpGaugeEdge", { diameter: R * 2 + 0.012, height: 0.012, tessellation: 36 }, scene));
  edge.rotation.x = Math.PI / 2; edge.material = edgeMat;
  const face = add(MeshBuilder.CreateCylinder("bpGaugeFace", { diameter: R * 2, height: 0.014, tessellation: 36 }, scene));
  face.rotation.x = Math.PI / 2; face.position.z = -0.004; face.material = faceMat;

  // Tick marks around the 300 degree sweep: 0 at the lower left, 300 at the lower right.
  for (let p = 0; p <= 300; p += 20) {
    const a = (p - 150) * DEG;
    const major = p % 60 === 0;
    const tick = add(MeshBuilder.CreateBox(`bpTick${p}`, { width: major ? 0.006 : 0.003, height: major ? 0.022 : 0.012, depth: 0.004 }, scene));
    tick.position.set(Math.sin(a) * (R - 0.02), Math.cos(a) * (R - 0.02), -0.013);
    tick.rotation.z = -a; tick.material = tickMat;
  }

  const pivot = new TransformNode("bpNeedlePivot", scene);
  pivot.parent = root; pivot.position.z = -0.018;
  const needle = add(MeshBuilder.CreateBox("bpNeedle", { width: 0.005, height: 0.088, depth: 0.003 }, scene));
  needle.parent = pivot; needle.position.y = 0.035; needle.material = needleMat;
  const hub = add(MeshBuilder.CreateCylinder("bpNeedleHub", { diameter: 0.018, height: 0.008, tessellation: 16 }, scene));
  hub.rotation.x = Math.PI / 2; hub.position.z = -0.02; hub.material = edgeMat;

  let shown = 0;
  const set = (pressure) => {
    const p = Math.max(0, Math.min(300, Number(pressure) || 0));
    if (p === shown) return;
    shown = p;
    pivot.rotation.z = -(p - 150) * DEG;
  };
  set(0);
  return {
    set,
    dispose() {
      for (const m of [needle, ...scene.meshes.filter((mesh) => mesh.name.startsWith("bpGauge") || mesh.name.startsWith("bpTick") || mesh.name === "bpNeedleHub")]) {
        if (m && !m.isDisposed?.()) m.dispose();
      }
      pivot.dispose();
      root.dispose();
    },
  };
}
