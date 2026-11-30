// Mesh primitives. Every part of a character is one of two shapes:
//  - a TUBE: a centre line with a width per point (limbs, torso, neck, hair clumps, sleeves, trouser legs, strokes);
//  - a BLOB: a closed, star-shaped outline fanned from a centre (head, hands, feet, hair masses, eyes, pockets).
// Each vertex carries `nxy`, the 2D part of a surface normal (y up): across a tube it runs -perp..+perp, from a blob's
// centre to its rim it runs 0..radial. The fragment shader reconstructs z, so a flat 2D mesh shades like a volume
// (cylinders and domes). `edge` is the screen-space direction to grow the mesh by for its outline (inverted hull).
import type { P } from './rig';

export interface Geo { pos: number[]; nxy: number[]; uv: number[]; edge: number[]; idx: number[] }
const empty = (): Geo => ({ pos: [], nxy: [], uv: [], edge: [], idx: [] });

/** Catmull-Rom sample of an open polyline: `n` samples per segment. Also interpolates a per-point scalar list. */
export function sampleOpen(pts: P[], vals: number[][], n = 8): { p: P[]; v: number[][]; t: number[] } {
  const out: P[] = [], ov: number[][] = [], ts: number[] = []; const N = pts.length;
  const at = (i: number) => pts[Math.max(0, Math.min(N - 1, i))]!;
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < n || (i === N - 2 && k === n); k++) {
    const t = k / n; const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2); const t2 = t * t, t3 = t2 * t;
    const c = (a: number, b: number, c2: number, d: number) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3);
    out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]); ov.push(vals.map((vs) => vs[i]! + (vs[i + 1]! - vs[i]!) * t)); ts.push((i + t) / (N - 1));
  }
  return { p: out, v: ov, t: ts };
}
/** Catmull-Rom sample of a closed loop. */
export function sampleClosed(pts: P[], n = 6): P[] {
  const N = pts.length; const out: P[] = []; const at = (i: number) => pts[((i % N) + N) % N]!;
  for (let i = 0; i < N; i++) for (let k = 0; k < n; k++) {
    const t = k / n; const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2); const t2 = t * t, t3 = t2 * t;
    const c = (a: number, b: number, c2: number, d: number) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3);
    out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
  }
  return out;
}

/**
 * Tube along `pts` with half-widths `w` (optionally a different right side `wr`). `bulge` < 1 flattens the shading
 * (cloth panels), `cap` grows the outline past the two ends.
 */
export function tube(pts: P[], w: number[], o: { wr?: number[]; n?: number; cap?: boolean } = {}): Geo {
  const g = empty(); const s = sampleOpen(pts, [w, o.wr ?? w], o.n ?? 8); const M = s.p.length;
  for (let i = 0; i < M; i++) {
    const a = s.p[Math.max(0, i - 1)]!, b = s.p[Math.min(M - 1, i + 1)]!; let tx = b[0] - a[0], ty = b[1] - a[1]; const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
    const px = -ty, py = tx; // perpendicular (screen space, y down): left side for a downward line is +x
    const [wl, wr] = s.v[i]!; const p = s.p[i]!;
    for (const [side, ww] of [[-1, wl], [1, wr]] as [number, number][]) {
      g.pos.push(p[0] + px * side * ww!, p[1] + py * side * ww!);
      g.nxy.push(px * side, -py * side); g.uv.push((side + 1) / 2, s.t[i]!);
      let ex = px * side, ey = py * side; if (o.cap !== false && (i === 0 || i === M - 1)) { const d = i === 0 ? -1 : 1; ex += tx * d * 0.9; ey += ty * d * 0.9; }
      g.edge.push(ex, ey);
    }
    if (i > 0) { const k = (i - 1) * 2; g.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  return g;
}
/** Filled star-shaped outline fanned from `c` (defaults to the centroid). `dome` < 1 flattens the shading. */
export function blob(outline: P[], o: { c?: P; n?: number; dome?: number; smooth?: boolean } = {}): Geo {
  const g = empty(); const pts = o.smooth === false ? outline : sampleClosed(outline, o.n ?? 6);
  const c = o.c ?? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
  const dome = o.dome ?? 1;
  g.pos.push(c[0], c[1]); g.nxy.push(0, 0); g.uv.push(0.5, 0); g.edge.push(0, 0);
  pts.forEach((p, i) => {
    const dx = p[0] - c[0], dy = p[1] - c[1]; const m = Math.hypot(dx, dy) || 1;
    g.pos.push(p[0], p[1]); g.nxy.push((dx / m) * dome, (-dy / m) * dome); g.uv.push(i / pts.length, 1);
    // outline grows along the local outward normal of the outline, not the radial direction (fine on thin shapes)
    const a = pts[(i - 1 + pts.length) % pts.length]!, b = pts[(i + 1) % pts.length]!; let nx = b[1] - a[1], ny = -(b[0] - a[0]); const nm = Math.hypot(nx, ny) || 1; nx /= nm; ny /= nm;
    if (nx * dx + ny * dy < 0) { nx = -nx; ny = -ny; }
    g.edge.push(nx, ny);
    g.idx.push(0, 1 + i, 1 + ((i + 1) % pts.length));
  });
  return g;
}
export const ellipse = (c: P, rx: number, ry: number, rot = 0, n = 28): P[] => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; const x = Math.cos(t) * rx, y = Math.sin(t) * ry; return [c[0] + x * Math.cos(rot) - y * Math.sin(rot), c[1] + x * Math.sin(rot) + y * Math.cos(rot)] as P; });
