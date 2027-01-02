// vnStage.js: the 3D view behind the campaign's visual-novel screens: the place's modeled room
// (life/storyScenes.js) from the player's eyes, with the people of the scene standing on clear floor in
// front of them. The dialogue box covers the lower part of the screen, so the camera frames people from
// about the waist up in the part above it. Meters, +y up.
import { Engine, Scene, FreeCamera, Camera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, Ray,
  LoadAssetContainerAsync, MeshBuilder, DynamicTexture, StandardMaterial } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { spawnPerson } from "../../people/person.js";
import { basePose, kneelPose, patientPose } from "../../people/pose.js";
import { createOutfitSlot } from "../../people/playerOutfit.js";
import { createHairSlot } from "../../people/playerHair.js";
import { applyLook, bodyMeshOf, DEFAULT_LOOK } from "../../ui/customize.js";
import { lookFor } from "./cast.js";
import { fixedLookFor } from "./castLooks.js";
import { applyToon } from "../../render/toon.js";
import { storyScene } from "../../life/storyScenes.js";
import { applyRoomDressing } from "../roomDressingView.js";

const FOV = 0.9;              // rad, the same angle the 2D screens' still pictures were framed with
const WIDE_ASPECT = 1.3;      // narrower screens (a phone held upright) keep FOV across the width instead
const HEAD_TOP = 1.8;         // m, the top of a standing adult
const HEAD_AT = 0.14;         // where heads sit, as a fraction of the screen from its top
const DEPTHS = [2.3, 2.0, 2.7, 1.7, 3.2, 3.8];                  // m in front of the player, best first
const SHIFTS = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8];          // m sideways from the ideal spot
const SPREAD = { 1: [0], 2: [-0.42, 0.42], 3: [-0.6, 0, 0.6] }; // share of the half width of the view
// Seen from above or from the driver's seat: no one stands in these.
const NO_PEOPLE = new Set(["town_map", "campus_map", "response_windshield"]);
const SKIES = { campus_quad_day: "#8FB6D9", park: "#8FB6D9", arrived_street: "#8FB6D9", crosswind: "#8FB6D9",
  volunteer_rescue: "#5D7391", station_dusk: "#3E4668", campus_quad_night: "#0B1120" };
const NIGHT = new Set(["campus_quad_night", "station_dusk"]);
const UP = new Vector3(0, 1, 0);

/** Standing, breathing; the one talking moves a hand and nods a little. */
function idlePose(t, talking) {
  const p = basePose("stand");
  const add = (joint, x, y = 0, z = 0) => { const a = p.a[joint] ?? [0, 0, 0]; p.a[joint] = [a[0] + x, a[1] + y, a[2] + z]; };
  add("Spine", 0.012 * Math.sin(t * 1.7));
  if (talking) {
    add("UpperArm_R", -0.32 - 0.07 * Math.sin(t * 2.3), 0, -0.08);
    add("LowerArm_R", -1.0 - 0.22 * Math.sin(t * 3.1));
    add("Head", 0.04 * Math.sin(t * 3.7), 0.03 * Math.sin(t * 1.3));
  }
  return p;
}

/** What a cast member does on the current line: sit, stand, walk, kneel, compress, hold, point or lie. */
function actionPose(member, t, phase) {
  const action = member.action ?? "stand";
  if (action === "kneel") return kneelPose(1, t + phase);
  if (action === "compress") {
    const p = kneelPose(1, t * 1.8 + phase);
    const add = (joint, x) => { const a = p.a[joint] ?? [0, 0, 0]; p.a[joint] = [a[0] + x, a[1], a[2]]; };
    const push = Math.sin((t + phase) * 5) * 0.05;
    add("UpperArm_L", -0.5 + push); add("UpperArm_R", -0.5 + push);
    add("LowerArm_L", -0.25); add("LowerArm_R", -0.25);
    return p;
  }
  if (action === "sit") return basePose("sit");
  if (action === "lying") return patientPose({ posture: "supine", levels: { out: 1 } });
  if (action === "walk") return basePose("walk", (t * 0.8 + phase) % 1);
  if (action === "hold" || action === "point" || action === "teach") {
    const p = idlePose(t + phase, member.talking);
    const add = (joint, x, y = 0, z = 0) => { const a = p.a[joint] ?? [0, 0, 0]; p.a[joint] = [a[0] + x, a[1] + y, a[2] + z]; };
    if (action === "point") add("UpperArm_R", -1.05, 0, -0.1), add("LowerArm_R", -0.35);
    else add("UpperArm_R", -0.55, 0, -0.16), add("UpperArm_L", -0.55, 0, 0.16), add("LowerArm_R", -0.95), add("LowerArm_L", -0.95);
    return p;
  }
  return idlePose(t + phase, member.talking);
}

