// verifyAutoDriver.mjs: the partner's driving (src/sim3d/vehicle/autoDriver.js),
// in closed loop against a kinematic stand-in for the vehicle, so it runs in Node
// with no physics engine. The stand-in is deliberately crude: it proves the
// controller tracks a path and paces itself, not that the ambulance handles right
// (that is verifyVehicle.mjs, which drives the real Havok model).
//   node src/scripts/verifyAutoDriver.mjs
import { createAutoDriver } from "../sim3d/vehicle/autoDriver.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// A polyline in the shape traffic.js's tripPolyline returns: points with their
// cumulative arc length, in map coordinates (map x is Babylon x, map y is Babylon z).
function polyOf(points) {
  const pts = [];
  let s = 0;
  points.forEach(([x, y], i) => {
    if (i) s += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
    pts.push({ x, y, s });
  });
  return { pts, len: s, controls: [], edgeStart: [] };
}
const straight = (len = 200, step = 2) => polyOf(Array.from({ length: Math.floor(len / step) + 1 }, (_, i) => [0, i * step]));

/** An L: north, a rounded corner of radius R, then east. */
function corner(leg = 80, R = 12, step = 2) {
  const p = [];
  for (let y = 0; y <= leg - R; y += step) p.push([0, y]);
  for (let a = 0; a <= 90; a += 6) {
    const r = (a * Math.PI) / 180;
    p.push([R - R * Math.cos(r), leg - R + R * Math.sin(r)]);
  }
  for (let x = R; x <= leg; x += step) p.push([x, leg]);
  return polyOf(p);
}

// Wheelbase and limits are stand-ins for the real force model, chosen so this runs
// in Node; the accelerations are roughly what the Type III manages.
const WHEELBASE = 4.0, MAX_STEER = 0.6, DT = 1 / 60;

function drive(poly, { seconds = 30, start = { x: 0, z: 0, yaw: 0 }, opts = {}, onStep = null } = {}) {
  let speed = 0;
  const pose = { ...start };
  const veh = { input: { steer: 0, throttle: 0, brake: 0, reverse: false, analogSteer: false }, forwardSpeed: () => speed };
  const keys = Object.keys(veh.input).join(",");
  const ad = createAutoDriver(veh, { poly, ...opts });
  const trace = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    ad.update(DT, pose);
    const steerAngle = veh.input.steer * MAX_STEER;
    const accel = veh.input.throttle * 2.2 - veh.input.brake * 4.0;
    speed = Math.max(0, speed + accel * DT);
    pose.yaw += (speed / WHEELBASE) * Math.tan(steerAngle) * DT;
    pose.x += Math.sin(pose.yaw) * speed * DT;
    pose.z += Math.cos(pose.yaw) * speed * DT;
    const row = { t: i * DT, speed, x: pose.x, z: pose.z, cross: Math.abs(ad.state.crossTrack), signed: ad.state.crossTrack };
    trace.push(row);
    onStep?.(row, ad, veh);
  }
  return { ad, veh, pose, speed, trace, keys, travelled: pose.z, keysNow: () => Object.keys(veh.input).join(",") };
}

// 1. It holds a straight line.
{
  const r = drive(straight(), { seconds: 30 });
  const worst = Math.max(...r.trace.map((x) => x.cross));
  const dist = Math.hypot(r.pose.x, r.pose.z);
  check("holds a straight line", worst < 0.35 && dist > 100, `${dist.toFixed(0)} m travelled, worst offset ${worst.toFixed(3)} m`);
}

// 2. It holds the speed it was given.
let straightSpeed = 0;
{
  const r = drive(straight(400), { seconds: 30, opts: { speedLimitMps: 13.4 } });
  const window = r.trace.filter((x) => x.t >= 15 && x.t <= 25).map((x) => x.speed);
  straightSpeed = window.reduce((a, b) => a + b, 0) / window.length;
  const off = Math.max(...window.map((v) => Math.abs(v - 13.4)));
  check("holds its speed", off < 1.5, `mean ${straightSpeed.toFixed(2)} m/s, worst error ${off.toFixed(2)}`);
}

// 3. Starting off the line, it comes back and stays back.
{
  const r = drive(straight(400), { seconds: 30, start: { x: 2.5, z: 0, yaw: 0 } });
  const back = r.trace.find((x) => x.cross < 0.3);
  const after = back ? r.trace.filter((x) => x.t > back.t) : [];
  const worstAfter = after.length ? Math.max(...after.map((x) => x.cross)) : Infinity;
  // It starts to the right of the line, which reads negative; an overshoot would
  // carry it to the other side, so the overshoot is the largest positive offset.
  const overshoot = Math.max(...r.trace.map((x) => x.signed));
  check("recovers to the center line", !!back && back.z < 60, back ? `back on line after ${back.z.toFixed(0)} m` : "never recovered");
  check("and stays there without weaving", worstAfter < 0.4 && overshoot < 1.0,
    `worst after ${worstAfter.toFixed(2)} m, overshoot ${overshoot.toFixed(2)} m`);
}

// 4 and 5. A 90 degree corner, taken slower than the straight.
{
  const poly = corner();
  let minNear = Infinity;
  const r = drive(poly, { seconds: 40, onStep: (row, ad) => {
    if (ad.state.s > poly.len - 1 || ad.state.done) return;
    const toCorner = 68 - ad.state.s;      // the corner starts 68 m along
    if (toCorner > 0 && toCorner < 20) minNear = Math.min(minNear, row.speed);
  } });
  const worst = Math.max(...r.trace.map((x) => x.cross));
  check("takes a 90 degree corner on the line", worst < 1.2, `worst offset ${worst.toFixed(2)} m`);
  check("slows for the corner", minNear <= straightSpeed - 2,
    `${minNear.toFixed(1)} m/s into the corner against ${straightSpeed.toFixed(1)} m/s straight`);
}

// 6. It stops where the route ends.
{
  const poly = straight(120);
  const r = drive(poly, { seconds: 40 });
  check("reaches the end and stops", r.ad.isDone() && r.speed < 0.5,
    `stopped ${(poly.len - r.ad.state.s).toFixed(1)} m from the end at ${r.speed.toFixed(2)} m/s`);
  check("stops within a truck length of the end", poly.len - r.ad.state.s < 8, `${(poly.len - r.ad.state.s).toFixed(1)} m short`);
  check("and keeps the brake on", r.veh.input.brake === 1 && r.veh.input.throttle === 0);
}

// 7. The player can stop it and start it again.
{
  let stoppedAt = null, resumedAt = null, lowAt = null, highAt = null;
  drive(straight(600), { seconds: 40, onStep: (row, ad) => {
    if (row.t >= 12 && stoppedAt === null) { ad.stop(); stoppedAt = row.t; }
    if (stoppedAt !== null && lowAt === null && row.speed < 0.3) lowAt = row.t;
    if (lowAt !== null && resumedAt === null) { ad.resume(); resumedAt = row.t; }
    if (resumedAt !== null && highAt === null && row.speed > 5) highAt = row.t;
  } });
  check("stop brings it to a halt", lowAt !== null && lowAt - stoppedAt < 6, `${(lowAt - stoppedAt).toFixed(1)} s to stop`);
  check("resume gets it going again", highAt !== null && highAt - resumedAt < 8, `${(highAt - resumedAt).toFixed(1)} s to 5 m/s`);
}

// 8. It touches nothing but the four driving inputs.
{
  const r = drive(straight(), { seconds: 10 });
  check("writes only the driving inputs", r.keysNow() === r.keys && r.veh.input.reverse === false, r.keysNow());
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
