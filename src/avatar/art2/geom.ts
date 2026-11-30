// art2 geometry: path helpers, the shared SVG "cel" painter, and the body measurements every layer is built from.
// Everything is deterministic maths: no randomness, no external assets.
import { mixHex } from '../model';
import type { Appearance } from '../model';
import { STYLE } from './style';

export type P = [number, number];
export const f = (n: number) => String(Math.round(n * 10) / 10);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const mirror = (p: P, cx: number): P => [2 * cx - p[0], p[1]];

/** Catmull-Rom through points as cubic Beziers (no leading M). `closed` wraps around. */
export function cr(pts: P[], closed = false, k = 1): string {
  const n = pts.length; if (n < 2) return ''; let d = '';
  const at = (i: number): P => (closed ? pts[((i % n) + n) % n]! : pts[clamp(i, 0, n - 1)]!);
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += `C${f(p1[0] + ((p2[0] - p0[0]) / 6) * k)} ${f(p1[1] + ((p2[1] - p0[1]) / 6) * k)} ${f(p2[0] - ((p3[0] - p1[0]) / 6) * k)} ${f(p2[1] - ((p3[1] - p1[1]) / 6) * k)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}
export const smoothClosed = (pts: P[]) => `M${f(pts[0]![0])} ${f(pts[0]![1])}${cr(pts, true)}Z`;
export const smoothOpen = (pts: P[]) => `M${f(pts[0]![0])} ${f(pts[0]![1])}${cr(pts)}`;
/** A tapered limb/sleeve outline along a centre line (flat ends, smooth sides). */
export function limb(pts: P[], w: number[]): string {
  const L: P[] = [], R: P[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!; let dx = b[0] - a[0], dy = b[1] - a[1]; const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
    L.push([p[0] - dy * w[i]! / 2, p[1] + dx * w[i]! / 2]); R.push([p[0] + dy * w[i]! / 2, p[1] - dx * w[i]! / 2]);
  });
  const Rr = [...R].reverse();
  return `M${f(L[0]![0])} ${f(L[0]![1])}${cr(L)}L${f(Rr[0]![0])} ${f(Rr[0]![1])}${cr(Rr)}Z`;
}

// ---- colour -------------------------------------------------------------------------------------------------------
export const shade = (c: string, t = 0.3) => mixHex(mixHex(c, '#33405e', t), c, 0.12);
/** Skin shadow: warm rose, the way cel-shaded VN sprites shade skin (never grey-purple). */
export const warm = (c: string, t = 0.3) => mixHex(mixHex(c, '#b8434f', t * 0.85), '#6a2a3a', t * 0.18);
export const light = (c: string, t = 0.28) => mixHex(c, '#ffffff', t);
export const ink = (c: string, t = 0.6) => mixHex(c, '#1f1a1e', t);

/** Id allocator: unique per render so clip paths never collide; deterministic (counter, not random). */
export class Ids { private n = 0; constructor(private pre = '') {} next(p = 'a') { return `${this.pre}${p}${++this.n}`; } }
/** Short stable hash so several dolls on one page never share clip/gradient ids. */
export const hash36 = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

export interface CelOpts { /** darkest band on the far edge (three-value shading) */ deep?: string; shade?: string; line?: string | null; lw?: number; shift?: P; extra?: string; opacity?: number; hl?: string | null }
/**
 * Paints one flat shape with soft cel shading: the whole shape in its shade tone, then the same shape slid up-left in the
 * base tone and clipped to the original, leaving a crescent of shadow on the lower/right edge. Optional lineart stroke.
 */
// The fill is shifted wide (x2.1, x1.6) so the shade reads as a cel shadow shape, not an outline sliver.
export function cel(ids: Ids, d: string, fill: string, o: CelOpts = {}): string {
  const id = ids.next('c'); const sh = o.shade ?? shade(fill); const [dx0, dy0] = o.shift ?? [-6, -5]; const dx = dx0 * STYLE.light.celShift[0], dy = dy0 * STYLE.light.celShift[1]; const line = o.line === undefined ? ink(fill) : o.line; const deep = o.deep ?? mixHex(sh, '#1c1a2a', 0.1);
  const op = o.opacity !== undefined ? ` opacity="${o.opacity}"` : '';
  const hl = o.hl ? `<path d="${d}" transform="translate(${f(dx * 2.6)} ${f(dy * 2.6)})" fill="${o.hl}" opacity=".55" clip-path="url(#${id}i)"/>` : '';
  return `<g${op}><clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${deep}"/><g clip-path="url(#${id})"><path d="${d}" transform="translate(${f(dx * 0.42)} ${f(dy * 0.42)})" fill="${sh}"/><path d="${d}" transform="translate(${f(dx)} ${f(dy)})" fill="${fill}" filter="url(#csoft)"/>${o.hl ? `<clipPath id="${id}i"><path d="${d}" transform="translate(${f(dx)} ${f(dy)})"/></clipPath>${hl}` : ''}${o.extra ?? ''}</g>${line ? `<path d="${d}" fill="none" stroke="${line}" stroke-width="${o.lw ?? 2.2}" stroke-linejoin="round" stroke-linecap="round"/>` : ''}</g>`;
}
export const stroke = (d: string, col: string, w = 2, extra = '') => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

// ---- body measurements --------------------------------------------------------------------------------------------
export const CX = 300, TOP = 50, SOLE = 1040;
export type PoseId2 = 'stand' | 'three' | 'sit' | 'lean' | 'back';
export interface ArmSet { sh: P; el: P; wr: P }
export interface Geo {
  cx: number; top: number; Hh: number; heads: number; sole: number; masc: boolean; pose: PoseId2;
  y: { chin: number; neck: number; shoulder: number; armpit: number; bust: number; under: number; waist: number; hip: number; crotch: number; knee: number; ankle: number };
  sh: number; /** torso half width at y */ tw: (y: number) => number; neckW: number;
  leg: { cx: number; thigh: number; knee: number; calf: number; ankle: number };
  arm: { sh: P; el: P; wr: P; hand: P; w: number[] };
  /** per-side arm overrides in absolute coordinates (-1 left, 1 right), used by poses */
  armOv: Partial<Record<number, ArmSet>>;
  skin: string; bustN: number;
}
const sm = (t: number) => (1 - Math.cos(Math.PI * clamp(t, 0, 1))) / 2;
export const isMasc = (a: Appearance) => String(a.body.base ?? '').startsWith('masculine');
export function geo(a: Appearance, skin: string, pose: PoseId2 = 'stand'): Geo {
  const { height, build, bust, hips, shoulders } = a.body; const masc = isMasc(a);
  const heads = masc ? 6.9 + 0.12 * height : 6.4 + 0.15 * height; const Hh = (SOLE - TOP) / heads;
  const y = { chin: TOP + Hh, neck: TOP + Hh * 1.16, shoulder: TOP + Hh * 1.34, armpit: TOP + Hh * 1.72, bust: TOP + Hh * 1.98, under: TOP + Hh * 2.24, waist: TOP + Hh * 2.72, hip: TOP + Hh * 3.4, crotch: TOP + Hh * 3.78, knee: 0, ankle: SOLE - Hh * 0.26 };
  y.knee = lerp(y.crotch, y.ankle, 0.5);
  const bw = [0, 2, 4, 7, 9, 12][build] ?? 4;
  let sh: number, armp: number, bu: number, wa: number, hp: number, neckW: number, lw: number, arm: Geo['arm'];
  if (masc) {
    const k = a.body.base === 'masculine_lean' ? 0 : a.body.base === 'masculine_broad' ? 2 : 1;
    sh = [92, 100, 110][k]! + shoulders * 2 + (build > 3 ? 2 : 0); armp = [74, 80, 88][k]! + build * 0.8; bu = armp + 4; wa = [50, 57, 65][k]! + bw * 0.5; hp = [61, 66, 72][k]! + bw * 0.45 + hips; neckW = 21;
    lw = 33 + k * 2 + hips * 0.8 + bw * 0.3;
    arm = { sh: [CX - sh + 10, y.shoulder + 10], el: [CX - sh - 12, y.waist + 6], wr: [CX - sh - 2 - hips * 0.5, y.crotch + Hh * 0.22], hand: [0, 0], w: [37 + k * 2 + bw * 0.3, 30 + k + bw * 0.25, 22] };
  } else {
    sh = STYLE.body.femShoulder + shoulders * STYLE.body.femShoulderStep + (build > 3 ? 3 : 0); armp = 60 + build; bu = 64 + bust * 3.4 + build; wa = 41 + bw * 0.55 + (build > 2 ? 1 : 0); hp = 68 + hips * 3.2 + bw * 0.75; neckW = 20;
    lw = 34 + hips * 1.6 + bw * 0.4;
    arm = { sh: [CX - sh + 8, y.shoulder + 8], el: [CX - sh - 11, y.waist + 6], wr: [CX - sh - 3 - hips * 0.6, y.crotch + Hh * STYLE.body.wristBelowCrotch], hand: [0, 0], w: [28 + bw * 0.3, 23 + bw * 0.2, 16] };
  }
  arm.hand = [arm.wr[0], arm.wr[1] + 24];
  const ctrl: [number, number][] = [[y.neck, neckW], [y.shoulder - 6, sh - 9], [y.shoulder + 6, sh - 14], [y.armpit, armp], [y.bust, bu], [y.under, armp - (masc ? 4 : 7)], [y.waist, wa], [lerp(y.waist, y.hip, 0.6), lerp(wa, hp, 0.8)], [y.hip, hp], [y.crotch + 6, hp - 3]];
  const tw = (yy: number) => { if (yy <= ctrl[0]![0]) return ctrl[0]![1]; for (let i = 1; i < ctrl.length; i++) if (yy <= ctrl[i]![0]) { const [y0, w0] = ctrl[i - 1]!, [y1, w1] = ctrl[i]!; return lerp(w0, w1, sm((yy - y0) / (y1 - y0))); } return ctrl[ctrl.length - 1]![1]; };
  const g: Geo = { cx: CX, top: TOP, Hh, heads, sole: SOLE, masc, pose, y, sh, tw, neckW, leg: { cx: (masc ? 29 : 35) + hips * (masc ? 0.7 : 0.9), thigh: lw, knee: 21 + bw * 0.2 + (masc ? 2 : 0), calf: 21 + bw * 0.25 + (masc ? 2 : 0), ankle: masc ? 12 : 11 }, arm, armOv: {}, skin, bustN: masc ? -1 : bust };
  applyArmPose(g); return g;
}
/** Arm layout per pose (left side given; the other side is mirrored unless overridden). */
function applyArmPose(g: Geo): void {
  const { sh, el, wr } = g.arm; const L = (p: P): P => p; const R = (p: P): P => mirror(p, g.cx);
  if (g.pose === 'lean' || g.pose === 'three') {
    // near (right) arm: hand on hip, elbow out; far arm relaxed with a gentle bend
    const hipW = g.tw(g.y.hip); const hx = g.cx + hipW - 6, hy = g.y.hip - 10; const s1 = R(sh);
    g.armOv[1] = { sh: s1, el: [g.cx + g.sh + 22, lerp(g.y.waist, g.y.hip, 0.2)], wr: [hx + 4, hy] };
    g.armOv[-1] = { sh: L(sh), el: [el[0] + 2, el[1] - 4], wr: [wr[0] + 12, wr[1] - 2] };
  } else if (g.pose === 'back') {
    // relaxed, hands clasped behind the back: elbows out a little, forearms angled in behind the hips
    const hipW = g.tw(g.y.hip);
    for (const k of [-1, 1]) g.armOv[k] = { sh: k < 0 ? L(sh) : R(sh), el: [g.cx + k * (g.sh + 14), g.y.waist - 2], wr: [g.cx + k * (hipW - 44), g.y.waist + 26] };
  } else if (g.pose === 'sit') {
    const ty = g.y.hip - 4;
    g.armOv[-1] = { sh: L(sh), el: [g.cx - g.sh + 4, g.y.waist + 22], wr: [g.cx - 18, ty] };
    g.armOv[1] = { sh: R(sh), el: [g.cx + g.sh - 4, g.y.waist + 22], wr: [g.cx + 18, ty] };
  }
}

/** Centre line (x offset, y) and widths of a leg for side s (-1 left, +1 right), top to ankle. */
export function legLine(g: Geo, s: number): { pts: P[]; w: number[] } {
  const x = (o: number) => g.cx + s * o;
  return { pts: [[x(g.leg.cx), g.y.crotch - 14], [x(g.leg.cx + 1), lerp(g.y.crotch, g.y.knee, 0.55)], [x(g.leg.cx - 2.5), g.y.knee], [x(g.leg.cx - 3.5), lerp(g.y.knee, g.y.ankle, 0.38)], [x(g.leg.cx - 4.5), lerp(g.y.knee, g.y.ankle, 0.7)], [x(g.leg.cx - 5), g.y.ankle]], w: [g.leg.thigh * 2, g.leg.thigh * 1.72, g.leg.knee * 2, g.leg.calf * 2.05, g.leg.calf * 1.35, g.leg.ankle * 2] };
}
/** Slice a leg limb between y0..y1 (fractions of the centre line by absolute y), widened by `grow`. */
export function legSlice(g: Geo, s: number, y0: number, y1: number, grow = 0, taper = 0): string {
  const { pts, w } = legLine(g, s); const at = (yy: number): { p: P; w: number } => { for (let i = 1; i < pts.length; i++) if (yy <= pts[i]![1]) { const t = (yy - pts[i - 1]![1]) / (pts[i]![1] - pts[i - 1]![1] || 1); return { p: [lerp(pts[i - 1]![0], pts[i]![0], t), yy], w: lerp(w[i - 1]!, w[i]!, t) }; } return { p: pts[pts.length - 1]!, w: w[w.length - 1]! }; };
  const n = 8; const lp: P[] = [], rp: P[] = [];
  for (let i = 0; i <= n; i++) { const yy = lerp(y0, y1, i / n); const q = at(yy); const hw = q.w / 2 + grow + taper * (i / n); lp.push([q.p[0] - hw, yy]); rp.push([q.p[0] + hw, yy]); }
  const Rr = [...rp].reverse(); return `M${f(lp[0]![0])} ${f(lp[0]![1])}${cr(lp)}L${f(Rr[0]![0])} ${f(Rr[0]![1])}${cr(Rr)}Z`;
}
/** Torso band between y0 and y1 following the body (plus margin m, with optional bottom flare). */
export function torsoBand(g: Geo, y0: number, y1: number, m = 3, flare = 0): string {
  const n = 12; const L: P[] = [], R: P[] = [];
  for (let i = 0; i <= n; i++) { const yy = lerp(y0, y1, i / n); const hw = g.tw(yy) + m + flare * (i / n) ** 2; L.push([g.cx - hw, yy]); R.push([g.cx + hw, yy]); }
  const Rr = [...R].reverse(); return `M${f(L[0]![0])} ${f(L[0]![1])}${cr(L)}L${f(Rr[0]![0])} ${f(Rr[0]![1])}${cr(Rr)}Z`;
}
/**
 * A garment torso that covers the shoulders: from the base of the neck it slopes down over the trapezius, rounds over
 * the shoulder joint, then follows the torso to the hem. (torsoBand starts as a flat line at shoulder height, which
 * left the upper chest and shoulders bare and made every top read as off-the-shoulder.)
 */
export function shirtBand(g: Geo, y1: number, m = 3, flare = 0): string {
  const cx = g.cx, nw = g.neckW + 5, sh = g.sh + m * 0.6 + 3;
  const L: P[] = [[cx - nw, g.y.neck - 9], [cx - nw - (sh - nw) * 0.45, g.y.neck + (g.y.shoulder - g.y.neck) * 0.28],
    [cx - sh + 7, g.y.shoulder - 8], [cx - sh - 1, g.y.shoulder + 12]];
  const n = 9;
  for (let i = 0; i <= n; i++) { const yy = lerp(g.y.armpit, y1, i / n); L.push([cx - (g.tw(yy) + m + flare * (i / n) ** 2), yy]); }
  const R: P[] = L.map(([x, y]): P => [2 * cx - x, y]);
  const Rr = [...R].reverse();
  return `M${f(L[0]![0])} ${f(L[0]![1])}${cr(L)}L${f(Rr[0]![0])} ${f(Rr[0]![1])}${cr(Rr)}Q${f(cx)} ${f(g.y.neck - 3)} ${f(L[0]![0])} ${f(L[0]![1])}Z`;
}
const lerpP = (p: P, q: P, t: number): P => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
/** Arm centre line: shoulder, biceps, elbow, forearm, wrist with a soft bow (so it is never a straight stick) and tapering widths. */
export function armLine(g: Geo, s: number): { pts: P[]; w: number[]; hand: P; dir: P } {
  const o = g.armOv[s]; const base: ArmSet = o ?? { sh: g.arm.sh, el: g.arm.el, wr: g.arm.wr }; const [a, e, w] = s < 0 || o ? [base.sh, base.el, base.wr] : [mirror(base.sh, g.cx), mirror(base.el, g.cx), mirror(base.wr, g.cx)];
  const bow = (p: P, q: P, k: number): P => { const m = lerpP(p, q, 0.5); const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [m[0] - (dy / l) * k * s * -1, m[1] + (dx / l) * k * s * -1]; };
  const b1 = bow(a, e, -3.5 * (g.masc ? 1.3 : 1)), b2 = bow(e, w, 3);
  const pts: P[] = [a, b1, e, b2, w];
  const W = g.arm.w; const ws = [W[0]!, W[0]! * 0.97, W[1]!, lerp(W[1]!, W[2]!, 0.5) + 0.8, W[2]!];
  const dx = w[0] - b2[0], dy = w[1] - b2[1], l = Math.hypot(dx, dy) || 1; const dir: P = [dx / l, dy / l];
  return { pts, w: ws, hand: [w[0] + dir[0] * 24, w[1] + dir[1] * 24], dir };
}
/** Point and width at fraction u (0..1) along a polyline by arc length. */
function along(pts: P[], ws: number[], u: number): { p: P; w: number } {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1])); const tot = seg.reduce((x, y) => x + y, 0); let d = u * tot;
  for (let i = 0; i < seg.length; i++) { if (d <= seg[i]! || i === seg.length - 1) { const t = seg[i]! ? clamp(d / seg[i]!, 0, 1) : 0; return { p: lerpP(pts[i]!, pts[i + 1]!, t), w: lerp(ws[i]!, ws[i + 1]!, t) }; } d -= seg[i]!; }
  return { p: pts[pts.length - 1]!, w: ws[ws.length - 1]! };
}
/** Sleeve along the arm from the shoulder to fraction t (0..1) of the way to the wrist, `grow` px looser, with a rounded shoulder cap. */
export function sleeve(g: Geo, s: number, t: number, grow = 3, flare = 0): string {
  const { pts, w } = armLine(g, s); const n = 7; const ps: P[] = [], ws: number[] = [];
  for (let i = 0; i <= n; i++) { const q = along(pts, w, (t * i) / n); const k = i / n; ps.push(q.p); ws.push(q.w + grow + (i === 0 ? -6 : i === 1 ? 2.5 : 0) + flare * k * k * k); } // narrow head tucks under the shoulder
  // The sleeve head sits under the garment's shoulder (shirtBand covers the shoulders now), so no extra cap: the old
  // round cap blob left small ink ticks at the shoulder points.
  return limb(ps, ws);
}

