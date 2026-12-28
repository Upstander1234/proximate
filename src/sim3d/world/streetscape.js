// streetscape.js: what stands along a street: lamps, trees, poles and their wires, hydrants,
// meters, benches, bins, bus shelters and parked cars. Pure data, no Babylon (so it checks in
// Node); buildWorld.js streams it in round the player.
//
// Everything on the sidewalk keeps to the curb side (the furnishing zone), leaving the walking
// line at about 1.7 m in from the curb clear. Each road is planned from its own id, so a street
// looks the same every time it loads. Spacing values are [G] unless a source is named.
import { parkingOn } from "./streetRules.js";
import { sidePoint } from "./doors.js";
import { CURB_HEIGHT_M } from "../../world/units.js";

export const CURB_Y = CURB_HEIGHT_M; // sidewalk top, as buildWorld lays it
export const HYDRANT_CLEAR = 4.6;    // [A] no parking within 15 ft of a hydrant (Cal. Veh. Code 22514)
export const CORNER_CLEAR = 7;       // m kept clear at each end of a block
export const PARK_CORNER = 9;        // m: no parking closer to a junction [A: 20-30 ft]
export const PARK_SPACE = 6.2;       // [A] parallel space
const FLAT_TYPES = new Set(["arterial", "local", "lane", "shoppingStreet"]);

