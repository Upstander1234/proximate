// verifyInteriorLayouts.mjs: the floor plans in src/sim3d/world/interiors.js.
// A plan is only worth building if the player can walk it: every room anchor has
// to be reachable on foot from the street, through the door gaps, and nothing may
// stand outside the footprint. Pure logic, no browser.
//
// Two-sided: the same flood fill must FAIL to reach a room once its doorway is
// filled in, or the check would pass on a plan with no walls at all.
import { interiorLayout, INTERIOR_PLANS, WALL_T, DOOR_W, FLOOR_H, CEILING_H, RISER, TREAD, STAIR_W, STAIR_STEPS, STAIR_RUN, HEADROOM, flightHeight, stairPlan, stairHole, slabPieces, stairSurface, stairZ } from "../sim3d/world/interiors.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const CELL = 0.2;          // grid step, well under a 0.9 m doorway
const PAD = 1.5;           // meters of open ground kept around the footprint

/** Walls of the shell, as the same {axis, fixed, a, b, gaps} the plans use. */
function shellWalls(L) {
  const { X, Z, shellDoors: d } = L;
  return [
    { axis: "z", fixed: X, a: -Z, b: Z, gaps: d.px },
    { axis: "z", fixed: -X, a: -Z, b: Z, gaps: d.mx },
    { axis: "x", fixed: Z, a: -X, b: X, gaps: d.pz },
    { axis: "x", fixed: -Z, a: -X, b: X, gaps: d.mz },
  ];
}

/** Solid spans of a wall: [a, b] with the door gaps taken out. */
function spans(w) {
  const sorted = [...(w.gaps ?? [])].sort((p, q) => p[0] - q[0]);
  const out = [];
  let s = w.a;
  for (const [g0, g1] of sorted) {
    if (g0 > s) out.push([s, g0]);
    s = Math.max(s, g1);
  }
  if (w.b > s) out.push([s, w.b]);
  return out;
}

function grid(L, walls) {
  const x0 = -L.X - PAD, z0 = -L.Z - PAD;
  const nx = Math.ceil((2 * L.X + 2 * PAD) / CELL), nz = Math.ceil((2 * L.Z + 2 * PAD) / CELL);
  const solid = new Uint8Array(nx * nz);
  const ix = (x) => Math.round((x - x0) / CELL), iz = (z) => Math.round((z - z0) / CELL);
  for (const w of walls) {
    // A half wall or a counter is something the player steps around, not through,
    // so every wall in a plan blocks the floor.
    for (const [s0, s1] of spans(w)) {
      const lo = w.fixed - WALL_T / 2, hi = w.fixed + WALL_T / 2;
      for (let a = s0; a <= s1; a += CELL / 2) {
        for (let f = lo; f <= hi; f += CELL / 2) {
          const px = w.axis === "x" ? a : f, pz = w.axis === "x" ? f : a;
          const i = ix(px), j = iz(pz);
          if (i >= 0 && i < nx && j >= 0 && j < nz) solid[j * nx + i] = 1;
        }
      }
    }
  }
  return { solid, nx, nz, ix, iz };
}

/** Flood fill from the street, outside the front door. */
function reachable(L, walls) {
  const g = grid(L, walls);
  const seen = new Uint8Array(g.nx * g.nz);
  const start = g.iz(0) * g.nx + g.ix(L.X + PAD / 2);
  if (g.solid[start]) return { ...g, seen };
  const q = [start];
  seen[start] = 1;
  while (q.length) {
    const c = q.pop(), i = c % g.nx, j = (c - i) / g.nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.nz) continue;
      const k = nj * g.nx + ni;
      if (seen[k] || g.solid[k]) continue;
      seen[k] = 1; q.push(k);
    }
  }
  return { ...g, seen };
}
const at = (r, p) => !!r.seen[r.iz(p.z) * r.nx + r.ix(p.x)];

