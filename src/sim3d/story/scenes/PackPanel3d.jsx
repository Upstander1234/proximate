// PackPanel3d: content pack panels opened in the week hub, drawn over the 3D city.
// The panel itself is the pack's own UI (its rules and actions stay in the pack); the
// board and its stand are built in Babylon behind it so the screen is no longer a flat
// box over the city.
import { useEffect, useRef } from "react";
import { Engine, Scene, FreeCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import { PACK_PANELS } from "../../../campaign/life.js";

// eslint-disable-next-line react-refresh/only-export-components -- the scene registry reads it (index.js)
export const keys = Object.keys(PACK_PANELS);

function paint(scene, name, hex, glow = 0) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(0.08, 0.08, 0.08);
  if (glow) m.emissiveColor = Color3.FromHexString(hex).scale(glow);
  return m;
}

export default function PackPanel3d({ g, setG, close, sceneKey }) {
  const canvasRef = useRef(null);
  const PackPanel = PACK_PANELS[sceneKey] ?? null;

  useEffect(() => {
    const canvas = canvasRef.current;
    let engine = null, scene = null;
    try {
      engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver, alpha: true });
      scene = new Scene(engine);
      scene.clearColor = new Color4(0, 0, 0, 0);
      const cam = new FreeCamera("packCam", new Vector3(0, 1.28, -3.1), scene);
      cam.fov = 0.82; cam.minZ = 0.05; cam.maxZ = 100;
      cam.setTarget(new Vector3(0, 1.18, 0));
      const hemi = new HemisphericLight("packSky", new Vector3(0.2, 1, -0.2), scene);
      hemi.intensity = 0.85;
      const sun = new DirectionalLight("packSun", new Vector3(-0.4, -1, 0.5), scene);
      sun.intensity = 0.85;

      const wood = paint(scene, "packWood", "#6E5136");
      const paper = paint(scene, "packPaper", "#EFEADD", 0.18);
      const ink = paint(scene, "packInk", "#2B3138");
      // A board on two posts, with pinned sheets that lift out of the stand.
      const board = MeshBuilder.CreateBox("packBoard", { width: 1.55, height: 0.95, depth: 0.05 }, scene);
      board.position.set(0, 1.3, 0.35); board.material = wood;
      for (const sx of [-1, 1]) {
        const post = MeshBuilder.CreateBox("packPost", { width: 0.07, height: 1.25, depth: 0.07 }, scene);
        post.position.set(sx * 0.62, 0.62, 0.36); post.material = wood;
      }
      for (let i = 0; i < 4; i++) {
        const sheet = MeshBuilder.CreateBox(`packSheet${i}`, { width: 0.3, height: 0.38, depth: 0.012 }, scene);
        sheet.position.set(-0.54 + i * 0.36, 1.32 + (i % 2 ? 0.04 : -0.03), 0.31);
        sheet.rotation.z = (i % 2 ? 0.04 : -0.03);
        sheet.material = paper;
        const line = MeshBuilder.CreateBox(`packLine${i}`, { width: 0.2, height: 0.022, depth: 0.002 }, scene);
        line.position.set(-0.54 + i * 0.36, 1.22 + (i % 2 ? 0.04 : -0.03), 0.302);
        line.material = ink;
      }

      let last = performance.now(), t = 0;
      engine.runRenderLoop(() => {
        const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
        t += dt;
        board.rotation.y = Math.sin(t * 0.35) * 0.035;
        scene.render();
      });
      const resize = new ResizeObserver(() => engine.resize());
      resize.observe(canvas);
      return () => { resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); };
    } catch (e) {
      console.warn("3D pack panel:", e);
      return () => { scene?.dispose(); engine?.dispose(); };
    }
  }, [sceneKey]);

  return (
    <div data-pack3d={sceneKey} style={{ position: "fixed", inset: 0, overflow: "auto", padding: "64px 24px 24px" }}>
      <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" }} />
      <div style={{ position: "relative", maxWidth: 720, margin: "0 auto", background: "rgba(11,15,18,0.92)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 10, overflow: "hidden" }}>
        {PackPanel ? <PackPanel g={g} set={(fn) => setG((s) => (typeof fn === "function" ? fn(s) : fn))} onClose={close} />
          : <div style={{ padding: 20, color: "#e8f2f5" }}>This panel is not available.</div>}
      </div>
    </div>
  );
}

// The city stays on screen behind (StoryScreens leaves its backdrop clear).
PackPanel3d.overCity = true;
