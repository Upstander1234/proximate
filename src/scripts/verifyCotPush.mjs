// verifyCotPush.mjs: how the cot follows the hands on it (equipment/cotPush.js).
// Run: node src/scripts/verifyCotPush.mjs
import { createCotPush, cotPace, corners, gripSpots, helperSpots, offCot, overlapsBox, roundCot, COT_LEN, COT_WID, HOLD_M } from "../sim3d/equipment/cotPush.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const DT = 1 / 60;
const near = (a, b, t = 0.02) => Math.abs(a - b) <= t;

/** Walk for `secs` looking along `yaw`, moving at `vx, vz`. */
function walk(push, player, secs, { yaw = player.yaw, vx = 0, vz = 0, pace = cotPace() } = {}) {
  let r;
  for (let i = 0; i < secs / DT; i++) {
    const from = { x: player.x, z: player.z };
    r = push.step(DT, { x: from.x + vx * DT, z: from.z + vz * DT, yaw }, from, pace);
    Object.assign(player, r.player, { yaw });
  }
  return r;
}
const held = (blocked = () => false, cot = { x: 0, z: HOLD_M, yaw: 0 }, player = { x: 0, z: 0, yaw: 0 }) => {
  const push = createCotPush({ blocked });
  push.grab(cot, player);
  return { push, player };
};

{ // pushing straight
  const { push, player } = held();
  const r = walk(push, player, 2, { vz: 1.4 });
  check("it goes ahead of the person pushing", near(r.cot.x, 0) && near(r.cot.z, player.z + HOLD_M) && near(player.z, 2.8), `cot z ${r.cot.z.toFixed(2)}`);
}
{ // it comes round, it does not snap
  const { push, player } = held();
  const one = walk(push, player, DT, { yaw: Math.PI });
  check("a quick look behind does not swing it round in one frame", Math.abs(one.cot.yaw) < 0.05 && near(one.cot.z, HOLD_M, 0.1), `yaw ${one.cot.yaw.toFixed(3)}`);
  const half = walk(push, player, 0.5, { yaw: Math.PI });
  check("it turns at the pace one person can manage", near(Math.abs(half.cot.yaw), cotPace().turn * 0.5, 0.1), `yaw ${half.cot.yaw.toFixed(2)}`);
  const done = walk(push, player, 3, { yaw: Math.PI });
  check("and ends up where they face", near(Math.abs(done.cot.yaw), Math.PI) && near(done.cot.z, -HOLD_M));
  check("a loaded cot is slower to turn and to walk", cotPace({ loaded: true }).turn < cotPace().turn && cotPace({ loaded: true }).mps < cotPace().mps);
}
{ // taking hold from the side or the head end does not jump it
  const push = createCotPush({ blocked: () => false });
  push.grab({ x: 1.5, z: 0, yaw: 0 }, { x: 0, z: 0, yaw: 0 });
  const r = push.step(DT, { x: 0, z: 0, yaw: 0 }, { x: 0, z: 0 });
  check("taken from the side it stays put and comes round", Math.hypot(r.cot.x - 1.5, r.cot.z) < 0.15, `${r.cot.x.toFixed(2)}, ${r.cot.z.toFixed(2)}`);
  const head = createCotPush({ blocked: () => false });
  head.grab({ x: 0, z: HOLD_M, yaw: Math.PI }, { x: 0, z: 0, yaw: 0 });
  check("taken by the head end it is not spun end for end", near(Math.abs(head.step(DT, { x: 0, z: 0, yaw: 0 }, { x: 0, z: 0 }).cot.yaw), Math.PI));
}
{ // a wall across the way at z = 4
  const wall = (pose) => corners(pose).some((c) => c.z > 4);
  const { push, player } = held(wall);
  const r = walk(push, player, 5, { vz: 1.4 });
  const front = Math.max(...corners(r.cot).map((c) => c.z));
  check("a wall stops the cot with its far end short of it", front <= 4 && front > 3.9, `front ${front.toFixed(2)}`);
  check("and holds the person behind it", near(player.z, 4 - COT_LEN / 2 - HOLD_M, 0.05), `player z ${player.z.toFixed(2)}`);
  const at = player.z;
  walk(push, player, 1, { vz: -1.4 });
  check("who can always back away and pull it", near(player.z, at - 1.4, 0.05), `player z ${player.z.toFixed(2)}`);
  walk(push, player, 1, { vz: 1.4 });
  const x0 = player.x;
  walk(push, player, 1, { vx: 1, vz: 1 });
  check("and slide along the wall", player.x - x0 > 0.9 && player.z <= 4 - COT_LEN / 2 - HOLD_M + 0.01, `x ${player.x.toFixed(2)} z ${player.z.toFixed(2)}`);
}
{ // turning into a wall beside it
  const beside = (pose) => corners(pose).some((c) => c.x > 0.6);
  const { push, player } = held(beside);
  const r = walk(push, player, 3, { yaw: Math.PI / 2 });
  check("it will not turn through a wall beside it", Math.max(...corners(r.cot).map((c) => c.x)) <= 0.6, `yaw ${r.cot.yaw.toFixed(2)}`);
}
{ // left somewhere it overlaps something
  const { push, player } = held(() => true);
  walk(push, player, 1, { vz: -1 });
  check("a cot already inside something can still be dragged out", near(player.z, -1, 0.05), `player z ${player.z.toFixed(2)}`);
}
{ // the ambulance, as a flat box
  const truck = { x: 0, z: 0, yaw: 0, halfLen: 3.5, halfWid: 1.2 };
  check("the cot cannot be inside the ambulance", overlapsBox({ x: 0, z: -4, yaw: 0 }, truck) === true);
  check("it can stand clear behind it", overlapsBox({ x: 0, z: -4.9, yaw: 0 }, truck) === false);
  check("and clear beside it", overlapsBox({ x: 1.6, z: 0, yaw: 0 }, truck) === false && overlapsBox({ x: 1.6, z: 0, yaw: Math.PI / 2 }, truck) === true);
}

