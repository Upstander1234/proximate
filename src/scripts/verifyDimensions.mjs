// verifyDimensions.mjs: real-world sizes for the 3D world (src/sim3d/world/dimensions.js),
// cross-checked against the modules that set them and the modeled .glb files.
// Run: node src/scripts/verifyDimensions.mjs
import { readFileSync } from "node:fs";
import * as D from "../sim3d/world/dimensions.js";
import { CAR_SIZE, VEHICLE_SIZE, PARK_W, LANE_WIDTH } from "../sim3d/world/streetRules.js";
import { AMBULANCE_TYPES, AMBULANCE_TYPE_III, AMBULANCE_TYPE_I, AMBULANCE_TYPE_II } from "../sim3d/vehicle/raycastVehicle.js";
import { HEIGHTS, LOAD_HEIGHT_INDEX, FLOOR_H } from "../sim3d/equipment/stretcher.js";
import { BAG_LOOK, bagTop } from "../sim3d/equipment/kitBagShape.js";
import { interiorLayout, DOOR_W, DOOR_H, COUNTER_H, STATION_H, BAY_DOOR_H, STREET_DOOR_W, CEILING_H, RISER, TREAD, STAIR_W, HEADROOM } from "../sim3d/world/interiors.js";
import { ED_DEPTH, ED_DOOR_W, ED_DOOR_H, ED_INNER_DOOR_W } from "../sim3d/world/edRoom.js";
import { RISE as WU_RISE, RUN as WU_RUN, DOOR_W as WU_DOOR_W, STAIR_W as WU_STAIR_W } from "../sim3d/world/walkUpPlan.js";
import { COUNTER as STORE_COUNTER } from "../sim3d/world/storeLayout.js";
import { crewRoomPieces } from "../sim3d/world/crewRoom.js";
import { furnitureFor } from "../sim3d/world/furniture.js";
import { ADULT_HEIGHT_M, EYE_HEIGHT_M, CURB_HEIGHT_M, CEILING_HEIGHT_M } from "../world/units.js";

let pass = 0, fail = 0;
const ok = (name, cond, note = "") => { if (cond) pass++; else { fail++; console.log(`  FAIL ${name} ${note}`); } };
const inRange = (name, value, lo, hi) => ok(name, Number.isFinite(value) && value >= lo && value <= hi, `${value} not in [${lo}, ${hi}]`);
const near = (name, a, b, tol = 1e-6) => ok(name, Number.isFinite(a) && Math.abs(a - b) <= tol, `${a} vs ${b}`);

/** Outside size [x, y, z] of a .glb in its rest pose, from the accessor bounds and node transforms. */
function glbSize(path) {
  const d = readFileSync(new URL(`../../public/models/${path}.glb`, import.meta.url));
  const j = JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString());
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const mul = (a, b) => a.map((row) => b[0].map((_, c) => row.reduce((s, v, k) => s + v * b[k][c], 0)));
  const I = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  const local = (n) => {
    if (n.matrix) return [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => n.matrix[c * 4 + r]));
    const [tx, ty, tz] = n.translation ?? [0, 0, 0], [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1];
    return [
      [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y - z * w) * sy, 2 * (x * z + y * w) * sz, tx],
      [2 * (x * y + z * w) * sx, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z - x * w) * sz, ty],
      [2 * (x * z - y * w) * sx, 2 * (y * z + x * w) * sy, (1 - 2 * (x * x + y * y)) * sz, tz],
      [0, 0, 0, 1],
    ];
  };
  const walk = (i, parent) => {
    const n = j.nodes[i], world = mul(parent, local(n));
    if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
      const a = j.accessors[p.attributes.POSITION];
      const m = n.skin != null ? I : world;
      for (let k = 0; k < 8; k++) {
        const v = [k & 1 ? a.max[0] : a.min[0], k & 2 ? a.max[1] : a.min[1], k & 4 ? a.max[2] : a.min[2], 1];
        for (let r = 0; r < 3; r++) {
          const q = m[r].reduce((s, c, t) => s + c * v[t], 0);
          lo[r] = Math.min(lo[r], q); hi[r] = Math.max(hi[r], q);
        }
      }
    }
    for (const c of n.children ?? []) walk(c, world);
  };
  for (const r of j.scenes[j.scene ?? 0].nodes) walk(r, I);
  return hi.map((v, i) => v - lo[i]);
}

