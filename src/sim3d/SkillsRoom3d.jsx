// SkillsRoom3d: the quiet practice room from the main menu (W045). One hands-on procedure at a
// time, with the same interaction modules the call uses: manual blood pressure
// (interact/manualBpHands.js), the airway adjunct session (interact/adjunctSession.js), and the
// splint and direct pressure tools through the same close-up (trauma/splint.js, pressure.js,
// closeUp.js). No call, no clock, no patient outcome. A short note after each attempt says what
// happened and what to change.
import { useEffect, useRef, useState } from "react";
import "./meshopt.js";
import { Engine, Scene, FreeCamera, ArcRotateCamera, HemisphericLight, DirectionalLight,
  Vector3, Color3, Color4, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { spawnPerson, randomLook } from "./people/person.js";
import { patientPose } from "./people/pose.js";
import { createHandsOn, bodySites } from "./people/handsOn.js";
import { createAdjunctSession } from "./interact/adjunctSession.js";
import { createManualBpHands, bpGaugeSvg } from "./interact/manualBpHands.js";
import { createCloseUp } from "./trauma/closeUp.js";
import { createSplintTool } from "./trauma/splint.js";
import { createPressureTool } from "./trauma/pressure.js";
import { SKILLS, BP_TRAIN, skillNote } from "./skillsRoom.js";
import LoadingScreen from "./ui/LoadingScreen.jsx";

const TABLE_TOP = 0.78, TABLE_Z = -0.1;

function roomMat(scene, name, hex) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.emissiveColor = m.diffuseColor.scale(0.18);
  m.specularColor = new Color3(0.03, 0.03, 0.03);
  return m;
}

function addBox(scene, name, size, at, mat, parent = null) {
  const box = MeshBuilder.CreateBox(name, size, scene);
  box.position.copyFrom(at);
  box.material = mat;
  if (parent) box.parent = parent;
  box.isPickable = false;
  return box;
}

