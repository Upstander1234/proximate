// railView.js: Babylon side of railLogic.js: the trains, the gate arms and the lamps. Every car of a
// kind is a thin instance of one merged mesh (plus one for its glass), every lamp of the railway is
// an instance of one disc, and a gate arm is one mesh per length, so a street with a train at a
// crossing costs about ten draw calls and one with neither costs one or two. Only what is within the
// view distance is placed; a train further off is only its timetable. Map x -> Babylon x, map y -> z.
import { Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, PhysicsAggregate, PhysicsMotionType, PhysicsShapeType, TransformNode, Vector3, VertexData } from "@babylonjs/core";
import { makeBatch } from "../world/detailMesh.js";
import { toonMaterial } from "../render/toon.js";
import { mastsOf, armLength, armStruck, ARM_BREAK_S } from "./railLogic.js";
import { CAR_MODELS, CAR_BODY, HEADLIGHTS, armPieces } from "./railModels.js";
import { WHEEL_Y, LAMP_X, LAMP_Y, ARM_Y } from "./railTrack.js";

const SOLID_M = 45;          // m: cars this near the player are solid
const SIGNAL_M = 220;        // m: lamps and arms are drawn this far out
const FLASH_HZ = 50 / 60;    // [A: 49 CFR 234.253, 35 to 65 flashes a minute, alternating]
const ARM_UP = 1.5;          // rad, nearly upright
const PARKED_Y = 60;         // m under the ground: where colliders not in use wait
const RED = [5, 0.25, 0.12], RED_OFF = [0.16, 0.012, 0.01], WHITE = [6, 5.6, 4.6];

function meshOf(scene, list, name, material, parent) {
  const mesh = new Mesh(name, scene), data = new VertexData();
  data.positions = new Float32Array(list.positions); data.normals = new Float32Array(list.normals);
  data.colors = new Float32Array(list.colors); data.indices = new Uint32Array(list.indices);
  data.applyToMesh(mesh);
  mesh.material = material; mesh.parent = parent; mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true; // its instances are spread along a line
  mesh.setEnabled(false);
  return mesh;
}

/** A thin-instanced mesh refilled each frame: begin(), add(matrix, color?), end(). */
function pool(meshes, size, colored = false) {
  let cap = size, n = 0, buf = new Float32Array(16 * cap), col = colored ? new Float32Array(4 * cap) : null;
  const bind = () => { for (const m of meshes) { m.thinInstanceSetBuffer("matrix", buf, 16, false); if (col) m.thinInstanceSetBuffer("color", col, 4, false); } };
  bind();
  return {
    begin() { n = 0; },
    add(m, c) {
      if (n === cap) {
        cap *= 2;
        const b = new Float32Array(16 * cap); b.set(buf); buf = b;
        if (col) { const k = new Float32Array(4 * cap); k.set(col); col = k; }
        bind();
      }
      m.copyToArray(buf, n * 16);
      if (col) { col[n * 4] = c[0]; col[n * 4 + 1] = c[1]; col[n * 4 + 2] = c[2]; col[n * 4 + 3] = 1; }
      n++;
    },
    end() {
      for (const m of meshes) {
        m.setEnabled(n > 0);
        if (!n) continue;
        m.thinInstanceCount = n; m.thinInstanceBufferUpdated("matrix");
        if (col) m.thinInstanceBufferUpdated("color");
      }
    },
    get count() { return n; },
  };
}