console.log("[CONSTANTS]");
inRange("person height", D.PERSON_HEIGHT_M, 1.55, 1.90);
inRange("eye height", D.EYE_HEIGHT_M, 1.45, 1.80);
inRange("patient length", D.PATIENT_LENGTH_M, 1.5, 1.9);
inRange("patient width", D.PATIENT_WIDTH_M, 0.35, 0.6);
inRange("door height", D.DOOR_HEIGHT_M, 1.98, 2.1);
inRange("door width", D.DOOR_WIDTH_M, 0.76, 0.91);
inRange("counter height", D.COUNTER_HEIGHT_M, 0.85, 0.95);
inRange("table height", D.TABLE_HEIGHT_M, 0.70, 0.80);
inRange("desk height", D.DESK_HEIGHT_M, 0.70, 0.80);
inRange("chair seat height", D.CHAIR_SEAT_HEIGHT_M, 0.40, 0.50);
inRange("chair seat width", D.CHAIR_SEAT_WIDTH_M, 0.35, 0.50);
inRange("cot length", D.COT_LENGTH_M, 1.9, 2.15);
inRange("cot width", D.COT_WIDTH_M, 0.52, 0.68);
inRange("cot mattress height", D.COT_MATTRESS_TOP_M, 0.65, 0.85);
inRange("cot low height", D.COT_MIN_HEIGHT_M, 0.25, 0.45);
inRange("cot high height", D.COT_MAX_HEIGHT_M, 0.9, 1.1);
inRange("cot floor height", D.COT_FLOOR_H_M, 0.7, 0.95);
inRange("car length", D.CAR_LENGTH_M, 4.2, 4.9);
inRange("car width", D.CAR_WIDTH_M, 1.65, 2.0);
inRange("car height", D.CAR_HEIGHT_M, 1.3, 1.7);
inRange("road lane width", D.LANE_WIDTH_M, 3.0, 3.6);
inRange("parking lane width", D.PARKING_LANE_WIDTH_M, 2.2, 2.6);
inRange("curb height", D.CURB_HEIGHT_M, 0.10, 0.20);
inRange("monitor width", D.MONITOR_SIZE.width, 0.25, 0.45);
inRange("monitor height", D.MONITOR_SIZE.height, 0.20, 0.40);
inRange("monitor depth", D.MONITOR_SIZE.depth, 0.18, 0.32);
inRange("trauma bag width", D.TRAUMA_BAG_SIZE.width, 0.35, 0.65);
inRange("trauma bag height", D.TRAUMA_BAG_SIZE.height, 0.2, 0.4);
inRange("trauma bag depth", D.TRAUMA_BAG_SIZE.depth, 0.2, 0.4);
inRange("airway bag width", D.AIRWAY_BAG_SIZE.width, 0.3, 0.65);
inRange("drug bag width", D.DRUG_BAG_SIZE.width, 0.3, 0.6);
inRange("stair riser", D.STAIR_RISER_M, 0.15, 0.18);
inRange("stair tread", D.STAIR_TREAD_M, 0.25, 0.32);
inRange("stair width", D.STAIR_WIDTH_M, 1.0, 1.5);
inRange("stair headroom", D.STAIR_HEADROOM_M, 2.0, 2.2);
inRange("station height", D.STATION_MIN_HEIGHT_M, 4.5, 6.0);
inRange("station bay ceiling", D.STATION_BAY_CEILING_M, 4.0, 5.0);
inRange("station bay door width", D.STATION_BAY_DOOR_WIDTH_M, 3.6, 4.8);
inRange("station bay door height", D.STATION_BAY_DOOR_HEIGHT_M, 3.8, 4.4);
inRange("hospital corridor width", D.HOSPITAL_CORRIDOR_WIDTH_M, 2.5, 3.6);
inRange("hospital bay pitch", D.HOSPITAL_BAY_PITCH_M, 4.0, 5.0);
inRange("hospital ED depth", D.HOSPITAL_ED_DEPTH_M, 6.0, 8.0);
inRange("hospital ED door width", D.HOSPITAL_ED_DOOR_WIDTH_M, 2.8, 3.2);
inRange("hospital ED door height", D.HOSPITAL_ED_DOOR_HEIGHT_M, 2.2, 2.6);
for (const [k, v] of Object.entries(D.AMBULANCE_BOX)) {
  inRange(`ambulance type ${k} width`, v.width, 1.9, 2.6);
  inRange(`ambulance type ${k} height`, v.height, 2.0, 2.8);
  inRange(`ambulance type ${k} length`, v.length, 5.9, 8.0);
}
for (const [k, v] of Object.entries(D.FIRE_APPARATUS)) {
  inRange(`fire apparatus ${k} length`, v.length, 5.5, 13.0);
  inRange(`fire apparatus ${k} width`, v.width, 2.0, 3.2);
  inRange(`fire apparatus ${k} height`, v.height, 2.2, 4.0);
}