/** Leg centre x and full width at absolute y, for side s. */
export function legAt(g: Geo, s: number, yy: number): { c: number; w: number } {
  const { pts, w } = legLine(g, s);
  for (let i = 1; i < pts.length; i++) if (yy <= pts[i]![1]) { const t = (yy - pts[i - 1]![1]) / (pts[i]![1] - pts[i - 1]![1] || 1); return { c: lerp(pts[i - 1]![0], pts[i]![0], t), w: lerp(w[i - 1]!, w[i]!, t) }; }
  return { c: pts[pts.length - 1]![0], w: w[w.length - 1]! };
}
/** One trouser leg: hip half plus the leg down to hemY, `grow` looser, `flare` wider at the hem. */
export function pantLeg(g: Geo, s: number, hemY: number, grow = 3, flare = 0): string {
  const n = 12; const out: P[] = [], inn: P[] = []; const y0 = g.y.waist - 4;
  for (let i = 0; i <= n; i++) {
    const yy = lerp(y0, hemY, i / n);
    if (yy < g.y.crotch) { out.push([g.cx + s * (g.tw(yy) + grow), yy]); inn.push([g.cx + s * 0.5, yy]); }
    else { const q = legAt(g, s, yy); const k = (yy - g.y.crotch) / (hemY - g.y.crotch || 1); out.push([q.c + s * (q.w / 2 + grow + flare * k * k), yy]); inn.push([Math.max(g.cx + s * 1, q.c - s * (q.w / 2 + grow + flare * k * k)), yy]); }
  }
  const ir = [...inn].reverse();
  return `M${f(out[0]![0])} ${f(out[0]![1])}${cr(out)}L${f(ir[0]![0])} ${f(ir[0]![1])}${cr(ir)}Z`;
}
