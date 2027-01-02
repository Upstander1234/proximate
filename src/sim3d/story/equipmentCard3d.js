// equipmentCard3d.js: the small equipment picture on a 2D procedure screen, drawn as a
// real 3D model instead of a flat photo. One tiny Babylon canvas per card; the card's
// fallback image stays for browsers where 3D cannot start. No gameplay is touched.
import { Engine, Scene, ArcRotateCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4,
  MeshBuilder, StandardMaterial, TransformNode } from "@babylonjs/core";

export function createEquipmentStage(canvas, name) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.91, 0.925, 0.94, 1);
  const camera = new ArcRotateCamera("equipmentCam", -Math.PI / 2 + 0.35, 1.15, 2.05, Vector3.Zero(), scene);
  camera.fov = 0.85; camera.minZ = 0.02; camera.maxZ = 50;
  camera.lowerRadiusLimit = 1.4; camera.upperRadiusLimit = 2.8;
  const hemi = new HemisphericLight("equipmentSky", new Vector3(0.2, 1, -0.2), scene);
  hemi.intensity = 0.85;
  const key = new DirectionalLight("equipmentKey", new Vector3(0.4, -0.8, 0.5), scene);
  key.intensity = 0.8;

  const root = new TransformNode("equipment", scene);
  const mats = new Map();
  const mat = (hex, alpha = 1) => {
    const id = `${hex}:${alpha}`;
    if (!mats.has(id)) {
      const m = new StandardMaterial(`eq${mats.size}`, scene);
      m.diffuseColor = Color3.FromHexString(hex).toLinearSpace();
      m.specularColor = Color3.FromHexString("#333333");
      if (alpha < 1) { m.alpha = alpha; m.backFaceCulling = false; }
      mats.set(id, m);
    }
    return mats.get(id);
  };
  const add = (mesh, color, pos = [0, 0, 0], rot = [0, 0, 0], alpha = 1) => {
    mesh.parent = root; mesh.material = mat(color, alpha);
    mesh.position.set(...pos); mesh.rotation.set(...rot);
    return mesh;
  };
  const box = (dims, color, pos, rot) => add(MeshBuilder.CreateBox("eqBox", { width: dims[0], height: dims[1], depth: dims[2] }, scene), color, pos, rot);
  const cyl = (diameter, height, color, pos, rot, tess = 20, alpha = 1) =>
    add(MeshBuilder.CreateCylinder("eqCyl", { diameter, height, tessellation: tess }, scene), color, pos, rot, alpha);
  const ball = (diameter, color, pos, scale = [1, 1, 1]) => {
    const m = add(MeshBuilder.CreateSphere("eqBall", { diameter, segments: 16 }, scene), color, pos);
    m.scaling.set(...scale); return m;
  };
  const ring = (diameter, thickness, color, pos, rot) =>
    add(MeshBuilder.CreateTorus("eqRing", { diameter, thickness, tessellation: 28 }, scene), color, pos, rot);

  switch (name) {
    case "syringe": {
      cyl(0.18, 0.95, "#DDE7EC", [0, 0, 0], [0, 0, Math.PI / 2], 24, 0.42);
      cyl(0.038, 0.5, "#9CA7AD", [0.68, 0, 0], [0, 0, Math.PI / 2], 14);
      cyl(0.008, 0.55, "#4A5560", [1.08, 0, 0], [0, 0, Math.PI / 2], 8);
      box([0.16, 0.16, 0.16], "#3E7CB1", [0.53, 0, 0]);
      cyl(0.15, 0.08, "#3E7CB1", [-0.51, 0, 0], [0, 0, Math.PI / 2], 20);
      cyl(0.03, 0.42, "#C7D0D6", [-0.72, 0, 0], [0, 0, Math.PI / 2], 14);
      cyl(0.3, 0.05, "#3E7CB1", [-0.95, 0, 0], [0, 0, Math.PI / 2], 24);
      for (let i = 0; i < 5; i++) cyl(0.012, 0.13, "#5A6A74", [-0.34 + i * 0.17, 0.1, 0], [0, 0, Math.PI / 2], 8);
      break;
    }
    case "stethoscope": {
      ring(0.82, 0.045, "#2C3A44", [0, -0.03, 0], [Math.PI / 2, 0, 0]);
      cyl(0.1, 0.12, "#B8C2C8", [0, -0.44, 0], [0, 0, 0], 20);
      cyl(0.04, 0.26, "#2C3A44", [-0.17, -0.52, 0], [0, 0, 0.22], 12);
      cyl(0.04, 0.26, "#2C3A44", [0.17, -0.52, 0], [0, 0, -0.22], 12);
      cyl(0.07, 0.38, "#2C3A44", [-0.34, 0.35, 0], [0, 0, -0.55], 12);
      cyl(0.07, 0.38, "#2C3A44", [0.34, 0.35, 0], [0, 0, 0.55], 12);
      ball(0.1, "#1C262D", [-0.45, 0.53, 0]); ball(0.1, "#1C262D", [0.45, 0.53, 0]);
      break;
    }
    case "glucometer": {
      box([0.55, 0.95, 0.22], "#3C4B55", [0, 0, 0], [-0.08, 0.25, 0]);
      box([0.4, 0.32, 0.03], "#9FB7A8", [0, 0.25, -0.125], [-0.08, 0.25, 0]);
      box([0.2, 0.025, 0.015], "#26323A", [0, 0.25, -0.145], [-0.08, 0.25, 0]);
      cyl(0.12, 0.05, "#E7B14A", [0.07, -0.18, -0.125], [Math.PI / 2, 0, 0], 20);
      box([0.13, 0.45, 0.035], "#E9ECED", [0, -0.65, -0.1], [-0.08, 0.25, 0]);
      box([0.07, 0.07, 0.02], "#B3261E", [0, -0.83, -0.1], [-0.08, 0.25, 0]);
      break;
    }
    case "bpcuff": {
      ring(0.7, 0.2, "#3B4A66", [0, 0.05, 0], [Math.PI / 2, 0, 0]);
      cyl(0.36, 0.07, "#D9DDD8", [0.55, 0.3, 0], [Math.PI / 2, 0, 0], 28);
      cyl(0.32, 0.08, "#E9ECEA", [0.55, 0.3, -0.01], [Math.PI / 2, 0, 0], 28);
      box([0.012, 0.25, 0.004], "#B3261E", [0.55, 0.32, -0.065], [0, 0, -0.35]);
      cyl(0.03, 0.26, "#2F6B45", [0.76, 0.12, 0], [0, 0, 0], 10);
      ball(0.3, "#3B4A66", [0.84, -0.08, 0], [1, 0.82, 0.82]);
      ring(0.46, 0.035, "#2F6B45", [0.28, -0.15, 0], [0.2, 0.6, 0.3]);
      break;
    }
    case "bvm": {
      ball(0.62, "#3E8E6E", [0, 0, 0], [1.25, 0.78, 0.75]);
      box([0.14, 0.16, 0.16], "#C7D0D6", [0.47, 0, 0]);
      cyl(0.38, 0.16, "#DCE3E5", [0.72, 0, 0], [0, 0, Math.PI / 2], 28, 0.95);
      ring(0.42, 0.07, "#7A8A92", [0.72, 0, 0], [0, 0, Math.PI / 2]);
      cyl(0.11, 0.22, "#3E8E6E", [-0.3, 0.38, 0], [0, 0, 0.3], 16);
      box([0.04, 0.24, 0.04], "#EEF2F3", [-0.62, -0.25, 0], [0, 0, 0.6]);
      break;
    }
    case "laryngoscope": {
      cyl(0.13, 0.78, "#7A858C", [-0.15, -0.05, 0], [0, 0, 0.26], 22);
      for (let i = 0; i < 4; i++) cyl(0.145, 0.025, "#3B464D", [-0.22 + i * 0.045, -0.22 + i * 0.15, 0], [0, 0, 0.26], 22);
      cyl(0.065, 0.82, "#B8C2C8", [0.28, 0.36, 0], [0, 0, 1.15], 18);
      box([0.09, 0.5, 0.2], "#A8B3B9", [0.58, 0.22, 0], [0, 0, -0.3]);
      ball(0.11, "#F4E7A6", [0.78, 0.1, 0]);
      break;
    }
    case "ivcath": {
      cyl(0.045, 0.92, "#DDE4E8", [0.12, 0, 0], [0, 0, Math.PI / 2], 16);
      cyl(0.012, 0.5, "#4D5962", [0.82, 0, 0], [0, 0, Math.PI / 2], 8);
      box([0.2, 0.18, 0.18], "#2E8AB8", [-0.38, 0, 0]);
      box([0.48, 0.11, 0.04], "#2E8AB8", [-0.38, -0.02, 0.1]);
      box([0.48, 0.11, 0.04], "#2E8AB8", [-0.38, -0.02, -0.1]);
      cyl(0.1, 0.16, "#E9ECED", [-0.58, 0, 0], [0, 0, Math.PI / 2], 18);
      break;
    }
    case "aed": {
      box([0.9, 1.0, 0.3], "#E0A21A", [0, 0, 0], [-0.12, -0.3, 0]);
      box([0.6, 0.42, 0.035], "#1F2C33", [0, 0.27, -0.17], [-0.12, -0.3, 0]);
      box([0.36, 0.07, 0.03], "#7FD7A8", [-0.04, 0.32, -0.19], [-0.12, -0.3, 0]);
      box([0.36, 0.07, 0.03], "#7FD7A8", [0.06, 0.2, -0.19], [-0.12, -0.3, 0]);
      cyl(0.16, 0.06, "#B3261E", [0.18, -0.2, -0.18], [Math.PI / 2, 0, 0], 22);
      box([0.36, 0.28, 0.06], "#F4F6F6", [-0.72, -0.15, 0.05], [0, 0.2, 0.15]);
      box([0.36, 0.28, 0.06], "#F4F6F6", [0.72, -0.15, 0.05], [0, -0.2, -0.15]);
      box([0.16, 0.12, 0.45], "#2A343A", [0, 0.55, 0], [-0.12, -0.3, 0]);
      break;
    }
    case "oximeter": {
      box([0.56, 0.4, 0.34], "#2C3A44", [0, -0.02, 0], [0.25, 0.2, 0]);
      box([0.44, 0.12, 0.38], "#3E6E8E", [0, 0.2, 0], [0.25, 0.2, 0]);
      cyl(0.14, 0.44, "#22303A", [0, 0.26, 0.16], [0, 0, Math.PI / 2], 18);
      box([0.34, 0.2, 0.025], "#0F1A20", [0, 0.0, -0.2], [0.25, 0.2, 0]);
      box([0.22, 0.05, 0.02], "#6FD3D8", [0, 0.03, -0.215], [0.25, 0.2, 0]);
      box([0.24, 0.03, 0.02], "#B3261E", [0, -0.06, -0.215], [0.25, 0.2, 0]);
      break;
    }
    default: {
      box([0.6, 0.5, 0.35], "#3E8E6E", [0, 0, 0]);
      box([0.36, 0.12, 0.02], "#E9ECED", [0, 0.08, -0.18]);
      break;
    }
  }

  const angle = -0.25;
  const started = performance.now();
  engine.runRenderLoop(() => {
    const t = (performance.now() - started) / 1000;
    root.rotation.y = angle + Math.sin(t * 0.7) * 0.35;
    root.rotation.x = -0.08 + Math.sin(t * 0.5) * 0.06;
    scene.render();
  });
  const resize = new ResizeObserver(() => engine.resize());
  resize.observe(canvas);
  return {
    dispose() { resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); },
  };
}

export const EQUIPMENT_3D_KEYS = ["syringe", "stethoscope", "glucometer", "bpcuff", "bvm", "laryngoscope", "ivcath", "aed", "oximeter"];