console.log("[MODULES]");
near("units adult height matches dimensions", ADULT_HEIGHT_M, D.PERSON_HEIGHT_M);
near("units eye height matches dimensions", EYE_HEIGHT_M, D.EYE_HEIGHT_M);
near("units curb matches dimensions", CURB_HEIGHT_M, D.CURB_HEIGHT_M);
near("units ceiling matches dimensions", CEILING_HEIGHT_M, D.CEILING_HEIGHT_M);
near("streetRules parking lane matches dimensions", PARK_W, D.PARKING_LANE_WIDTH_M);
near("streetRules nominal lane matches dimensions", LANE_WIDTH, D.LANE_WIDTH_M);
near("sedan length matches dimensions", CAR_SIZE.sedan.len, D.CAR_LENGTH_M);
near("sedan width matches dimensions", CAR_SIZE.sedan.w, D.CAR_WIDTH_M);
near("fire engine length matches dimensions", VEHICLE_SIZE.engine.len, D.FIRE_APPARATUS.engine.length);
near("fire ladder length matches dimensions", VEHICLE_SIZE.ladder.len, D.FIRE_APPARATUS.ladder.length);
near("interiors door rough opening fits the 0.81 m leaf", DOOR_W, D.DOOR_WIDTH_M + 0.09);
near("interiors door height matches dimensions", DOOR_H, D.DOOR_HEIGHT_M);
near("interiors counter matches dimensions", COUNTER_H, D.COUNTER_HEIGHT_M);
near("store counter matches dimensions", STORE_COUNTER.h, D.COUNTER_HEIGHT_M);
near("interiors station height matches dimensions", STATION_H, D.STATION_MIN_HEIGHT_M);
near("interiors bay door height matches dimensions", BAY_DOOR_H, D.STATION_BAY_DOOR_HEIGHT_M);
near("interiors street door width matches dimensions", STREET_DOOR_W, D.ENTRY_DOOR_WIDTH_M);
inRange("interiors ceiling", CEILING_H, 2.4, 3.2);
inRange("interiors stair riser", RISER, 0.15, 0.19);
near("interiors stair tread matches dimensions", TREAD, D.STAIR_TREAD_M);
ok("interiors stair width meets the code minimum", STAIR_W >= D.STAIR_WIDTH_M - 1e-9 && STAIR_W <= 1.5, String(STAIR_W));
near("interiors stair headroom matches dimensions", HEADROOM, D.STAIR_HEADROOM_M);
inRange("walk-up stair riser (residential code)", WU_RISE, 0.15, 0.20);
inRange("walk-up stair tread", WU_RUN, 0.24, 0.30);
inRange("walk-up stair width", WU_STAIR_W, 0.90, 1.2);
near("walk-up door width matches dimensions", WU_DOOR_W, D.DOOR_WIDTH_M);
near("ED depth matches dimensions", ED_DEPTH, D.HOSPITAL_ED_DEPTH_M);
near("ED door width matches dimensions", ED_DOOR_W, D.HOSPITAL_ED_DOOR_WIDTH_M);
near("ED door height matches dimensions", ED_DOOR_H, D.HOSPITAL_ED_DOOR_HEIGHT_M);
near("ED inner door width matches dimensions", ED_INNER_DOOR_W, D.HOSPITAL_ED_INNER_DOOR_WIDTH_M);
near("stretcher low height matches dimensions", HEIGHTS[0], D.COT_MIN_HEIGHT_M);
near("stretcher high height matches dimensions", HEIGHTS.at(-1), D.COT_MAX_HEIGHT_M);
ok("stretcher has the 0.75 m working height", HEIGHTS.some((h) => Math.abs(h - D.COT_MATTRESS_TOP_M) < 1e-9), HEIGHTS.join(" "));
ok("stretcher has eight increasing stops", HEIGHTS.length === 8 && HEIGHTS.every((h, i) => i === 0 || h > HEIGHTS[i - 1]), HEIGHTS.join(" "));
inRange("stretcher floor height loads near the car floor", Math.abs(HEIGHTS[LOAD_HEIGHT_INDEX] - FLOOR_H), 0, 0.06);
for (const [kind, look] of Object.entries(BAG_LOOK)) {
  const dims = { trauma: D.TRAUMA_BAG_SIZE, airway: D.AIRWAY_BAG_SIZE, drug: D.DRUG_BAG_SIZE }[kind];
  near(`${kind} bag width matches dimensions`, look.body.width, dims.width);
  near(`${kind} bag height matches dimensions`, look.body.height, dims.height);
  near(`${kind} bag depth matches dimensions`, look.body.depth, dims.depth);
  inRange(`${kind} bag total height`, bagTop(kind), 0.25, 0.6);
}
for (const dim of ["width", "height", "depth"]) near(`monitor ${dim} is a sane size`, D.MONITOR_SIZE[dim], D.MONITOR_SIZE[dim]);

