// policeView.js: the patrol car that pulls up with its lights going and the two officers who walk
// in, and the same for a second ambulance or an engine asked for on the radio. Presentation only:
// what they mean for the call is call/police.js and call/backup.js.
import { MeshBuilder, StandardMaterial, Color3, TransformNode, Vector3, LoadAssetContainerAsync } from "@babylonjs/core";
import { loadCarMesh } from "../traffic/carModels.js";
import { VEHICLE_SIZE } from "../world/streetRules.js";
import { spawnPerson, randomLook } from "./person.js";
import { WALK_CYCLE_M } from "./clipPose.js";
import { standIdle } from "./standIdle.js";
import { applyToon } from "../render/toon.js";
import { finishCarMaterial } from "../render/finishes.js";
import { publicUrl } from "../../publicUrl.js";
import { AMBULANCE_TYPE_III as III } from "../vehicle/raycastVehicle.js";

// The Type III's own body, standing on its wheels. Cloned under its own node names, so nothing
// that looks a part up by name finds this one instead of the player's.
async function loadAmbulance(scene, parent) {
  const container = await LoadAssetContainerAsync(publicUrl("/models/ambulance_type3.glb"), scene);
  const body = container.instantiateModelsToScene((n) => `${n}_backup`, false, { doNotInstantiate: true }).rootNodes[0];
  applyToon(body, scene, { lightDir: new Vector3(-0.4, -1, 0.3) }).forEach(finishCarMaterial);
  body.parent = parent;
}
const car = (kind, name) => async (scene, parent) => { (await loadCarMesh(scene, kind, name, parent)).parent = parent; };

/** What can pull up. size: meters, as built. */
export const RESPONDERS = {
  police: { size: VEHICLE_SIZE.police, load: car("police", "police_car"), uniform: { role: "police", shoes: "#0F0F12" } },
  ambulance: { size: { len: 2 * III.halfExtents.z, w: 2.4, h: 2.6, z: III.boxZ }, load: loadAmbulance, uniform: { role: "ems", shoes: "#16161A" } },
  // Station wear, as the crews at the fire station have it (placePeople.js).
  engine: { size: VEHICLE_SIZE.engine, load: car("engine", "backup_engine"), uniform: { role: "ems", topTint: "#A8A8B0", shoes: "#16161A" } },
};
const DRIVE_FROM_M = 45, DRIVE_S = 6;        // [G] how far back the car is first seen
const WALK = 1.4, CLIMB = 0.8;               // [G] m/s on the flat and on the stairs
const BEHIND_M = 1.3;                        // [G] the second officer follows the first
const IDLE_APART_S = 5.3;                    // [G] s: how far apart two officers' standing cycles start (no anchor)

/**
 * o.spot: { x, z, yaw } where the car stops. o.routes: one list of world points {x, y, z} per
 * officer, from the car to where they stand. o.enter(): open what is shut on the way in.
 * o.arrived(): the first officer has reached their place. o.blocked(x, z): whether the player is
 * standing where the car's collider would go.
 */
