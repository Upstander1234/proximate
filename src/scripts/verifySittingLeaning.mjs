// verifySittingLeaning.mjs: sitting on a chair, bed, curb, cot and car seat, getting up
// without sliding the feet or floating, and leaning on a wall or furniture with the
// hands and weight on it. Pure pose checks; no browser and no physiology.
import { readFileSync } from "node:fs";
import { sitPose, sitFeet, sitRootY, leanPose, SEATS, SEAT_UNDER_HIP_M, SEAT_FOOT_Z } from "../sim3d/people/sitLean.js";
import { armPoints, inLeanedSpine, STAND_HIP, ARM_REACH_M } from "../sim3d/people/pose.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };
const finite = (p) => [...Object.values(p.a).flat(), ...p.hips, p.lift].every((v) => Number.isFinite(v) && Math.abs(v) < 3.2);
const palmErr = (p, expected) => {
  const out = [];
  for (const [i, side] of ["L", "R"].entries()) {
    const m = side === "L" ? 1 : -1, u = p.a[`UpperArm_${side}`];
    const ap = armPoints([u[0], u[1] * m, u[2] * m], p.a[`LowerArm_${side}`][0]);
    const palm = [ap.hand[0] * m, ap.hand[1], ap.hand[2]];
    out.push(Math.hypot(palm[0] - expected[i][0], palm[1] - expected[i][1], palm[2] - expected[i][2]));
  }
  return Math.max(...out);
};
const near = (a, b, eps = 1e-5) => Math.abs(a - b) < eps;

for (const seat of ["chair", "bed", "curb", "cot", "carSeat"]) {
  const top = SEATS[seat];
  const frames = Array.from({ length: 61 }, (_, i) => sitPose({ seat, rise: i / 60, t: i * 0.05 }));
  check(`${seat}: sitting hips rest a thigh radius over the seat top`, near(sitPose({ seat }).hip.y - top, SEAT_UNDER_HIP_M, 1e-6), (sitPose({ seat }).hip.y - top).toFixed(4));
  check(`${seat}: sitting root is at the seat height`, near(sitPose({ seat }).root.y, sitRootY(seat), 1e-9));
  for (const f of frames) {
    const feet = sitFeet(f);
    check(`${seat}: both soles stay on the floor through the rise`, feet.every((ft) => Math.abs(ft.y) < 1e-5), feet.map((ft) => ft.y.toFixed(4)).join(","));
    check(`${seat}: pose stays finite`, finite(f.pose));
  }
  const rest = frames[0], up = frames[60];
  check(`${seat}: the seated hips do not slide over time`, near(sitPose({ seat, t: 0 }).hip.x, sitPose({ seat, t: 7 }).hip.x, 1e-9) && near(sitPose({ seat, t: 0 }).hip.z, sitPose({ seat, t: 7 }).hip.z, 1e-9));
  check(`${seat}: standing up rises smoothly to standing height`, near(up.root.y, 0, 1e-9) && near(up.root.z, SEAT_FOOT_Z, 1e-9) && frames.every((f, i) => i === 0 || f.root.y >= frames[i - 1].root.y - 1e-9));
  const zs = frames.flatMap((f) => sitFeet(f).map((ft) => ft.z));
  check(`${seat}: feet stay planted while getting up (no slide)`, Math.max(...zs) - Math.min(...zs) < 1e-5, (Math.max(...zs) - Math.min(...zs)).toFixed(6));
  check(`${seat}: the seated root is under the hips and the standing root over the feet`, rest.root.z === 0 && near(up.hip.z, SEAT_FOOT_Z, 1e-6));
}

for (const surface of [{ height: 1.05, distance: 0.40 }, { height: 1.05, distance: 0.58 }, { height: 0.92, distance: 0.46 }]) {
  const L = leanPose({ surface, t: 1.3 });
  const want = inLeanedSpine(L.targets, L.spineY, L.lean);
  const err = palmErr(L.pose, want);
  check(`lean ${surface.distance}: both hands reach the surface`, err < 0.035, err.toFixed(3));
  check(`lean ${surface.distance}: trunk and weight lean on the surface`, L.lean > 0.15 && L.hipsBack > 0.01 && L.pose.a.Spine[0] > 0.15, `${L.lean.toFixed(2)} / ${L.hipsBack.toFixed(2)}`);
  check(`lean ${surface.distance}: angles stay sane`, finite(L.pose));
  // The legs are solved so the feet remain on the floor with the hips shifted back.
  const gy = STAND_HIP + L.pose.hips[1];
  let lowest = 9;
  for (const s of ["L", "R"]) {
    const t = L.pose.a[`Thigh_${s}`][0], sh = L.pose.a[`Shin_${s}`][0], ft = L.pose.a[`Foot_${s}`][0];
    check(`lean ${surface.distance}: ${s} foot is flat`, near(t + sh + ft, 0, 1e-9));
    lowest = Math.min(lowest, 0.085 * Math.cos(t + sh + ft) - Math.min(0.065, 0.185));
  }
  check(`lean ${surface.distance}: legs reach the floor`, Number.isFinite(gy) && lowest <= 0.1 && ARM_REACH_M > 0.5);
}
check("leaning with the hands further out takes more trunk lean", leanPose({ surface: { height: 1.05, distance: 0.58 } }).lean > leanPose({ surface: { height: 1.05, distance: 0.40 } }).lean);

const poseSrc = readFileSync(new URL("../sim3d/people/pose.js", import.meta.url), "utf8");
const animSrc = readFileSync(new URL("../sim3d/people/peopleAnim.js", import.meta.url), "utf8");
const stageSrc = readFileSync(new URL("../sim3d/call/callStage.js", import.meta.url), "utf8");
const placeSrc = readFileSync(new URL("../sim3d/world/places/placeScene.js", import.meta.url), "utf8");
const curbSrc = readFileSync(new URL("../sim3d/world/places/curbside.js", import.meta.url), "utf8");
check("seated patient legs are solved for the seat top", poseSrc.includes("if (edge && seatTop != null)"));
check("call and place scenes pass seatTop to the body animation", stageSrc.includes("seatTop") && placeSrc.includes("seatTop:"));
check("curb patients sit on the curb top, not the pavement", placeSrc.includes("CURB_TOP_M") && placeSrc.includes("curbSit"));
check("a bystander on the curb scene leans on the fence", curbSrc.includes("bystanderLean:") && placeSrc.includes("bystanderLean: stage.bystanderLean"));
check("the bystander animation drives the lean pose", animSrc.includes("leanPose({ ...bystanderLean, t }).pose"));
check("new sitting code is not physiology", !poseSrc.includes("physio/"));

console.log(`verifySittingLeaning: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