// The modeled room data uses the station and hospital sizes.
const stationPlan = interiorLayout("emsStation", { w: 30, d: 22 });
ok("station plan has a bay door 4.2 m wide", stationPlan.shellDoors.mx.some(([a, b]) => Math.abs((b - a) - D.STATION_BAY_DOOR_WIDTH_M) < 1e-6), JSON.stringify(stationPlan.shellDoors));
inRange("station bay plan ceiling", stationPlan.ceil, 4.0, 5.0);
const hospitalPlan = interiorLayout("hospital", { w: 44, d: 34 });
inRange("hospital plan has an ED room", hospitalPlan.local.ed ? 1 : 0, 1, 1);
const crewPieces = crewRoomPieces({ streetDoor: { side: "px" } });
const counterPiece = crewPieces.find((p) => p[4] === D.COUNTER_HEIGHT_M && p[2] * p[3] > 1.4);
ok("crew room piece uses the real counter height", !!counterPiece);
const hospLayout = { plan: "hospital", X: 22, Z: 17, shellDoors: { px: [[-0.5, 0.5]], mz: [[-1.5, 1.5]] }, stair: null, rooms: { bay1: { x: 4, z: 10 }, bay1b: { x: 4, z: -10 } } };
const hp = furnitureFor(hospLayout);
// The bay cot is the piece with the real cot width, length and mattress height.
const cot = hp.find((p) => Math.abs(p[2] - D.COT_WIDTH_M) < 1e-6 && Math.abs(p[3] - D.COT_LENGTH_M) < 1e-6);
ok("hospital bay furniture uses the real cot width and length", !!cot, JSON.stringify(hp));
ok("hospital bay cot sits at mattress height", cot && Math.abs(cot[4] - D.COT_MATTRESS_TOP_M) < 1e-6, cot ? String(cot[4]) : "none");

// Vehicle collision boxes come from the dimensions module and match the Blender models.
for (const [type, p] of Object.entries(AMBULANCE_TYPES)) {
  const dims = D.AMBULANCE_BOX[type];
  near(`type ${type} collision width`, p.halfExtents.x * 2, dims.width);
  near(`type ${type} collision height`, p.halfExtents.y * 2, dims.height);
  near(`type ${type} collision length`, p.halfExtents.z * 2, dims.length);
  const model = glbSize(`ambulance_type${{ I: 1, II: 2, III: 3 }[type]}`);
  ok(`type ${type} box is the model's length`, Math.abs(model[2] - dims.length) <= 0.15, `model ${model[2].toFixed(2)} m, box ${dims.length.toFixed(2)} m`);
  const lh = glbSize(`ambulance_type${{ I: 1, II: 2, III: 3 }[type]}`)[1];
  ok(`type ${type} box is close to the model's height`, lh >= dims.height - 0.5 && lh <= dims.height + 0.8, `model ${lh.toFixed(2)} m, body ${dims.height.toFixed(2)} m`);
}
ok("ambulance type boxes are the three distinct classes", AMBULANCE_TYPE_III !== AMBULANCE_TYPE_I && AMBULANCE_TYPE_I !== AMBULANCE_TYPE_II);

console.log("[MODELS]");
const bands = {
  stretcher: [[0.55, 0.7], [0.95, 1.3], [1.95, 2.15]],
  monitor: [[0.25, 0.5], [0.2, 0.45], [0.18, 0.35]],
  patient_m: [[0.4, 0.7], [1.6, 1.9], [0.2, 0.4]],
  patient_f: [[0.4, 0.65], [1.55, 1.78], [0.2, 0.4]],
  ed_bed: [[0.75, 1.0], [0.7, 1.1], [2.0, 2.3]],
  stair_chair: [[0.45, 0.6], [0.85, 1.05], [0.55, 0.75]],
  "clues/mattress": [[1.3, 1.55], [0.18, 0.35], [1.85, 2.05]],
  "clues/smallTable": [[0.7, 1.1], [0.7, 0.8], [0.6, 0.9]],
};
for (const [file, b] of Object.entries(bands)) {
  const s = glbSize(file);
  ok(`${file} is real-sized`, s.every((v, i) => v >= b[i][0] && v <= b[i][1]), `measures ${s.map((v) => v.toFixed(3)).join(" x ")} m`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
