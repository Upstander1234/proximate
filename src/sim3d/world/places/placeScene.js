// placeScene.js: draws a place (./registry.js) for the call that happens there, and puts the
// patient, whoever is with them and the crew's spots where the place says.
import { ROAD_PROPS } from "./roadProps.js";
import { LoadAssetContainerAsync, MeshBuilder, StandardMaterial, Color3, TransformNode, Vector3, Quaternion, Mesh } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { PLACE_FLOOR, standHeight } from "./registry.js";
import { COURT_PROPS } from "./courtProps.js";
import { toonMaterial } from "../../render/toon.js";
import { worldUVs } from "../../render/surfaces.js";
import { YARD_PROPS } from "./yardProps.js";
import { OUTDOOR_PROPS, foilBlanket } from "./outdoorProps.js";
import { DINING_PROPS } from "./diningProps.js";
import { OFFICE_PROPS } from "./officeProps.js";
import { publicUrl } from "../../../publicUrl.js";
import { finishModel } from "../../render/finishes.js";
import { spawnPerson, randomLook } from "../../people/person.js";
import { attachPatientBody } from "../../people/patientBody.js";
import { createPeopleAnim } from "../../people/peopleAnim.js";
import { createHandsOn } from "../../people/handsOn.js";
import { spawnCasualties } from "../../people/casualties.js";
import { hipHeightFor, statureFor } from "../../people/childBody.js";
import { sitRootY, CURB_TOP_M } from "../../people/sitLean.js";
import { savedLook, DEFAULT_LOOK } from "../../ui/customize.js";

const BODY_HALF = 0.09;               // [A] as call/callStage.js
const SIDE_HALF = 0.2;                // [A] half the shoulder width of the rig
const HIP = { a: 0.9, b: 0.849 };     // hip height of the two rigs, as call/callStage.js
const LYING = new Set(["supine", "bed", "bedProp", "bedLegUp", "bedLeft", "bedRight", "sofaLie"]);
const ANIM_POSTURE = { sofaSit: "bedSit", chairSit: "bedSit", sofaLie: "bed" };

function materials(scene) {
  const cache = new Map();
  // layer: for paint on the ground, a depth offset that keeps it over the paving at any distance, as
  // buildWorld.js's LAYER_DEPTH does.
  return (hex, layer = 0) => {
    const key = `${hex}|${layer}`;
    if (!cache.has(key)) {
      const m = new StandardMaterial(`place_${hex}`, scene);
      m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(0.08, 0.08, 0.08);
      m.zOffsetUnits = -2 * layer;
      cache.set(key, m);
    }
    return cache.get(key);
  };
}

/** A manual wheelchair at real size: 0.66 m wide, 24 in rear wheels, seat at 0.50 m. [A] */
function wheelchair(scene, mat, parent) {
  const root = new TransformNode("wheelchair", scene);
  root.parent = parent;
  const box = (w, h, d, x, y, z, hex) => {
    const m = MeshBuilder.CreateBox("wc", { width: w, height: h, depth: d }, scene);
    m.position.set(x, y, z); m.parent = root; m.material = mat(hex); m.isPickable = false;
  };
  const wheel = (dia, thick, x, y, z) => {
    const m = MeshBuilder.CreateTorus("wcw", { diameter: dia - thick, thickness: thick, tessellation: 24 }, scene);
    m.rotation.z = Math.PI / 2; m.position.set(x, y, z); m.parent = root; m.material = mat("#1F2226"); m.isPickable = false;
  };
  // Local +z is the way the sitter faces.
  box(0.46, 0.04, 0.42, 0, 0.48, 0, "#2B3A55");                 // seat
  box(0.46, 0.42, 0.04, 0, 0.73, -0.22, "#2B3A55");             // back
  for (const s of [-1, 1]) {
    wheel(0.61, 0.045, s * 0.3, 0.305, -0.12);                  // rear wheel
    wheel(0.2, 0.04, s * 0.24, 0.1, 0.33);                      // front caster
    box(0.025, 0.025, 0.56, s * 0.25, 0.47, 0.05, "#9AA0A6");   // side tube
    box(0.025, 0.4, 0.025, s * 0.24, 0.29, 0.3, "#9AA0A6");     // front leg
    box(0.05, 0.035, 0.32, s * 0.27, 0.71, -0.03, "#1F2226");   // armrest
    box(0.025, 0.24, 0.025, s * 0.27, 0.58, 0.1, "#9AA0A6");
    box(0.025, 0.5, 0.025, s * 0.24, 0.74, -0.24, "#9AA0A6");   // back upright
    box(0.13, 0.02, 0.15, s * 0.12, 0.09, 0.43, "#5A5E63");     // footplate
  }
  return root;
}
const PROPS = { wheelchair, ...COURT_PROPS, ...YARD_PROPS, ...OUTDOOR_PROPS, ...ROAD_PROPS, ...DINING_PROPS, ...OFFICE_PROPS };

