// bakeClip.mjs: retargets one clip of a CC0 humanoid glb (Quaternius UAL, "Unreal" naming) onto this
// game's rig (public/models/person_a.glb) and writes the joint angles as JSON.
//
//   node tools/anim/bakeClip.mjs <glb> <clipName> <out.js|out.json> [--ground | --hips0] [--lean=r] [--head=r]
//
// Method: direction matching. For each limb the clip's world direction (thigh to calf, calf to foot,
// upper arm to forearm, pelvis to neck) is turned into the angles pose.js uses, in pose.js's own
// order (rz, then rx, then ry), parent frames first. Limb LENGTHS stay the rig's, so a clip built on a
// differently sized skeleton still lands on this one. Twist about a limb's own axis is not
// transferred: the rig has none to give for a hanging limb, and the arms lose forearm roll.
// Root motion is removed; the clip's pelvis height and sway are kept as the hips offset, then the
// lower foot is put back on the floor with legs.js so a stance foot is planted (--ground).
import { writeFileSync } from "node:fs";
import { clipWorld } from "./glbClip.mjs";
import { legPoints, THIGH } from "../../src/sim3d/people/legs.js";

const [glb, clip, out] = process.argv.slice(2);
const STAND_HIP = 0.9;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// 3x3 as rows [[..],[..],[..]]; columns are the frame's axes
const fromAxes = (x, y, z) => [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]];
const T = (m) => [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];
const mm = (a, b) => a.map((r) => [0, 1, 2].map((c) => r[0] * b[0][c] + r[1] * b[1][c] + r[2] * b[2][c]));
const mv = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const RX = (t) => [[1, 0, 0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]];
const RY = (t) => [[Math.cos(t), 0, Math.sin(t)], [0, 1, 0], [-Math.sin(t), 0, Math.cos(t)]];
const RZ = (t) => [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]];
const rot = ([x, y, z]) => mm(RY(y), mm(RX(x), RZ(z)));            // pose.js: v' = ry(rx(rz(v)))
const euler = (M) => [Math.asin(Math.max(-1, Math.min(1, -M[1][2]))), Math.atan2(M[0][2], M[2][2]), Math.atan2(M[1][0], M[1][1])];
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
/** Angles that turn a limb hanging down (0,-1,0) to direction d, no yaw. Right side mirrors x. */
const down = (d, right) => { const x = right ? -d[0] : d[0], t = Math.asin(clamp1(x)), p = Math.atan2(-d[2], -d[1]); return [p, 0, right ? -t : t]; };
const up = (d) => [Math.atan2(d[2], d[1]), 0, -Math.asin(clamp1(d[0]))];

