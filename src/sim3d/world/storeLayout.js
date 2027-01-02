// storeLayout.js: a shop's ground floor, one open sales room with a service counter along a wall and
// shelving round the rest. Pure numbers in the building's local frame (./interiors.js), no Babylon,
// so it checks in Node (src/scripts/verifyPlacePeople.mjs).
//
// The "business" plan (a stockroom across the back, a counter 5 m in from the street) needs a
// footprint about 11 m deep; the map's shops are mostly narrower, where its counter fell behind the
// stockroom wall or outside the building. This one fits from 4 m up.

import { COUNTER_HEIGHT_M } from "./dimensions.js";

export const COUNTER = {
  h: COUNTER_HEIGHT_M,      // [A] US service counter (interiors.js COUNTER_H)
  depth: 0.6,   // [A] retail counter, 24 in
  behind: 0.75, // [A] clerk's aisle between the wall and the counter, 30 in
  len: 2.4,     // [A] 8 ft of counter
};
const WALL = 0.075;    // half a stud wall
const PASS = 0.8;      // m left at an end of the counter to walk behind it
const DOOR_KEEP = 1.5; // m clear inside a street door (furniture.js)
const DEEP = 20;       // [G] m from the street door: past this the counter stands up front
const UP_FRONT = 6;    // [G] m in from the door, there
const SHELF = { depth: 0.4, h: 1.8, len: 1.2 }; // [A] gondola shelving section, 4 ft
const WOOD = "#8A6A48", METAL = "#8C9298", DARK = "#3A3F45";
const STOCK = ["#B8403A", "#D9C27A", "#2B5C8A", "#4F7A55"];

export function storeLayout(X, Z) {
  return {
    walls: [],
    floors: [{ x0: -X, x1: X, z0: -Z, z1: Z, mat: "vinyl" }],
    rooms: { sales: { x: 0, z: 0 }, counter: { x: -X + 0.45, z: 0 } },
    noStair: true, // the floors above a shop are somebody else's
  };
}

const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const rect = (x, z, w, d) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });

/** The floor inside each street door that has to stay clear. */
export function doorKeeps({ X, Z, shellDoors }) {
  const out = [];
  for (const [side, gaps] of Object.entries(shellDoors)) for (const [g0, g1] of gaps) {
    if (side === "px") out.push({ x0: X - DOOR_KEEP, x1: X, z0: g0, z1: g1 });
    else if (side === "mx") out.push({ x0: -X, x1: -X + DOOR_KEEP, z0: g0, z1: g1 });
    else if (side === "pz") out.push({ x0: g0, x1: g1, z0: Z - DOOR_KEEP, z1: Z });
    else out.push({ x0: g0, x1: g1, z0: -Z, z1: -Z + DOOR_KEEP });
  }
  return out;
}

/** A point `out` m in from wall `side`, `along` m along it, as { x, z } plus the way into the room. */
export function fromWall({ X, Z }, side, out, along) {
  if (side === "mx") return { x: -X + out, z: along, nx: 1, nz: 0 };
  if (side === "px") return { x: X - out, z: along, nx: -1, nz: 0 };
  if (side === "mz") return { x: along, z: -Z + out, nx: 0, nz: 1 };
  return { x: along, z: Z - out, nx: 0, nz: -1 };
}

/**
 * Where the counter stands: { side, x, z, nx, nz, len, area } with (x, z) its middle, (nx, nz) the
 * way from the clerk to the customer and area the floor the counter and the clerk take. The back
 * wall if it is free, else a side wall, else beside the door. Null where no wall has room.
 */