/**
 * spawnPlaceScene(scene, place, frame, sc, { rng, inside, floorAt })
 * frame: { X, Z, rotY, toW(x, z) -> {x, y} } of the place's building (outdoors, streetFrame()'s).
 * floorAt(x, z) -> ground height at a world point, outdoors.
 */
export async function spawnPlaceScene(scene, place, frame, sc, { rng, floorAt = () => 0 } = {}) {
  const { X, Z, rotY, toW } = frame;
  const inside = !!place.layout;
  const floorY = (w) => (inside ? PLACE_FLOOR : floorAt(w.x, w.y) ?? 0);
  const items = place.items(X, Z, frame, sc.key);
  // A raised floor of the place's own (a porch) over that ground, by world point.
  const o = toW(0, 0), cos = Math.cos(rotY), sin = Math.sin(rotY);
  const raisedAt = place.floorAt ? (x, z) => {
    const dx = x - o.x, dz = z - o.y, h = place.floorAt(dx * cos - dz * sin, dx * sin + dz * cos, X, Z);
    return h == null ? null : h + floorY({ x, y: z });
  } : null;
  /** The ground at a world point: a porch's floor, else the floor under it. */
  const standW = (x, z) => raisedAt?.(x, z) ?? floorY({ x, y: z });
  /** The ground at a point of the frame: the place's own (a dock, a pad), else as above. */
  const standY = (p) => { const w = toW(p.x, p.z); return standHeight(items, p.x, p.z) ?? standW(w.x, w.y); };
  const at = (p, up = 0) => { const w = toW(p.x, p.z); return { x: w.x, y: standY(p) + up, z: w.y }; };
  /** World yaw of a model that faces local +z at 0, turned to face the local direction [dx, dz]. */
  const yawTo = ([dx, dz]) => rotY + Math.atan2(dx, dz);
  const mat = materials(scene);
  const root = new TransformNode(`place_${place.id}`, scene);
  const cache = new Map(), boxes = new Map(); // color -> its plain boxes, drawn as one mesh

  /** Something to walk into, for anything standing on the floor. */
  function collider({ x, z, w, d, h }, y = at({ x, z }).y) {
    const q = toW(x, z), col = MeshBuilder.CreateBox("placeCol", { width: w, height: h, depth: d }, scene);
    col.position.set(q.x, y + h / 2, q.y); col.rotation.y = rotY; col.parent = root;
    col.isVisible = false; col.isPickable = false; col.checkCollisions = true;
  }

  for (const it of items) {
    const w = toW(it.x, it.z), g = floorY(w);
    // On the ground, or on a pad laid over it; `lift` is measured from the ground itself.
    const base = it.walk || it.lift ? g + it.lift : standHeight(items, it.x, it.z, g) ?? g;
    // Something to walk into: anything standing on the floor, unless the piece says.
    if (it.solid ?? (!it.lift && it.h > 0.2 && !it.climb && !it.open)) collider(it, base);
    if (it.prop) {
      const n = PROPS[it.prop](scene, mat, root, it);
      n.position.set(w.x, base, w.y); n.rotation.y = rotY + it.yaw;
      continue;
    }
    if (it.hidden) continue;
    if (!it.model) {
      const m = MeshBuilder.CreateBox("placeBox", { width: it.w, height: it.h, depth: it.d }, scene);
      m.position.set(w.x, base + it.h / 2, w.y); m.rotation.set(0, rotY, it.tilt ?? 0); // tilt: up toward the street, radians
      m.isPickable = false;
      if (it.surface) {
        m.parent = root; m.material = toonMaterial(scene, `w_${it.surface}`, Color3.FromHexString(it.color).toLinearSpace());
        worldUVs(m);
      } else (boxes.get(it.color) ?? boxes.set(it.color, []).get(it.color)).push(m);
      continue;
    }
    const url = `/models/library/furniture/${it.model}.glb`;
    if (!cache.has(it.model)) cache.set(it.model, finishModel(await LoadAssetContainerAsync(publicUrl(url), scene), url));
    const inst = cache.get(it.model).instantiateModelsToScene((n) => `${n}_${it.model}`, false);
    const holder = new TransformNode(`p_${it.model}`, scene), fit = new TransformNode("fit", scene), m = inst.rootNodes[0];
    holder.parent = root; fit.parent = holder; m.parent = fit;
    // Fit the model, unturned, to the piece's real size. A quarter turn swaps which of the
    // model's axes runs along the building's x.
    const b0 = m.getHierarchyBoundingVectors(true), ext = b0.max.subtract(b0.min);
    const quarter = Math.abs(Math.sin(it.yaw)) > 0.5;
    fit.scaling.set((quarter ? it.d : it.w) / ext.x, it.h / ext.y, (quarter ? it.w : it.d) / ext.z);
    const mid = b0.min.add(b0.max).scale(0.5);
    m.position.subtractInPlace(new Vector3(mid.x, b0.min.y, mid.z));
    holder.position.set(w.x, base, w.y);
    holder.rotation.y = rotY + it.yaw;
    for (const mesh of holder.getChildMeshes()) mesh.isPickable = false;
  }

  for (const [color, list] of boxes) {
    const m = list.length > 1 ? Mesh.MergeMeshes(list, true, true) : list[0];
    m.name = "placeBox"; m.parent = root; m.material = mat(color); m.isPickable = false;
  }

  const stage = place.stage(X, Z, frame, sc.key);
  for (const q of stage.props ?? []) {
    const n = await PROPS[q.prop](scene, mat, root, q), p = at(q);
    n.position.set(p.x, p.y, p.z); n.rotation.y = yawTo(q.face);
    if (q.solid) collider({ x: q.x, z: q.z, ...q.solid });
  }

  // The patient.
  const spot = stage.patient, posture = sc.staging.posture ?? spot.posture, lying = LYING.has(posture);
  const female = sc.sex === "female", build = female ? "b" : "a";
  const pt = await spawnPerson(scene, { ...randomLook(rng), build, model: female ? "patient_f" : "patient_m" }, { name: "patient", age: sc.age });
  const child = pt.child, profile = pt.profile, bodyHalf = profile?.bodyHalf ?? child?.bodyHalf ?? BODY_HALF;
  const halfStat = (female ? statureFor(1.65, profile) : statureFor(1.75, profile)) / 2, hip = hipHeightFor(HIP[build], profile);
  pt.root.rotationQuaternion = null;
  // The rig faces its own -z at yaw 0. Lying (pitched 90 degrees) its head points to +z, and
  // `face` then says which way the head lies from the feet.
  const [fx, fz] = spot.face;
  const curbSit = posture === "floorSit" && spot.pose === "curbSit";
  const seatH = posture === "supine" ? 0 : posture === "floorSit" ? (curbSit ? CURB_TOP_M : 0) : spot.seat ?? 0;
  const onFloor = posture === "floorSit" && !curbSit;
  let facing = null;
  /** Lying, turned `roll` radians about their own length (0 on the back, + onto the left side). */
  function layDown(roll = 0) {
    pt.root.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), rotY + Math.atan2(fx, fz))
      .multiply(Quaternion.RotationAxis(Vector3.Right(), Math.PI / 2)).multiply(Quaternion.RotationAxis(Vector3.Up(), -roll));
    // On a side the body rests on a shoulder and a hip, so its middle is higher.
    pt.root.position.y = at(spot).y + seatH + bodyHalf + (SIDE_HALF - BODY_HALF) * (profile?.widthScale ?? 1) * Math.abs(Math.sin(roll));
  }
  let upright = false;
  if (lying) {
    pt.setPose("stand");
    // `spot` is the middle of the body; the root is at the feet.
    const p = at({ x: spot.x - fx * halfStat, z: spot.z - fz * halfStat }, seatH + bodyHalf);
    pt.root.position.set(p.x, p.y, p.z);
    layDown();
  } else {
    upright = posture === "stand";
    pt.setPose(upright ? "stand" : onFloor ? "floorSit" : "sit");
    const p = at(spot, upright ? 0 : sitRootY(seatH, hip));
    pt.root.position.set(p.x, p.y, p.z);
    pt.root.rotation.set(0, yawTo(spot.face) + Math.PI, 0);
    facing = new Vector3(Math.sin(yawTo(spot.face)), 0, Math.cos(yawTo(spot.face)));
  }
  const face = attachPatientBody(pt, { limbs: false });
  if (spot.blanket) foilBlanket(scene, pt.joints.Spine);

  let by = null;
  if (sc.staging.bystander) {
    by = await spawnPerson(scene, { ...randomLook(rng), build: sc.staging.bystander?.build ?? "a" }, { name: "bystander" });
    by.setPose("stand");
    by.root.rotationQuaternion = null;
    const b = at(stage.bystander);
    by.root.position.set(b.x, b.y, b.z);
    const ptAt0 = at(spot);
    by.root.rotation.y = stage.bystander.face
      ? yawTo(stage.bystander.face) + Math.PI
      : Math.atan2(ptAt0.x - b.x, ptAt0.z - b.z) + Math.PI;
  }
  const ptAt = at(spot);

  const anim = createPeopleAnim({ scene, patient: pt, posture: spot.pose ?? ANIM_POSTURE[posture] ?? posture, facing, bystander: by, painAt: sc.staging.painAt ?? null, holds: spot.holds ?? null,
    pace: spot.pace ? [at(spot), at(spot.pace)] : null,
    seatTop: !upright && !onFloor && !lying ? seatH : null, bystanderLean: stage.bystanderLean ?? null });
  anim.hostRolls = true;   // the root is laid down here, so the roll goes on here (layDown)
  // The other patients, where the call has more than one.
  const casualties = stage.others ? await spawnCasualties(scene, stage.others, { at, yawTo, collider, rng }) : null;
  const body = { info: face.info, anim, update(pres, dt, ctx) {
    anim.update(pres, dt, ctx); face.update(pres, dt);
    casualties?.update(dt, ctx?.rt?.state._roster);
    if (lying && !pt.root.parent) layDown(anim.rollAngle);   // once on the cot, the cot carries them
    if (raisedAt && by) { const q = by.root.position; q.y = standW(q.x, q.z); } // they step about, up and down with the floor
  } };
  const handsOn = createHandsOn({ scene, patient: pt, skin: (savedLook() ?? DEFAULT_LOOK).skin });

  // World point -> the place's own ground there, for whoever is walking (null off it).
  const groundAt = (x, z, feet) => standHeight(items, (x - o.x) * cos - (z - o.y) * sin, (x - o.x) * sin + (z - o.y) * cos, feet);

  // lookY: the height the player's eyes start on, the chest of someone standing.
  const crew = { lookY: ptAt.y + (posture === "stand" ? 1.35 : 0.23), patient: ptAt, player: at(stage.player), partner: at(stage.partner), monitor: at(stage.monitor), bags: stage.bags.map((p) => at(p)) };
  return { patient: pt, casualties, body, handsOn, bystander: by, facing, kneelOff: lying && !onFloor ? 0.8 : undefined, floorY: ptAt.y, groundAt, raisedAt, crew, shade: stage.shade ? at(stage.shade) : null };
}
