// PhysicalAbility3d: the firefighter physical ability test, played on foot in turnout gear.
// Four events in order on a marked lane: stair climb, hose drag, ladder raise, dummy carry.
// The movement is the same on-foot walk a call uses, capped by the gear's own weight, and the
// player wears the turnout outfit through the same third-person body. The clock, pass time and
// fault rules are the pure ones in physicalAbility.js.
import { useEffect, useRef, useState } from "react";
import { Engine, Scene, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import { createOnFoot, WALK_MPS } from "../player/onFoot.js";
import { createThirdPerson } from "../player/thirdPerson.js";
import { savedLook, DEFAULT_LOOK } from "../ui/customize.js";
import LoadingScreen from "../ui/LoadingScreen.jsx";
import {
  EVENTS, COURSE, createAttempt, startAttempt, finishEvent, addFault, totalTime, resultOf,
  resultLine, gearWalkMps, createCourse, PASS_TIME_S,
} from "./physicalAbility.js";

const STATIONS = {
  start: { x: 0, z: 0, r: 2.2 },
  stairs: { x: 0, z: 11, r: 2.6 },
  hose: { x: 7, z: 14, r: 3.2 },
  ladder: { x: -8, z: 18, r: 2.8 },
  dummy: { x: -8, z: 34, r: 2.4 },
  finish: { x: -8, z: 54, r: 3.0 },
};

const gearLook = () => ({ ...(savedLook() ?? DEFAULT_LOOK), outfit: "turnoutq" });

function mat(scene, hex) {
  const m = new StandardMaterial("paMat", scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(0.02, 0.02, 0.02);
  return m;
}
function box(scene, name, size, at, material) {
  const b = MeshBuilder.CreateBox(name, size, scene);
  b.position.set(at.x, at.y, at.z);
  b.material = material; b.isPickable = false;
  return b;
}
function disc(scene, name, radius, at, color) {
  const m = new StandardMaterial(name + "M", scene);
  m.diffuseColor = Color3.FromHexString(color);
  m.emissiveColor = m.diffuseColor.scale(0.5);
  const d = MeshBuilder.CreateCylinder(name, { diameter: radius * 2, height: 0.06, tessellation: 28 }, scene);
  d.position.set(at.x, 0.04, at.z); d.material = m; d.isPickable = false;
  return d;
}

async function buildCourse(engine, canvas, ui) {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.62, 0.69, 0.74, 1);
  scene.collisionsEnabled = true;
  const hemi = new HemisphericLight("paSky", new Vector3(0.1, 1, -0.2), scene);
  hemi.intensity = 0.85; hemi.groundColor = new Color3(0.36, 0.38, 0.34);
  const key = new DirectionalLight("paKey", new Vector3(-0.35, -1, 0.35), scene);
  key.intensity = 1.05;

  const groundMat = mat(scene, "#6B7468");
  const asphaltMat = mat(scene, "#4A504B");
  const wallMat = mat(scene, "#8A7A64");
  const stepMat = mat(scene, "#9A8C76");
  const hoseMat = mat(scene, "#C9B36A");
  const ladderMat = mat(scene, "#B9C2C6");
  const dummyMat = mat(scene, "#C9905A");
  const markMat = mat(scene, "#D4EE3C");

  box(scene, "paGround", { width: 60, height: 0.2, depth: 90 }, { x: 0, y: -0.1, z: 27 }, groundMat).checkCollisions = true;
  box(scene, "paLane", { width: 22, height: 0.04, depth: 68 }, { x: 0, y: 0.01, z: 27 }, asphaltMat);
  box(scene, "paStart", { width: 8, height: 0.05, depth: 0.5 }, { x: 0, y: 0.03, z: 1.5 }, markMat);
  box(scene, "paFinish", { width: 10, height: 0.05, depth: 0.5 }, { x: -8, y: 0.03, z: 55.5 }, markMat);

  for (let i = 0; i < COURSE.stairSteps; i++) {
    box(scene, "paStep", { width: 4, height: 0.18, depth: 0.6 }, { x: 0, y: 0.09 + i * 0.18, z: 7.5 + i * 0.55 }, stepMat);
  }
  box(scene, "paTower", { width: 5, height: 3.2, depth: 5 }, { x: 0, y: 1.6, z: 12 }, wallMat);
  disc(scene, "paMarkStairs", STATIONS.stairs.r, STATIONS.stairs, "#D4EE3C");

  box(scene, "paHoseLine", { width: 0.35, height: 0.12, depth: 24 }, { x: 7, y: 0.08, z: 27 }, hoseMat);
  disc(scene, "paMarkHose", STATIONS.hose.r, STATIONS.hose, "#D4EE3C");
  box(scene, "paHoseDrum", { width: 1.1, height: 1.1, depth: 1.1 }, { x: 7, y: 0.55, z: 39 }, hoseMat);

  box(scene, "paLadderWall", { width: 5, height: 5, depth: 0.5 }, { x: -8, y: 2.5, z: 24 }, wallMat);
  for (const dx of [-0.4, 0.4]) {
    const rail = MeshBuilder.CreateBox("paRail", { width: 0.12, height: 5, depth: 0.12 }, scene);
    rail.position.set(-8 + dx, 2.5, 20.5); rail.material = ladderMat; rail.isPickable = false;
    rail.rotation.x = -0.22;
  }
  for (let i = 0; i < 8; i++) box(scene, "paRung", { width: 0.9, height: 0.08, depth: 0.1 }, { x: -8, y: 0.6 + i * 0.55, z: 20.3 + i * 0.11 }, ladderMat);
  disc(scene, "paMarkLadder", STATIONS.ladder.r, STATIONS.ladder, "#D4EE3C");

  box(scene, "paDummyBody", { width: 0.55, height: 0.55, depth: 1.5 }, { x: -8, y: 0.38, z: 34 }, dummyMat);
  box(scene, "paDummyHead", { width: 0.36, height: 0.36, depth: 0.36 }, { x: -8, y: 0.5, z: 34.95 }, dummyMat);
  disc(scene, "paMarkDummy", STATIONS.dummy.r, STATIONS.dummy, "#D4EE3C");

  const ac = new AbortController();
  const foot = createOnFoot(scene, canvas, { signal: ac.signal, sensitivity: () => 1, invertY: () => false, tapToHurry: () => false });
  foot.setGround(() => 0);
  foot.setPace(gearWalkMps(WALK_MPS, true)); // heavy in gear: the walk cap is the gear's own scale
  foot.enter({ x: STATIONS.start.x, z: STATIONS.start.z }, 0);
  const third = createThirdPerson(scene, foot, { signal: ac.signal, look: gearLook });
  third.dress();

  const attemptBase = createAttempt();
  let running = false, attempt = attemptBase, course = createCourse(), t0 = 0, lastPos = { x: STATIONS.start.x, z: STATIONS.start.z };
  let moved = false;
  const position = () => ({ x: foot.position.x, z: foot.position.z });
  const near = (s) => { const p = position(); return Math.hypot(p.x - s.x, p.z - s.z) <= s.r; };
  const nowS = () => (performance.now() - t0) / 1000;

  function start() {
    course = createCourse(); attempt = attemptBase; moved = false; lastPos = position(); t0 = performance.now(); running = true;
  }
  function restart() {
    foot.enter({ x: STATIONS.start.x, z: STATIONS.start.z }, 0);
    running = false; course = createCourse(); attempt = attemptBase; moved = false;
  }

  function finish(id) {
    const t = nowS();
    const out = finishEvent(attempt, id, t);
    if (!out.ok) return;
    attempt = out.attempt;
    course.advance(id);
    if (id === "carry") course.setCarrying(false);
    const r = resultOf(attempt, t);
    if (attempt.done.length === EVENTS.length) {
      running = false;
      ui.onDone({ ...r, line: resultLine({ ...r, doneCount: attempt.done.length }), done: attempt.done.length });
    }
  }

  function press() {
    if (!running) return;
    if (!moved) { attempt = startAttempt(attempt, nowS()); moved = true; }
    const phase = EVENTS[attempt.done.length]?.id;
    if (phase === "ladder" && near(STATIONS.ladder)) {
      course.pull(COURSE.ladderRaiseM);
      if (course.state().ladder >= COURSE.ladderRaises * COURSE.ladderRaiseM - 1e-6) finish("ladder");
    } else if (phase === "carry" && near(STATIONS.dummy)) {
      if (!course.state().carrying) course.setCarrying(true);
    }
  }

  const onKey = (e) => {
    if (e.repeat) return;
    if (e.code === "KeyE") { press(); e.preventDefault(); }
    if (e.code === "KeyR") { restart(); e.preventDefault(); }
  };
  addEventListener("keydown", onKey, { signal: ac.signal });

  let acc = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
    if (dt <= 0) return;
    foot.update(dt);
    third.update(dt);
    if (!running) return;
    const p = position();
    const stepM = Math.hypot(p.x - lastPos.x, p.z - lastPos.z);
    const t = nowS();
    if (stepM > 0.002 && !moved) { attempt = startAttempt(attempt, t); moved = true; }
    if (moved) {
      const phase = EVENTS[attempt.done.length]?.id;
      if (phase === "stairs" && near(STATIONS.stairs)) finish("stairs");
      else if (phase === "hose" && near(STATIONS.hose)) {
        if (insideHose(p)) course.drag(stepM);
        if (course.state().hose >= COURSE.hoseDragM - 1e-6) finish("hose");
      } else if (phase === "carry" && course.state().carrying) {
        course.carryBy(stepM);
        if (!insideCarryLane(p)) {
          course.setCarrying(false);
          attempt = addFault(attempt, "Dropped the dummy", t);
        } else if (course.state().carry >= COURSE.dummyCarryM - 1e-6 && near(STATIONS.finish)) finish("carry");
      }
    }
    lastPos = p;
    acc += dt;
    if (acc >= 0.1) {
      acc = 0;
      const phase = EVENTS[attempt.done.length]?.id ?? null;
      const prompt = !running ? "Finished." : phase === "stairs" ? "Walk to the stair tower."
        : phase === "hose" ? "Drag the hose line out and back."
          : phase === "ladder" ? "At the ladder, press E eight times to raise it."
            : phase === "carry" ? (course.state().carrying ? "Carry the dummy to the finish line." : "Press E at the dummy to pick it up.")
              : "";
      ui.onState({ time: totalTime(attempt, t), event: EVENTS[attempt.done.length] ?? null, prompt,
        faults: attempt.faults.length, passed: attempt.done.length, total: EVENTS.length,
        hose: course.state().hose, ladder: course.state().ladder, carry: course.state().carry,
        carrying: course.state().carrying });
    }
  });

  engine.runRenderLoop(() => scene.render());

  return { start, restart, dispose() { ac.abort(); third.dispose(); foot.dispose(); scene.dispose(); } };
}