export async function createPoliceView(scene, { kind = "police", spot, routes, rng, enter = () => {}, arrived = () => {}, blocked = () => false }) {
  const { size: CAR, load, uniform } = RESPONDERS[kind];
  const root = new TransformNode("police", scene);
  const holder = new TransformNode("police_body", scene);
  holder.parent = root;
  await load(scene, holder);
  const lamp = (x, rgb) => {
    const m = new StandardMaterial("police_lamp", scene);
    m.diffuseColor = Color3.Black(); m.emissiveColor = rgb.clone(); m.disableLighting = true;
    const box = MeshBuilder.CreateBox("police_lamp", { width: 0.42, height: 0.1, depth: 0.28 }, scene);
    box.material = m; box.parent = holder; box.position.set(x, CAR.h + 0.05, 0); box.isPickable = false;
    return { m, rgb };
  };
  const lamps = [lamp(-0.3, new Color3(1, 0.05, 0.05)), lamp(0.3, new Color3(0.1, 0.25, 1))];
  const wall = MeshBuilder.CreateBox("police_solid", { width: CAR.w, height: CAR.h, depth: CAR.len }, scene);
  wall.parent = holder; wall.position.set(0, CAR.h / 2, CAR.z ?? 0); wall.isVisible = false; wall.isPickable = false;
  const officers = [];
  for (let i = 0; i < routes.length; i++) {
    const p = await spawnPerson(scene, { ...randomLook(rng), ...uniform }, { name: `${kind === "police" ? "officer" : kind}${i}` });
    p.root.rotationQuaternion = null;
    p.root.setEnabled(false);
    // idle: seconds into the stand, started apart so two officers never breathe or shift their weight together.
    officers.push({ p, path: routes[i], next: 1, wait: (i * BEHIND_M) / WALK, phase: 0, in: false, done: false, idle: i * IDLE_APART_S });
  }
  const fx = Math.sin(spot.yaw), fz = Math.cos(spot.yaw);
  let t = 0, told = false, opened = false, leaving = null, gone = false, task = null;

  return {
    /** W316: show the first crew member doing a job at a world point, or null to return to idling. */
    work(job, at = null) {
      task = job ? { job, at } : null;
      if (!task || !officers[0]) return;
      const o = officers[0], r = o.p.root;
      o.done = true; o.in = true; r.setEnabled(true);
      if (at) { r.position.set(at.x, at.y, at.z); }
    },
    /** Drive away again, with lights still going: the second ambulance leaving with its patients. */
    depart() { if (!leaving) leaving = { t: 0 }; },
    get leaving() { return !!leaving; },
    get gone() { return gone; },
    /** One frame, dt in seconds. */
    update(dt) {
      t += dt;
      // Eases to a stop at the curb.
      const left = Math.max(0, 1 - t / DRIVE_S), back = DRIVE_FROM_M * left * left;
      holder.position.set(spot.x - fx * back, 0, spot.z - fz * back);
      holder.rotation.y = spot.yaw;
      if (leaving) {
        leaving.t += dt;
        const away = DRIVE_FROM_M * Math.min(1, leaving.t / DRIVE_S) ** 2;
        holder.position.set(spot.x - fx * away, 0, spot.z - fz * away);
        const beat = Math.floor(leaving.t * 4) % 2;
        lamps.forEach((l, i) => l.m.emissiveColor.copyFrom(l.rgb).scaleToRef(i === beat ? 1 : 0.15, l.m.emissiveColor));
        if (leaving.t >= DRIVE_S) { gone = true; root.setEnabled(false); }
        return;
      }
      const beat = Math.floor(t * 4) % 2;
      lamps.forEach((l, i) => l.m.emissiveColor.copyFrom(l.rgb).scaleToRef(i === beat ? 1 : 0.15, l.m.emissiveColor));
      if (t < DRIVE_S) return;
      wall.checkCollisions = wall.checkCollisions || !blocked(spot.x, spot.z);
      for (let oi = 0; oi < officers.length; oi++) {
        const o = officers[oi];
        if (o.done) {
          // W316: a working crew member stays at their point, hands forward for compressions.
          if (oi === 0 && task) {
            task.at && o.p.root.position.set(task.at.x, task.at.y, task.at.z);
            const at = task.at;
            if (at && task.job !== "door") {
              const pt = officers[1]?.path?.at(-1);
              o.p.root.rotation.y = pt ? Math.atan2(pt.x - at.x, pt.z - at.z) : o.p.root.rotation.y;
            }
            o.idle += dt;
            o.p.drive(standIdle(task.job === "compressions" ? o.idle * 3 : o.idle, { arms: "side" }), Math.min(1, 10 * dt));
            continue;
          }
          // Breathing and shifting their weight, the arms at the sides, eased in from the last stride.
          o.idle += dt;
          o.p.drive(standIdle(o.idle, { arms: "side" }), Math.min(1, 10 * dt));
          continue;
        }
        if (o.wait > 0) { o.wait -= dt; continue; }
        const r = o.p.root;
        if (!o.in) { o.in = true; r.setEnabled(true); r.position.set(o.path[0].x, o.path[0].y, o.path[0].z); }
        const to = o.path[o.next], dx = to.x - r.position.x, dy = to.y - r.position.y, dz = to.z - r.position.z;
        const flat = Math.hypot(dx, dz), d = Math.hypot(flat, dy);
        const step = (Math.abs(dy) > 0.05 ? CLIMB : WALK) * dt;
        // The street door and the flat's door are opened as they are reached.
        if (!opened && o.next >= 1) { opened = true; enter(); }
        if (flat > 1e-3) r.rotation.set(0, Math.atan2(dx, dz), 0);
        o.phase += Math.min(step, d) / WALK_CYCLE_M;
        o.p.setPose("walk", o.phase % 1);
        if (d > step) { r.position.x += (dx / d) * step; r.position.y += (dy / d) * step; r.position.z += (dz / d) * step; continue; }
        r.position.set(to.x, to.y, to.z);
        if (++o.next >= o.path.length) {
          o.done = true;
          if (!told) { told = true; arrived(); }
        }
      }
    },
  };
}
