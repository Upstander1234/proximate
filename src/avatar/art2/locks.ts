// Lock-based hair: a hairstyle is DATA (a list of locks in head-relative units), and one renderer draws every style
// the same way. Each lock is its own tapered, pointed shape with three-value cel shading, its own outline, and a
// highlight that follows the lock's direction. Locks are drawn in depth order, so later locks overlap earlier ones
// and cast a contact shadow onto them. Front locks also cast a shadow onto the forehead.
//
// Units: x is in head half-widths from the centre line (−1 left edge of the face, +1 right), y is in head heights
// from the top of the head (0 crown, ~0.58 eye line, 1 chin). This keeps a style valid at any head size.
import { colorOf, mixHex, type Appearance } from '../model';
import { cr, f, Ids, ink, light, type Geo, type P } from './geom';
import { headPath } from './face';
import { STYLE } from './style';

/** One lock: root and tip in head units, root width (px at Hh 150), how far its middle bows sideways, and depth. */
export interface Lock { r: [number, number]; t: [number, number]; w: number; bend?: number; hl?: number }
export interface LockStyle { label: string; back: Lock[]; crown: number; front: Lock[]; side: Lock[] }

const L = (rx: number, ry: number, tx: number, ty: number, w: number, bend = 0, hl = 1): Lock => ({ r: [rx, ry], t: [tx, ty], w, bend, hl });

export const LOCK_STYLES: Record<string, LockStyle> = {
  // Short layered cut with a heavy diagonal sweep across the brow, pointed nape, and one flick off the crown.
  layeredshort: {
    label: 'Layered short (swept)', crown: 1.18,
    back: [L(-0.9, 0.35, -1.2, 0.98, 30, -6), L(-0.4, 0.3, -0.75, 1.08, 34, -4), L(0.2, 0.3, 0.2, 1.1, 34, 3), L(0.7, 0.3, 0.95, 1.05, 32, 5), L(0.9, 0.2, 1.32, 0.62, 26, -10), L(0.55, 0.05, 1.12, -0.02, 22, -6)],
    side: [L(-0.95, 0.3, -1.02, 0.86, 18, -3), L(0.98, 0.32, 1.05, 0.95, 20, 4, 0.6)],
    front: [L(0.75, 0.12, 0.9, 0.52, 20, 4, 0.7), L(0.42, 0.06, 0.36, 0.47, 22, 3, 0.8), L(-0.62, 0.15, -0.98, 0.5, 20, -4), L(0.05, 0.04, -0.46, 0.55, 30, 10, 1), L(0.28, 0.05, -0.1, 0.42, 20, 6, 0.9)],
  },
  // Chin-length layered bob with soft middle-parted curtain bangs.
  layeredbob: {
    label: 'Layered bob (curtain)', crown: 1.12,
    back: [L(-0.9, 0.3, -1.18, 1.18, 34, -6), L(-0.45, 0.3, -0.7, 1.24, 36, -3), L(0.45, 0.3, 0.7, 1.24, 36, 3), L(0.9, 0.3, 1.18, 1.18, 34, 6)],
    side: [L(-0.92, 0.28, -1.05, 1.12, 22, -4), L(0.92, 0.28, 1.05, 1.12, 22, 4, 0.6)],
    front: [L(-0.05, 0.05, -0.78, 0.55, 30, -8), L(0.05, 0.05, 0.78, 0.55, 30, 8, 0.7), L(-0.35, 0.1, -0.95, 0.72, 22, -6), L(0.35, 0.1, 0.95, 0.72, 22, 6, 0.6)],
  },
  // Long straight hair with wispy, uneven bangs.
  layeredlongwisp: {
    label: 'Long with wispy bangs', crown: 1.12,
    back: [L(-0.9, 0.3, -1.3, 2.3, 40, -10), L(-0.4, 0.3, -0.6, 2.45, 42, -4), L(0.4, 0.3, 0.6, 2.45, 42, 4), L(0.9, 0.3, 1.3, 2.3, 40, 10)],
    side: [L(-0.95, 0.3, -1.15, 1.7, 22, -6), L(0.95, 0.3, 1.15, 1.7, 22, 6, 0.6)],
    front: [L(-0.75, 0.1, -0.98, 0.78, 13, -3), L(-0.45, 0.04, -0.6, 0.6, 12, -2), L(-0.15, 0.03, -0.36, 0.5, 11, -3), L(0.1, 0.03, -0.05, 0.47, 10, 2, 0.8), L(0.38, 0.04, 0.3, 0.55, 12, 3, 0.7), L(0.65, 0.08, 0.72, 0.66, 12, 3, 0.7), L(0.9, 0.14, 1.0, 0.85, 12, 4, 0.6)],
  },
};