const hashSeed = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const seeded = (seed) => { let rs = seed >>> 0; return () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// Per district zone (maps/fillLots.js): tree and lamp spacing in m (0: none), how full the
// curb is with parked cars, and which extras turn up.
const ZONE = {
  downtown:    { tree: 14, park: 0.8, meters: true, bins: true, benches: 0.5, news: 0.7, mail: 0.5 },
  nyWalkup:    { tree: 13, park: 0.85, bins: true, carts: 0.3, mail: 0.3 },
  tokyo:       { tree: 0, park: 0, poles: true, bins: true, vending: 0.8, signs: 0.6, planters: 0.5 },
  commercial:  { tree: 24, park: 0.5, meters: true, bins: true, benches: 0.3, planters: 0.3, news: 0.2 },
  residential: { tree: 12, park: 0.45, poles: true, carts: 0.6, mail: 0.3 },
  industrial:  { tree: 0, park: 0.25, poles: true },
  campus:      { tree: 11, park: 0.5, benches: 0.7, bins: true },
  medical:     { tree: 18, park: 0.4, benches: 0.4, bins: true },
};
const ALIAS = { la: "residential", suburb: "residential", residential: "residential" };
export const zoneRules = (zone) => ZONE[zone] ?? ZONE[ALIAS[zone]] ?? ZONE.residential;

// How big a solid thing is for walking into: [width along the curb, height, depth, z offset].
export const SOLID = {
  lamp: [0.22, 3, 0.22], tree: [0.3, 2.5, 0.3], pole: [0.32, 3, 0.32], hydrant: [0.42, 0.85, 0.42],
  shed: [2.4, 2.3, 1.9], yardTree: [0.3, 2.5, 0.3], bin: [0.66, 1.05, 0.66], bench: [1.8, 0.9, 0.6], mail: [0.62, 1.25, 0.58], news: [1.7, 1.1, 0.45],
  shelter: [3.6, 2.4, 0.1, -0.52], carts: [1.45, 1.1, 0.75], vending: [1.0, 1.85, 0.72], planter: [1.2, 0.65, 0.5],
};

const PARKED_KINDS = ["sedan", "sedan", "sedan", "suv", "suv", "suv2", "truck"];

/**
 * Plan one road.
 * road: { id, ax, ay, ux, uy, s0, s1, width, lanes, type, zone, bridge } (map coordinates; s0..s1 is
 *   the run between the junction pads).
 * opts.blocked(x, y, pad): something is already there (a building, another road, water, rail).
 * opts.hits(prop): a piece of the prop, as drawn, would stand inside a building.
 * opts.keepOut: [{ x, y, r, inner }] places a call, a crew or a patient has to get in and out of:
 *   no car parks within r, nothing at all stands within inner.
 * Returns { props: [{ k, x, z, rotY, v, len? }], cars: [{ kind, x, z, yaw, tint }] }.
 */
export function planStreet(road, { blocked = () => false, hits = () => false, keepOut = [] } = {}) {
  const props = [], cars = [];
  const { ax, ay, ux, uy, s0, s1, width, type, zone, bridge, lanes = type === "arterial" ? 4 : 2 } = road;
  // Narrow Tokyo blocks are short and have no parking: less is kept clear at their corners.
  const narrow = type === "lane" || type === "shoppingStreet", corner = narrow ? 3 : CORNER_CLEAR;
  if (bridge || !FLAT_TYPES.has(type) || s1 - s0 < 2 * corner) return { props, cars };
  const rnd = seeded(hashSeed(road.id)), half = width / 2;
  // A boulevard is planted and parked along whatever district it runs through.
  const local = zoneRules(zone);
  const rules = type === "arterial" ? { ...local, tree: local.tree || 16, park: Math.max(local.park, 0.6), meters: true } : local;
  const at = (s, off) => ({ x: ax + ux * s + uy * off, y: ay + uy * s - ux * off }); // off: right of a to b
  const within = (p, r) => keepOut.some((k) => Math.hypot(p.x - k.x, p.y - k.y) < k[r]);
  const open = (p, pad) => !within(p, "inner") && !blocked(p.x, p.y, pad);
  // side +1 is the right of a to b. A prop's local +z points at the road.
  const taken = { 1: [], [-1]: [] }; // sidewalk spots in use, [s, half length]
  const noPark = { 1: [], [-1]: [] };
  function put(k, side, s, inset, extra = {}, halfLen = 0.5) {
    if (s < s0 + corner || s > s1 - corner) return false;
    if (taken[side].some(([t, h]) => Math.abs(t - s) < h + halfLen)) return false;
    if (!open(at(s, side * (half + inset)), narrow ? 0.1 : 0.4)) return false;
    const v = Math.floor(rnd() * 1000), rotY = Math.atan2(-side * uy, side * ux);
    // Where buildings come close to the curb, a prop gives way: a smaller crown leaning over the
    // road, arms offset to the road side, or nearer the curb. If none of that clears the wall it
    // is left out.
    for (const [d, more] of placements(k, inset)) {
      const p = at(s, side * (half + d));
      const prop = { k, x: p.x, z: p.y, rotY, v, ...extra, ...more };
      if (hits(prop)) continue;
      taken[side].push([s, halfLen]);
      props.push(prop);
      return true;
    }
    return false;
  }
  const len = s1 - s0;

  // A bus stop on some arterial blocks: shelter, and no parking along it.
  if (type === "arterial" && len > 50 && rnd() < 0.4) {
    const side = rnd() < 0.5 ? 1 : -1, s = s0 + 16;
    if (put("shelter", side, s, 0.8, {}, 2.4)) noPark[side].push([s, 11]);
  }
  // Hydrants about every 90 m, alternating sides. [A: NFPA 1 spacing of 300 to 500 ft]
  for (let s = s0 + 10 + rnd() * 30, side = rnd() < 0.5 ? 1 : -1; s < s1 - corner; s += 90, side = -side) {
    if (put("hydrant", side, s, 0.45)) noPark[side].push([s, HYDRANT_CLEAR]);
  }
  // Utility poles down one side, each strung back to the one before.
  if (rules.poles) {
    let prev = null;
    for (let s = s0 + corner + 1; s <= s1 - corner; s += 32) {
      if (!put("pole", -1, s, 0.4)) { prev = null; continue; }
      // A pole on side -1 has local +x running from b to a, back toward the previous pole.
      const pole = props[props.length - 1];
      if (prev !== null) {
        const wired = { ...pole, len: s - prev.s, prevArm: prev.arm };
        if (!hits(wired)) Object.assign(pole, wired);
      }
      prev = { s, arm: pole.arm ?? 0 };
    }
  }
  // Street lamps: both sides staggered on an arterial, one side then the other elsewhere.
  const lampGap = type === "arterial" ? 34 : narrow ? 26 : 38;
  for (let s = s0 + corner + 2, i = 0; s <= s1 - corner; s += type === "arterial" ? lampGap / 2 : lampGap, i++) {
    put("lamp", i % 2 ? -1 : 1, s, 0.5, {}, 0.6);
  }
  // A shopping street is crowded to the curb: banner flags, boards, machines, and pennants overhead.
  if (type === "shoppingStreet") {
    for (let s = s0 + corner + 3; s <= s1 - corner - 1; s += 13) {
      const p = at(s, 0);
      if (open(p, 0)) {
        const line = { k: "bunting", x: p.x, z: p.y, rotY: Math.atan2(ux, uy), v: Math.floor(rnd() * 1000), len: width + 0.5 };
        if (!hits(line)) props.push(line);
      }
    }
    for (const side of [1, -1]) for (let s = s0 + corner + 1; s <= s1 - corner; s += 4.5) {
      const roll = rnd();
      if (roll < 0.3) put("nobori", side, s, 0.45, {}, 0.4);
      else if (roll < 0.55) put("aframe", side, s, 0.55);
      else if (roll < 0.7) put("vending", side, s, 0.55, {}, 0.7);
      else if (roll < 0.82) put("planter", side, s, 0.5, {}, 0.8);
    }
  }
  for (const side of [1, -1]) {
    if (rules.bins) for (const s of [s0 + CORNER_CLEAR + 4, s1 - CORNER_CLEAR - 1]) if (rnd() < 0.55) put("bin", side, s, 0.55);
    if (rules.news && rnd() < rules.news / 2) put("news", side, s1 - CORNER_CLEAR - 4, 0.5, {}, 1);
    if (rules.mail && rnd() < rules.mail / 2) put("mail", side, s0 + CORNER_CLEAR + 7, 0.55);
    if (rules.benches) for (let s = s0 + 24; s < s1 - 12; s += 36) if (rnd() < rules.benches) put("bench", side, s, 0.55, {}, 1.1);
    if (rules.vending) for (let s = s0 + 12; s < s1 - 9; s += 22) if (rnd() < rules.vending / 2) put("vending", side, s, 0.55, {}, 0.7);
    if (rules.signs) for (let s = s0 + 9; s < s1 - 9; s += 13) if (rnd() < rules.signs / 2) put("aframe", side, s, 0.5);
    if (rules.planters) for (let s = s0 + 15; s < s1 - 9; s += 17) if (rnd() < rules.planters) put("planter", side, s, 0.5, {}, 0.8);
    if (rules.carts) for (let s = s0 + 14; s < s1 - 9; s += 19) if (rnd() < rules.carts / 2) put("carts", side, s, 0.55, {}, 0.9);
    if (rules.tree) {
      for (let s = s0 + CORNER_CLEAR + 1 + rnd() * 4; s <= s1 - CORNER_CLEAR; s += rules.tree * (0.85 + rnd() * 0.3)) put("tree", side, s, 0.65, {}, 0.9);
    }
  }

  // Parked cars, and a meter at the head of each metered space.
  if (parkingOn(type, width, lanes, bridge) && rules.park > 0) {
    for (const side of [1, -1]) {
      for (let s = s0 + PARK_CORNER + PARK_SPACE / 2; s <= s1 - PARK_CORNER - PARK_SPACE / 2; s += PARK_SPACE) {
        const filled = rnd() < rules.park, kind = PARKED_KINDS[Math.floor(rnd() * PARKED_KINDS.length)];
        const slide = (rnd() - 0.5) * 0.4, gap = 0.15 + rnd() * 0.2, skew = (rnd() - 0.5) * 0.04, tint = Math.floor(rnd() * 1000);
        if (noPark[side].some(([t, h]) => Math.abs(t - s) < h + PARK_SPACE / 2 - 0.3)) continue;
        const p = at(s + slide, side * (half - gap - 1));
        if (within(p, "r") || !open(p, 1.5)) continue;
        if (rules.meters) put("meter", side, s + (side * PARK_SPACE) / 2 - 0.4, 0.3, {}, 0.1);
        if (filled) cars.push({ kind, x: p.x, z: p.y, yaw: Math.atan2(side * ux, side * uy) + skew, tint });
      }
    }
  }
  return { props, cars };
}

// How a prop may give way to a wall behind it, in the order tried: [inset from the curb, changes].
// Crowns: s scales the radius, dz moves the crown toward the road (never further than the widest
// crown already reaches). Poles: arm moves the crossarms and wires toward the road.
const CROWNS = [[1, 0], [1, 0.5], [0.75, 0.6], [0.55, 0.8], [0.4, 0.9]];
const MIN_INSET = { bin: 0.38, bench: 0.35, planter: 0.3, news: 0.28, mail: 0.34, vending: 0.42, carts: 0.43, aframe: 0.35, nobori: 0.45, lamp: 0.25, hydrant: 0.28, shelter: 0.65 };
function placements(k, inset) {
  if (k === "tree") return [...CROWNS.map(([s, dz]) => [inset, { s, dz }]), [0.45, { s: 0.4, dz: 1 }]];
  if (k === "yardTree") return CROWNS.map(([s]) => [inset, { s }]).filter((_, i, a) => i === 0 || a[i][1].s !== a[i - 1][1].s);
  if (k === "pole") return [[inset, {}], [inset, { arm: 0.4 }], [inset, { arm: 0.75 }], [0.2, { arm: 0.8 }]];
  const near = MIN_INSET[k];
  return near && near < inset ? [[inset, {}], [near, {}]] : [[inset, {}]];
}

// ---- Yards: what grows and stands round a house ----
const YARD_ZONES = new Set(["residential", "la", "suburb", "campus", "medical"]);
export const hasYard = (bld) => (bld.type === "house" || bld.type === "apartment") && YARD_ZONES.has(bld.zone);

/**
 * Plan one house's ground: shrubs along the front wall, trees and now and then a shed out back.
 * house: { id, pos, rotY, X, Z, front, doors } (front: the side facing the street; doors: side ->
 * gaps, buildWorld's shellDoors). opts.blocked(x, y, pad) as for planStreet, roads counted whole
 * with their sidewalks.
 */
export function planYard(house, { blocked = () => false, hits = () => false, keepOut = [] } = {}) {
  const props = [];
  const { id, pos, rotY, X, Z, front, doors = {} } = house;
  if (!front) return props;
  const rnd = seeded(hashSeed(`yard${id}`)), cos = Math.cos(rotY), sin = Math.sin(rotY);
  const toW = (l) => ({ x: pos.x + l.x * cos + l.z * sin, y: pos.y - l.x * sin + l.z * cos });
  const inside = (p) => keepOut.some((k) => Math.hypot(p.x - k.x, p.y - k.y) < k.inner);
  const open = (p, pad) => !inside(p) && !blocked(p.x, p.y, pad);
  const half = (side) => (side === "px" || side === "mx" ? Z : X);
  const clearOfDoor = (side, at) => !(doors[side] ?? []).some(([g0, g1]) => at > g0 - 0.9 && at < g1 + 0.9);
  // A tree too wide for its spot gets a smaller crown; anything still in a wall is left out.
  // Foundation shrubs are meant to touch their own house, so that wall does not count for them.
  const push = (k, p, turn = 0, own = null) => {
    const v = Math.floor(rnd() * 1000);
    for (const [, more] of placements(k, 0)) {
      const prop = { k, x: p.x, z: p.y, rotY: rotY + turn, v, ...more };
      if (hits(prop, own)) continue;
      props.push(prop);
      return true;
    }
    return false;
  };
  // Foundation planting on the street side, clear of the door.
  const turn = { px: Math.PI / 2, mx: -Math.PI / 2, pz: 0, mz: Math.PI }[front];
  for (let at = -half(front) + 0.9; at <= half(front) - 0.9; at += 1.7) {
    if (rnd() > 0.55 || !clearOfDoor(front, at)) continue;
    const p = toW(sidePoint(front, X, Z, at, 0.45));
    if (!inside(p)) push("shrub", p, turn, id);
  }
  const back = { px: "mx", mx: "px", pz: "mz", mz: "pz" }[front];
  const spot = (min, max, pad) => {
    const at = (rnd() - 0.5) * 2 * (half(back) + 2), out = min + rnd() * (max - min);
    const p = toW(sidePoint(back, X, Z, at, out));
    return open(p, pad) ? p : null;
  };
  const placed = [];
  const free = (p, r) => placed.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > r);
  if (rnd() < 0.3) { const p = spot(4, 9, 1.8); if (p) { push("shed", p, turn + Math.PI); placed.push(p); } }
  // The middle of a block is all back yard, so the trees reach well in.
  for (let i = 0, n = 4 + Math.floor(rnd() * 5); i < n; i++) { const p = spot(3, 34, 1.4); if (p && free(p, 3)) { push("yardTree", p); placed.push(p); } }
  for (let i = 0; i < 7; i++) { const p = spot(1, 24, 0.8); if (p && free(p, 1.6)) push("shrub", p); }
  return props;
}