export function storeCounter(layout) {
  const keeps = doorKeeps(layout);
  const reach = WALL + COUNTER.behind + COUNTER.depth;
  // On a very deep floor (a market hall) the far wall is out of sight from the door, so the counter
  // stands near the way in, beside it, as a checkout does.
  const door = layout.streetDoor?.side;
  if (door && layout.plan !== "store" && 2 * (door === "px" || door === "mx" ? layout.X : layout.Z) > DEEP) {
    const p = fromWall(layout, door, UP_FRONT, layout.streetDoor.at + 3);
    const nx = 0 - p.nx, nz = 0 - p.nz, len = COUNTER.len, deep = 2 * (COUNTER.behind + COUNTER.depth);
    const area = nx ? rect(p.x, p.z, deep, len) : rect(p.x, p.z, len, deep);
    return { side: door, x: p.x, z: p.z, nx, nz, len, area };
  }
  for (const side of ["mx", "mz", "pz", "px"]) {
    const back = side === "mx" || side === "px";
    const across = back ? layout.X : layout.Z, half = back ? layout.Z : layout.X;
    if (2 * across < reach + 1.2) continue;
    const len = Math.min(COUNTER.len, 2 * half - 2 * PASS);
    if (len < 1.2) continue;
    const off = half - len / 2 - PASS;
    for (const along of off > 0.05 ? [0, -off, off] : [0]) {
      const c = fromWall(layout, side, WALL + COUNTER.behind + COUNTER.depth / 2, along);
      const m = fromWall(layout, side, reach / 2, along);
      const area = back ? rect(m.x, m.z, reach, len) : rect(m.x, m.z, len, reach);
      if (!keeps.some((k) => hit(area, k))) return { side, ...c, len, area };
    }
  }
  return null;
}

/** Counter, register and shelving as furniture.js pieces: [x, z, width (x), depth (z), height, color, lift]. */
export function storePieces(layout) {
  const { X, Z, shellDoors } = layout, out = [];
  const c = storeCounter(layout), keeps = doorKeeps(layout);
  if (c) {
    const alongZ = c.nx !== 0;
    out.push([c.x, c.z, alongZ ? COUNTER.depth : c.len, alongZ ? c.len : COUNTER.depth, COUNTER.h, WOOD]);
    // The register sits toward one end, so it does not hide the clerk's face.
    const end = c.len / 2 - 0.3;
    out.push([c.x + (alongZ ? 0 : end), c.z + (alongZ ? end : 0), 0.35, 0.35, 0.3, DARK, COUNTER.h]);
  }
  // Shelving on the walls without a street door, in sections; the two side walls stop short of the
  // back corner and of the shop front.
  const taken = c ? [{ x0: c.area.x0 - 0.3, x1: c.area.x1 + 0.3, z0: c.area.z0 - 0.3, z1: c.area.z1 + 0.3 }] : [];
  const free = (r) => !taken.some((t) => hit(r, t)) && !keeps.some((k) => hit(r, k));
  if (layout.plan === "counter") return out; // a cafe or an office desk: no goods on the walls
  let n = 0;
  // Goods on a shelf: one band per board, a few colors over the whole shop.
  const stock = (x, z, w, d, lift) => out.push([x, z, w, d, 0.24, STOCK[n++ % STOCK.length], lift]);
  for (const side of ["mx", "px", "mz", "pz"]) {
    if (shellDoors[side]?.length) continue;
    const back = side === "mx" || side === "px";
    const half = (back ? Z : X) - (back ? WALL : 1.0);
    const count = Math.floor((2 * half) / SHELF.len);
    for (let i = 0; i < count; i++) {
      const along = (i - (count - 1) / 2) * SHELF.len;
      const p = fromWall(layout, side, WALL + SHELF.depth / 2, along);
      const w = back ? SHELF.depth : SHELF.len - 0.05, d = back ? SHELF.len - 0.05 : SHELF.depth;
      const r = rect(p.x, p.z, w, d);
      if (!free(r)) continue;
      taken.push(r);
      out.push([p.x, p.z, w, d, SHELF.h, METAL]);
      const f = fromWall(layout, side, WALL + SHELF.depth + 0.03, along);
      for (const lift of [0.45, 0.95, 1.45]) stock(f.x, f.z, back ? 0.06 : 0.9, back ? 0.9 : 0.06, lift);
    }
  }
  // An island each side of the way from the door to the counter, in a shop wide enough for them.
  if (X >= 3 && Z >= 3.5) for (const z of [-Z / 2, Z / 2]) {
    const len = Math.min(2 * X - 3.6, 3);
    const r = rect(0, z, len, 0.6);
    if (!free({ x0: r.x0 - 0.7, x1: r.x1 + 0.7, z0: r.z0 - 0.8, z1: r.z1 + 0.8 })) continue;
    out.push([0, z, len, 0.6, 1.1, METAL]);
    for (const k of [-1, 1]) stock(k * len / 4, z, len / 2 - 0.15, 0.45, 1.1);
  }
  return out;
}
