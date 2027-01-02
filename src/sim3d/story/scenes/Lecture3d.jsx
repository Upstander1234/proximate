// Lecture3d: the class lecture player opened from the week hub, drawn in 3D over the
// city. A lectern and projected board stand in the live Babylon canvas; the lecture's own
// slides, quiz, roleplay and first-aid check stay the campaign's own.
import { useEffect, useRef, useState } from "react";
import { Engine, Scene, FreeCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import LecturePlayer from "../../../education/LecturePlayer.jsx";
import { FirstAidCheck } from "../../../campaign/LifeHub.jsx";
import { attendCourse, courseSessionNow } from "../../../campaign/life.js";
import { lecturesFor } from "../../../education/lectures.js";

// eslint-disable-next-line react-refresh/only-export-components -- the scene registry reads it (index.js)
export const keys = ["lecture"];

function paint(scene, name, hex, glow = 0) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(0.08, 0.08, 0.08);
  if (glow) m.emissiveColor = Color3.FromHexString(hex).scale(glow);
  return m;
}

export default function Lecture3d({ g, commit, close }) {
  const canvasRef = useRef(null);
  const [check, setCheck] = useState(null);
  const life = g.life || {};
  const inCourseNow = courseSessionNow(life);
  const lectures = inCourseNow && life.course ? lecturesFor(life.course.id, (life.course.attended || 0) + 1) : [];

  useEffect(() => {
    const canvas = canvasRef.current;
    let engine = null, scene = null;
    try {
      engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver, alpha: true });
      scene = new Scene(engine);
      scene.clearColor = new Color4(0, 0, 0, 0);
      const cam = new FreeCamera("lectureCam", new Vector3(0, 1.42, -3.25), scene);
      cam.fov = 0.82; cam.minZ = 0.05; cam.maxZ = 100;
      cam.setTarget(new Vector3(0, 1.25, 0));
      const hemi = new HemisphericLight("lectureSky", new Vector3(0.2, 1, -0.2), scene);
      hemi.intensity = 0.9;
      const sun = new DirectionalLight("lectureSun", new Vector3(-0.5, -1, 0.4), scene);
      sun.intensity = 0.8;

      const wood = paint(scene, "lectureWood", "#594333");
      const board = paint(scene, "lectureBoard", "#1B2A30", 0.12);
      const chalk = paint(scene, "lectureChalk", "#DCE7E2", 0.4);
      const lectern = MeshBuilder.CreateBox("lectureLectern", { width: 0.72, height: 1.08, depth: 0.52 }, scene);
      lectern.position.set(0, 0.54, 0.55); lectern.material = wood;
      const top = MeshBuilder.CreateBox("lectureTop", { width: 0.86, height: 0.06, depth: 0.62 }, scene);
      top.position.set(0, 1.11, 0.55); top.material = wood;
      const mic = MeshBuilder.CreateCylinder("lectureMic", { height: 0.34, diameter: 0.018, tessellation: 10 }, scene);
      mic.position.set(0.2, 1.32, 0.55); mic.material = chalk;
      const micHead = MeshBuilder.CreateSphere("lectureMicHead", { diameter: 0.055, segments: 10 }, scene);
      micHead.position.set(0.2, 1.5, 0.55); micHead.material = chalk;
      const screen = MeshBuilder.CreateBox("lectureScreen", { width: 2.1, height: 1.02, depth: 0.04 }, scene);
      screen.position.set(0, 1.85, 0.78); screen.material = board;
      for (let i = 0; i < 3; i++) {
        const line = MeshBuilder.CreateBox(`lectureLine${i}`, { width: 1.5 - i * 0.25, height: 0.045, depth: 0.006 }, scene);
        line.position.set(-0.22 + i * 0.125, 2.12 - i * 0.18, 0.755);
        line.material = chalk;
      }
      const light = paint(scene, "lectureLight", "#FFE6B0", 1.1);
      const lamp = MeshBuilder.CreateSphere("lectureLamp", { diameter: 0.16, segments: 12 }, scene);
      lamp.position.set(-0.8, 2.25, 0.55); lamp.material = light;

      let last = performance.now(), t = 0;
      engine.runRenderLoop(() => {
        const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
        t += dt;
        screen.rotation.y = Math.sin(t * 0.28) * 0.025;
        lectern.rotation.y = Math.sin(t * 0.28) * 0.025;
        scene.render();
      });
      const resize = new ResizeObserver(() => engine.resize());
      resize.observe(canvas);
      return () => { resize.disconnect(); engine.stopRenderLoop(); scene.dispose(); engine.dispose(); };
    } catch (e) {
      console.warn("3D lecture:", e);
      return () => { scene?.dispose(); engine?.dispose(); };
    }
  }, []);

  const speaker = life.course?.id === "firstaid" ? "Dana Reyes" : null;
  const finish = (result) => {
    if (life.course?.id === "firstaid") {
      setCheck({ result, key: 0, failed: false });
    } else {
      commit(attendCourse(g, result));
      close();
    }
  };

  return (
    <div data-lecture3d="" style={{ position: "fixed", inset: 0, overflow: "auto", padding: "64px 24px 24px" }}>
      <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" }} />
      <div style={{ position: "relative", maxWidth: 880, margin: "0 auto" }}>
        {lectures.length > 0 && !check ? (
          <div style={{ background: "rgba(11,15,18,0.92)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 10, overflow: "hidden" }}>
            <LecturePlayer lectures={lectures} caseSeed={life.day} speaker={speaker} onDone={finish} />
          </div>
        ) : null}
        {check ? (
          <FirstAidCheck g={g} check={check}
            setCheck={(next) => { setCheck(next); if (!next) close(); }}
            set={(fn) => commit(typeof fn === "function" ? fn(g) : fn)} />
        ) : null}
      </div>
    </div>
  );
}

// The city stays on screen behind (StoryScreens leaves its backdrop clear).
Lecture3d.overCity = true;