// ---- What each thing looks like: pieces for ./detailMesh.js, base on the sidewalk ----

const M = "fx_metal", T = "fx_trim", L = "fx_leaf";
const Y = CURB_Y;
const box = (k, c, x0, x1, y0, y1, z0, z1) => ({ k, c, b: [x0, x1, Y + y0, Y + y1, z0, z1] });
const cyl = (k, c, cx, cz, r, y0, y1, n = 8) => ({ k, c, cyl: [cx, cz, r, Y + y0, Y + y1], n });
const cone = (k, c, cx, cz, r, y0, y1, n = 8) => ({ k, c, cone: [cx, cz, r, Y + y0, Y + y1], n });

/** A rough ball of leaves: an icosahedron split once, each corner pushed in or out. */
function leafBall(c, cx, cy, cz, r, rnd, split = true) {
  const g = (1 + Math.sqrt(5)) / 2;
  const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
  const v = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map(unit);
  let f = [[0,11,5], [0,5,1], [0,1,7], [0,7,10], [0,10,11], [1,5,9], [5,11,4], [11,10,2], [10,7,6], [7,1,8], [3,9,4], [3,4,2], [3,2,6], [3,6,8], [3,8,9], [4,9,5], [2,4,11], [6,2,10], [8,6,7], [9,8,1]];
  if (split) {
    const mids = new Map();
    const mid = (i, j) => {
      const key = i < j ? `${i},${j}` : `${j},${i}`;
      if (!mids.has(key)) mids.set(key, v.push(unit(v[i].map((x, n) => x + v[j][n]))) - 1);
      return mids.get(key);
    };
    f = f.flatMap(([a, b, d]) => { const ab = mid(a, b), bd = mid(b, d), da = mid(d, a); return [[a, ab, da], [b, bd, ab], [d, da, bd], [ab, bd, da]]; });
  }
  const at = v.map(([x, y, z]) => { const k = r * (0.82 + rnd() * 0.36); return [cx + x * k, Y + cy + y * k * 0.85, cz + z * k]; });
  return { k: L, c, tris: f.flat().map((i) => at[i]), in: [cx, Y + cy, cz] };
}