{ // a second person on the other end
  const cot = { x: 0, z: HOLD_M, yaw: 0 }, spots = helperSpots(cot, { x: 0, z: 0 });
  check("they stand past the far end, not the one in your hands", near(spots[0].x, 0) && spots[0].z > cot.z + COT_LEN / 2, `${spots[0].z.toFixed(2)}`);
  check("with both hands on that end", spots[0].hands.length === 2 && spots[0].hands.every((h) => near(h.z, cot.z + COT_LEN / 2)) && near(Math.abs(spots[0].hands[0].x - spots[0].hands[1].x), 0.4));
  check("or beside it on either side when the end is up against something", spots.length === 3 && spots[1].x * spots[2].x < 0 && Math.abs(spots[1].x) > 0.29 && spots[1].z < cot.z + COT_LEN / 2);
  check("the same end whichever way the model faces", near(helperSpots({ ...cot, yaw: Math.PI }, { x: 0, z: 0 })[0].z, spots[0].z));
  const help = cotPace({ helper: true, loaded: true }), alone = cotPace({ loaded: true });
  check("two people turn it and roll it faster than one", help.turn > alone.turn && help.mps > alone.mps && cotPace({ helper: true }).mps > cotPace().mps);
  const straight = { x: 2, z: HOLD_M }, far = { x: -2, z: HOLD_M };
  const via = roundCot(cot, straight, far);
  check("they walk round the cot, not through it", via !== far && !overlapsBox({ x: via.x, z: via.z, yaw: 0 }, { ...cot, halfLen: COT_LEN / 2, halfWid: 0.29 }, 0.05, 0.05), `${via.x.toFixed(2)}, ${via.z.toFixed(2)}`);
  // From anywhere round it, following those points ends at the far end without crossing the cot.
  const inside = (p) => overlapsBox({ x: p.x, z: p.z, yaw: 0 }, { ...cot, halfLen: COT_LEN / 2, halfWid: 0.29 }, 0.02, 0.02);
  const bad = [];
  for (let a = 0; a < 360; a += 15) {
    const p = { x: Math.sin(a * Math.PI / 180) * 2, z: cot.z + Math.cos(a * Math.PI / 180) * 2 }, start = `${a}`;
    let through = false;
    for (let i = 0; i < 400; i++) {
      const to = roundCot(cot, p, spots[0]), d = Math.hypot(to.x - p.x, to.z - p.z), k = Math.min(1, 0.05 / (d || 1));
      p.x += (to.x - p.x) * k; p.z += (to.z - p.z) * k;
      through ||= inside(p);
    }
    if (through || Math.hypot(p.x - spots[0].x, p.z - spots[0].z) > 0.05) bad.push(start);
  }
  check("from anywhere round it they get to the far end without crossing it", bad.length === 0, bad.join(" "));
  const clear = { x: 2, z: 5 };
  check("and straight there when it is not in the way", roundCot(cot, straight, clear) === clear);
}

{
  // The hands on the frame: left then right, on the cot however it is turned, and beside it for gear.
  const rightOf = (p, h) => h.x * Math.cos(p.yaw) - h.z * Math.sin(p.yaw);
  let onFrame = true, uncrossed = true;
  for (let i = 0; i < 8; i++) {
    const yaw = (i * Math.PI) / 4 + 0.2, f = { x: Math.sin(yaw), z: Math.cos(yaw) };
    const cot = { x: 0, z: 0, yaw }, player = { x: -f.x * HOLD_M, z: -f.z * HOLD_M, yaw };
    const g = gripSpots(cot, player);
    onFrame &&= g.rail === null && g.hands.every((h) => near(h.x * f.x + h.z * f.z, -COT_LEN / 2) && Math.abs(h.x * f.z - h.z * f.x) < COT_WID / 2);
    uncrossed &&= rightOf(player, g.hands[0]) < rightOf(player, g.hands[1]);
  }
  check("the hands are on the near end of a cot turned any way", onFrame);
  check("left hand on the left, right on the right", uncrossed);
  const cot = { x: 0, z: 0, yaw: 0 };
  const beside = gripSpots(cot, { x: 0.8, z: 0.1, yaw: -Math.PI / 2 });
  check("from the side they take that rail", beside.rail === "L" && beside.hands.every((h) => near(h.x, COT_WID / 2))
    && rightOf({ yaw: -Math.PI / 2 }, beside.hands[0]) < rightOf({ yaw: -Math.PI / 2 }, beside.hands[1]));
  check("no hands on a cot behind your back", gripSpots(cot, { x: 0, z: -HOLD_M, yaw: Math.PI }) === null);
  const moved = offCot(cot, { x: 0.1, z: 0.2 }, { x: -1, z: 0 });
  check("gear put down on the cot goes beside it, on your side", moved.x <= -(COT_WID / 2 + 0.3) && near(moved.z, 0.2));
  const free = { x: 1.5, z: 0 };
  check("and stays where it is when clear", offCot(cot, free, { x: 2, z: 0 }) === free);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
