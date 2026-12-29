// verifyWorldScale.mjs: one unit is one meter (../world/units.js). Measures the models the 3D
// game draws, straight from the .glb files, against real sizes. Run: node src/scripts/verifyWorldScale.mjs
import { readFileSync } from "node:fs";
import { METERS_PER_UNIT, GRAVITY, EYE_HEIGHT_M, ADULT_HEIGHT_M, CEILING_HEIGHT_M, CURB_HEIGHT_M } from "../world/units.js";
import { CAR_SIZE } from "../sim3d/world/streetRules.js";
import { AMBULANCE_TYPES } from "../sim3d/vehicle/raycastVehicle.js";

let pass = 0, fail = 0;
const ok = (name, cond, note = "") => { if (cond) pass++; else { fail++; console.log(`  FAIL ${name} ${note}`); } };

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
      const m = n.skin != null ? I : world; // a skinned mesh ignores its node's transform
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

/** file -> [width x, height y, length z] ranges in meters. */
const BANDS = {
  // People. Eye height and seat heights assume these.
  patient_m: [[0.4, 0.7], [1.7, 1.85], [0.2, 0.4]], patient_f: [[0.4, 0.65], [1.58, 1.72], [0.2, 0.4]],
  person_a: [[0.4, 0.65], [1.7, 1.82], [0.2, 0.4]], person_b: [[0.35, 0.6], [1.6, 1.72], [0.2, 0.4]],
  player_m: [[0.4, 0.8], [1.7, 1.85], [0.2, 0.65]], player_f: [[0.4, 0.8], [1.6, 1.72], [0.2, 0.65]],
  // Ambulances, with mirrors.
  ambulance_type1: [[2.4, 2.8], [2.7, 3.1], [7, 8]], ambulance_type2: [[2.2, 2.7], [2.6, 3], [5.9, 6.6]], ambulance_type3: [[2.4, 2.8], [2.7, 3], [6.6, 7.5]],
  // Equipment.
  stretcher: [[0.55, 0.65], [0.9, 1.25], [1.95, 2.15]], ed_bed: [[0.75, 1], [0.7, 1.1], [2, 2.3]], stair_chair: [[0.45, 0.6], [0.85, 1.05], [0.55, 0.75]],
  // Small things somebody picks up.
  "clues/syringe": [[0.01, 0.05], [0.005, 0.05], [0.08, 0.16]], "clues/pillBottle": [[0.025, 0.07], [0.06, 0.11], [0.025, 0.07]],
  "clues/phone": [[0.06, 0.09], [0.005, 0.02], [0.13, 0.18]], "clues/spoon": [[0.02, 0.05], [0.005, 0.05], [0.12, 0.2]],
  "clues/inhaler": [[0.025, 0.06], [0.05, 0.1], [0.02, 0.06]],
  // Furniture modeled for the walk-up.
  "clues/mattress": [[1.3, 1.55], [0.18, 0.35], [1.85, 2.05]], "clues/dresser": [[0.4, 0.6], [0.7, 1], [0.8, 1.2]], "clues/smallTable": [[0.7, 1.1], [0.72, 0.78], [0.6, 0.9]],
};

console.log("[UNITS]");
ok("one unit is one meter", METERS_PER_UNIT === 1);
ok("gravity is Earth's", Math.abs(GRAVITY - 9.81) < 0.02);
ok("eye height fits the adult", EYE_HEIGHT_M / ADULT_HEIGHT_M > 0.91 && EYE_HEIGHT_M / ADULT_HEIGHT_M < 0.95);
ok("a ceiling a person fits under", CEILING_HEIGHT_M > ADULT_HEIGHT_M + 0.5 && CEILING_HEIGHT_M < 3.5);
ok("a curb a person steps up", CURB_HEIGHT_M >= 0.1 && CURB_HEIGHT_M <= 0.2);

console.log("[MODELS]");
for (const [file, bands] of Object.entries(BANDS)) {
  const s = glbSize(file);
  ok(file, s.every((v, i) => v >= bands[i][0] - 1e-3 && v <= bands[i][1] + 1e-3), `measures ${s.map((v) => v.toFixed(3)).join(" x ")} m`);
}

console.log("[AMBULANCE BOXES]");
for (const [type, p] of Object.entries(AMBULANCE_TYPES)) {
  const len = glbSize(`ambulance_type${{ I: 1, II: 2, III: 3 }[type]}`)[2], box = 2 * p.halfExtents.z;
  ok(`type ${type} collision box is the model's length`, Math.abs(box - len) <= 0.15, `model ${len.toFixed(2)} m, box ${box.toFixed(2)} m`);
}

console.log("[CARS]");
for (const [kind, c] of Object.entries(CAR_SIZE)) ok(kind, c.len > 4 && c.len < 6.5 && c.w > 1.6 && c.w < 2.2 && c.h > 1.3 && c.h < 2.1);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
