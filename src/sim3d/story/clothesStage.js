// clothesStage.js: the 3D room behind Zero-To-Hero's clothes screens (scenes/Clothes.jsx): the player's
// own body in front of a shop's or the bedroom's clothes. Clothes hang face out on two freestanding rails,
// and a click on one says which it is. A modeled story room (life/storyScenes.js) stands in for the
// code-built one when the place has it; the rails and the player stay. Meters, +y up; the player stands at
// the origin facing +z, where the camera is.
import { Engine, Scene, ArcRotateCamera, HemisphericLight, DirectionalLight, Vector3, Color3, Color4, MeshBuilder,
  PBRMaterial, TransformNode, Mesh, VertexData, PointerEventTypes, LoadAssetContainerAsync } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { spawnPerson } from "../people/person.js";
import { applyLook, bodyMeshOf } from "../ui/customize.js";
import { createOutfitSlot } from "../people/playerOutfit.js";
import { createHairSlot } from "../people/playerHair.js";
import { createHairSwing } from "../people/hairSwing.js";
import { applyToon } from "../render/toon.js";
import { storyScene } from "../life/storyScenes.js";
import { garmentParts } from "./garmentShapes.js";

// Real sizes: a double-hang rail pair, a shop counter and a chair-height bench.
const RAIL_HIGH = 1.95, RAIL_LOW = 1.02, CEILING = 2.7, COUNTER = 0.92, SEAT = 0.45;
const RAIL_Z = -0.35;
/** Where garments hang, filled in this order: nearest the player first, top rail before bottom. */
export const HANG_SPOTS = [0.75, 1.2, 1.65].flatMap((x) => [RAIL_HIGH, RAIL_LOW].flatMap((y) => [{ x: -x, y }, { x, y }]));

// Modeled rooms with furniture standing between the camera and the player (the thrift shop's middle rail):
// the camera cuts away everything nearer than this short of the player (m).
const CUT_AWAY = { thrift: 0.75 };

const ROOMS = {
  thrift: { floor: "#8A6A4A", wall: "#E4D6C2", trim: "#7A5534", rail: "#7A5534", metal: 0 },
  mall: { floor: "#D8D2C6", wall: "#EEEBE4", trim: "#8E9398", rail: "#B8BCC2", metal: 0.85 },
  home: { floor: "#9A7450", wall: "#B9C4C0", trim: "#5E4634", rail: "#B8BCC2", metal: 0.85 },
};

