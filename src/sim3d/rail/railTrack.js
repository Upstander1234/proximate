// railTrack.js: the parts of the railway that do not move, built with the city's own chunks
// (../world/buildWorld.js): ballast, ties and rails, the roadway panels, stop lines, masts and
// crossbucks of each level crossing, station platforms, and the buildings the lines end in.
// The trains, the gate arms and the lamps are ./railView.js.
import { railLayout, mastsOf, GAUGE, TRACK_OFFSET } from "./railLogic.js";

// The world is flat and a road crosses at its own level, so the track is laid low, its head 0.16 m
// up: a wheel at WHEEL_Y then meets the rail on the line and nearly the road on a crossing.
const BALLAST_H = 0.08, TIE_H = 0.1, RAIL_TOP = 0.16;
export const WHEEL_Y = 0.1;
const TIE = { len: 2.6, w: 0.23, every: 0.6 };  // m [A] 8 ft 6 in ties; US spacing is about 0.5 m, wider here for the vertex count
const PLATFORM_H = 0.75;                        // m: level with a bilevel car's low doors, 25 in above the rail [A]
const PIECE = 60;
export const MAST_H = 4, LAMP_Y = 2.6, LAMP_X = 0.38; // m [A: MUTCD 8D, lamps 7.5 to 9.5 ft up, 30 in apart]
export const ARM_Y = 1.15;                      // m [A: MUTCD 8D, arm 3.5 to 4.5 ft above the road]

const C = { ballast: "#7D766C", tie: "#4E4035", rail: "#8A7F76", white: "#ECECE6", steel: "#9AA0A4", black: "#1B1C1E", cabinet: "#A9AFB1", concrete: "#A9A59B", tactile: "#D9B436", shed: "#8E8A80", dark: "#1A1917", roof: "#5D6166" };
const box = (k, c, x0, x1, y0, y1, z0, z1, extra) => ({ k, c, b: [x0, x1, y0, y1, z0, z1], ...extra });

/** A crossing mast at the origin; +z is the way its traffic goes, so its lamps look back along -z. */
function mastPieces() {
  const out = [
    { k: "fx_trim", c: C.concrete, cyl: [0, 0, 0.32, 0, 0.14], n: 8 },
    { k: "fx_metal", c: C.steel, cyl: [0, 0, 0.065, 0.1, MAST_H], n: 8 },
    { k: "fx_metal", c: C.steel, cyl: [0, 0, 0.16, MAST_H, MAST_H + 0.12], n: 10 },   // the bell
    box("fx_metal", C.steel, -0.17, 0.17, ARM_Y - 0.28, ARM_Y + 0.28, 0.06, 0.42),     // the gate machine
    box("fx_metal", C.black, -LAMP_X, LAMP_X, LAMP_Y - 0.03, LAMP_Y + 0.03, -0.1, 0.1),
  ];
  // Crossbuck, 48 by 9 in blades [A: MUTCD R15-1], and the pairs of lamps facing each way.
  for (const a of [Math.PI / 4, -Math.PI / 4]) for (const z of [-0.1, 0.1]) out.push(box("fx_trim", C.white, -0.61, 0.61, 3.41, 3.64, z - 0.01, z + 0.01, { r: { axis: "z", a, o: [0, 3.525, z] } }));
  for (const x of [-LAMP_X, LAMP_X]) for (const z of [-0.13, 0.13]) {
    // A 24 in black backing plate as an octagon, and the hood over the lens.
    for (const a of [0, Math.PI / 4]) out.push(box("fx_metal", C.black, x - 0.28, x + 0.28, LAMP_Y - 0.28, LAMP_Y + 0.28, z - 0.012, z + 0.012, { r: { axis: "z", a, o: [x, LAMP_Y, z] } }));
    const f = Math.sign(z);
    out.push(box("fx_metal", C.black, x - 0.17, x + 0.17, LAMP_Y + 0.16, LAMP_Y + 0.18, Math.min(z, z + f * 0.25), Math.max(z, z + f * 0.25)));
  }
  return out;
}
const CABINET = [
  box("fx_trim", C.concrete, -1, 1, 0, 0.12, -0.7, 0.7), box("fx_metal", C.cabinet, -0.9, 0.9, 0.12, 2.3, -0.6, 0.6),
  box("fx_metal", C.steel, -0.98, 0.98, 2.3, 2.38, -0.68, 0.68), box("fx_metal", C.steel, -0.4, 0.4, 0.25, 2.1, -0.62, -0.6),
];
/** The building at a line's end: open toward +z, where the track runs out of it. */
function shedPieces(len, half) {
  const w = half + 0.35, h = 6.4;
  return [
    box("fx_trim", C.shed, -w, -half, 0, h, -len, 0), box("fx_trim", C.shed, half, w, 0, h, -len, 0), box("fx_trim", C.shed, -w, w, 0, h, -len - 0.35, -len),
    box("fx_trim", C.dark, -half, half, 0.17, h, -len + 0.1, -len + 0.2), box("fx_metal", C.roof, -w - 0.3, w + 0.3, h, h + 0.35, -len - 0.6, 0.6),
    box("fx_trim", C.concrete, -w, w, 5.4, h, 0, 0.3), box("fx_trim", C.concrete, -w, -half, 0, 5.4, 0, 0.3), box("fx_trim", C.concrete, half, w, 0, 5.4, 0, 0.3),
  ];
}