const insideHose = (p) => p.x >= 4.2 && p.x <= 9.8 && p.z >= 11 && p.z <= 43;
const insideCarryLane = (p) => p.x >= -12 && p.x <= -4 && p.z >= 29 && p.z <= 58;

export default function PhysicalAbility3d({ onExit }) {
  const canvasRef = useRef(null);
  const rigRef = useRef(null);
  const [phase, setPhase] = useState("loading");
  const [error, setError] = useState(null);
  const [hud, setHud] = useState({ time: 0, event: EVENTS[0], prompt: "Getting the course ready.", faults: 0, passed: 0, total: EVENTS.length });
  const [done, setDone] = useState(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine(canvas, true);
    let dead = false;
    buildCourse(engine, canvas, {
      onState: (s) => { if (!dead) setHud((h) => ({ ...h, ...s })); },
      onDone: (r) => { if (!dead) { setDone(r); setPhase("done"); } },
    }).then((rig) => {
      if (dead) { rig.dispose(); return; }
      rigRef.current = rig;
      setPhase("ready");
    }).catch((e) => { if (!dead) setError(e?.message ?? String(e)); });
    return () => {
      dead = true; rigRef.current?.dispose(); rigRef.current = null;
      engine.stopRenderLoop(); engine.dispose();
    };
  }, []);

  const begin = () => { setDone(null); rigRef.current?.start(); setPhase("running"); };
  const again = () => { setDone(null); rigRef.current?.restart(); rigRef.current?.start(); setPhase("running"); };

  const clock = `${Math.floor(hud.time / 60)}:${String(hud.time % 60).padStart(2, "0")}`;
  const panel = { color: "#E8E6DD", background: "#101714ee", border: "1px solid #30352F", borderRadius: 6, padding: "14px 16px" };

  return (
    <div style={{ position: "fixed", inset: 0, background: "#0E100E", overflow: "hidden" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      {error ? (
        <div style={{ ...panel, position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", maxWidth: 520, textAlign: "center", font: "15px/1.45 system-ui, sans-serif" }}>
          <div>{`The physical ability test failed to start: ${error}`}</div>
          <button type="button" onClick={() => onExit?.()} className="px-home-link" style={{ marginTop: 10 }}>Back to the menu</button>
        </div>
      ) : phase === "loading" ? (
        <LoadingScreen fixed label="Setting up the physical ability course" />
      ) : (
        <>
          <div style={{ position: "absolute", left: 12, right: 12, top: 12, display: "flex", justifyContent: "space-between", gap: 8, zIndex: 5 }}>
            <button type="button" onClick={() => onExit?.()} className="px-home-link"
              style={{ color: "#D4EE3C", background: "#0E100Ecc", border: "1px solid #30352F", borderRadius: 3, padding: "7px 12px" }}>
              Back to the menu
            </button>
            <div style={{ color: "#E8E6DD", background: "#0E100Ecc", border: "1px solid #30352F", borderRadius: 3, padding: "7px 12px", font: "600 15px/1.2 system-ui, sans-serif" }}>
              {clock} / {Math.floor(PASS_TIME_S / 60)}:{String(PASS_TIME_S % 60).padStart(2, "0")}
              {hud.faults ? `, faults ${hud.faults}` : ""}
            </div>
          </div>

          <div style={{ position: "absolute", left: 12, top: 48, maxWidth: 340, zIndex: 4, ...panel, font: "14px/1.45 system-ui, sans-serif" }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{hud.event?.name ?? "Course done"}</div>
            <div style={{ color: "#A9AB9F", marginTop: 3 }}>{hud.prompt}</div>
            <div style={{ marginTop: 8, color: "#D2D0C6" }}>
              Events {hud.passed} of {hud.total}. Turnout gear on: the walk is slower and the clock is running.
            </div>
            <div style={{ marginTop: 6, color: "#7E857D", fontSize: 13.5 }}>
              W A S D walk, mouse look, Shift hurry, E raise or lift, C body view, R restart.
            </div>
          </div>

          {phase === "ready" ? (
            <div style={{ position: "absolute", left: "50%", bottom: 22, transform: "translateX(-50%)", width: "min(560px, calc(100vw - 24px))", zIndex: 6, ...panel }}>
              <div style={{ font: "700 24px/1.2 var(--font-label)", marginBottom: 6 }}>Physical ability test</div>
              <p style={{ margin: "0 0 12px", color: "#D2D0C6", font: "15px/1.5 system-ui, sans-serif" }}>
                Four events in order, in full turnout gear: stair climb, hose drag, ladder raise, dummy carry.
                The clock starts when you first move and stops when the dummy reaches the gate. Ten minutes to pass.
              </p>
              <button type="button" onClick={begin}
                style={{ padding: "10px 16px", fontSize: 15, fontFamily: "inherit", color: "#0B1214", background: "#D4EE3C", border: 0, borderRadius: 6, cursor: "pointer" }}>
                Start the test
              </button>
            </div>
          ) : null}

          {phase === "done" && done ? (
            <div style={{ position: "absolute", left: "50%", bottom: 22, transform: "translateX(-50%)", width: "min(620px, calc(100vw - 24px))", zIndex: 6, ...panel }}>
              <div style={{ font: "700 24px/1.2 var(--font-label)", marginBottom: 6, color: done.pass ? "#D4EE3C" : "#F0A07A" }}>
                {done.pass ? "Pass" : "Fail"}
              </div>
              <p style={{ margin: "0 0 10px", color: "#D2D0C6", font: "15px/1.5 system-ui, sans-serif" }}>{done.line}</p>
              <div style={{ display: "grid", gap: 4, marginBottom: 12, font: "14px/1.4 system-ui, sans-serif" }}>
                {done.splits?.map((s) => (
                  <div key={s.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, color: s.s == null ? "#8A8E86" : "#D2D0C6" }}>
                    <span>{s.name}</span><span>{s.s == null ? "not done" : `${s.s}s`} (par {s.targetS}s)</span>
                  </div>
                ))}
                {done.faults ? <div style={{ color: "#F0A07A" }}>{done.faults} fault{done.faults === 1 ? "" : "s"}, {done.faults * 15}s added</div> : null}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={again}
                  style={{ padding: "9px 14px", fontSize: 14, fontFamily: "inherit", color: "#0B1214", background: "#D4EE3C", border: 0, borderRadius: 6, cursor: "pointer" }}>
                  Run it again
                </button>
                <button type="button" onClick={() => onExit?.()}
                  style={{ padding: "9px 14px", fontSize: 14, fontFamily: "inherit", color: "#E8F2F5", background: "#1C2A33", border: "1px solid #3B5562", borderRadius: 6, cursor: "pointer" }}>
                  Back to the menu
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