// The footprints the slice map and the city fill actually draw, plus a small and
// a large one of each kind, so a plan cannot be tuned to one size.
const CASES = [
  ["house", { w: 12, d: 10 }], ["house", { w: 9, d: 8 }], ["house", { w: 16, d: 13 }],
  ["business", { w: 22, d: 16 }], ["business", { w: 16, d: 12 }],
  ["shop", { w: 6, d: 10 }], ["corner store", { w: 14, d: 12 }],
  ["counter", { w: 19, d: 16 }], ["market", { w: 50, d: 90 }], ["crewRoom", { w: 22, d: 16 }],
  ["hospital", { w: 70, d: 45 }], ["hospital", { w: 50, d: 34 }],
  ["emsStation", { w: 30, d: 22 }], ["fireStation", { w: 34, d: 24 }],
  ["school", { w: 60, d: 40 }], ["police", { w: 26, d: 20 }], ["apartment", { w: 24, d: 18 }],
  ["quarters", { w: 24, d: 34 }],
  ["careHome", { w: 30.9, d: 14.5 }],
  ["restaurant", { w: 16, d: 13 }],
  ["office", { w: 16, d: 13 }],
];

for (const [type, fp] of CASES) {
  const L = interiorLayout(type, fp);
  const walls = [...shellWalls(L), ...L.walls];
  const tag = `${type} ${fp.w}x${fp.d}`;

  // Nothing outside the footprint, and every gap inside its own wall.
  let inside = true, gapsOk = true, wide = true;
  for (const w of L.walls) {
    const lim = w.axis === "x" ? L.X : L.Z, cross = w.axis === "x" ? L.Z : L.X;
    if (Math.min(w.a, w.b) < -lim - 1e-6 || Math.max(w.a, w.b) > lim + 1e-6) inside = false;
    if (Math.abs(w.fixed) > cross + 1e-6) inside = false;
    for (const [g0, g1] of w.gaps ?? []) {
      if (g0 < Math.min(w.a, w.b) - 1e-6 || g1 > Math.max(w.a, w.b) + 1e-6) gapsOk = false;
      if (g1 - g0 < DOOR_W - 1e-6) wide = false;
    }
  }
  check(`${tag}: every wall is inside the footprint`, inside);
  check(`${tag}: every doorway is in its own wall`, gapsOk);
  check(`${tag}: no doorway is narrower than a door`, wide);

  const r = reachable(L, walls);
  const unreached = Object.entries(L.rooms).filter(([, p]) => !at(r, p)).map(([k]) => k);
  check(`${tag}: every room is reachable from the street`, unreached.length === 0, unreached.join(", "));

  // Two-sided: with only the street door open, bricking up one interior doorway
  // must put a room out of reach. (A building with a second way in, like the
  // hospital's ambulance entrance or the station's bay door, would otherwise hide
  // a sealed doorway behind the other door.)
  // (The player's station has its street door on the -x side, beside the bay.)
  const front = (side) => (side !== L.streetDoor.side ? [] : L.shellDoors[side].filter(([g0, g1]) => Math.abs((g0 + g1) / 2 - L.streetDoor.at) < 1e-9));
  const oneWayIn = [{ axis: "z", fixed: L.X, a: -L.Z, b: L.Z, gaps: front("px") },
    { axis: "z", fixed: -L.X, a: -L.Z, b: L.Z, gaps: front("mx") },
    { axis: "x", fixed: L.Z, a: -L.X, b: L.X, gaps: front("pz") },
    { axis: "x", fixed: -L.Z, a: -L.X, b: L.X, gaps: front("mz") }, ...L.walls];
  const doored = L.walls.filter((w) => (w.gaps ?? []).length);
  if (doored.length) {
    const r1 = reachable(L, oneWayIn);
    const bricked = oneWayIn.map((w) => (w === doored[0] ? { ...w, gaps: [] } : w));
    const r2 = reachable(L, bricked);
    const lost = Object.entries(L.rooms).filter(([, p]) => at(r1, p) && !at(r2, p));
    check(`${tag}: bricking up a doorway shuts a room off`, lost.length > 0, lost.map(([k]) => k).join(", "));
  }
}