export function createClothesStage(canvas, { place = "home", room = "home", onPick = () => {} } = {}) {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: !!navigator.webdriver });
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.09, 0.1, 0.11, 1);
  const cam = new ArcRotateCamera("clothesCam", Math.PI / 2, 1.45, 3.5, new Vector3(0, 1.02, 0), scene);
  cam.attachControl(canvas, true);
  cam.lowerAlphaLimit = Math.PI / 2 - 0.55; cam.upperAlphaLimit = Math.PI / 2 + 0.55;
  cam.lowerBetaLimit = 1.15; cam.upperBetaLimit = 1.6;
  cam.lowerRadiusLimit = 1.4; cam.upperRadiusLimit = 3.8; cam.wheelPrecision = 80; cam.minZ = 0.05; cam.panningSensibility = 0;
  const sky = new HemisphericLight("h", new Vector3(0, 1, 0), scene);
  sky.intensity = 0.9; sky.groundColor = new Color3(0.55, 0.52, 0.48); // bounce light, or a ceiling reads black
  new DirectionalLight("d", new Vector3(-0.35, -0.6, -0.72), scene).intensity = 1.5;

  const mats = new Map();
  function mat(hex, { rough = 0.85, metal = 0, glow = 0 } = {}) {
    const key = `${hex}_${rough}_${metal}_${glow}`;
    let m = mats.get(key);
    if (!m) {
      m = new PBRMaterial(`cs_${key}`, scene);
      m.albedoColor = Color3.FromHexString(hex).toLinearSpace();
      m.roughness = rough; m.metallic = metal;
      if (glow) m.emissiveColor = m.albedoColor.scale(glow);
      mats.set(key, m);
    }
    return m;
  }
  const place3 = (mesh, x, y, z, material, parent) => {
    mesh.position.set(x, y, z); mesh.material = material; mesh.isPickable = false;
    if (parent) mesh.parent = parent;
    return mesh;
  };
  const box = (w, h, d, x, y, z, material, parent) => place3(MeshBuilder.CreateBox("b", { width: w, height: h, depth: d }, scene), x, y, z, material, parent);
  const cyl = (dia, h, x, y, z, material, parent, top = dia, sides = 16) =>
    place3(MeshBuilder.CreateCylinder("c", { diameterBottom: dia, diameterTop: top, height: h, tessellation: sides }, scene), x, y, z, material, parent);

  // ── The room ────────────────────────────────────────────────────────────
  const look3 = ROOMS[room] ?? ROOMS.home;
  function buildShell() {
    const floor = mat(look3.floor, { rough: room === "mall" ? 0.25 : 0.6 }), wall = mat(look3.wall), trim = mat(look3.trim, { rough: 0.6 });
    box(5.2, 0.1, 6.4, 0, -0.05, 1.2, floor);
    box(5.2, CEILING, 0.1, 0, CEILING / 2, -1.85, wall);
    for (const s of [-1, 1]) {
      box(0.1, CEILING, 6.4, s * 2.65, CEILING / 2, 1.2, wall);
      box(0.02, 0.1, 6.4, s * 2.59, 0.05, 1.2, trim);
    }
    box(5.2, 0.1, 0.02, 0, 0.05, -1.79, trim);
    box(5.2, 0.1, 6.4, 0, CEILING + 0.05, 1.2, mat("#F2F0EA", { glow: 0.35 }));
  }

  // A standing fitting mirror, 0.5 x 1.6 m: a pale pane (no live reflection; this room has no sky map).
  function mirror(x, z, turn) {
    const root = new TransformNode("mirror", scene);
    root.position.set(x, 0, z); root.rotation.y = turn;
    box(0.58, 1.68, 0.04, 0, 0.93, 0, mat(look3.trim, { rough: 0.5 }), root);
    box(0.5, 1.6, 0.01, 0, 0.93, 0.025, mat("#C9D8E0", { rough: 0.08, glow: 0.25 }), root);
    for (const s of [-1, 1]) box(0.05, 0.09, 0.36, s * 0.3, 0.045, 0, mat(look3.trim), root);
  }

  function plant(x, z) {
    cyl(0.28, 0.32, x, 0.16, z, mat("#A75C3C"), null, 0.36);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9, leaf = MeshBuilder.CreateSphere("leaf", { diameterX: 0.3, diameterY: 0.08, diameterZ: 0.14, segments: 8 }, scene);
      place3(leaf, x + Math.cos(a) * 0.12, 0.45 + i * 0.07, z + Math.sin(a) * 0.12, mat("#3F6B3A"));
      leaf.rotation.set(0, -a, 0.45);
    }
  }

  function decorate() {
    if (room === "thrift") {
      // The counter and till on the right, folded stacks on a shelf unit on the left, a mirror.
      box(0.55, COUNTER - 0.04, 1.4, 2.25, (COUNTER - 0.04) / 2, 0.55, mat("#8B6038", { rough: 0.55 }));
      box(0.62, 0.04, 1.46, 2.24, COUNTER - 0.02, 0.55, mat("#6E4A2A", { rough: 0.4 }));
      box(0.3, 0.14, 0.34, 2.22, COUNTER + 0.07, 0.3, mat("#CFC9B8", { rough: 0.5 }));
      box(0.04, 0.2, 0.28, 2.13, COUNTER + 0.24, 0.3, mat("#2B3238", { rough: 0.2 }));
      const folds = ["#4A6A8A", "#8A4A5A", "#5F7A66", "#B89A62", "#3C4655"];
      for (const y of [0.35, 0.8, 1.25]) {
        box(0.42, 0.03, 1.1, -2.34, y, 0.4, mat("#7A5534"));
        for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) box(0.3, 0.045, 0.28, -2.34, y + 0.04 + j * 0.047, 0.05 + k * 0.35, mat(folds[(k * 2 + j + Math.round(y * 4)) % folds.length]));
      }
      mirror(-1.95, -0.3, 0.7);
      box(1.7, 1.1, 0.02, 0, 1.75, -1.79, mat("#F6F1DE", { glow: 0.55 }));   // the window
      for (const x of [-0.85, 0, 0.85]) box(0.05, 1.14, 0.04, x, 1.75, -1.77, mat("#7A5534"));
      for (const y of [1.2, 2.3]) box(1.75, 0.05, 0.04, 0, y, -1.77, mat("#7A5534"));
    } else if (room === "mall") {
      // Glass shopfronts, a skylight panel, two plants, a bench and a mirror.
      for (const x of [-1.35, 0, 1.35]) box(1.2, 2.2, 0.02, x, 1.15, -1.79, mat("#BFD0D6", { rough: 0.08, glow: 0.2 }));
      for (const x of [-2.0, -0.67, 0.67, 2.0]) box(0.07, 2.3, 0.04, x, 1.15, -1.78, mat(look3.trim, { rough: 0.35, metal: 0.8 }));
      box(2.4, 0.03, 1.6, 0, CEILING - 0.02, 0.2, mat("#FFFFFF", { glow: 0.9 }));
      plant(-2.3, -1.2); plant(2.3, -1.2);
      box(0.45, 0.06, 1.3, 2.2, SEAT, 0.7, mat("#8B5E34", { rough: 0.5 }));
      for (const z of [0.15, 1.25]) box(0.4, SEAT - 0.03, 0.06, 2.2, (SEAT - 0.03) / 2, z, mat("#2E3236", { metal: 0.6, rough: 0.4 }));
      mirror(-2.05, 0, 0.8);
    } else {
      // The bedroom: a bed along the right wall, a chest of drawers on the left, a mirror and a window.
      box(0.95, 0.3, 2.0, 2.05, 0.2, 0.45, mat("#5E4634"));
      box(0.92, 0.18, 1.97, 2.05, 0.44, 0.45, mat("#D9D4C8"));
      box(0.94, 0.05, 1.3, 2.05, 0.54, 0.8, mat("#4F6E8C"));
      box(0.7, 0.12, 0.4, 2.05, 0.59, -0.3, mat("#EDEAE2"));
      box(0.5, 0.9, 1.0, -2.3, 0.45, 0.2, mat("#7A5A3C", { rough: 0.55 }));
      for (const y of [0.22, 0.5, 0.78]) {
        box(0.02, 0.24, 0.92, -2.04, y, 0.2, mat("#8B6B4A", { rough: 0.5 }));
        box(0.03, 0.025, 0.18, -2.02, y, 0.2, mat("#B8BCC2", { metal: 0.9, rough: 0.3 }));
      }
      mirror(-2.0, -0.95, 0.75);
      box(1.1, 0.95, 0.02, 0, 1.75, -1.79, mat("#DDEBF2", { glow: 0.55 }));
      box(1.18, 0.05, 0.1, 0, 1.25, -1.76, mat("#E9E6DE"));
      box(0.04, 0.99, 0.04, 0, 1.75, -1.77, mat("#E9E6DE"));
    }
  }

  // The two rails the clothes hang from, each side of the player.
  function rails() {
    const m = mat(look3.rail, { rough: 0.35, metal: look3.metal });
    for (const s of [-1, 1]) {
      for (const x of [0.5, 1.92]) {
        cyl(0.035, RAIL_HIGH + 0.04, s * x, (RAIL_HIGH + 0.04) / 2, RAIL_Z - 0.04, m);
        box(0.05, 0.03, 0.45, s * x, 0.015, RAIL_Z - 0.04, m);
      }
      for (const y of [RAIL_HIGH, RAIL_LOW]) cyl(0.025, 1.42, s * 1.21, y, RAIL_Z - 0.04, m).rotation.z = Math.PI / 2;
    }
  }

  // A modeled room replaces the built one: its StoryCam looks into the room, so the player stands a
  // little way along that view and the room is turned to face this stage's camera.
  async function modeled(url, camName) {
    const c = await LoadAssetContainerAsync(url, scene);
    if (scene.isDisposed) return false;
    c.addAllToScene();
    const root = c.meshes[0], eye = c.transformNodes.find((n) => n.name === camName);
    if (!eye) return false;
    eye.computeWorldMatrix(true);
    const from = eye.getAbsolutePosition().clone();
    // Blender's "forward" for an empty (its -Z) is the node's -Y once exported to glTF (roomPicture.js).
    const dir = Vector3.TransformNormal(new Vector3(0, -1, 0), eye.getWorldMatrix()).normalize();
    const holder = new TransformNode("storyRoom", scene);
    root.parent = holder;
    holder.rotation.y = Math.PI - Math.atan2(dir.x, dir.z);
    const flat = new Vector3(dir.x, 0, dir.z).normalize();
    const stand = from.add(flat.scale(3.4));
    const turned = Vector3.TransformCoordinates(new Vector3(stand.x, 0, stand.z), holder.computeWorldMatrix(true));
    holder.position.set(-turned.x, 0, -turned.z);
    for (const m of c.meshes) m.isPickable = false;
    return true;
  }

  const model = storyScene(place);
  let cut = 0;
  (model ? modeled(model.url, model.cam).catch(() => false) : Promise.resolve(false)).then((used) => {
    if (scene.isDisposed) return;
    if (!used) { buildShell(); decorate(); } else cut = CUT_AWAY[place] ?? 0;
    rails();
  });

  // ── The clothes on the rails ────────────────────────────────────────────
  let hung = new Map(), chosen = null; // key -> { root, meshes }

  // One garment on a hanger, its hook over the rail (garmentShapes.js). pieces: [{ slot, color, id }].
  function garment(key, pieces, spot) {
    const root = new TransformNode(`hang_${key}`, scene);
    root.position.set(spot.x, spot.y, RAIL_Z - (Math.abs(spot.x) > 1 ? 0.012 : 0)); // neighbors' sleeves do not fight
    root.rotation.y = -Math.sign(spot.x) * 0.1; // turned a little to the player, so the sides show
    // Cloth, hanger wood and hook metal: one mesh each, the cloth's colors on its vertices.
    const kinds = new Map();
    for (const part of garmentParts(pieces)) {
      const data = kinds.get(part.kind) ?? { positions: [], indices: [], colors: [] };
      kinds.set(part.kind, data);
      const base = data.positions.length / 3, rgb = Color3.FromHexString(part.color).toLinearSpace();
      data.positions.push(...part.positions);
      for (let i = 0; i < part.positions.length; i += 3) data.colors.push(rgb.r, rgb.g, rgb.b, 1);
      // Babylon winds the other way.
      for (let i = 0; i < part.indices.length; i += 3) data.indices.push(base + part.indices[i], base + part.indices[i + 2], base + part.indices[i + 1]);
    }
    const look = { cloth: { rough: 0.95 }, wood: { rough: 0.5 }, metal: { metal: 1, rough: 0.3 } };
    const meshes = [...kinds].map(([kind, { positions, indices, colors }]) => {
      const mesh = new Mesh(`hang_${key}_${kind}`, scene), data = new VertexData();
      Object.assign(data, { positions, indices, colors, normals: [] });
      VertexData.ComputeNormals(positions, indices, data.normals);
      data.applyToMesh(mesh);
      mesh.material = mat("#FFFFFF", look[kind]);
      mesh.parent = root; mesh.isPickable = true; mesh.metadata = { key };
      return mesh;
    });
    return { root, meshes };
  }

  function mark() {
    for (const [key, g] of hung) for (const m of g.meshes) {
      m.renderOutline = key === chosen; m.outlineWidth = 0.006; m.outlineColor = new Color3(0.83, 0.93, 0.24);
    }
  }
  /** items: [{ key, pieces: [{ slot, color, id }] }], in hanging order; what does not fit stays off the rails. */
  function setRack(items) {
    for (const g of hung.values()) g.root.dispose(false, false);
    hung = new Map(items.slice(0, HANG_SPOTS.length).map((it, i) => [it.key, garment(it.key, it.pieces, HANG_SPOTS[i])]));
    mark();
  }
  const highlight = (key) => { chosen = key; mark(); };

  const under = () => scene.pick(scene.pointerX, scene.pointerY, (m) => m.isPickable && !!m.metadata?.key);
  scene.onPointerObservable.add((info) => {
    if (info.type === PointerEventTypes.POINTERMOVE) canvas.style.cursor = under()?.hit ? "pointer" : "default";
    if (info.type === PointerEventTypes.POINTERTAP) { const hit = under(); if (hit?.hit) onPick(hit.pickedMesh.metadata.key); }
  });

  // ── The player ──────────────────────────────────────────────────────────
  let person = null, outfits = null, hair = null, swing = null, built = null, wanted = null, busy = null, turn = 0;
  const toned = new WeakSet();

  function unload() {
    hair?.dispose(); outfits?.dispose(); person?.dispose();
    person = outfits = hair = swing = null; built = null;
  }
  async function dressBody() {
    while (wanted && !scene.isDisposed) {
      const look = wanted; wanted = null;
      if (look.body !== built) {
        unload();
        person = await spawnPerson(scene, { model: `player_${look.body}` }, { name: "fitting" });
        if (scene.isDisposed) return;
        const meshes = person.root.getChildMeshes(false);
        for (const m of meshes) m.isPickable = false;
        outfits = createOutfitSlot(scene, bodyMeshOf(meshes), { prefix: "fitting_" });
        hair = createHairSlot(scene, person.joints.Head);
        built = look.body;
      }
      const meshes = person.root.getChildMeshes(false).filter((m) => !outfits.meshes.includes(m));
      const worn = await applyLook(meshes, person.root, look, outfits);
      if (scene.isDisposed) return;
      for (const m of worn) { if (!toned.has(m)) { applyToon({ getChildMeshes: () => [m] }, scene); toned.add(m); } m.isPickable = false; }
      const strands = await hair.wear(look.body, look.hair, look.hairColor);
      if (scene.isDisposed) return;
      swing = createHairSwing(strands, person.joints.Head);
      face();
    }
  }
  function face() {
    if (!person) return;
    person.root.rotationQuaternion = null;
    person.root.rotation.set(0, Math.PI + turn, 0);
  }
  /** Put a look (ui/customize.js shape) on the body; the latest call wins. */
  function setLook(look) {
    wanted = look;
    busy ??= dressBody().catch((e) => console.warn("fitting body:", e)).finally(() => { busy = null; });
    return busy;
  }

  engine.runRenderLoop(() => {
    const dt = engine.getDeltaTime() / 1000;
    swing?.update(dt);
    if (cut) cam.minZ = Math.max(0.05, cam.radius - cut);
    scene.render();
  });
  const resize = new ResizeObserver(() => engine.resize());
  resize.observe(canvas);

  const stage = {
    scene, camera: cam, setRack, setLook, highlight,
    /** Turn around in front of the mirror (a quarter turn at a time). */
    turn() { turn = (turn + Math.PI / 2) % (Math.PI * 2); face(); },
    get hung() { return [...hung.keys()]; },
    get person() { return person; },
    dispose() { resize.disconnect(); engine.stopRenderLoop(); unload(); scene.dispose(); engine.dispose(); },
  };
  if (navigator.webdriver) window.__proximateClothes = stage; // browser checks
  return stage;
}
