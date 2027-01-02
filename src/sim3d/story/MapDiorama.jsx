// MapDiorama: a modeled story map (campus_map or town_map) in a live Babylon canvas.
// The parent draws its own pins, labels and controls over this canvas; if 3D cannot
// start it is told through onFail and can keep the old flat map as its fallback.
import { useEffect, useRef } from "react";
import { Engine, Scene, FreeCamera, HemisphericLight, DirectionalLight, Vector3, Color4, LoadAssetContainerAsync } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { storyScene } from "../life/storyScenes.js";

export default function MapDiorama({ place, onReady = () => {}, onFail = () => {}, style }) {
  const canvasRef = useRef(null);
  const callbacks = useRef({ onReady, onFail });
  callbacks.current = { onReady, onFail };

  useEffect(() => {
    const canvas = canvasRef.current;
    let engine = null, scene = null, gone = false, resize = null;
    try {
      engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
      scene = new Scene(engine);
      scene.clearColor = new Color4(0.04, 0.06, 0.08, 1);
      const hemi = new HemisphericLight("mapSky", new Vector3(0.2, 1, -0.1), scene);
      hemi.intensity = 0.85;
      const sun = new DirectionalLight("mapSun", new Vector3(0.45, -0.75, 0.4), scene);
      sun.intensity = 0.7;
      const camera = new FreeCamera("mapCam", new Vector3(0, 100, -100), scene);
      camera.fov = 0.8; camera.minZ = 0.1; camera.maxZ = 4000;
      engine.runRenderLoop(() => scene.render());
      resize = new ResizeObserver(() => engine.resize());
      resize.observe(canvas);
      (async () => {
        const source = storyScene(place);
        if (!source) throw new Error(`no ${place} model`);
        const loaded = await LoadAssetContainerAsync(source.url, scene);
        if (gone) { loaded.dispose(); return; }
        loaded.addAllToScene();
        const mark = scene.getTransformNodeByName(source.cam) ?? scene.getMeshByName(source.cam);
        if (!mark) throw new Error(`no ${source.cam} in ${place}`);
        mark.computeWorldMatrix(true);
        const eye = mark.getAbsolutePosition().clone();
        const ahead = Vector3.TransformNormal(new Vector3(0, -1, 0), mark.getWorldMatrix()).normalize();
        camera.position.copyFrom(eye);
        camera.setTarget(eye.add(ahead.scale(100)));
        if (!gone) callbacks.current.onReady(place);
      })().catch((e) => { console.warn("3D story map:", e); if (!gone) callbacks.current.onFail(e); });
    } catch (e) {
      console.warn("3D story map:", e);
      queueMicrotask(() => { if (!gone) callbacks.current.onFail(e); });
    }
    return () => { gone = true; resize?.disconnect(); engine?.stopRenderLoop(); scene?.dispose(); engine?.dispose(); };
  }, [place]);

  return <canvas ref={canvasRef} data-map-diorama={place} style={{ width: "100%", height: "100%", display: "block", outline: "none", ...style }} />;
}
