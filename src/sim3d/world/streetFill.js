// streetFill.js: what fills the open ground behind the sidewalk, so a lot is not bare grass:
// front fences, hedges and low walls, and the clutter of a works yard. Pure data, no Babylon
// (so it checks in Node). buildWorld.js adds the plan to the road's own street props
// (./streetscape.js), so it streams, merges and turns solid with them.
//
// Everything is placed beyond the back of the sidewalk, on the ground (y 0), and stays off
// every path from a building's doorway to the street. Sizes are real ones in meters [A],
// spacing and mix are [G].
import { CURB_HEIGHT_M as CURB_Y } from "../../world/units.js"; // where a street prop's solid box starts

export const PANEL = 2.4;      // [A] an 8 ft fence panel
export const SETBACK = 0.3;    // m from the back of the sidewalk to a fence line
export const FILL_REACH = 8;   // m: nothing here stands further than this behind the sidewalk
export const DOOR_REACH = 22;  // m: how far out from a doorway its path is kept clear
export const FILL_VIEW = 170;  // m: drawn this far out only; past it a fence is a few pixels and not worth its cost
const LOOK_BACK = [1, 3, 5, 7, 9, 12, 15]; // m behind the sidewalk, looking for whose lot this is

const hashSeed = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const seeded = (seed) => { let rs = seed >>> 0; return () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** (x, z) in a building's local frame, as ./interiors.js lays it out. */
function toLocal(b, x, z) {
  const dx = x - b.pos.x, dz = z - b.pos.y, c = Math.cos(b.rotY), s = Math.sin(b.rotY);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}
const inside = (b, x, z, pad = 0) => { const l = toLocal(b, x, z); return Math.abs(l.x) <= b.X + pad && Math.abs(l.z) <= b.Z + pad; };

/** Is (x, z) on the way out of one of this building's doorways? half: the width of what would stand there, halved. */
export function inDoorPath(b, x, z, half = 0) {
  const l = toLocal(b, x, z);
  for (const [side, gaps] of Object.entries(b.doors ?? {})) {
    const alongZ = side[1] === "x", sign = side[0] === "p" ? 1 : -1;
    const out = sign * (alongZ ? l.x : l.z) - (alongZ ? b.X : b.Z), along = alongZ ? l.z : l.x;
    if (out < 0 || out > DOOR_REACH) continue;
    for (const [g0, g1] of gaps) if (along > g0 - 0.5 - half && along < g1 + 0.5 + half) return true;
  }
  return false;
}

// What runs along the front of a lot, by the district of the building behind it: [kind, share].
// The shares under 1 leave some lots open to the sidewalk.
const FRONTS = {
  residential: [["picket", 0.4], ["hedge", 0.3], ["lowWall", 0.2]],
  nyWalkup: [["railing", 0.75]],
  industrial: [["chainLink", 0.85]],
  campus: [["hedge", 0.8]],
  medical: [["hedge", 0.8]],
};
const zoneFronts = (zone) => (zone === "la" || zone === "suburb" ? FRONTS.residential : FRONTS[zone]);
function frontFor(b) {
  let roll = seeded(hashSeed(`front${b.id}`))();
  for (const [k, share] of zoneFronts(b.zone) ?? []) { if (roll < share) return k; roll -= share; }
  return null;
}
// Loose things in a works yard, behind the fence: [kind, share, half width, half depth].
const YARD = [["pallets", 0.35, 0.65, 0.55], ["drums", 0.2, 0.65, 0.4], ["dumpster", 0.18, 0.95, 0.7], ["transformer", 0.07, 0.65, 0.6], ["container", 0.12, 3.05, 1.25], ["barrier", 0.08, 1.55, 0.35]];

/**
 * Plan the lots along one road.
 * road: as planStreet takes it. opts.walk: the sidewalk's width. opts.near(x, y): the buildings
 * round a point, as [{ id, zone, pos, rotY, X, Z, doors }]. opts.blocked(x, y, pad), opts.hits(prop)
 * and opts.keepOut as for planStreet, roads counted with their sidewalks.
 * Returns props like planStreet's; a solid one carries its own `solid` box, centered on
 * `solidAt` when that is not the prop itself. Fence panels standing in a row share one box, on the
 * first of them, so a long fence is a few bodies and not dozens.
 */
export function planFill(road, { walk = 2.5, near = () => [], blocked = () => false, hits = () => false, keepOut = [] } = {}) {
  const props = [];
  const { id, ax, ay, ux, uy, s0, s1, width, bridge, type } = road;
  if (bridge || !["arterial", "local"].includes(type) || s1 - s0 < 3 * PANEL) return props;
  const rnd = seeded(hashSeed(`fill${id}`)), half = width / 2, back = half + walk;
  const at = (s, off) => ({ x: ax + ux * s + uy * off, y: ay + uy * s - ux * off });
  const kept = (p, pad) => keepOut.some((k) => Math.hypot(p.x - k.x, p.y - k.y) < k.r + pad);
  /** May something w long (along the road) and d deep stand with its middle at (s, off)? */
  function free(side, s, off, w, d, homes) {
    for (const ds of [-w / 2, -w / 4, 0, w / 4, w / 2]) for (const dd of [-d / 2, d / 2]) {
      const p = at(s + ds, side * (off + dd));
      if (kept(p, 0) || blocked(p.x, p.y, 0.05)) return false;
      if (homes.some((b) => inDoorPath(b, p.x, p.y, 0.1) || inside(b, p.x, p.y, 0.1))) return false;
    }
    return true;
  }
  function put(k, side, s, off, extra) {
    const p = at(s, side * off), rotY = Math.atan2(-side * uy, side * ux);
    const prop = { k, x: p.x, z: p.y, rotY, v: Math.floor(rnd() * 1000), fill: true, ...extra };
    if (hits(prop)) return false;
    props.push(prop);
    return true;
  }
  const n = Math.floor((s1 - s0 - 2) / PANEL), lead = s0 + (s1 - s0 - n * PANEL) / 2;
  for (const side of [1, -1]) {
    let last = -1e9; // s of the last yard thing on this side
    let run = null;  // the fence being joined up: { head, i, n }
    for (let i = 0; i < n; i++) {
      const s = lead + (i + 0.5) * PANEL;
      // Whose lot: the first building met walking straight back from the sidewalk.
      let owner = null, gap = 0, homes = [];
      for (const d of LOOK_BACK) {
        const p = at(s, side * (back + d));
        const around = near(p.x, p.y);
        const b = around.find((o) => inside(o, p.x, p.y));
        if (b) { owner = b; gap = d; homes = around; break; }
      }
      if (!owner || gap < 3) continue; // no lot, or the wall is all but on the sidewalk
      const front = frontFor(owner);
      // A yard fence has a truck gate every eighth panel.
      if (front && !(front === "chainLink" && i % 8 === 3)) {
        const off = back + SETBACK;
        if (free(side, s, off, PANEL, 0.1, homes) && put(front, side, s, off, { len: PANEL })) {
          if (run && run.i === i - 1 && run.head.k === front && run.n < RUN) { run.i = i; run.n++; }
          else run = { head: props[props.length - 1], i, n: 1 };
          run.head.solid = solidOf(front, run.n);
          run.head.solidAt = at(s - ((run.n - 1) * PANEL) / 2, side * off);
        }
      }
      if (owner.zone === "industrial" && s - last > 7 && rnd() < 0.45) {
        let roll = rnd(), pick = YARD[0];
        for (const y of YARD) { if (roll < y[1]) { pick = y; break; } roll -= y[1]; }
        const [k, , hw, hd] = pick, deepest = Math.min(gap - 0.6 - hd, FILL_REACH - hd), nearest = SETBACK + 0.7 + hd;
        if (deepest >= nearest) {
          const off = back + nearest + rnd() * (deepest - nearest);
          if (s - hw > s0 + 1 && s + hw < s1 - 1 && free(side, s, off, 2 * hw, 2 * hd, homes)
            && put(k, side, s, off, { solid: [2 * hw - 0.08, YARD_H[k], 2 * hd - 0.08] })) last = s + hw;
        }
      }
    }
  }
  return props;
}

const FRONT_H = { picket: 0.92, hedge: 0.95, lowWall: 0.66, railing: 1.07, chainLink: 1.83 };
const FRONT_D = { picket: 0.09, hedge: 0.55, lowWall: 0.3, railing: 0.08, chainLink: 0.08 };
const YARD_H = { pallets: 1.0, drums: 0.89, dumpster: 1.4, transformer: 1.1, container: 2.6, barrier: 0.82 };
// A solid box is [along, height, depth], measured up from the sidewalk's height as the street's
// own colliders are, so a fence's box is that much shorter.
const solidOf = (k, n) => [n * PANEL, FRONT_H[k] - CURB_Y, FRONT_D[k]];
const RUN = 5; // panels to one solid box

const box = (k, c, x0, x1, y0, y1, z0, z1) => ({ k, c, b: [x0, x1, y0, y1, z0, z1] });
const cyl = (k, c, cx, cz, r, y0, y1, n = 8) => ({ k, c, cyl: [cx, cz, r, y0, y1], n });
const M = "fx_metal", T = "fx_trim", L = "fx_leaf";

/** A flat board standing in the fence plane, both faces only: a third of a box's vertices. */
function slat(k, c, x0, x1, y0, y1, z) {
  const quad = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y0, z], [x1, y1, z], [x0, y1, z]];
  return [-1, 1].map((d) => ({ k, c, tris: quad, in: [(x0 + x1) / 2, (y0 + y1) / 2, z - d] }));
}