async function buildRoom(engine, canvas, host, onNote) {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.07, 0.082, 0.078, 1);
  const hemi = new HemisphericLight("skillsSky", new Vector3(0.1, 1, -0.2), scene);
  hemi.intensity = 0.72; hemi.groundColor = new Color3(0.38, 0.4, 0.36);
  const key = new DirectionalLight("skillsKey", new Vector3(-0.35, -1, 0.3), scene);
  key.intensity = 1.05;

  const floorMat = roomMat(scene, "skillsFloor", "#5B645C");
  const wallMat = roomMat(scene, "skillsWall", "#7C877D");
  const trimMat = roomMat(scene, "skillsTrim", "#3C4640");
  const tableMat = roomMat(scene, "skillsTable", "#3E5B63");
  const padMat = roomMat(scene, "skillsPad", "#273B42");
  const cabinetMat = roomMat(scene, "skillsCabinet", "#8B9186");

  addBox(scene, "skills_floor", { width: 6.2, height: 0.08, depth: 6.2 }, new Vector3(0, -0.04, 0), floorMat);
  addBox(scene, "skills_back", { width: 6.2, height: 2.7, depth: 0.1 }, new Vector3(0, 1.35, -3.05), wallMat);
  addBox(scene, "skills_left", { width: 0.1, height: 2.7, depth: 6.2 }, new Vector3(-3.05, 1.35, 0), wallMat);
  addBox(scene, "skills_right", { width: 0.1, height: 2.7, depth: 6.2 }, new Vector3(3.05, 1.35, 0), wallMat);
  addBox(scene, "skills_trim_back", { width: 6.2, height: 0.14, depth: 0.14 }, new Vector3(0, 0.07, -2.97), trimMat);

  // The padded table and its legs.
  addBox(scene, "skills_tableTop", { width: 0.95, height: 0.14, depth: 2.15 }, new Vector3(0, TABLE_TOP - 0.07, TABLE_Z), tableMat);
  addBox(scene, "skills_tablePad", { width: 0.89, height: 0.06, depth: 2.05 }, new Vector3(0, TABLE_TOP + 0.03, TABLE_Z), padMat);
  for (const x of [-0.4, 0.4]) for (const z of [TABLE_Z - 0.9, TABLE_Z + 0.9])
    addBox(scene, "skills_tableLeg", { width: 0.08, height: TABLE_TOP - 0.14, depth: 0.08 }, new Vector3(x, (TABLE_TOP - 0.14) / 2, z), trimMat);

  // A low cabinet and a stool against the back wall keep it a room, not a void.
  addBox(scene, "skills_cabinet", { width: 1.1, height: 0.82, depth: 0.42 }, new Vector3(-1.8, 0.41, -2.74), cabinetMat);
  addBox(scene, "skills_cabinetTop", { width: 1.16, height: 0.05, depth: 0.48 }, new Vector3(-1.8, 0.845, -2.74), trimMat);
  const stoolTop = MeshBuilder.CreateCylinder("skills_stoolTop", { diameter: 0.34, height: 0.06, tessellation: 18 }, scene);
  stoolTop.position.set(1.75, 0.48, -2.5); stoolTop.material = padMat; stoolTop.isPickable = false;
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const leg = MeshBuilder.CreateCylinder("skills_stoolLeg", { diameter: 0.035, height: 0.46, tessellation: 8 }, scene);
    leg.position.set(1.75 + Math.cos(a) * 0.11, 0.23, -2.5 + Math.sin(a) * 0.11);
    leg.material = trimMat; leg.isPickable = false;
  }

  // The training patient lies supine on the padded table, the same model the calls use.
  const patient = await spawnPerson(scene, { ...randomLook(() => 0.42), model: "patient_m", hairStyle: "Hair_Short" }, { name: "skillsPatient" });
  patient.drive(patientPose({ posture: "supine", levels: { out: 1 } }), 1);
  patient.root.rotationQuaternion = null;
  patient.root.rotation.set(Math.PI / 2, 0, 0);
  patient.root.position.set(0, TABLE_TOP + 0.06 + 0.09, TABLE_Z);
  const worldOf = (node) => { node.computeWorldMatrix(true); return node.getAbsolutePosition().clone(); };
  for (const n of [patient.root, ...patient.root.getDescendants(false)]) n.computeWorldMatrix?.(true);
  const head = worldOf(patient.joints.Head);
  const foot = worldOf(patient.joints.Shin_L ?? patient.joints.Hips);
  const mid = head.add(foot).scale(0.5);
  patient.root.position.x += -mid.x;
  patient.root.position.z += TABLE_Z - mid.z;
  for (const n of [patient.root, ...patient.root.getDescendants(false)]) n.computeWorldMatrix?.(true);

  const handsOn = createHandsOn({ scene, patient, skin: "#D9A47E" });
  const mainCam = new ArcRotateCamera("skillsRoomCam", -Math.PI * 0.62, 1.15, 2.55, new Vector3(0, 0.95, TABLE_Z), scene);
  mainCam.lowerRadiusLimit = 1.5; mainCam.upperRadiusLimit = 3.3;
  mainCam.lowerBetaLimit = 0.55; mainCam.upperBetaLimit = 1.48;
  mainCam.wheelDeltaPercentage = 0.02;
  mainCam.attachControl(canvas, true);
  const bpCam = new FreeCamera("skillsBpCam", new Vector3(1, 1.5, TABLE_Z), scene);
  bpCam.minZ = 0.02; bpCam.fov = 0.82;
  scene.activeCamera = mainCam;

  // The gauge the manual BP practice uses, the same SVG the call overlay draws.
  const dial = document.createElement("div");
  dial.dataset.bpGauge = "1";
  dial.style.cssText = "position:absolute;right:14px;bottom:130px;width:170px;display:none;z-index:7;pointer-events:none";
  dial.innerHTML = bpGaugeSvg();
  host.append(dial);

  const handsState = { ox: false, cuff: false, steth: false, pumping: false, releasing: false, squeezing: false,
    bagHelper: false, gloves: true, compressing: false, push: 0, airway: false, rolling: false };
  const fakeRt = { state: { doses: [], t: 0 }, pres: { breathPhase: 0 }, vitals: { ...BP_TRAIN } };
  let activeAttempt = null, simT = 0, disposed = false;
  const skillUi = {
    get hands() { return handsState; },
    bagging: false, reach: 2.0,
    adjunctPlaced(info) { if (activeAttempt) activeAttempt.result = info; },
  };
  const abort = new AbortController();
  const closeUp = createCloseUp({ scene, canvas, handsOn, signal: abort.signal, patient });
  const adjunct = createAdjunctSession({ scene, canvas, patient, handsOn, sceneUi: skillUi, signal: abort.signal });

  function stopAttempt() {
    const a = activeAttempt;
    activeAttempt = null;
    if (!a) return;
    a.abort?.abort();
    if (a.kind === "bp") {
      a.bpHands?.remove();
      a.bpHands?.dispose();
      Object.assign(handsState, { cuff: false, steth: false, pumping: false, releasing: false });
    }
    if (closeUp.active) closeUp.end();
    if (adjunct.active) adjunct.end();
    a.tool?.dispose?.();
    handsOn.hold(null);
    if (scene.activeCamera !== mainCam) scene.activeCamera = mainCam;
  }

  function complete(result) {
    const a = activeAttempt;
    if (!a) return;
    activeAttempt = null;
    let got = result;
    if (a.kind === "adjunct") {
      if (adjunct.active) { activeAttempt = a; adjunct.end(); activeAttempt = null; }
      got = a.result ?? result ?? {};
    } else if (!got && a.tool) got = a.tool.state;
    a.endReason = "done";
    // Put the same attempt back so stopAttempt can release its camera, tool and cuff cleanly.
    activeAttempt = a;
    stopAttempt();
    if (!disposed) onNote(skillNote(a.skill, a.choice, got ?? {}), { skill: a.skill, choice: a.choice });
  }

  function start(skill, choice) {
    if (disposed) return;
    stopAttempt();
    Object.assign(handsState, { cuff: false, steth: false, pumping: false, releasing: false });
    const a = { skill, choice, kind: skill, abort: new AbortController(), tool: null };
    activeAttempt = a;
    if (skill === "bp") {
      a.kind = "bp";
      a.bpHands = createManualBpHands({
        signal: a.abort.signal, now: () => simT, dial, getVitals: () => BP_TRAIN,
        poss: "the training patient's", onReading: (reading) => {
          if (activeAttempt !== a) return;
          complete({ reading, cuff: choice });
        },
      });
      a.bpHands.put(choice);
      a.bpHands.setSteth(true, true);
      Object.assign(handsState, a.bpHands.hands);
      const arm = bodySites(patient).armL;
      bpCam.position.set(arm.x + 0.48, arm.y + 0.66, arm.z + 0.14);
      bpCam.setTarget(arm);
      scene.activeCamera = bpCam;
      addEventListener("keydown", (e) => {
        if (e.code !== "Escape" || activeAttempt !== a) return;
        complete({ reading: null, aborted: true, cuff: choice });
      }, { signal: a.abort.signal, capture: true });
    } else if (skill === "airway") {
      a.kind = "adjunct";
      const [kind, n] = choice.split("-");
      adjunct.start(kind, Number(n));
    } else if (skill === "splint") {
      const wound = { loc: choice, side: /R$/.test(choice) ? "right" : "left", type: "laceration", severity: "moderate" };
      a.tool = createSplintTool({ scene, patient, handsOn, wound, onHold: () => {
        if (activeAttempt !== a) return;
        complete(a.tool.state);
      } });
      closeUp.open(a.tool);
    } else if (skill === "bandage") {
      const wound = { loc: choice, side: /R$/.test(choice) ? "right" : "left", type: "laceration", severity: "moderate" };
      a.tool = createPressureTool({ scene, patient, handsOn, runtime: fakeRt, wound, pack: false, onDone: () => {
        if (activeAttempt !== a) return;
        complete(a.tool.state);
      } });
      closeUp.open(a.tool);
    }
  }

  engine.runRenderLoop(() => {
    if (disposed) return;
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
    simT += dt; fakeRt.state.t = simT;
    const a = activeAttempt;
    if (a?.kind === "bp") {
      a.bpHands.update();
      Object.assign(handsState, a.bpHands.hands);
    } else if (a?.kind === "adjunct") {
      adjunct.update(dt);
      if (activeAttempt === a && adjunct.active && adjunct.moves.state.depth >= 0.95) complete();
      else if (activeAttempt === a && !adjunct.active) complete(a.result ?? {});
    } else if (a?.kind === "splint" || a?.kind === "bandage") {
      closeUp.update(dt);
      if (activeAttempt === a && !closeUp.active) complete(a.tool?.state ?? {});
    }
    handsOn.update(dt, { rt: fakeRt, sceneUi: skillUi, events: [], partner: null, mover: null,
      foot: { active: true }, camera: scene.activeCamera, cot: null });
    scene.render();
  });

  const resize = () => engine.resize();
  window.addEventListener("resize", resize);
  return {
    player: null,
    start,
    dispose() {
      disposed = true;
      stopAttempt();
      abort.abort();
      window.removeEventListener("resize", resize);
      dial.remove();
      handsOn.dispose();
      closeUp.dispose?.();
      adjunct.dispose?.();
      patient.dispose();
      mainCam.detachControl();
      scene.dispose();
    },
  };
}

