// Body: skin meshes built from the canonical rig. Torso, neck, limbs and hands are tubes whose widths come from the
// rig's width function, so every shape parameter flows into one continuous silhouette.
import { blob, ellipse, tube } from './mesh';
import { KIND, part, type Part } from './parts';
import type { Ramp } from './color';
import { mx, type P, type Rig } from './rig';
import { ENGINE_STYLE as S } from './style';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function torsoPts(r: Rig, y0: number, y1: number, m = 0, n = 9): { pts: P[]; w: number[] } {
  const pts: P[] = [], w: number[] = [];
  for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n); pts.push([r.cx, y]); w.push(r.tw(y) + m); }
  return { pts, w };
}
/** One arm (side -1 left, +1 right) as a centre line with widths, shoulder to wrist. */
export function armLine(r: Rig, side: number, grow = 0): { pts: P[]; w: number[] } {
  const X = (x: number) => (side < 0 ? x : mx(r, x));
  const { sh, el, wr, w } = r.arm;
  return { pts: [[X(sh[0] + r.H * 0.13), sh[1] - r.H * 0.1], [X(sh[0] + r.H * 0.01), sh[1] + r.H * 0.04], [X(sh[0] - r.H * 0.01), sh[1] + r.H * 0.25], [X(el[0]), el[1]], [X(lerp(el[0], wr[0], 0.5)), lerp(el[1], wr[1], 0.5)], [X(wr[0]), wr[1]]], w: [w[0] * 0.35 + grow * 0.5, w[0] * 1.08 + grow, w[0] + grow, (w[0] + w[1]) / 2 + grow, w[1] * 0.92 + grow, w[2] + grow] };
}
export function legLine(r: Rig, side: number, grow = 0): { pts: P[]; w: number[] } {
  const X = (x: number) => (side < 0 ? x : mx(r, x)); const L = r.leg;
  return { pts: [[X(L.hip[0]), L.hip[1] - r.H * 0.1], [X(L.hip[0] + r.H * 0.01), lerp(L.hip[1], L.knee[1], 0.45)], [X(L.knee[0]), L.knee[1]], [X(lerp(L.knee[0], L.ankle[0], 0.4)), lerp(L.knee[1], L.ankle[1], 0.33)], [X(L.ankle[0]), L.ankle[1]]], w: [L.w[0] + grow, L.w[0] * 0.86 + grow, L.w[1] + grow, L.w[2] + grow, L.w[3] + grow] };
}

export function buildBody(r: Rig, skin: Ramp): { back: Part[]; front: Part[]; hands: Part[]; feet: Part[] } {
  const mat = { kind: KIND.lit, ramp: skin, hiAmt: S.highlight.skin };
  const back: Part[] = [], front: Part[] = [], hands: Part[] = [], feet: Part[] = [];
  for (const s of [-1, 1]) { const L = legLine(r, s); back.push(part(tube(L.pts, L.w), mat, S.line.outer, 'leg')); }
  const T = torsoPts(r, r.y.neck + r.H * 0.05, r.y.crotch + r.H * 0.05);
  back.push(part(tube(T.pts, T.w, { cap: false }), mat, S.line.outer, 'torso'));
  // neck: a tapered tube from under the jaw into the trapezius
  back.push(part(tube([[r.cx, r.y.chin - r.H * 0.12], [r.cx, r.y.neck], [r.cx, r.y.shoulder - r.H * 0.04]], [r.neckW * 0.95, r.neckW, r.neckW * 1.25], { cap: false }), mat, S.line.outer, 'neck'));
  for (const s of [-1, 1]) { const A = armLine(r, s); front.push(part(tube(A.pts, A.w), mat, S.line.outer, 'arm')); }
  for (const s of [-1, 1]) {
    const X = (x: number) => (s < 0 ? x : mx(r, x)); const c: P = [X(r.hand.c[0]), r.hand.c[1]]; const R = r.hand.r;
    // a relaxed hand: palm blob plus a thumb lobe toward the body
    hands.push(part(blob(ellipse(c, R * 0.62, R * 1.05, s * 0.12, 22), { dome: 0.85 }), mat, S.line.outer, 'hand'));
    hands.push(part(blob(ellipse([c[0] - s * R * 0.45, c[1] - R * 0.25], R * 0.22, R * 0.5, -s * 0.5, 16), { dome: 0.8 }), mat, S.line.inner, 'thumb'));
  }
  for (const s of [-1, 1]) {
    const X = (x: number) => (s < 0 ? x : mx(r, x)); const f = r.foot;
    feet.push(part(blob([[X(f.c[0] - f.len * 0.45), f.c[1] + f.h * 0.4], [X(f.c[0] - f.len * 0.3), f.c[1] - f.h * 0.5], [X(f.c[0] + f.len * 0.25), f.c[1] - f.h * 0.6], [X(f.c[0] + f.len * 0.32), f.c[1] + f.h * 0.4]], { dome: 0.7 }), mat, S.line.outer, 'foot'));
  }
  return { back, front, hands, feet };
}