interface Pal { base: string; sh: string; deep: string; hl: string; line: string }
function pal(a: Appearance): Pal {
  const base = colorOf.hair(a.hair.color);
  return { base, sh: mixHex(base, '#5a2030', 0.24), deep: mixHex(base, '#2a1018', 0.42), hl: mixHex(light(base, 0.32), '#f0d8c0', 0.2), line: ink(base, 0.72) };
}

const at = (g: Geo, u: [number, number]): P => [g.cx + u[0] * 53, g.top + u[1] * g.Hh];

/** A tapered lock: rounded root, sides bowing by `bend`, sharp tip. */
function lockPath(g: Geo, k: Lock): { d: string; mid: P; dir: P; p0: P; p1: P } {
  const p0 = at(g, k.r), p1 = at(g, k.t); const dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len; const w = k.w * 1.75 * (g.Hh / 150) / 2; const b = (k.bend ?? 0) * (g.Hh / 150);
  const pt = (t: number, side: number, wk: number): P => [p0[0] + dx * t + nx * (side * w * wk + b * Math.sin(Math.PI * t)), p0[1] + dy * t + ny * (side * w * wk + b * Math.sin(Math.PI * t))];
  const A: P[] = [pt(0.04, -1, 0.7), pt(0.3, -1, 1), pt(0.68, -1, 0.6), p1]; const B: P[] = [pt(0.68, 1, 0.55), pt(0.3, 1, 0.95), pt(0.04, 1, 0.7)];
  const d = `M${f(A[0]![0])} ${f(A[0]![1])}${cr(A)}${cr([p1, ...B])}Q${f(p0[0] - dx / len * w * 1.4)} ${f(p0[1] - dy / len * w * 1.4)} ${f(A[0]![0])} ${f(A[0]![1])}Z`;
  return { d, mid: pt(0.45, 0, 0), dir: [dx / len, dy / len], p0, p1 };
}

function drawLock(g: Geo, ids: Ids, k: Lock, P: Pal, contact = true): string {
  const { d, dir, p0, p1 } = lockPath(g, k); const id = ids.next('lk');
  // light from the upper left: the shadow side is the lock's right/lower side
  const sx = -4.5, sy = -3;
  let s = `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${P.deep}"/><g clip-path="url(#${id})">`;
  s += `<path d="${d}" transform="translate(${f(sx * 0.25)} ${f(sy * 0.25)})" fill="${P.sh}"/><path d="${d}" transform="translate(${f(sx * 0.8)} ${f(sy * 0.6)})" fill="${P.base}" filter="url(#csoft)"/>`;
  // directional highlight: a thin tapered sliver along the lock, a third of the way down, on the lit side
  if ((k.hl ?? 1) > 0) {
    const a = 0.18, b = 0.48; const q = (t: number, o: number): P => [p0[0] + (p1[0] - p0[0]) * t - dir[1] * o, p0[1] + (p1[1] - p0[1]) * t + dir[0] * o];
    const w = 3.2 * (g.Hh / 150);
    s += `<path d="M${f(q(a, -w)[0])} ${f(q(a, -w)[1])}Q${f(q((a + b) / 2, -w * 2.2)[0])} ${f(q((a + b) / 2, -w * 2.2)[1])} ${f(q(b, -w * 0.2)[0])} ${f(q(b, -w * 0.2)[1])}Q${f(q((a + b) / 2, w * 0.4)[0])} ${f(q((a + b) / 2, w * 0.4)[1])} ${f(q(a, -w)[0])} ${f(q(a, -w)[1])}Z" fill="${P.hl}" opacity="${f(0.75 * (k.hl ?? 1))}"/>`;
  }
  s += strands(g, k, P);
  // contact shadow near the root, where the lock tucks under its neighbours
  if (contact) s += `<path d="${d}" transform="translate(0 ${f(-g.Hh * 0.1)})" fill="${P.deep}" opacity=".35"/>`;
  s += `</g><path d="${d}" fill="none" stroke="${P.line}" stroke-width="2.6" stroke-linejoin="round"/>`;
  return s;
}