/** createRailView(scene, rail, { hour, solid }) -> { update(t, at, opts), dispose, ... }. rail: createRail()'s result. */
export function createRailView(scene, rail, { hour = 12, solid = true } = {}) {
  const root = new TransformNode("trains", scene);
  const paint = toonMaterial(scene, "train_paint", null, { vertexColors: true }), glass = toonMaterial(scene, "train_glass", null, { vertexColors: true });
  paint.roughness = 0.5;
  glass.zOffset = -1; glass.zOffsetUnits = -4; // over the car's side however far off
  // Lit from inside once it is dark out.
  if (hour < 6.5 || hour > 18.5) glass.emissiveColor = new Color3(0.9, 0.72, 0.42);
  const kinds = new Map();
  function kindOf(k) {
    if (!kinds.has(k)) {
      const batch = makeBatch(); batch.add(CAR_MODELS[k](), { x: 0, y: 0 }, 0);
      kinds.set(k, pool([...batch.lists].map(([key, l]) => meshOf(scene, l, `train_${k}_${key}`, key === "glass" ? glass : paint, root)), 8));
    }
    return kinds.get(k);
  }
  const arms = new Map(); // road half width -> pool
  function armOf(c) {
    if (!arms.has(c.half)) {
      const batch = makeBatch(); batch.add(armPieces(armLength(c)), { x: 0, y: 0 }, 0);
      arms.set(c.half, pool([meshOf(scene, batch.lists.get("body"), `gate_arm_${c.half}`, paint, root)], 8));
    }
    return arms.get(c.half);
  }
  const glow = new PBRMaterial("train_lamp", scene); glow.unlit = true; glow.backFaceCulling = false;
  const disc = MeshBuilder.CreateDisc("train_lamp_glass", { radius: 1, tessellation: 14 }, scene);
  disc.material = glow; disc.parent = root; disc.isPickable = false; disc.alwaysSelectAsActiveMesh = true;
  const lamps = pool([disc], 128, true);
  const masts = rail.crossings.map((c) => mastsOf(c).map((m) => ({ m, yaw: Math.atan2(m.dx, m.dy), brokenAt: null })));

  const M = new Matrix(), A = new Matrix(), B = new Matrix(), P = new Vector3(), Q = new Vector3();
  const place = (yaw, x, y, z, out = M) => { Matrix.RotationYToRef(yaw, out); out.setTranslationFromFloats(x, y, z); return out; };
  /** A lamp at a local point of a frame, facing along the frame's z (facing 1) or back (-1). It is kept big enough to see far off. */
  function lamp(frame, lx, ly, lz, facing, r, color, eye) {
    P.set(lx, ly, lz); Vector3.TransformCoordinatesToRef(P, frame, Q);
    const size = Math.max(r, Vector3.Distance(Q, eye) * 0.0013);
    Matrix.ScalingToRef(size, size, size * facing, A);
    A.multiplyToRef(frame, B); B.setTranslationFromFloats(Q.x, Q.y, Q.z);
    lamps.add(B, color);
  }

  // Solid boxes for the cars by the player, reused: the truck hits them and nobody walks through.
  const solids = new Map(); // kind -> [{ mesh, agg, used }]
  function solidFor(k, len) {
    const list = solids.get(k) ?? solids.set(k, []).get(k);
    let s = list.find((q) => !q.used);
    if (!s) {
      const [h, w] = CAR_BODY[k], mesh = MeshBuilder.CreateBox(`train_col_${k}`, { width: 2 * w, height: h, depth: len - 0.3 }, scene);
      mesh.isVisible = false; mesh.isPickable = false; mesh.checkCollisions = true; mesh.parent = root; mesh.position.y = -PARKED_Y;
      let agg = null;
      if (scene.getPhysicsEngine()) {
        agg = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0 }, scene);
        agg.body.setMotionType(PhysicsMotionType.ANIMATED); agg.body.disablePreStep = false;
        agg.shape.material = { friction: 0.2, restitution: 0 };
        agg.shape.filterMembershipMask = 4; // as the other traffic: not something wheels ride on
      }
      list.push(s = { mesh, agg, h, used: false });
    }
    s.used = true;
    return s;
  }

  const state = { nearestCar: null, bells: [], struck: 0, cars: 0, trains: [] };
  /**
   * Once a frame. eye: the camera (Vector3); at: the player { x, y } on the map; dist: view distance;
   * truck: the ambulance, for the arms it drives through (railLogic armStruck).
   */
  function update(t, { eye, at = { x: eye.x, y: eye.z }, dist = 300, truck = null } = {}) {
    for (const p of kinds.values()) p.begin();
    for (const p of arms.values()) p.begin();
    for (const l of solids.values()) for (const s of l) s.used = false;
    lamps.begin();
    state.nearestCar = null; state.bells.length = 0; state.cars = 0; state.trains = rail.trains(t);
    for (const train of state.trains) {
      const mid = train.line.path.at(train.s - (train.dir * train.len) / 2);
      if (Math.hypot(mid.x - eye.x, mid.y - eye.z) > dist + train.len / 2 + 60) continue;
      const cars = rail.carsOf(train), lead = train.dir > 0 ? 0 : cars.length - 1, tail = cars.length - 1 - lead;
      cars.forEach((c, i) => {
        const d = Math.hypot(c.x - eye.x, c.y - eye.z);
        if (c.hidden || d - c.len / 2 > dist) return;
        const yaw = Math.atan2(c.ux, c.uy), F = place(yaw, c.x, WHEEL_Y, c.y);
        kindOf(c.kind).add(F); state.cars++;
        // Nearest point of the car, for the sound.
        const px = at.x - c.x, py = at.y - c.y, along = Math.max(-c.len / 2, Math.min(c.len / 2, px * c.ux + py * c.uy)), near = Math.hypot(px - c.ux * along, py - c.uy * along);
        if (!state.nearestCar || near < state.nearestCar.d) state.nearestCar = { d: near, v: train.v, kind: train.line.kind, engine: /loco|railcar/i.test(c.kind) };
        if (solid && near < SOLID_M) {
          const s = solidFor(c.kind, c.len);
          s.mesh.position.set(c.x, WHEEL_Y + s.h / 2, c.y); s.mesh.rotationQuaternion = null; s.mesh.rotation.y = yaw; s.mesh.computeWorldMatrix(true);
          // Moving at the train's speed, not jumping there: a jump threw whatever it met into the air.
          const tv = train.v * train.dir, q = c.flip ? -tv : tv;
          s.agg?.body.setLinearVelocity(P.set(c.ux * q, 0, c.uy * q));
        }
        if (i === lead) for (const [x, y, z] of HEADLIGHTS[c.kind] ?? []) lamp(F, x, y, z + 0.02, 1, 0.1, WHITE, eye);
        if (i === tail) {
          // Red markers: on the cab at that end, or the flasher on a freight's last coupler.
          const cab = HEADLIGHTS[c.kind] && c.ux * mid.ux * train.dir + c.uy * mid.uy * train.dir < 0;
          if (cab) for (const [x, y, z] of HEADLIGHTS[c.kind].slice(2)) lamp(F, x, y, z + 0.02, 1, 0.08, RED, eye);
          else if (Math.floor(t) % 2) lamp(F, 0, 1.25, -c.len / 2 - 0.05, -1, 0.08, RED, eye);
        }
      });
    }
    for (const c of rail.crossings) {
      const dx = c.x - eye.x, dz = c.y - eye.z;
      if (Math.abs(dx) > SIGNAL_M || Math.abs(dz) > SIGNAL_M) continue;
      const x = rail.crossing(c.i, t), beat = Math.floor(t * FLASH_HZ * 2) % 2;
      if (x.flashing) state.bells.push({ d: Math.hypot(c.x - at.x, c.y - at.y), i: c.i });
      for (const q of masts[c.i]) {
        const { m, yaw } = q;
        if (q.brokenAt === null && armStruck(c, m, x.arm, truck)) { q.brokenAt = t; state.struck++; }
        else if (q.brokenAt !== null && t - q.brokenAt > ARM_BREAK_S && x.arm === 0) q.brokenAt = null; // the maintainer has been
        const F = place(yaw, m.x, 0, m.y);
        for (const [side, lit] of [[-1, 0], [1, 1]]) for (const f of [-1, 1]) lamp(F, side * LAMP_X, LAMP_Y, f * 0.146, f, 0.15, x.flashing && beat === lit ? RED : RED_OFF, eye);
        // The arm: along the mast's own -x (over the road), on the track side of the post; broken off, only its stub.
        const len = armLength(c), up = ARM_UP * (1 - x.arm), arm = Matrix.RotationZ(Math.PI - up);
        const at0 = Matrix.Translation(0, ARM_Y, 0.24).multiply(F), W = arm.multiply(at0);
        if (q.brokenAt !== null) { armOf(c).add(Matrix.Scaling(0.12, 1, 1).multiply(W)); continue; }
        armOf(c).add(W);
        if (x.flashing) for (const [f, on] of [[0.98, true], [0.66, beat === 0], [0.36, beat === 1]]) if (on) {
          const lx = -Math.cos(up) * len * f, ly = ARM_Y + Math.sin(up) * len * f + 0.12;
          for (const s of [-1, 1]) lamp(F, lx, ly, 0.24 + s * 0.05, s, 0.055, RED, eye);
        }
      }
    }
    for (const p of kinds.values()) p.end();
    for (const p of arms.values()) p.end();
    lamps.end();
    for (const l of solids.values()) for (const s of l) if (!s.used && s.mesh.position.y > -PARKED_Y) { s.mesh.position.y = -PARKED_Y; s.mesh.computeWorldMatrix(true); s.agg?.body.setLinearVelocity(P.setAll(0)); }
    return state;
  }
  return { root, update, state, dispose() { for (const l of solids.values()) for (const s of l) s.agg?.dispose(); root.dispose(false, true); } };
}