const { frames, duration } = clipWorld(glb, clip);
// A foot's ankle-to-ball line is tipped toes-down even when the sole is flat, because the ankle is
// higher than the ball. This rig's foot has the same tip built in (legs.js ANKLE_H and TOE), so the
// angle that is transferred is the clip's slope minus the clip's own flat-foot slope (its A pose).
const ref = clipWorld(glb, "A_TPose").frames[0].p;
const FLAT = Math.atan2(ref.foot_l[1] - ref.ball_l[1], ref.ball_l[2] - ref.foot_l[2]);
const OURS = Math.atan2(0.085, 0.185);   // this rig's flat foot: ankle above the sole over the toe
console.error(`flat-foot slope: clip ${FLAT.toFixed(3)} rig ${OURS.toFixed(3)}`);
const mean = (k) => frames.reduce((s, f) => s + f.p.pelvis[k], 0) / frames.length;
const mx = mean(0);
const rows = frames.map((fr) => {
  const P = fr.p, o = {};
  // Hips: yaw and roll from the line of the thighs, no pitch (the spine carries the lean).
  const xh = norm(sub(P.thigh_l, P.thigh_r)), zh = norm(cross(xh, [0, 1, 0])), yh = cross(zh, xh);
  const Rh = fromAxes(xh, yh, zh);
  o.Hips = euler(Rh);
  // Chest frame from the shoulders and the pelvis-to-neck line.
  const xc = norm(sub(P.clavicle_l, P.clavicle_r)), yc0 = norm(sub(P.neck_01, P.pelvis));
  const yc = norm(sub(yc0, xc.map((v) => v * dot(yc0, xc)))), zc = cross(xc, yc);
  const Rc = fromAxes(xc, yc, zc), Rs = mm(T(Rh), Rc);
  o.Spine = euler(Rs);
  o.Head = up(mv(T(Rc), norm(sub(P.Head, P.neck_01))));
  for (const [s, k, right] of [["L", "l", false], ["R", "r", true]]) {
    const ua = down(mv(T(Rc), norm(sub(P[`lowerarm_${k}`], P[`upperarm_${k}`]))), right);
    o[`UpperArm_${s}`] = ua;
    const w = mv(T(rot(ua)), mv(T(Rc), norm(sub(P[`hand_${k}`], P[`lowerarm_${k}`]))));
    o[`LowerArm_${s}`] = [Math.atan2(-w[2], -w[1]), 0, 0];
    const th = down(mv(T(Rh), norm(sub(P[`calf_${k}`], P[`thigh_${k}`]))), right);
    o[`Thigh_${s}`] = th;
    const Rth = rot(th), v = mv(T(Rth), mv(T(Rh), norm(sub(P[`foot_${k}`], P[`calf_${k}`]))));
    const sh = Math.atan2(-v[2], -v[1]);
    o[`Shin_${s}`] = [sh, 0, 0];
    const f = mv(T(mm(Rth, RX(sh))), mv(T(Rh), norm(sub(P[`ball_${k}`], P[`foot_${k}`]))));
    o[`Foot_${s}`] = [Math.atan2(-f[1], f[2]) - FLAT, 0, 0];
  }
  // Hips offset: the clip's own pelvis sway, then the lower sole back on the floor.
  const hy = (dy) => ["L", "R"].map((s) => legPoints(STAND_HIP + dy, 0, o[`Thigh_${s}`][0], o[`Shin_${s}`][0], o[`Foot_${s}`][0]).sole);
  // --hips0 keeps the hips where the caller put them (a seated person is placed on the seat by the scene).
  const dy = process.argv.includes("--ground") ? -Math.min(...hy(0)) : process.argv.includes("--hips0") ? 0 : P.pelvis[1] - 0.87;
  o.hipsOffset = [P.pelvis[0] - mx, dy, 0];
  return o;
});
// Ground speed of the clip: how fast the planted foot slides back under the pelvis (the ball of the
// foot within 3 cm of the floor), times the length of the clip. Zero for a clip that does not travel.
const dt = duration / frames.length, sp = [];
frames.forEach((f, i) => { const g = frames[(i + 1) % frames.length];
  for (const k of ["l", "r"]) if (f.p[`ball_${k}`][1] < 0.03 && g.p[`ball_${k}`][1] < 0.03) sp.push(-((g.p[`ball_${k}`][2] - g.p.pelvis[2]) - (f.p[`ball_${k}`][2] - f.p.pelvis[2])) / dt); });
sp.sort((a, b) => a - b);
const speed = sp.length > frames.length / 4 ? sp[Math.floor(sp.length / 2)] : 0;
// Posture offsets (choices, not measurements): a clip's trunk lean and head pitch are re-centered so
// the mean is --lean and --head, keeping the swing about the mean. The clip's own mean reads as a stoop on this rig.
const arg = (n) => { const a = process.argv.find((v) => v.startsWith(`--${n}=`)); return a ? Number(a.split("=")[1]) : null; };
for (const [j, want] of [["Spine", arg("lean")], ["Head", arg("head")]]) if (want !== null) {
  const m = rows.reduce((t, r) => t + r[j][0], 0) / rows.length; rows.forEach((r) => { r[j][0] += want - m; });
}
const JOINTS = ["Hips", "Spine", "Head", "UpperArm_L", "UpperArm_R", "LowerArm_L", "LowerArm_R", "Thigh_L", "Thigh_R", "Shin_L", "Shin_R", "Foot_L", "Foot_R"];
const r3 = (v) => Math.round(v * 1000) / 1000;
const data = { clip, source: glb.split("/").slice(-1)[0], license: "CC0 1.0 (Quaternius, Universal Animation Library)", seconds: +duration.toFixed(3), speedMps: +speed.toFixed(3), cycleM: +(speed * duration).toFixed(3), frames: rows.length,
  joints: Object.fromEntries(JOINTS.map((j) => [j, rows.map((r) => r[j].map(r3))])), hips: rows.map((r) => r.hipsOffset.map(r3)) };
writeFileSync(out, out.endsWith(".js") ? `// Generated by tools/anim/bakeClip.mjs. Do not edit.\nexport default ${JSON.stringify(data)};\n` : JSON.stringify(data));
console.log(`speed ${speed.toFixed(2)} m/s, cycle ${(speed * duration).toFixed(2)} m`);
console.log(`${clip}: ${rows.length} frames, ${duration.toFixed(2)} s -> ${out}`);