const LEAVES = ["#4E7A45", "#5C8548", "#466B3C", "#6B8A3F"];
const NEWS = ["#2F5D8C", "#9A3B33", "#D0A62C", "#2E3236"];
const AWN = ["#8E3B36", "#2F4A3A", "#23457A", "#C98A2B"];

/** The ground rectangle [x0, x1, z0, z1] each raised piece of a prop covers, in its local frame. */
export function propBounds(p) {
  const out = [];
  for (const q of propPieces(p)) {
    if (q.b) { if (q.b[3] > CURB_Y + 0.05) out.push([q.b[0], q.b[1], q.b[4], q.b[5]]); continue; }
    if (q.tris) {
      const xs = q.tris.map((v) => v[0]), zs = q.tris.map((v) => v[2]);
      out.push([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]);
      continue;
    }
    const [x, z, r] = q.cyl ?? q.cone;
    out.push([x - r, x + r, z - r, z + r]);
  }
  return out;
}

/** Pieces of one planned prop, in its local frame (x along the curb, +z toward the road). */
export function propPieces(p) {
  const rnd = seeded(p.v * 7919 + 13), pick = (a) => a[Math.floor(rnd() * a.length)];
  switch (p.k) {
    case "lamp": return [
      cyl(M, "#5A5E63", 0, 0, 0.14, 0, 0.3), cyl(M, "#5A5E63", 0, 0, 0.09, 0.3, 7.5),
      box(M, "#5A5E63", -0.05, 0.05, 7.4, 7.5, 0, 1.6), box(M, "#44484D", -0.2, 0.2, 7.3, 7.46, 1.5, 2.1),
      box(T, "#E9E4C9", -0.15, 0.15, 7.27, 7.3, 1.56, 2.04),
    ];
    case "tree": {
      const tall = 2.5 + rnd() * 0.9, leaf = pick(LEAVES), r = (1.2 + rnd() * 0.6) * (p.s ?? 1);
      const lean = Math.min(p.dz ?? 0, Math.max(0, 1.8 - r)); // m toward the road
      const crown = [
        box(T, "#4A3B2C", -0.55, 0.55, 0, 0.015, -0.5, 0.5),
        cyl(T, "#5E4632", 0, 0, 0.13, 0, tall, 6),
        leafBall(leaf, 0, tall + r * 0.7, 0, r, rnd),
        leafBall(leaf, (rnd() - 0.5) * r, tall + r * 1.35, (rnd() - 0.5) * r * 0.6, r * 0.75, rnd, false),
        leafBall(leaf, (rnd() - 0.5) * r * 1.4, tall + r * 0.55, (rnd() - 0.5) * r * 0.6, r * 0.65, rnd, false),
      ];
      if (lean) for (const ball of crown.slice(2)) { for (const t of ball.tris) t[2] += lean; ball.in[2] += lean; }
      return crown;
    }
    case "yardTree": {
      // Grows from the ground, not the sidewalk.
      const tall = 1.8 + rnd() * 1.6, leaf = pick(LEAVES), r = (1.3 + rnd() * 1.1) * (p.s ?? 1);
      return [
        { k: T, c: "#5E4632", cyl: [0, 0, 0.14, 0, tall], n: 6 },
        leafBall(leaf, 0, tall + r * 0.6 - Y, 0, r, rnd),
        leafBall(leaf, (rnd() - 0.5) * r, tall + r * 1.2 - Y, (rnd() - 0.5) * r, r * 0.7, rnd, false),
      ];
    }
    case "shrub": return [-0.45, 0, 0.45].slice(0, 2 + (p.v % 2)).map((x) => leafBall(pick(LEAVES), x, 0.3 - Y + rnd() * 0.1, 0, 0.3 + rnd() * 0.14, rnd, false));
    case "shed": {
      const c = pick(["#8A6A48", "#9C988F", "#6F8791", "#8E3B36"]);
      return [{ k: T, c, b: [-1.2, 1.2, 0, 2.0, -0.95, 0.95] }, { k: M, c: "#5A5E63", b: [-1.35, 1.35, 2.0, 2.14, -1.1, 1.1] },
        { k: T, c: "#4A3B2C", b: [-0.45, 0.45, 0, 1.75, 0.95, 0.97] }, { k: M, c: "#C8CCD0", b: [0.25, 0.32, 0.9, 1.0, 0.97, 0.99] }];
    }
    case "nobori": {
      const c = pick(["#B5392C", "#23457A", "#2F7D4F", "#D0A62C", "#F2F0E8"]);
      return [cyl(M, "#C8CCD0", -0.28, 0, 0.02, 0, 2.5, 6), box(M, "#C8CCD0", -0.3, 0.27, 2.42, 2.45, -0.012, 0.012),
        box(T, c, -0.26, 0.26, 0.65, 2.42, -0.008, 0.008), box(M, "#2E3236", -0.45, -0.1, 0, 0.1, -0.17, 0.17),
        // Blocks of lettering, both faces; they spell nothing.
        ...[0.9, 1.25, 1.6, 1.95].flatMap((y) => [-0.012, 0.012].map((z) => box(T, c === "#F2F0E8" || c === "#D0A62C" ? "#1E1E22" : "#F2F0E8", -0.12, 0.12, y, y + 0.22, z - 0.002, z + 0.002)))];
    }
    case "bunting": {
      // A line across the street, well above a fire truck, with pennants hanging from it.
      const half = p.len / 2, out = [box(T, "#1E1E22", -half, half, 5.04, 5.06, -0.008, 0.008)];
      for (let x = -half + 0.45, i = 0; x < half - 0.2; x += 0.55, i++) {
        const c = ["#B5392C", "#F2F0E8", "#23457A", "#D0A62C"][(i + p.v) % 4];
        out.push({ k: T, c, tris: [[x - 0.17, Y + 5.04, 0.012], [x + 0.17, Y + 5.04, 0.012], [x, Y + 4.66, 0.012]], in: [x, Y + 4.9, -1] },
          { k: T, c, tris: [[x - 0.17, Y + 5.04, -0.012], [x + 0.17, Y + 5.04, -0.012], [x, Y + 4.66, -0.012]], in: [x, Y + 4.9, 1] });
      }
      return out;
    }
    case "pole": {
      const arm = p.arm ?? 0;
      const out = [cyl(T, "#6B5440", 0, 0, 0.15, 0, 9.6, 7), box(T, "#5E4A38", -0.06, 0.06, 9.1, 9.22, arm - 0.8, arm + 0.8)];
      for (const z of [-0.7, 0, 0.7]) out.push(cyl(T, "#7FA6A0", 0, z + arm, 0.04, 9.22, 9.34, 6));
      if (p.v % 4 === 0) out.push(cyl(M, "#8C9298", 0, 0.38, 0.24, 7.6, 8.4));
      if (p.len) for (const z of [-0.7, 0, 0.7]) {
        // Wires run from this pole's arm to the previous one's, which may be set differently.
        const a = z + arm, b = z + (p.prevArm ?? arm), h = Y + 9.31;
        if (Math.abs(a - b) < 0.001) out.push(box(T, "#1E1E22", 0, p.len, 9.3, 9.32, a - 0.01, a + 0.01));
        else out.push({ k: T, c: "#1E1E22", tris: [[0, h, a - 0.01], [p.len, h, b - 0.01], [p.len, h, b + 0.01], [0, h, a - 0.01], [p.len, h, b + 0.01], [0, h, a + 0.01]], in: [p.len / 2, h + 1, (a + b) / 2] });
      }
      return out;
    }
    case "hydrant": {
      const c = p.v % 3 ? "#D9B02B" : "#B5392C";
      return [cyl(M, c, 0, 0, 0.2, 0, 0.08), cyl(M, c, 0, 0, 0.14, 0.08, 0.6), cyl(M, c, 0, 0, 0.19, 0.6, 0.68),
        cone(M, c, 0, 0, 0.17, 0.68, 0.84), box(M, "#C8CCD0", -0.22, 0.22, 0.38, 0.5, -0.06, 0.06), box(M, "#C8CCD0", -0.07, 0.07, 0.36, 0.52, 0.1, 0.2)];
    }
    case "meter": return [cyl(M, "#6E7378", 0, 0, 0.035, 0, 1.05, 6), box(M, "#3A3F45", -0.1, 0.1, 1.05, 1.38, -0.07, 0.07),
      box(T, "#B7D2C0", -0.06, 0.06, 1.22, 1.31, -0.075, -0.07)];
    case "bin": return [cyl(M, "#2F4A3A", 0, 0, 0.29, 0, 0.92, 10), cyl(M, "#22352A", 0, 0, 0.33, 0.92, 1.0, 10), cyl(T, "#111315", 0, 0, 0.14, 1.0, 1.04, 8)];
    case "bench": {
      const out = [];
      for (const z of [-0.2, -0.02, 0.16]) out.push(box(T, "#8A6A48", -0.9, 0.9, 0.42, 0.47, z - 0.075, z + 0.075));
      for (const y of [0.58, 0.76]) out.push(box(T, "#8A6A48", -0.9, 0.9, y, y + 0.13, 0.25, 0.29));
      for (const x of [-0.8, 0.8]) out.push(box(M, "#2E3236", x - 0.03, x + 0.03, 0, 0.42, -0.26, 0.26), box(M, "#2E3236", x - 0.03, x + 0.03, 0.42, 0.9, 0.24, 0.3));
      return out;
    }
    case "mail": return [box(M, "#23457A", -0.29, 0.29, 0.18, 1.06, -0.27, 0.27), box(M, "#23457A", -0.24, 0.24, 1.06, 1.2, -0.22, 0.22),
      box(T, "#111315", -0.18, 0.18, 0.92, 0.95, -0.275, -0.27), ...[[-0.25, -0.23], [0.25, -0.23], [-0.25, 0.23], [0.25, 0.23]].map(([x, z]) => box(M, "#1B3560", x - 0.03, x + 0.03, 0, 0.18, z - 0.03, z + 0.03))];
    case "news": return [-0.58, 0, 0.58].flatMap((x) => {
      const c = pick(NEWS);
      return [box(M, "#2E3236", x - 0.05, x + 0.05, 0, 0.45, -0.05, 0.05), box(M, c, x - 0.23, x + 0.23, 0.45, 1.08, -0.2, 0.2), box(T, "#C9D4D8", x - 0.17, x + 0.17, 0.72, 1.0, -0.205, -0.2)];
    });
    case "shelter": {
      const out = [box(M, "#3A3F45", -1.9, 1.9, 2.42, 2.52, -0.7, 0.65), box(T, "#6F8791", -1.75, 1.75, 0.35, 2.3, -0.53, -0.5),
        box(T, "#8A6A48", -1.1, 0.5, 0.45, 0.5, -0.45, -0.1), box(M, "#2E3236", -1.0, -0.94, 0, 0.45, -0.3, -0.24), box(M, "#2E3236", 0.34, 0.4, 0, 0.45, -0.3, -0.24),
        box(T, "#E4E6E2", 0.9, 1.6, 0.8, 1.9, -0.49, -0.47), box(M, "#23457A", 1.95, 2.35, 2.2, 2.7, 0.48, 0.52), cyl(M, "#6E7378", 2.15, 0.45, 0.035, 0, 2.2, 6)];
      for (const x of [-1.8, 1.8]) out.push(cyl(M, "#3A3F45", x, -0.55, 0.05, 0, 2.42, 6), cyl(M, "#3A3F45", x, 0.5, 0.05, 0, 2.42, 6));
      return out;
    }
    case "carts": return [["#23457A", -0.38], ["#2E3236", 0.38]].flatMap(([c, x]) => [
      box(T, c, x - 0.31, x + 0.31, 0.08, 1.02, -0.34, 0.34), box(T, c, x - 0.33, x + 0.33, 1.02, 1.09, -0.38, 0.38),
      box(M, "#111315", x - 0.34, x - 0.28, 0, 0.2, -0.36, -0.2), box(M, "#111315", x + 0.28, x + 0.34, 0, 0.2, -0.36, -0.2)]);
    case "vending": {
      const out = [box(M, pick(["#B5392C", "#E4E6E2", "#23457A"]), -0.5, 0.5, 0, 1.83, -0.34, 0.36), box(T, "#D6ECF2", -0.42, 0.42, 0.95, 1.7, -0.35, -0.34),
        box(T, "#111315", -0.35, 0.35, 0.25, 0.45, -0.35, -0.34)];
      for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) out.push(box(T, pick(["#B5392C", "#2F7D4F", "#D0A62C", "#2F5D8C"]), -0.36 + i * 0.165, -0.28 + i * 0.165, 1.08 + row * 0.34, 1.32 + row * 0.34, -0.36, -0.35));
      return out;
    }
    case "aframe": {
      const c = pick(AWN);
      return [-1, 1].flatMap((s) => [
        { ...box(T, c, -0.3, 0.3, 0, 0.85, s * 0.2 - 0.015, s * 0.2 + 0.015), r: { axis: "x", a: -s * 0.22, o: [0, Y, s * 0.2] } },
        { ...box(T, "#F2F0E8", -0.22, 0.22, 0.22, 0.7, s * 0.218 - 0.004, s * 0.218 + 0.004), r: { axis: "x", a: -s * 0.22, o: [0, Y, s * 0.2] } },
      ]);
    }
    case "planter": return [box(T, "#9C988F", -0.6, 0.6, 0, 0.48, -0.25, 0.25), box(T, "#4A3B2C", -0.54, 0.54, 0.48, 0.5, -0.2, 0.2),
      ...[-0.36, 0, 0.36].map((x) => leafBall(pick(LEAVES), x, 0.62, 0, 0.24, rnd, false))];
    default: return [];
  }
}