/** Queue the railway's chunk jobs. later, add, flatBox, colored and deferBox are buildWorld's own. */
export function buildRailTrack({ map, later, add, flatBox, colored, deferBox, roadY, palette }) {
  const layout = railLayout(map), mast = mastPieces();
  for (const l of layout.lines) {
    // The track, straight piece by straight piece, stopped at each roadway (its sidewalks lie over it).
    const gaps = l.crossings.map((c) => [c.s - c.half, c.s + c.half]).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < l.path.pts.length; i++) {
      const a = l.path.pts[i - 1], b = l.path.pts[i], n = Math.max(1, Math.ceil((b.s - a.s) / PIECE)), rotY = Math.atan2(b.x - a.x, b.y - a.y);
      for (let k = 0; k < n; k++) {
        const s0 = a.s + ((b.s - a.s) * k) / n, s1 = a.s + ((b.s - a.s) * (k + 1)) / n, m = l.path.at((s0 + s1) / 2), mid = (s0 + s1) / 2;
        later(m.x, m.y, () => {
          const runs = [];
          let from = s0;
          for (const [g0, g1] of gaps) if (g1 > from && g0 < s1) { if (g0 > from) runs.push([from, g0]); from = Math.max(from, g1); }
          if (from < s1) runs.push([from, s1]);
          const pieces = [];
          for (const [r0, r1] of runs) {
            const z0 = r0 - mid - 0.03, z1 = r1 - mid + 0.03, wide = l.offsets.at(-1) + 1.9; // a lap, so a curve shows no gaps
            pieces.push(box("fx_ballast", C.ballast, -wide, wide, 0, BALLAST_H, z0, z1));
            for (const off of l.offsets) {
              for (const side of [-1, 1]) { const x = off + (side * GAUGE) / 2; pieces.push(box("fx_rail", C.rail, x - 0.037, x + 0.037, BALLAST_H, RAIL_TOP, z0, z1, { cull: 5 })); }
              for (let s = Math.ceil(r0 / TIE.every) * TIE.every; s < r1; s += TIE.every) {
                pieces.push(box("fx_tie", C.tie, off - TIE.len / 2, off + TIE.len / 2, BALLAST_H - 0.02, TIE_H, s - mid - TIE.w / 2, s - mid + TIE.w / 2, { cull: 5 }));
              }
            }
          }
          colored.add(pieces, { x: m.x, y: m.y }, rotY);
        });
      }
    }
    if (l.sheds) for (const end of [0, 1]) {
      const p = l.path.at(end ? l.path.len - l.sheds : l.sheds), rotY = Math.atan2(p.ux, p.uy) + (end ? Math.PI : 0), half = l.double ? 4.4 : 3.2, depth = l.sheds;
      later(p.x, p.y, () => {
        colored.add(shedPieces(depth, half), { x: p.x, y: p.y }, rotY);
        const cs = Math.cos(rotY), sn = Math.sin(rotY), at = (x, z) => [p.x + x * cs + z * sn, p.y - x * sn + z * cs];
        for (const x of [-half - 0.17, half + 0.17]) { const [wx, wz] = at(x, -depth / 2); deferBox("rail_shed", wx, 3.2, wz, 0.35, 6.4, depth, rotY); }
        const [bx, bz] = at(0, -depth - 0.17); deferBox("rail_shed", bx, 3.2, bz, 2 * half + 0.7, 6.4, 0.35, rotY);
      });
    }
    for (const st of l.platforms) {
      const p = l.path.at(st.s), rotY = Math.atan2(p.ux, p.uy), inner = l.offsets.at(-1) + 1.66, w = 3.35;
      later(p.x, p.y, () => {
        const h = st.len / 2, pieces = [];
        for (const f of [-1, 1]) {
          const X = (a, b) => (f > 0 ? [a, b] : [-b, -a]);
          pieces.push(box("fx_stone", C.concrete, ...X(inner, inner + w), 0, PLATFORM_H, -h, h));
          // The yellow tactile strip along the edge, 24 in deep [A: ADA 810.5.2], and shelters to wait under.
          pieces.push(box("fx_trim", C.tactile, ...X(inner + 0.05, inner + 0.66), PLATFORM_H, PLATFORM_H + 0.012, -h, h, { cull: 5 }));
          for (const z of [-h * 0.55, h * 0.55]) {
            pieces.push(box("fx_metal", C.roof, ...X(inner + 1, inner + w - 0.05), PLATFORM_H + 2.6, PLATFORM_H + 2.72, z - 4, z + 4));
            for (const e of [-3.6, 0, 3.6]) pieces.push(box("fx_metal", C.steel, ...X(inner + w - 0.35, inner + w - 0.23), PLATFORM_H, PLATFORM_H + 2.6, z + e - 0.06, z + e + 0.06));
            pieces.push(box("fx_trim", C.tie, ...X(inner + 2.3, inner + 2.8), PLATFORM_H + 0.42, PLATFORM_H + 0.48, z - 2, z + 2));
            for (const e of [-1.7, 1.7]) pieces.push(box("fx_metal", C.steel, ...X(inner + 2.35, inner + 2.75), PLATFORM_H, PLATFORM_H + 0.42, z + e - 0.04, z + e + 0.04));
          }
        }
        colored.add(pieces, { x: p.x, y: p.y }, rotY);
        const cs = Math.cos(rotY), sn = Math.sin(rotY);
        for (const f of [-1, 1]) { const x = f * (inner + w / 2); deferBox("platform_col", p.x + x * cs, PLATFORM_H / 2, p.y - x * sn, w, PLATFORM_H, st.len, rotY); }
      });
    }
    for (const c of l.crossings) later(c.x, c.y, () => {
      // Across the roadway: panels about level with it (2 cm proud, so they show at any distance), and the rails in them.
      const p = l.path.at(c.s), rotY = Math.atan2(p.ux, p.uy), len = 2 * c.half;
      for (const off of l.offsets) {
        const at = (x) => [c.x + p.uy * x, c.y - p.ux * x];
        const [px, pz] = at(off);
        add(flatBox("xdeck", px, pz, len, 2.7, 0, 0.02, rotY), "xdeck", palette.xdeck);
        for (const side of [-1, 1]) { const [rx, rz] = at(off + (side * GAUGE) / 2); add(flatBox("xrail", rx, rz, len, 0.075, 0, 0.026, rotY), "xrail", "#A39A90"); }
      }
      for (const m of mastsOf(c)) {
        const yaw = Math.atan2(m.dx, m.dy);
        colored.add(mast, { x: m.x, y: m.y }, yaw);
        deferBox("xpost_col", m.x, MAST_H / 2, m.y, 0.3, MAST_H, 0.3, yaw);
        // The stop line, 24 in wide over the approach half of the road. [A: MUTCD 3B.16]
        const o = c.half / 2 + 0.1, w = c.half - 0.4;
        add(flatBox("xstop", c.x - m.dx * c.stop + m.rx * o, c.y - m.dy * c.stop + m.ry * o, 0.6, w, roadY, 0.002, yaw), "white", palette.white);
      }
      // The signal cabinet, on the first corner clear of a platform.
      for (const sr of [1, -1]) for (const sx of [1, -1]) {
        const s = c.s + sr * (c.half + 3.9);
        if (l.platforms.some((q) => Math.abs(q.s - s) < q.len / 2 + 1.2)) continue;
        const off = TRACK_OFFSET * (l.double ? 1 : 0) + 3.6, x = p.x + p.ux * sr * (c.half + 3.9) + p.uy * sx * off, z = p.y + p.uy * sr * (c.half + 3.9) - p.ux * sx * off;
        colored.add(CABINET, { x, y: z }, rotY + Math.PI / 2);
        deferBox("xcab_col", x, 1.2, z, 1.96, 2.4, 1.36, rotY + Math.PI / 2);
        return;
      }
    });
  }
}
