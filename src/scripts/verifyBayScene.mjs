// verifyBayScene: where the receiving bay's bed and people stand (people/bayLayout.js, pure) and what the
// bed model is told to show (equipment/edBedParts.js). Spec: src/assets/equipment/ed_bed.md
import { bayLayout } from "../sim3d/people/bayLayout.js";
import { bedParts, BED_BUILT_H } from "../sim3d/equipment/edBedParts.js";
import { bayStaff, createEdBed, BED_READY_H, BED_LEFT_H } from "../sim3d/call/edBay.js";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${n} ${d}`); } };

check("the model is built at the ready height the bay rules use", BED_BUILT_H === BED_READY_H);
const ready = bedParts(createEdBed({ prepared: true }).state), left = bedParts(createEdBed({ prepared: false }).state);
check("a prepared bay: bed low, rails down, base unscaled", Math.abs(ready.deckY) < 1e-9 && Math.abs(ready.baseScale - 1) < 1e-9 && ready.railL < 0 && ready.railR > 0);
check("an unprepared bay: bed left high, rails up", Math.abs(left.deckY - (BED_LEFT_H - BED_READY_H)) < 1e-9 && left.baseScale > 1 && left.railL === 0 && left.railR === 0);

const full = bayStaff(["team", "resus"], true);
check("full team is four people", full.length === 4, String(full.length));
for (const yaw of [0, 0.7, 2.1, -1.3, Math.PI]) {
  const L = bayLayout({ x: 10, z: -4, yaw }, full);
  check(`yaw ${yaw}: bed sits 1.1 m from the anchor`, Math.abs(Math.hypot(L.bed.x - 10, L.bed.z + 4) - 1.1) < 1e-9);
  let apart = true, off = true, face = true;
  for (let i = 0; i < L.people.length; i++) {
    const p = L.people[i];
    // distance from the bed's own frame: nobody inside its 0.43 m half width and 1.1 m half length
    const dx = p.x - L.bed.x, dz = p.z - L.bed.z, c = Math.cos(yaw), s = Math.sin(yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    if (Math.abs(lx) < 0.55 && Math.abs(lz) < 1.15) off = false;
    for (let j = i + 1; j < L.people.length; j++) if (Math.hypot(p.x - L.people[j].x, p.z - L.people[j].z) < 0.6) apart = false;
    const want = Math.atan2(L.bed.x - p.x, L.bed.z - p.z);
    if (Math.abs(Math.atan2(Math.sin(p.yaw - want), Math.cos(p.yaw - want))) > 1e-9) face = false;
  }
  check(`yaw ${yaw}: nobody stands in the bed`, off);
  check(`yaw ${yaw}: nobody stands inside another person`, apart);
  check(`yaw ${yaw}: everyone faces the bed`, face);
}
check("one nurse when nothing was patched", bayLayout({ x: 0, z: 0, yaw: 0 }, bayStaff([], true)).people.length === 1);
console.log(`verifyBayScene: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
