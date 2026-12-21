// gpuProbe.js: can the 3D world's toon material draw on WebGPU as well as WebGL2? (roadmap spike S3)
// Imported by tools/browser/shot3d.mjs through the dev server; nothing in the product loads it.
// It builds the same minimal scene on whichever engine is asked for, draws it, and reports what
// happened, so a screenshot of each backend can be compared by the harness.
import { Engine, WebGPUEngine, Scene, ArcRotateCamera, MeshBuilder, Vector3, Color4 } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";

export async function probe(canvas, backend = "webgl2") {
  const out = { backend, engine: null, adapter: null, compiled: false, error: null };
  let engine;
  try {
    if (backend === "webgpu") {
      out.adapter = !!navigator.gpu && !!(await navigator.gpu.requestAdapter());
      if (!out.adapter) { out.error = "no WebGPU adapter"; return out; }
      engine = new WebGPUEngine(canvas, { antialias: true });
      await engine.initAsync();
    } else {
      engine = new Engine(canvas, true);
    }
    out.engine = engine.constructor.name;
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.6, 0.75, 0.9, 1);
    const cam = new ArcRotateCamera("c", 0.9, 1.0, 6, Vector3.Zero(), scene);
    const box = MeshBuilder.CreateBox("b", { size: 2 }, scene);
    box.material = toonMaterial(scene, "probe", [0.8, 0.3, 0.25]);
    void cam;
    let frames = 0;
    engine.runRenderLoop(() => { scene.render(); frames++; });
    await new Promise((r) => setTimeout(r, 800));
    out.compiled = box.material.isReady(box) && frames > 2;
    out.frames = frames;
    window.__gpuProbe = { engine, scene };
  } catch (e) {
    out.error = String(e?.message ?? e).slice(0, 300);
  }
  return out;
}
