// The diner CPR in 3D: the man on the floor of the modeled diner, the player's hands on his chest and
// Dana kneeling across from them. It is only the picture and the input: CprMinigame keeps the counting,
// the stamina and the score. Hold the mouse button or Space to push down, let go for recoil.
import { useEffect, useRef } from "react";
import { Engine, Scene, FreeCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4,
  Quaternion, TransformNode, MeshBuilder, LoadAssetContainerAsync } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { spawnPerson } from "../../people/person.js";
import { patientPose, kneelPose, basePose, KNEEL_LUNGE_M } from "../../people/pose.js";
import { npcLookFor } from "../vn/castLooks.js";
import { loadGlove, createGlove } from "../../people/gloveHand.js";
import { HAND_POSES } from "../../people/handPoses.js";
import { poseHand } from "../../people/handsOn.js";
import { applyToon, toonMaterial } from "../../render/toon.js";
import { storyScene } from "../../life/storyScenes.js";
import { depthFromHold } from "../../../traumaRules.js";

const BODY_HALF = 0.09;   // half the depth of a supine trunk (call/callStage.js)
const STERNUM = 0.155;     // chest surface above the chest joint, lying face up
const RECOIL_PER_S = 0.45; // metres per second the chest comes back up
const SKIN = "#D9A47E", SLEEVE = "#5B7FA6";
// Where each one happens: the room, the spot on its floor (its Blender script's x, y), and who is on it.
const PLASTIC = "#E3CDB9";
const PLACES = {
  diner: { room: "diner", x: -0.5, y: 2.6, model: "patient_m", npc: "collapsed_man",
    props: ["diner counter", "stools", "tipped coffee cup", "diner floor"],
    look: { top: "#8A6A48", bottom: "#3A4150", shoes: "#5E4030", hairStyle: "Hair_Short" } },
  // The first aid course: the Rec Center classroom mat, its manikin, and Dana teaching.
  course: { room: "rec_center", x: 5.0, y: 7.4, model: "patient_m", npc: null,
    props: ["training manikin", "gym mat", "AED trainer"],
    look: { skin: PLASTIC, hair: PLASTIC, eyes: "#4B5563", top: "#6B7280", bottom: "#4B5563", shoes: "#4B5563", hairStyle: "none" } },
};

