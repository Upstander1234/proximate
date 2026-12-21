// verifyPeoplePose.mjs: the pure pose rules of the 3D people, with no browser.
import { bodyState, patientPose, bystanderPose, kneelPose, kneelSpot, hipHeight, reach, armPoints, STAND_HIP } from "../sim3d/people/pose.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const hands = (p) => ["L", "R"].map((s) => {
  const u = p.a[`UpperArm_${s}`], m = s === "L" ? 1 : -1;
  const h = armPoints([u[0], u[1] * m, u[2] * m], p.a[`LowerArm_${s}`][0]).hand;
  return [h[0] * m, h[1], h[2]];
});
const finite = (p) => [...Object.values(p.a).flat(), ...p.hips, p.lift].every((v) => Number.isFinite(v) && Math.abs(v) < 3.2);

for (const [name, t] of [["chest", [0.07, 0.2, 0.19]], ["face", [0.05, 0.45, 0.17]], ["knee", [0.14, 0.07, 0.42]], ["front", [0.04, -0.02, 0.16]]]) {
  const r = reach("L", t), h = armPoints(r.upper, r.lower[0]).hand, d = Math.hypot(h[0] - t[0], h[1] - t[1], h[2] - t[2]);
  check(`hand reaches the ${name}`, d < 0.07, d.toFixed(3));
}

const well = bodyState({ cons: "awake", rr: 14, spo2: 98, etco2: 38 });
check("well: no distress", !well.dyspnea && !well.panic && !well.cramp && !well.pain);
const panic = bodyState({ cons: "awake", rr: 30, spo2: 99, etco2: 26 });
check("hyperventilating: panic and cramp", panic.panic > 0.9 && panic.cramp > 0.9);
const hypoxic = bodyState({ cons: "awake", rr: 30, spo2: 85, etco2: 45 });
check("hypoxic: short of breath, not panic", hypoxic.dyspnea === 1 && hypoxic.panic === 0);
const coma = bodyState({ cons: "coma", rr: 37, spo2: 4, etco2: 108, pain: 8 });
check("coma: nothing but stillness", coma.out && !coma.dyspnea && !coma.panic && !coma.pain);

for (const posture of ["supine", "bed", "bedSit", "floorSit"]) {
  const still = (t) => JSON.stringify(patientPose({ posture, levels: coma, t, breath: 1 }));
  check(`${posture}: unresponsive does not move`, still(0) === still(3.7));
  for (const levels of [well, panic, hypoxic, coma]) check(`${posture}: angles sane`, finite(patientPose({ posture, levels, t: 2, breath: 1, painAt: "chest" })));
}
const rest = patientPose({ posture: "bedSit", levels: well }), tri = patientPose({ posture: "bedSit", levels: hypoxic });
check("tripod leans forward", tri.a.Spine[0] > (rest.a.Spine?.[0] ?? 0) + 0.3);
check("shoulders heave only when short of breath", patientPose({ posture: "bedSit", levels: hypoxic, breath: 1 }).lift > 0.02
  && patientPose({ posture: "bedSit", levels: well, breath: 1 }).lift === 0);
check("panic brings the hands to the chest", hands(patientPose({ posture: "bedSit", levels: panic })).every((h) => h[1] > 0.12 && Math.abs(h[0]) < 0.17 && h[2] > 0.08));
const sore = { ...well, pain: 1 };
check("pain with no site: hands stay put", JSON.stringify(patientPose({ posture: "bedSit", levels: sore })) === JSON.stringify(rest));
check("pain with a site: a hand goes there", hands(patientPose({ posture: "bedSit", levels: sore, painAt: "chest" }))[1][1] > 0.12);

check("worried bystander raises hands to face at times", Array.from({ length: 160 }, (_, i) => hands(bystanderPose({ t: i / 4, worry: 1 }))[0][1]).some((y) => y > 0.38));
check("calm bystander does not", Array.from({ length: 160 }, (_, i) => hands(bystanderPose({ t: i / 4, worry: 0 }))[0][1]).every((y) => y < 0.15));
for (let t = 0; t < 30; t += 1.3) check("bystander angles sane", finite(bystanderPose({ t, worry: 1, speaking: t % 2 < 1 ? 1 : 0 })));

check("kneel 0 is standing height", Math.abs(kneelPose(0).hips[1]) < 1e-6);
let prev = 0, mono = true, grounded = true;
for (let s = 0; s <= 1.0001; s += 0.05) {
  const p = kneelPose(s);
  mono &&= p.hips[1] <= prev + 0.02; prev = p.hips[1];
  grounded &&= Math.abs(hipHeight(p) - STAND_HIP - p.hips[1]) < 1e-9;
  check(`kneel ${s.toFixed(2)} sane`, finite(p));
}
check("kneel goes down smoothly and stays on the floor", mono && grounded && prev < -0.35, prev.toFixed(2));

const at = { x: 0, z: 0 }, along = { x: 0, z: 1 };
for (const [px, pz] of [[0.55, 0], [-0.55, 0], [0, 0.3], [0.1, -0.2], [0.55, 0.45]]) {
  const s = kneelSpot(at, along, { x: px, z: pz });
  check(`partner not stacked with player at ${px},${pz}`, s.gap >= 0.55, s.gap.toFixed(2));
}
check("partner avoids a wall side", kneelSpot(at, along, null, 0.55, (x) => x > 0.2).x < 0);

console.log(`verifyPeoplePose: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
