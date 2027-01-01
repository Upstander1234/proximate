// verifyLimpUnresponsive.mjs: an unresponsive body hangs and swings loosely when it is
// lifted, turned, carried or set on the cot, using the existing patient pose and carry
// and cot actions. Pure motion and pose checks; no browser and no physiology.
import { readFileSync } from "node:fs";
import { createLimpState, observeLimp, limpPose } from "../sim3d/people/limp.js";
import { patientPose, bodyState, basePose } from "../sim3d/people/pose.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const finite = (p) => [...Object.values(p.a).flat(), ...p.hips, p.lift].every((v) => Number.isFinite(v) && Math.abs(v) < 3.2);
const clone = (p) => JSON.parse(JSON.stringify(p));
const diff = (a, b, j) => Math.max(...[0, 1, 2].map((i) => Math.abs((a.a[j]?.[i] ?? 0) - (b.a[j]?.[i] ?? 0))));

const coma = bodyState({ cons: "coma", rr: 37, spo2: 4, etco2: 108, pain: 8 });
check("coma is the existing unresponsive state", coma.out === true);

// Static: no limp motion added, and out = 0 leaves the pose untouched.
{
  const s = createLimpState();
  for (let i = 0; i < 120; i++) observeLimp(s, { x: 0, y: 0, z: 0, yaw: 0, posture: "supine" }, 1 / 60);
  check("still body stays still", s.motion < 1e-6 && s.jolt < 1e-6, s.motion.toFixed(4));
  const base = patientPose({ posture: "supine", levels: coma, t: 0 });
  const before = JSON.stringify(base);
  limpPose(base, s, { out: 0, posture: "supine" });
  check("out = 0 leaves the existing patient pose unchanged", JSON.stringify(base) === before);
}

// Carried on a cot or stair chair: root moves, the limbs swing and the head lolls.
{
  const s = createLimpState();
  const base = patientPose({ posture: "supine", levels: coma, t: 0 });
  const samples = [];
  for (let i = 0; i < 240; i++) {
    const t = i / 60;
    observeLimp(s, { x: 0, y: Math.sin(t * 3) * 0.08, z: t * 1.3, yaw: Math.sin(t * 2) * 0.25, posture: "supine" }, 1 / 60);
    if (i > 20) samples.push(limpPose(clone(base), s, { out: 1, posture: "supine" }));
  }
  check("carried body registers motion", s.motion > 0.45 && s.energy > 0.4, `${s.motion.toFixed(2)} / ${s.energy.toFixed(2)}`);
  check("a carried body's arms hang and swing", samples.some((p, i) => i && diff(p, samples[i - 1], "UpperArm_L") > 0.002)
    && samples.some((p) => p.a.UpperArm_L[0] > 0.08 && Math.abs(p.a.UpperArm_L[2]) > 0.15));
  check("the elbows trail the upper arms", samples.some((p) => Math.abs(p.a.LowerArm_L[0] - 0.18) > 0.02));
  check("the head lolls to one side and rolls", samples.some((p) => p.a.Head[1] > 0.25 && p.a.Head[2] > 0.08)
    && samples.every((p) => Math.abs(p.a.Head[1] - 0.38) <= 0.14 + 0.05));
  check("the legs follow loosely", samples.some((p) => Math.abs(p.a.Foot_L[0]) > 0.05 || Math.abs(p.a.Thigh_L[2] ?? 0) > 0.02));
  check("all carried poses stay finite", samples.every(finite));
}

// Lifted off the floor onto the cot: a posture change and root jump gives a jolt.
{
  const s = createLimpState();
  for (let i = 0; i < 30; i++) observeLimp(s, { x: 0, y: 0.05, z: 0, yaw: 0, posture: "floorSit" }, 1 / 60);
  const jolt0 = s.jolt;
  observeLimp(s, { x: 0.15, y: 0.8, z: 0.2, yaw: 0.4, posture: "supine" }, 1 / 30);
  check("lifting and placing on the cot adds a jolt", s.jolt > jolt0 + 0.4 && s.jolt > 0.5, s.jolt.toFixed(2));
  check("a lifted body's arms and legs swing more than a still one", (() => {
    const still = createLimpState();
    observeLimp(still, { x: 0, y: 0, z: 0, yaw: 0, posture: "bed" }, 1 / 60);
    const p0 = clone(patientPose({ posture: "bed", levels: coma, t: 0 }));
    const a = limpPose(clone(p0), still, { out: 1, posture: "bed" });
    const b = limpPose(clone(p0), s, { out: 1, posture: "bed" });
    return diff(a, b, "Head") > 0.05 && diff(a, b, "Foot_L") > 0.05;
  })());
}

// Sitting in the stair chair / being lifted in a carry: hanging arms and loose lower legs.
for (const posture of ["chair", "carry", "bedSit", "curbSit"]) {
  const s = createLimpState();
  for (let i = 0; i < 120; i++) observeLimp(s, { x: 0, y: Math.sin(i / 7) * 0.06, z: i / 60 * 0.9, yaw: i / 60 * 0.2, posture }, 1 / 60);
  const base = patientPose({ posture: posture === "chair" || posture === "carry" ? "bedSit" : posture, levels: coma, t: 0 });
  const p = limpPose(clone(base), s, { out: 1, posture });
  check(`${posture}: hanging arms and loose legs`, p.a.UpperArm_L[2] > 0.14 && Math.abs(p.a.Foot_L[0]) > 0.01 && finite(p));
}

// Rigid check: a moved unresponsive body differs from the old fixed pose, while an awake one is not forced limp.
{
  const p = basePose("stand");
  const s = createLimpState();
  for (let i = 0; i < 90; i++) observeLimp(s, { x: i / 60 * 1.2, y: 0.1, z: 0, yaw: 0.3, posture: "supine" }, 1 / 60);
  const moved = limpPose(clone(p), s, { out: 1, posture: "supine" });
  check("limp motion changes the pose a rigid body would keep", diff(p, moved, "UpperArm_L") > 0.03 && diff(p, moved, "Head") > 0.05);
}

const animSrc = readFileSync(new URL("../sim3d/people/peopleAnim.js", import.meta.url), "utf8");
const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const limoSrc = readFileSync(new URL("../sim3d/people/limp.js", import.meta.url), "utf8");
check("the body animation observes root motion and adds limpPose", animSrc.includes("observeLimp(limp") && animSrc.includes("limpPose(pose, limp"));
check("limp motion uses the existing patient pose and out level", animSrc.includes("patientPose({ posture, levels") && animSrc.includes("out: levels.out"));
check("existing cot and stair chair actions still carry the body", callSrc.includes("function lieOnCot()") && callSrc.includes("pt.root.parent = stairChairView.host"));
check("no physiology import in the limp code", !limoSrc.includes("physio/") && !animSrc.includes("physio/"));

console.log(`verifyLimpUnresponsive: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