/** Deterministic 0..1 sequence seeded from the lock's own coordinates (same lock, same strands, every render). */
function rng(seed: number): () => number { let x = (Math.floor(seed * 1000) >>> 0) || 7; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
/**
 * Strand detail (STYLE.hair): the sprite's hair is hundreds of thin tapered strands, each edged in a darker hair tone,
 * with long glossy streaks a third of the way down. Each lock gets several hairline strands running root to tip
 * (spread across its width, bowing with the lock), dark strand lines in the shadow tone, and bright gloss streaks.
 */
function strands(g: Geo, k: Lock, P: Pal): string {
  const p0 = at(g, k.r), p1 = at(g, k.t); const dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len; const w = k.w * 1.75 * (g.Hh / 150) / 2; const b = (k.bend ?? 0) * (g.Hh / 150);
  const r = rng(k.r[0] * 13.7 + k.r[1] * 71.3 + k.t[0] * 5.1 + k.t[1]);
  const pt = (t: number, o: number): P => { const taper = 1 - 0.75 * t; return [p0[0] + dx * t + nx * (o * w * taper + b * Math.sin(Math.PI * t)), p0[1] + dy * t + ny * (o * w * taper + b * Math.sin(Math.PI * t))]; };
  const sw = STYLE.hair.strandWidth * (g.Hh / 150); let out = '';
  const line = (o: number, t0: number, t1: number, col: string, wd: number, op: number) => {
    const pts: P[] = [0, 0.33, 0.66, 1].map((u) => pt(t0 + (t1 - t0) * u, o + (r() - 0.5) * 0.08));
    out += `<path d="M${f(pts[0]![0])} ${f(pts[0]![1])}${cr(pts)}" fill="none" stroke="${col}" stroke-width="${f(wd)}" stroke-linecap="round" opacity="${f(op)}"/>`;
  };
  const n = STYLE.hair.strandsPerLock;
  for (let i = 0; i < n; i++) {
    const o = -0.85 + (1.7 * (i + 0.5)) / n + (r() - 0.5) * 0.12;
    // dark strand separations, denser on the shadow (right/lower) side of the lock
    line(o, 0.02 + r() * 0.15, 0.7 + r() * 0.3, o > 0 ? P.deep : P.sh, sw * (0.7 + r() * 0.6), 0.35 + 0.35 * Math.max(0, o));
  }
  // gloss streaks: long, thin, bright, on the lit side a third of the way down
  for (let i = 0; i < STYLE.hair.glossStreaks; i++) { const o = -0.55 + r() * 0.5; line(o, 0.14 + r() * 0.06, 0.42 + r() * 0.12, P.hl, sw * 1.6, 0.55 * (k.hl ?? 1)); }
  return out;
}

/** Crown mass: the dome the locks grow from, so no scalp shows between them. */
function crown(g: Geo, ids: Ids, st: LockStyle, P: Pal): string {
  const cx = g.cx, T = g.top, H = g.Hh, w = 53 * st.crown; const id = ids.next('cr');
  const pts: P[] = [[cx - w, T + H * 0.62], [cx - w * 1.02, T + H * 0.3], [cx - w * 0.7, T + H * 0.02], [cx, T - H * 0.08], [cx + w * 0.72, T + H * 0.0], [cx + w * 1.04, T + H * 0.28], [cx + w, T + H * 0.62]];
  const d = `M${f(pts[0]![0])} ${f(pts[0]![1])}${cr(pts)}Q${f(cx)} ${f(T + H * 0.22)} ${f(pts[0]![0])} ${f(pts[0]![1])}Z`;
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${P.sh}"/><g clip-path="url(#${id})"><path d="${d}" transform="translate(-9 -7)" fill="${P.base}"/><path d="M${f(cx - w * 0.75)} ${f(T + H * 0.2)}Q${f(cx - w * 0.2)} ${f(T - H * 0.02)} ${f(cx + w * 0.25)} ${f(T + H * 0.06)}Q${f(cx - w * 0.2)} ${f(T + H * 0.08)} ${f(cx - w * 0.75)} ${f(T + H * 0.26)}Z" fill="${P.hl}" opacity=".6"/></g><path d="${d}" fill="none" stroke="${P.line}" stroke-width="2.8"/>`;
}

export const isLockStyle = (style: string) => !!LOCK_STYLES[style];

/** Behind the head: back locks and the crown dome. */
export function drawLockBack(a: Appearance, g: Geo, ids: Ids): string {
  const st = LOCK_STYLES[a.hair.style]!; const P = pal(a);
  return st.back.map((k) => drawLock(g, ids, k, P, false)).join('');
}

/** In front of the face: the bangs' cast shadow on the forehead, then side locks, then bangs (later = nearer). */
export function drawLockFront(a: Appearance, g: Geo, ids: Ids, skin: string): string {
  const st = LOCK_STYLES[a.hair.style]!; const P = pal(a); const id = ids.next('fh');
  const shadowCol = mixHex(skin, '#a8404c', 0.32);
  const cast = st.front.map((k) => lockPath(g, k).d).join('');
  let out = `<clipPath id="${id}"><path d="${headPath(g, a.face.jaw)}"/></clipPath><g clip-path="url(#${id})"><path d="${cast}" transform="translate(5 ${f(g.Hh * 0.05)})" fill="${shadowCol}" opacity=".75"/></g>`;
  out = crown(g, ids, st, P) + out;
  out += st.side.map((k) => drawLock(g, ids, k, P)).join('');
  out += st.front.map((k) => drawLock(g, ids, k, P)).join('');
  return out;
}