// One person of the cast on the player body, with body materials and geometry of their own, so two people
// can wear the same outfit file. A hairstyle's file is loaded once, so its color goes with the style (cast.js).
async function dressPerson(scene, member, name) {
  const look = { ...DEFAULT_LOOK, ...(fixedLookFor(member) ?? lookFor(member)) };
  const person = await spawnPerson(scene, { model: `player_${look.body}` }, { name });
  person.root.setEnabled(false);
  const mats = new Map();
  const own = (mesh) => {
    const src = mesh.material;
    if (!src) return;
    if (!mats.has(src)) mats.set(src, src.clone(src.name));
    mesh.material = mats.get(src);
  };
  const meshes = person.root.getChildMeshes(false);
  for (const m of meshes) { m.makeGeometryUnique?.(); own(m); m.isPickable = false; }
  const outfits = createOutfitSlot(scene, bodyMeshOf(meshes), { prefix: `${name}_`, load: (url) => LoadAssetContainerAsync(url, scene) });
  const worn = await applyLook(meshes, person.root, look, outfits);
  for (const m of worn) { applyToon({ getChildMeshes: () => [m] }, scene); m.isPickable = false; }
  const hair = createHairSlot(scene, person.joints.Head);
  const strands = await hair.wear(look.body, look.hair, look.hairColor);
  for (const m of strands) m.isPickable = false;
  person.root.setEnabled(true);
  const dispose = () => { hair.dispose(); outfits.dispose(); person.dispose(); for (const m of mats.values()) m.dispose(); };
  return { ...person, dispose };
}