/** A thin straight wire from (x0, y0) to (x1, y1) in the fence plane, seen from both sides. */
function wire(c, x0, y0, x1, y1, w = 0.008) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1, px = (-(y1 - y0) / len) * w, py = ((x1 - x0) / len) * w;
  const quad = [[x0 - px, y0 - py, 0], [x1 - px, y1 - py, 0], [x1 + px, y1 + py, 0], [x0 - px, y0 - py, 0], [x1 + px, y1 + py, 0], [x0 + px, y0 + py, 0]];
  const mid = [(x0 + x1) / 2, (y0 + y1) / 2];
  return [{ k: M, c, tris: quad, in: [...mid, -1] }, { k: M, c, tris: quad, in: [...mid, 1] }];
}

/** Pieces of one of this file's props, in its local frame (x along the road, +z toward it); null for any other kind. */
export function fillPieces(p) {
  const rnd = seeded(p.v * 7919 + 29), pick = (a) => a[Math.floor(rnd() * a.length)];
  const half = (p.len ?? PANEL) / 2;
  switch (p.k) {
    case "picket": {
      const c = "#EDEBE4", out = [box(T, c, -half, half, 0.22, 0.31, -0.045, -0.005), box(T, c, -half, half, 0.62, 0.71, -0.045, -0.005),
        box(T, c, -half - 0.045, -half + 0.045, 0, 0.92, -0.045, 0.045)];
      // 3.5 in pickets with a gap a little under their width.
      for (let x = -half + 0.15; x < half - 0.06; x += 0.15) out.push(...slat(T, c, x - 0.044, x + 0.044, 0.05, 0.88, 0.005));
      return out;
    }
    case "hedge": {
      const leaf = pick(["#47703B", "#567F42", "#3F6236"]), out = [box(L, leaf, -half, half, 0, 0.72, -0.24, 0.24)];
      // Clumps along the top so the crown is not a ruled line.
      for (let x = -half + 0.3; x < half; x += 0.6) {
        // A rounded clump: two rings and a crown point.
        const r = 0.28 + rnd() * 0.05, top = 0.82 + rnd() * 0.12, z = (rnd() - 0.5) * 0.04;
        const ring = (rx, rz, y) => Array.from({ length: 6 }, (_, i) => [x + rx * Math.cos((i * Math.PI) / 3), y, z + rz * Math.sin((i * Math.PI) / 3)]);
        const lo = ring(r, 0.24, 0.68), hi = ring(r * 0.7, 0.17, top - 0.04), apex = [x, top, z];
        const tris = lo.flatMap((a, i) => { const j = (i + 1) % 6; return [a, lo[j], hi[j], a, hi[j], hi[i], hi[i], hi[j], apex]; });
        out.push({ k: L, c: leaf, tris, in: [x, 0.6, z] });
      }
      return out;
    }
    case "lowWall": return [box(T, "#8E5A48", -half, half, 0, 0.58, -0.11, 0.11), box(T, "#B9B2A6", -half, half, 0.58, 0.66, -0.15, 0.15)];
    case "railing": {
      const c = "#1F2124", out = [box(M, c, -half, half, 0.14, 0.18, -0.015, 0.015), box(M, c, -half, half, 0.95, 0.99, -0.02, 0.02)];
      for (let x = -half + 0.07; x < half; x += 0.14) out.push({ ...box(M, c, x - 0.008, x + 0.008, 0, 1.07, -0.008, 0.008), cull: 5 });
      out.push(box(M, c, -half - 0.03, -half + 0.03, 0, 1.07, -0.03, 0.03));
      return out;
    }
    case "chainLink": {
      const c = "#9AA0A4", out = [cyl(M, c, -half, 0, 0.033, 0, 1.86, 6), box(M, c, -half, half, 1.8, 1.842, -0.021, 0.021)];
      // Diamonds drawn far wider than the real 50 mm mesh: the real one is a shimmer at this cost.
      const step = 0.3, lo = 0.05, hi = 1.8, h = hi - lo;
      for (let d = -half - h; d < half; d += step) {
        for (const dir of [1, -1]) {
          const x0 = dir > 0 ? d : -d, x1 = x0 + dir * h;
          // Clip the 45 degree wire to the panel.
          const t0 = Math.max(0, (dir > 0 ? -half - x0 : x0 - half) / h), t1 = Math.min(1, (dir > 0 ? half - x0 : x0 + half) / h);
          if (t1 - t0 < 0.02) continue;
          out.push(...wire(c, x0 + (x1 - x0) * t0, lo + h * t0, x0 + (x1 - x0) * t1, lo + h * t1, 0.005));
        }
      }
      return out;
    }
    case "pallets": {
      // A stack of GMA pallets, 48 x 40 x 5.7 in each.
      const out = [];
      for (let i = 0, n = 3 + Math.floor(rnd() * 4); i < n; i++) {
        const y = i * 0.145, dx = (rnd() - 0.5) * 0.06, dz = (rnd() - 0.5) * 0.06, c = pick(["#A8865A", "#97774F", "#B59468"]);
        for (const x of [-0.565, 0, 0.565]) out.push(box(T, "#7A603F", dx + x - 0.045, dx + x + 0.045, y + 0.02, y + 0.11, dz - 0.508, dz + 0.508));
        for (const z of [-0.45, -0.225, 0, 0.225, 0.45]) out.push(box(T, c, dx - 0.61, dx + 0.61, y + 0.11, y + 0.129, dz + z - 0.05, dz + z + 0.05));
        for (const z of [-0.45, 0, 0.45]) out.push(box(T, c, dx - 0.61, dx + 0.61, y, y + 0.019, dz + z - 0.05, dz + z + 0.05));
      }
      return out;
    }
    case "drums": {
      // 55 gallon steel drums, 0.585 m across and 0.88 m tall.
      const c = pick(["#2F5D8C", "#8E3B36", "#3F5C3A", "#55585C"]);
      return [[-0.31, 0.02], [0.31, -0.05]].flatMap(([x, z]) => [
        cyl(M, c, x, z, 0.29, 0, 0.88, 12), cyl(M, "#2E3236", x, z, 0.3, 0.28, 0.31, 12), cyl(M, "#2E3236", x, z, 0.3, 0.58, 0.61, 12), cyl(M, "#2E3236", x, z, 0.297, 0.86, 0.88, 12),
      ]);
    }
    case "dumpster": {
      // A 4 yard front-load container, 72 x 54 in, lids at about 1.35 m.
      const c = pick(["#2F4A3A", "#23457A", "#6E3A2E"]);
      return [box(M, c, -0.915, 0.915, 0.14, 1.28, -0.66, 0.66),
        ...[-0.46, 0.46].map((x) => box(T, "#1E2124", x - 0.45, x + 0.45, 1.28, 1.36, -0.69, 0.69)),
        ...[-0.94, 0.915].map((x) => box(M, "#2E3236", x, x + 0.025, 0.95, 1.12, -0.5, 0.5)),
        ...[[-0.8, -0.55], [0.8, -0.55], [-0.8, 0.55], [0.8, 0.55]].map(([x, z]) => box(M, "#111315", x - 0.07, x + 0.07, 0, 0.14, z - 0.07, z + 0.07))];
    }
    case "transformer": return [box(T, "#A9A59A", -0.65, 0.65, 0, 0.1, -0.6, 0.6), box(M, "#56705A", -0.55, 0.55, 0.1, 1.05, -0.5, 0.5),
      box(M, "#4A614E", -0.58, 0.58, 1.05, 1.1, -0.53, 0.53), box(T, "#D0A62C", -0.1, 0.1, 0.6, 0.78, 0.5, 0.505), box(M, "#2E3236", -0.005, 0.005, 0.12, 1.02, 0.5, 0.506)];
    case "container": {
      // A 20 ft box, 6.06 x 2.44 x 2.59 m, with its corrugations.
      const c = pick(["#8E3B36", "#23457A", "#3F6E66", "#B4622F", "#6E7378"]), out = [box(M, c, -3.0, 3.0, 0.05, 2.55, -1.18, 1.18)];
      for (const z of [-1.2, 1.2]) for (let x = -2.75; x < 2.8; x += 0.5) out.push(box(M, c, x - 0.1, x + 0.1, 0.18, 2.43, z - 0.02, z + 0.02));
      for (const x of [-3.03, 2.95]) for (const z of [-1.22, 1.14]) out.push(box(M, "#3A3F45", x, x + 0.08, 0, 2.59, z, z + 0.08));
      for (const z of [-0.45, 0.45]) out.push(box(M, "#3A3F45", 3.0, 3.03, 0.15, 2.45, z - 0.02, z + 0.02));
      return out;
    }
    case "barrier": {
      // A concrete median barrier, 10 ft long and 32 in tall, 24 in at the foot.
      const c = "#B3AFA5";
      return [box(T, c, -1.525, 1.525, 0, 0.18, -0.305, 0.305), box(T, c, -1.525, 1.525, 0.18, 0.4, -0.17, 0.17), box(T, c, -1.525, 1.525, 0.4, 0.81, -0.1, 0.1)];
    }
    default: return null;
  }
}