export default function SkillsRoom3d({ onExit }) {
  const canvasRef = useRef(null);
  const hostRef = useRef(null);
  const rig = useRef(null);
  const [phase, setPhase] = useState("loading");
  const [error, setError] = useState(null);
  const [note, setNote] = useState("");
  const [last, setLast] = useState(null);
  const [picked, setPicked] = useState("bp");
  const [controls, setControls] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current, host = hostRef.current;
    if (!canvas || !host) return;
    const engine = new Engine(canvas, true);
    let dead = false;
    buildRoom(engine, canvas, host, (text, attempt) => {
      if (dead) return;
      setNote(text); setLast(attempt); setPhase("note");
    }).then((r) => {
      if (dead) { r.dispose(); return; }
      rig.current = r;
      setPhase("pick");
    }).catch((e) => {
      if (!dead) setError(e?.message ?? String(e));
    });
    return () => {
      dead = true;
      rig.current?.dispose();
      rig.current = null;
      engine.stopRenderLoop();
      engine.dispose();
    };
  }, []);

  const begin = (skill, choice) => {
    if (!rig.current) return;
    setPicked(skill);
    setNote("");
    setPhase("running");
    rig.current.start(skill, choice);
  };
  const skill = SKILLS.find((s) => s.id === picked) ?? SKILLS[0];

  return (
    <div ref={hostRef} style={{ position: "fixed", inset: 0, background: "#0E100E", overflow: "hidden" }}>
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block", outline: "none" }} />
      {error ? (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          gap: 12, padding: 20, color: "#E8E6DD", font: "15px/1.45 system-ui, sans-serif", textAlign: "center" }}>
          <div>{`The skills room failed to start: ${error}`}</div>
          <button type="button" onClick={() => onExit?.()} className="px-home-link">Back to the menu</button>
        </div>
      ) : phase === "loading" ? (
        <LoadingScreen fixed label="Preparing the skills room" />
      ) : (
        <>
          <div style={{ position: "absolute", left: 12, right: 12, top: 12, display: "flex", flexWrap: "wrap", alignItems: "center",
            justifyContent: "space-between", gap: 8, zIndex: 5 }}>
            <button type="button" onClick={() => onExit?.()} className="px-home-link"
              style={{ color: "#D4EE3C", background: "#0E100Ecc", border: "1px solid #30352F", borderRadius: 3, padding: "7px 12px" }}>
              Back to the menu
            </button>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {phase === "running" ? (
                <div style={{ color: "#E8E6DD", background: "#0E100Ecc", border: "1px solid #30352F", borderRadius: 3,
                  padding: "7px 11px", font: "600 14px/1.2 system-ui, sans-serif" }}>
                  {SKILLS.find((s) => s.id === (last?.skill ?? picked))?.name ?? skill.name}
                </div>
              ) : null}
              <button type="button" onClick={() => setControls((v) => !v)} className="px-home-link"
                style={{ color: "#B7C8CF", background: "#0E100Ecc", border: "1px solid #30352F", borderRadius: 3, padding: "7px 12px", fontSize: 15 }}>
                {controls ? "Hide controls" : "Controls"}
              </button>
            </div>
          </div>

          {controls ? (
            <div style={{ position: "absolute", left: 12, right: 12, top: 62, zIndex: 5, maxWidth: 620,
              color: "#D2D0C6", background: "#101714ee", border: "1px solid #30352F", borderRadius: 4, padding: "10px 13px",
              font: "14px/1.5 system-ui, sans-serif" }}>
              Mouse moves your hands; left button grips or presses; right button or Escape lets go. Blood pressure: hold H to pump, hold V to release slowly, Shift+V to dump, M marks a sound. Airway: Q and E roll, W and S pitch, T tongue depressor, L lubricate. Splint: click to lay it, click to tie, drag toward you to snug. Bandage: press and hold the left button over the wound.
            </div>
          ) : null}

          {phase === "pick" ? (
            <div style={{ position: "absolute", left: "50%", bottom: 18, transform: "translateX(-50%)", width: "min(760px, calc(100vw - 24px))",
              maxHeight: "calc(100vh - 100px)", overflow: "auto", zIndex: 4, boxSizing: "border-box",
              color: "#E8E6DD", background: "#101714ee", border: "1px solid #30352F", borderRadius: 6, padding: "16px 16px 14px" }}>
              <div style={{ font: "700 26px/1.15 var(--font-label)", marginBottom: 4 }}>Skills room</div>
              <p style={{ margin: "0 0 12px", color: "#A9AB9F", font: "15px/1.45 system-ui, sans-serif" }}>
                Practise one hands-on procedure in a quiet room. No call, no clock, no patient outcome.
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                {SKILLS.map((s) => (
                  <div key={s.id} style={{ border: "1px solid #30352F", borderRadius: 4, padding: "10px 11px", background: "#151815" }}>
                    <div style={{ fontWeight: 600, fontSize: 16 }}>{s.name}</div>
                    <div style={{ color: "#9C9E93", fontSize: 13.5, lineHeight: 1.4, margin: "3px 0 8px" }}>{s.short}</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {s.choices.map((c) => (
                        <button key={c.id} type="button" onClick={() => begin(s.id, c.id)}
                          style={{ padding: "7px 10px", fontSize: 13.5, fontFamily: "inherit", color: "#E8F2F5", background: "#1C2A33",
                            border: "1px solid #3B5562", borderRadius: 5, cursor: "pointer" }}>
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {phase === "note" ? (
            <div style={{ position: "absolute", left: "50%", bottom: 18, transform: "translateX(-50%)", width: "min(620px, calc(100vw - 24px))",
              maxHeight: "calc(100vh - 100px)", overflow: "auto", zIndex: 6, boxSizing: "border-box",
              color: "#E8E6DD", background: "#101714f2", border: "1px solid #30352F", borderRadius: 6, padding: "16px" }}>
              <div style={{ font: "700 21px/1.2 var(--font-label)", marginBottom: 6 }}>
                {SKILLS.find((s) => s.id === last?.skill)?.name ?? "Attempt"} practice note
              </div>
              <p style={{ margin: "0 0 12px", color: "#D2D0C6", font: "15px/1.55 system-ui, sans-serif" }}>{note}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button type="button" onClick={() => last && begin(last.skill, last.choice)}
                  style={{ padding: "9px 14px", fontSize: 14, fontFamily: "inherit", color: "#0B1214", background: "#D4EE3C", border: 0, borderRadius: 6, cursor: "pointer" }}>
                  Try again
                </button>
                <button type="button" onClick={() => setPhase("pick")}
                  style={{ padding: "9px 14px", fontSize: 14, fontFamily: "inherit", color: "#E8F2F5", background: "#1C2A33", border: "1px solid #3B5562", borderRadius: 6, cursor: "pointer" }}>
                  Pick another procedure
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