export function createVnStage(canvas, { onReady = () => {}, onFail = () => {} } = {}) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver }, true);
  let room = null, meshes = null, view = null, place = null, turn = 0;
  let cast = [], staging = null, stale = false, gone = false, headAt = HEAD_AT, t = 0;
  let propPlan = null, propNode = null, dress = null;
  const people = new Map();   // key -> { person, spot, member, action }

  const hit = (from, dir, length) => {
    const h = scene.pickWithRay(new Ray(from, dir, length), (m) => meshes.has(m));
    return h?.hit ? h : null;
  };
  // Floor under a 0.45 m square, with nothing standing on it, that the player can see.
  function clearSpot(x, z) {
    let floor = 0;
    for (const [dx, dz] of [[0, 0], [0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) {
      const h = hit(new Vector3(x + dx, 1.95, z + dz), UP.scale(-1), 2.6);
      if (!h || h.pickedPoint.y > 0.18) return null;
      if (!dx && !dz) floor = h.pickedPoint.y;
    }
    for (const height of [1.15, 1.65]) {
      const to = new Vector3(x, floor + height, z).subtract(view.eye), far = to.length();
      if (hit(view.eye, to.normalize(), far - 0.3)) return null;
    }
    return floor;
  }

  function spotFor(index, count, taken) {
    const share = SPREAD[count]?.[index] ?? 0;
    const at = (depth, shift) => {
      const side = share * depth * view.halfWidth + shift;
      return view.eye.add(view.flat.scale(depth)).add(view.right.scale(side));
    };
    for (const depth of DEPTHS) for (const shift of SHIFTS) {
      const p = at(depth, shift);
      if (taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.65)) continue;
      const floor = clearSpot(p.x, p.z);
      if (floor != null) return new Vector3(p.x, floor, p.z);
    }
    const p = at(DEPTHS[1], 0);
    return new Vector3(p.x, 0, p.z);
  }

  function frame() {
    if (!view) return;
    const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
    const wide = aspect >= WIDE_ASPECT;
    camera.fovMode = wide ? Camera.FOVMODE_VERTICAL_FIXED : Camera.FOVMODE_HORIZONTAL_FIXED;
    camera.fov = FOV;
    const half = Math.tan(FOV / 2);
    view.halfHeight = wide ? half : half / aspect;
    view.halfWidth = wide ? half * aspect : half;
    const spots = [...people.values()].map((p) => p.spot);
    let dir = view.ahead;
    if (spots.length) {
      const depth = spots.reduce((sum, s) => sum + Vector3.Dot(s.subtract(view.eye), view.flat), 0) / spots.length;
      // Tilt so that the tops of their heads sit headAt down the screen.
      const down = Math.atan((1 - 2 * headAt) * view.halfHeight) - Math.atan((HEAD_TOP - view.eye.y) / Math.max(1, depth));
      dir = view.flat.scale(Math.cos(down)).add(UP.scale(-Math.sin(down)));
    }
    camera.setTarget(view.eye.add(dir));
  }

  function face(entry, talker) {
    const { person, spot, member } = entry;
    let yaw = Math.atan2(-(view.eye.x - spot.x), -(view.eye.z - spot.z));   // unrotated faces -z
    if (talker && talker !== entry) {                                       // turn part way to whoever is talking
      const to = Math.atan2(-(talker.spot.x - spot.x), -(talker.spot.z - spot.z));
      yaw += Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * 0.35;
    }
    person.root.rotationQuaternion = null;
    if (member.action === "lying") {
      person.root.rotation.set(Math.PI / 2, yaw + Math.PI / 2, 0);
      person.root.position.set(spot.x, spot.y + 0.1, spot.z);
    } else if (member.action === "sit") {
      person.root.rotation.set(0, yaw, 0);
      person.root.position.set(spot.x, spot.y + 0.45 - (person.seatDrop ?? 0.76), spot.z);
    } else {
      person.root.rotation.set(0, yaw, 0);
      person.root.position.copyFrom(spot);
    }
  }

  function arrange() {
    const talker = [...people.values()].find((e) => e.member.talking) ?? null;
    for (const e of people.values()) face(e, talker);
    canvas.dataset.people = String(people.size);
  }

  // Bring the room in line with the latest cast, one change at a time.
  async function stageCast() {
    do {
      stale = false;
      const mine = turn, want = NO_PEOPLE.has(place) ? [] : cast;
      const sameSet = want.length === people.size && want.every((m) => people.has(m.key));
      if (!sameSet) {
        for (const [key, e] of people) if (!want.some((m) => m.key === key)) { e.person.dispose(); people.delete(key); }
        const taken = [];
        for (const [i, member] of want.entries()) {
          let entry = people.get(member.key);
          const spot = spotFor(i, want.length, taken);
          taken.push(spot);
          if (!entry) {
            const person = await dressPerson(scene, member, `vn${member.seed}_${i}`);
            if (gone || mine !== turn) { person.dispose(); return; }
            entry = { person, spot, member, phase: (member.seed % 600) / 100, action: member.action, walkFrom: spot.clone(), walkAt: t };
            people.set(member.key, entry);
          }
          entry.spot = spot;
        }
        frame();
      }
      for (const m of want) {
        const e = people.get(m.key);
        if (!e) continue;
        if (e.member.action !== m.action) {
          e.walkFrom = e.person.root.position.clone();
          e.walkAt = t;
          if (m.action === "walk") e.walkFrom = e.spot.clone().add(view.right.scale(-0.7));
        }
        e.member = m;
        e.action = m.action;
      }
      arrange();
    } while (stale && !gone);
  }
  function restage() {
    if (!view) return;
    if (staging) { stale = true; return; }
    const run = stageCast().catch((e) => console.warn("story scene people:", e));
    staging = run;
    run.finally(() => { if (staging === run) { staging = null; if (stale) restage(); } });
  }

  function refreshProps() {
    if (propNode) { propNode.dispose(); propNode = null; }
    const props = propPlan?.props ?? [];
    canvas.dataset.props = props.join(",");
    if (!view || !props.some((p) => /flyer/i.test(p))) return;
    const plane = MeshBuilder.CreatePlane("storyFlyer", { width: 0.36, height: 0.48 }, scene);
    plane.position.copyFrom(view.eye.add(view.flat.scale(1.55)).add(view.right.scale(0.5)));
    plane.position.y = view.eye.y - 0.02;
    plane.rotation.y = Math.atan2(view.eye.x - plane.position.x, view.eye.z - plane.position.z);
    const tex = new DynamicTexture("flyerTex", { width: 256, height: 340 }, scene, false);
    const ctx = tex.getContext();
    ctx.fillStyle = "#f7e27a"; ctx.fillRect(0, 0, 256, 340);
    ctx.fillStyle = "#1b1b1b"; ctx.font = "bold 32px sans-serif"; ctx.fillText("FIRST AID", 30, 70); ctx.fillText("AND CPR", 30, 112);
    ctx.font = "18px sans-serif"; ctx.fillText("EVERY SATURDAY", 30, 160); ctx.fillText("NORTHWOOD REC CENTER", 20, 194);
    ctx.font = "bold 24px sans-serif"; ctx.fillText("$60", 30, 240); ctx.font = "18px sans-serif"; ctx.fillText("Instructor: Dana Reyes", 20, 282);
    tex.update();
    const mat = new StandardMaterial("flyerMat", scene);
    mat.emissiveTexture = tex; mat.disableLighting = true;
    plane.material = mat; plane.isPickable = false;
    plane.metadata = { dispose: () => { tex.dispose(); mat.dispose(); } };
    propNode = plane;
  }

  // One scene for every room, so the people's files are loaded once; only the room is swapped.
  const scene = new Scene(engine);
  const hemi = new HemisphericLight("sky", new Vector3(0.2, 1, -0.1), scene);
  hemi.groundColor = new Color3(0.45, 0.4, 0.36);
  const sun = new DirectionalLight("sun", new Vector3(0.45, -0.75, 0.4), scene);
  const camera = new FreeCamera("eyes", Vector3.Zero(), scene);
  camera.minZ = 0.05;
  scene.onBeforeRenderObservable.add(() => {
    t += Math.min(0.1, engine.getDeltaTime() / 1000);
    for (const e of people.values()) {
      if (e.member.action === "walk") {
        const k = Math.min(1, Math.max(0, (t - e.walkAt) / 1.6));
        const pos = Vector3.Lerp(e.walkFrom ?? e.spot, e.spot, k);
        e.person.root.position.x = pos.x; e.person.root.position.z = pos.z;
      }
      e.person.drive(actionPose(e.member, t, e.phase), 0.14);
    }
  });

  async function setRoom(id) {
    if (id === place) return;
    place = id;
    const mine = ++turn;
    engine.stopRenderLoop();
    for (const e of people.values()) e.person.dispose();
    people.clear(); view = null;
    dress?.dispose(); dress = null;
    room?.dispose(); room = null;
    if (propNode) { propNode.metadata?.dispose?.(); propNode.dispose(); propNode = null; }
    canvas.dataset.ready = ""; canvas.dataset.people = "0";
    const source = storyScene(id);
    const back = Color3.FromHexString(SKIES[id] ?? "#0D0F11");
    scene.clearColor = new Color4(back.r, back.g, back.b, 1);
    hemi.intensity = NIGHT.has(id) ? 0.4 : 0.75;
    sun.intensity = NIGHT.has(id) ? 0.3 : 0.6;
    try {
      const loaded = await LoadAssetContainerAsync(source.url, scene);
      if (gone || mine !== turn) { loaded.dispose(); return; }
      room = loaded;
      room.addAllToScene();
      for (const root of room.rootNodes) applyToon(root, scene);
      const mark = scene.getTransformNodeByName(source.cam) ?? scene.getMeshByName(source.cam);
      if (!mark) throw new Error(`no ${source.cam} in ${source.url}`);
      mark.computeWorldMatrix(true);
      meshes = new Set(room.meshes.filter((m) => m.getTotalVertices() > 0));
      for (const m of meshes) { m.computeWorldMatrix(true); m.isPickable = true; }   // for the rays that find floor
      const eye = mark.getAbsolutePosition().clone();
      // Blender's "forward" for an empty (its -Z) is the node's -Y once exported to glTF.
      const ahead = Vector3.TransformNormal(new Vector3(0, -1, 0), mark.getWorldMatrix()).normalize();
      const flat = new Vector3(ahead.x, 0, ahead.z).normalize();
      view = { eye, ahead, flat, right: Vector3.Cross(UP, flat).normalize(), halfWidth: Math.tan(FOV / 2), halfHeight: Math.tan(FOV / 2) };
      // Dress the plain shells in the same camera-local frame the story room uses. Floor height
      // comes from the loaded room bounds so the props sit on the actual floor, not the eye line.
      let minY = Infinity;
      for (const m of meshes) { const bb = m.getBoundingInfo().boundingBox; minY = Math.min(minY, bb.minimumWorld.y); }
      const floorY = Number.isFinite(minY) ? Math.min(minY, 0.2) : 0;
      dress = applyRoomDressing(scene, id, view, floorY);
      if (dress) for (const m of dress.meshes) { m.computeWorldMatrix(true); meshes.add(m); }
      canvas.dataset.dressed = dress ? id : "";
      camera.position.copyFrom(eye);
      frame();
      refreshProps();
      restage();
      await staging;
      await scene.whenReadyAsync();
      if (gone || mine !== turn) return;
      engine.runRenderLoop(() => scene.render());
      canvas.dataset.ready = id;
      onReady(id);
    } catch (e) {
      if (!gone && mine === turn) { console.warn("story scene:", e); place = null; onFail(id); }
    }
  }

  const resize = new ResizeObserver(() => { engine.resize(); frame(); });
  resize.observe(canvas);

  return {
    setRoom,
    get scene() { return scene; },
    get camera() { return camera; },
    setCast(next) { cast = next; restage(); },
    setStaging(next) { propPlan = next ?? null; refreshProps(); },
    setHeadAt(next = HEAD_AT) { headAt = next; frame(); },
    dispose() { gone = true; resize.disconnect(); if (propNode) { propNode.metadata?.dispose?.(); propNode.dispose(); } dress?.dispose(); dress = null; engine.stopRenderLoop(); scene.dispose(); engine.dispose(); },
  };
}