async function buildScene(engine, held, place) {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.055, 0.063, 0.055, 1);
  const hemi = new HemisphericLight("sky", new Vector3(0.2, 1, -0.1), scene);
  hemi.intensity = 0.6; hemi.groundColor = new Color3(0.45, 0.4, 0.35);
  new DirectionalLight("sun", new Vector3(0.5, -0.8, 0.35), scene).intensity = 0.7;

  const room = await LoadAssetContainerAsync(storyScene(place.room).url, scene);
  room.addAllToScene();
  const roomRoot = room.rootNodes[0];
  applyToon(roomRoot, scene);
  roomRoot.computeWorldMatrix(true);
  // A point in the room's Blender coordinates (tools/blender/story_diner.py: x across, y deep, z up).
  const at = (x, y, z) => Vector3.TransformCoordinates(new Vector3(x, z, -y), roomRoot.getWorldMatrix());

  // The body lies across open floor.
  const spot = at(place.x, place.y, 0);
  const along = at(place.x + 1, place.y, 0).subtract(spot).normalize();   // feet to head
  const near = at(place.x, place.y - 1, 0).subtract(spot).normalize();    // toward the player's side

  const baseLook = place.npc ? npcLookFor(place.npc) : null;
  const man = await spawnPerson(scene, { ...(baseLook ?? {}), ...place.look, build: baseLook?.build ?? "a", model: place.model }, { name: "man" });
  man.root.rotationQuaternion = null;
  man.drive(patientPose({ posture: "supine", levels: { out: 1 } }), 1);
  man.root.rotation.set(Math.PI / 2, Math.atan2(along.x, along.z), 0);
  man.root.position.set(spot.x, spot.y + BODY_HALF, spot.z);
  const worldOf = (node) => { for (const n of [man.root, ...man.root.getDescendants(false)]) n.computeWorldMatrix?.(true); return node.getAbsolutePosition().clone(); };
  const first = worldOf(man.joints.Chest ?? man.joints.Spine);
  man.root.position.addInPlace(new Vector3(spot.x - first.x, 0, spot.z - first.z));
  const chest = worldOf(man.joints.Chest ?? man.joints.Spine);
  const sternum = new Vector3(chest.x, chest.y + STERNUM, chest.z);

  const up = new Vector3(0, 1, 0);
  const camera = new FreeCamera("eyes", sternum.add(near.scale(0.8)).add(up.scale(0.72)), scene);
  camera.fov = 1.1; camera.minZ = 0.05;
  camera.setTarget(sternum.add(near.scale(-0.25)).add(up.scale(0.26)));

  // Dana, kneeling across from the player, counting, in her own fixed cast look.
  const dana = await spawnPerson(scene, { ...npcLookFor("dana"), build: "b" }, { name: "dana" });
  dana.root.rotationQuaternion = null;
  const stand = sternum.add(along.scale(0.32)).add(near.scale(-(KNEEL_LUNGE_M + 0.55)));
  dana.root.position.set(stand.x, spot.y, stand.z);
  dana.root.rotation.set(0, Math.atan2(-near.x, -near.z), 0);   // unrotated faces -z, so this faces across him to the player
  dana.drive(kneelPose(1), 1);

  // A second student stands back on the course mat and watches.
  if (place === PLACES.course) {
    const student = await spawnPerson(scene, { ...npcLookFor("student"), build: "b" }, { name: "student" });
    student.root.rotationQuaternion = null;
    const sSpot = sternum.add(along.scale(-0.55)).add(near.scale(-(KNEEL_LUNGE_M + 1.0)));
    student.root.position.set(sSpot.x, spot.y, sSpot.z);
    student.root.rotation.set(0, Math.atan2(-near.x, -near.z), 0);
    student.drive(basePose("stand"), 1);
  }
  if (place.props) scene.metadata = { props: place.props.join(",") };

  // The player's hands, laced over the sternum, arms straight down from the shoulders.
  const hands = new TransformNode("hands", scene);
  hands.position.copyFrom(sternum);
  const skin = toonMaterial(scene, "cprSkin", Color3.FromHexString(SKIN).toLinearSpace());
  const cloth = toonMaterial(scene, "cprSleeve", Color3.FromHexString(SLEEVE).toLinearSpace());
  const side = Vector3.Cross(up, near).normalize();   // the player's left and right
  const limb = (from, to, d0, d1, mat) => {
    const v = to.subtract(from), len = v.length();
    const c = MeshBuilder.CreateCylinder("limb", { height: len, diameterBottom: d0, diameterTop: d1, tessellation: 14 }, scene);
    c.material = mat; c.parent = hands; c.position.copyFrom(from.add(v.scale(0.5)));
    c.rotationQuaternion = Quaternion.FromUnitVectorsToRef(up, v.normalize(), new Quaternion());
    return c;
  };
  const glove = await loadGlove();
  for (const [name, s, lift] of [["R", 1, 0.02], ["L", -1, 0.055]]) {
    const wrist = near.scale(0.085).add(side.scale(s * 0.012)).add(up.scale(lift));
    const hand = { side: s, dirs: null, glove: createGlove(scene, glove, s) };
    hand.glove.mesh.parent = hands;
    hand.glove.mesh.position.copyFrom(wrist);
    hand.glove.mesh.material = skin;
    // fingers point away across the chest, back of the hand up
    hand.glove.mesh.rotationQuaternion = Quaternion.FromLookDirectionLH(near.scale(-1), up);
    poseHand(hand, name === "L" ? HAND_POSES.wrap : HAND_POSES.open, 1);
    const elbow = near.scale(0.21).add(side.scale(s * 0.13)).add(up.scale(0.22 + lift));
    const shoulder = near.scale(0.6).add(side.scale(s * 0.28)).add(up.scale(0.34));
    limb(wrist, elbow, 0.055, 0.08, skin);
    limb(elbow, shoulder, 0.085, 0.11, cloth);
  }

  const chestBone = man.joints.Chest;
  let depth = 0, t = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, engine.getDeltaTime() / 1000);
    t += dt;
    const want = held.current == null ? 0 : depthFromHold(performance.now() - held.current, 1) / 100;
    depth = held.current == null ? Math.max(0, depth - RECOIL_PER_S * dt) : Math.max(depth, Math.min(want, depth + RECOIL_PER_S * dt));
    hands.position.y = sternum.y - depth;
    chestBone?.scaling.set(1, 1, 1 - depth / 0.22);
    dana.drive(kneelPose(1, t), 0.2);
  });
  return scene;
}

export default function CprChest3d({ pressed, onDown, onUp, course = false, full = false }) {
  const canvas = useRef(null);
  const held = useRef(null);
  useEffect(() => { held.current = pressed ? held.current ?? performance.now() : null; }, [pressed]);

  useEffect(() => {
    const engine = new Engine(canvas.current, true);
    let scene = null, gone = false;
    buildScene(engine, held, course ? PLACES.course : PLACES.diner).then((s) => {
      if (gone) { s.dispose(); return; }
      scene = s;
      engine.runRenderLoop(() => s.render());
    }).catch((e) => console.warn("3D CPR view failed", e));
    const resize = () => engine.resize();
    window.addEventListener("resize", resize);
    return () => { gone = true; window.removeEventListener("resize", resize); engine.stopRenderLoop(); scene?.dispose(); engine.dispose(); };
  }, [course]);

  // Space pushes too. The handlers are read through a ref so a re-render never drops a held key.
  const act = useRef({ onDown, onUp });
  useEffect(() => { act.current = { onDown, onUp }; });
  useEffect(() => {
    const down = (e) => { if (e.code !== "Space") return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) act.current.onDown(); };
    const up = (e) => { if (e.code !== "Space") return; e.preventDefault(); e.stopPropagation(); act.current.onUp(); };
    const lost = () => act.current.onUp();
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", lost);
    return () => { window.removeEventListener("keydown", down, true); window.removeEventListener("keyup", up, true); window.removeEventListener("blur", lost); };
  }, []);

  return (
    <canvas ref={canvas} data-cpr-3d="" data-cpr-full={full ? "1" : "0"}
      onPointerDown={onDown} onPointerUp={onUp} onPointerLeave={onUp} onPointerCancel={onUp}
      style={full
        ? { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", touchAction: "none", cursor: "pointer", userSelect: "none", outline: "none" }
        : { width: "100%", height: "min(52vh, 440px)", display: "block", borderRadius: 6, marginBottom: 8, touchAction: "none", cursor: "pointer", userSelect: "none", outline: "none" }} />
  );
}

/** The same view for the first aid course check: a manikin, with Dana teaching. */
export function CprCourse3d(props) {
  return <CprChest3d {...props} course />;
}