// ---- Stairs: a building above one floor gets a flight that fits the plan, meets the code limits, and
// can be walked to from the street.
const area = (rs) => rs.reduce((a, r) => a + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
check("riser is within the code limit (7 in) and the flight climbs exactly one floor", RISER <= 0.178 + 1e-9 && Math.abs(STAIR_STEPS * RISER - FLOOR_H) < 1e-9, `${(RISER * 100).toFixed(1)} cm x ${STAIR_STEPS}`);
check("tread and width meet the code (11 in, 44 in)", TREAD >= 0.279 - 1e-9 && STAIR_W >= 1.12);
check("a flight is long enough to climb a floor at that tread", Math.abs(STAIR_RUN - STAIR_STEPS * TREAD) < 1e-9);
for (const [type, fp, floors] of [["hospital", { w: 70, d: 45 }, 4], ["hospital", { w: 50, d: 34 }, 3], ["emsStation", { w: 30, d: 22 }, 2],
  ["fireStation", { w: 34, d: 24 }, 2], ["school", { w: 60, d: 40 }, 2], ["police", { w: 26, d: 20 }, 2], ["apartment", { w: 24, d: 18 }, 3],
  ["house", { w: 12, d: 10 }, 2], ["house", { w: 9, d: 8 }, 2], ["business", { w: 22, d: 16 }, 2]]) {
  const L = interiorLayout(type, fp, floors), tag = `${type} ${fp.w}x${fp.d} x${floors}`;
  const st = L.stair;
  // A station's apparatus bay is open to the roof under a full height door, so it has no upper floor.
  if (type === "emsStation" || type === "fireStation") { check(`${tag}: the bay door clears an ambulance, and no floor cuts across it`, !st && L.bayDoorH > 3.5 && L.ceil >= L.bayDoorH); continue; }
  if (!st) { check(`${tag}: no stair only where no free wall run holds one`, type === "house" || 2 * L.Z < STAIR_RUN + 2.4, `d=${fp.d}`); continue; }
  check(`${tag}: the stair is inside the footprint`, st.x0 >= -L.X && st.x1 <= L.X && Math.min(st.zTop, st.zFoot) >= -L.Z && Math.max(st.zTop, st.zFoot) <= L.Z);
  const t = WALL_T / 2;
  const inWall = L.walls.some((w) => (w.axis === "x"
    ? w.fixed + t > Math.min(st.zTop, st.zFoot) && w.fixed - t < Math.max(st.zTop, st.zFoot) && w.a < st.x1 && w.b > st.x0
    : w.fixed + t > st.x0 && w.fixed - t < st.x1 && w.a < Math.max(st.zTop, st.zFoot) && w.b > Math.min(st.zTop, st.zFoot)));
  check(`${tag}: the stair stands in no partition`, !inWall);
  // The foot, one step in front of the first riser, must be walkable from the street.
  const walls = [...shellWalls(L), ...L.walls];
  const r = reachable(L, walls);
  // The foot, from the open side of the first riser or straight ahead of it.
  const feet = [{ x: st.x0 - 0.4, z: stairZ(st, 0.3) }, { x: st.x1 + 0.4, z: stairZ(st, 0.3) }, { x: (st.x0 + st.x1) / 2, z: stairZ(st, -0.6) }];
  check(`${tag}: the foot of the stair is reachable from the street`, feet.some((p) => at(r, p)));
  // A stair must leave every street door a clear way in.
  const doorBlocked = [[L.shellDoors.px, "x", L.X], [L.shellDoors.mx, "x", -L.X]].some(([gs, , wx]) => gs.some(([g0, g1]) => (wx > 0 ? st.x1 + 0.6 > L.X - 1.2 : st.x0 - 0.6 < -L.X + 1.2) && Math.max(st.zTop, st.zFoot) + 0.6 > g0 && Math.min(st.zTop, st.zFoot) - 0.6 < g1));
  check(`${tag}: the stair leaves the street door clear`, !doorBlocked);
  // Headroom wherever a slab is overhead: the part of the flight under the slab, outside the opening.
  const hole = stairHole(st);
  let head = Infinity;
  for (let u = 0; u <= STAIR_RUN; u += 0.05) {
    const z = stairZ(st, u);
    const under = !(z >= hole.z0 && z <= hole.z1);
    if (under) head = Math.min(head, CEILING_H - flightHeight(u));
  }
  check(`${tag}: headroom under the slab is at least ${HEADROOM} m`, head >= HEADROOM - 1e-9, `${head.toFixed(2)} m`);
  const pieces = slabPieces(L.X, L.Z, hole);
  check(`${tag}: the slab is the footprint minus exactly the opening`, Math.abs(area(pieces) - (4 * L.X * L.Z - (hole.x1 - hole.x0) * (hole.z1 - hole.z0))) < 1e-6);
  // Walking it: the surface rises from the foot to a full floor, one storey per flight.
  const mid = (st.x0 + st.x1) / 2;
  const hs = [0, 1, 2, 3].map((f) => stairSurface(st, mid, stairZ(st, STAIR_RUN - 0.01), (f + 1) * FLOOR_H - 0.1));
  check(`${tag}: the top of each flight reaches the next floor`, hs.slice(0, floors - 1).every((y, f) => Math.abs(y - (f + 1) * FLOOR_H) < 0.1), hs.map((y) => y?.toFixed(2)).join(" "));
  check(`${tag}: the stair catches feet on it but not the ground beside it`, stairSurface(st, st.x1 + 0.5, stairZ(st, 0.5), 0) === null && stairSurface(st, mid, stairZ(st, 0.5), 0) !== null);
  check(`${tag}: the space under a high flight stays walkable`, stairSurface(st, mid, stairZ(st, STAIR_RUN - 1), 0) === null);
  // Two-sided: a plan with a partition across the flight's position must refuse that spot.
  const blocked = stairPlan(L.X, L.Z, floors, [{ axis: "z", fixed: st.x0 + 0.3, a: -L.Z, b: L.Z, gaps: [] }, ...L.walls]);
  check(`${tag}: a partition across the flight moves it or refuses it`, !blocked || blocked.x0 !== st.x0 || blocked.dir !== st.dir);
}
// ---- A street door moved to another wall (src/sim3d/world/doors.js does this where the +x wall
// stands against a neighbor): the rooms still reachable from it, and the stair clear of it.
for (const [type, fp, floors, door] of [["house", { w: 12, d: 10 }, 2, { side: "mz", at: 2.25 }], ["house", { w: 9, d: 14 }, 2, { side: "pz", at: 1.5 }],
  ["apartment", { w: 18, d: 24 }, 4, { side: "mz", at: -4.5 }], ["apartment", { w: 10, d: 16 }, 3, { side: "pz", at: 2.5 }], ["business", { w: 16, d: 12 }, 2, { side: "mz", at: 3 }],
  ["school", { w: 24, d: 20 }, 2, { side: "mx", at: 0 }]]) {
  const L = interiorLayout(type, fp, floors, door), tag = `${type} ${fp.w}x${fp.d} door on ${door.side}`;
  check(`${tag}: the street door is where it was asked for`, L.streetDoor.side === door.side && L.shellDoors[door.side].some(([g0, g1]) => Math.abs((g0 + g1) / 2 - door.at) < 1e-9) && !L.shellDoors.px.length);
  const r = reachable(L, [...shellWalls(L), ...L.walls]);
  const unreached = Object.entries(L.rooms).filter(([, p]) => !at(r, p)).map(([k]) => k);
  check(`${tag}: every room is reachable from the moved door`, unreached.length === 0, unreached.join(", "));
  const st = L.stair, [g0, g1] = L.shellDoors[door.side][0];
  if (st) {
    const zLo = Math.min(st.zTop, st.zFoot) - 0.6, zHi = Math.max(st.zTop, st.zFoot) + 0.6, xLo = st.x0 - 0.6, xHi = st.x1 + 0.6;
    const rect = door.side === "pz" ? [g0, g1, L.Z - 1.2, L.Z] : door.side === "mz" ? [g0, g1, -L.Z, -L.Z + 1.2] : [-L.X, -L.X + 1.2, g0, g1];
    check(`${tag}: the stair leaves the moved door clear`, !(rect[0] < xHi && xLo < rect[1] && rect[2] < zHi && zLo < rect[3]));
  }
  const fd = L.frontDoor, outside = door.side === "pz" ? fd.z > L.Z : door.side === "mz" ? fd.z < -L.Z : fd.x < -L.X;
  check(`${tag}: the front-door anchor stands outside that wall`, outside, JSON.stringify(fd));
}
check("a one-storey building has no stair", interiorLayout("house", { w: 12, d: 10 }, 1).stair === null);

// Every plan in the module is covered by a case above.
const covered = new Set(CASES.map(([t]) => interiorLayout(t, { w: 20, d: 14 }).plan));
check("every floor plan has a case", INTERIOR_PLANS.every((p) => covered.has(p)), INTERIOR_PLANS.filter((p) => !covered.has(p)).join(", "));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
