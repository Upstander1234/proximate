// Face: a parameterized head mesh plus independent component meshes (eye white, iris, pupil, catchlights, lids,
// lashes, brows, nose, mouth, blush, freckles, makeup, marks, piercings, glasses). Every component is placed from the
// head frame (centre, crown, height, half-width), so face-shape parameters move all of them consistently. Iris, pupil
// and catchlights are clipped to the eye opening, so unusual combinations never spill outside the eye.
import type { Appearance } from '../model';
import { colorOf } from '../model';
import { hex, mix, ramp, type Ramp, type RGB } from './color';
import { blob, ellipse, tube } from './mesh';
import { KIND, flatRamp, part, type Part } from './parts';
import type { P, Rig } from './rig';
import { ENGINE_STYLE as S } from './style';

/** Expression as blend weights (Live2D-style parameters). */
export interface Expr { smile: number; open: number; eyeOpen: number; browUp: number; browIn: number; blush: number }
const EXPR: Record<string, Partial<Expr>> = {
  neutral: {}, happy: { smile: 0.8, eyeOpen: 0.9 }, smile: { smile: 0.6 }, laugh: { smile: 1, open: 0.5, eyeOpen: 0.6 }, sad: { smile: -0.6, browUp: 0.7, browIn: 0.5 },
  tired: { eyeOpen: 0.62, smile: -0.2 }, angry: { browIn: -0.8, smile: -0.4 }, surprised: { eyeOpen: 1.18, open: 0.6, browUp: 1 }, shock: { eyeOpen: 1.2, open: 0.8, browUp: 1 },
  flustered: { blush: 1, eyeOpen: 1.05, smile: -0.1, browUp: 0.4 }, worried: { browUp: 0.6, browIn: 0.6, smile: -0.3 }, pout: { smile: -0.3, blush: 0.4 }, thinking: { browUp: 0.3, smile: -0.1 },
  cry: { browUp: 0.8, browIn: 0.7, smile: -0.7, eyeOpen: 0.75 }, smug: { smile: 0.5, eyeOpen: 0.75 }, shout: { open: 1, browIn: -0.6 },
};
export const expr = (name?: string): Expr => ({ smile: 0, open: 0, eyeOpen: 1, browUp: 0, browIn: 0, blush: 0, ...(EXPR[name ?? 'neutral'] ?? {}) });

const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function headOutline(r: Rig): { pts: P[]; c: P } {
  const { cx, top: T, H, W } = r.head; const s = r.s;
  const half: P[] = [[0.05, 0], [0.72, 0.035], [0.97, 0.22], [1, 0.44], [0.96 * s.cheek, 0.6], [0.8 * s.jawW, 0.78], [0.46 * s.jawW, 0.92], [0.12 * s.chin, 1]];
  const R = half.map(([x, y]) => [cx + x * W, T + y * H] as P);
  const Lf = [...half].reverse().map(([x, y]) => [cx - x * W, T + y * H] as P);
  return { pts: [...R, ...Lf], c: [cx, T + H * 0.55] };
}

export function buildFace(a: Appearance, r: Rig, skin: Ramp, exName?: string): { under: Part[]; ears: Part[]; head: Part[]; features: Part[] } {
  const ex = expr(exName ?? a.expression); const { cx, H, W } = r.head; const s = r.s;
  const skinMat = { kind: KIND.lit, ramp: skin, hiAmt: S.highlight.skin };
  const under: Part[] = [], ears: Part[] = [], head: Part[] = [], f: Part[] = [];
  // jaw shadow on the neck
  under.push(part(blob(ellipse([cx, r.y.chin + H * 0.05], r.neckW * 1.25, H * 0.1)), { kind: KIND.soft, ramp: flatRamp(skin.deep), alpha: 0.55 }, 0));
  for (const sd of [-1, 1]) ears.push(part(blob(ellipse([cx + sd * W * 0.97, r.head.eyeY + H * 0.05], W * 0.13, H * 0.11, sd * 0.2, 18), { dome: 0.7 }), skinMat, S.line.outer, 'ear'));
  const ho = headOutline(r);
  // the face plane is drawn nearly flat-lit, as in the sprite; form comes from the side shadow and the hair's cast shadow
  head.push(part(blob(ho.pts, { c: [ho.c[0] - W * 0.25, ho.c[1]], dome: 0.42, n: 5 }), skinMat, S.line.outer, 'head'));
  head.push(part(blob([[cx - W * 0.9, r.head.top + H * 0.3], [cx + W * 0.95, r.head.top + H * 0.3], [cx + W * 0.85, r.head.top + H * 0.5], [cx, r.head.top + H * 0.47], [cx - W * 0.85, r.head.top + H * 0.5]], { n: 4 }), { kind: KIND.soft, ramp: flatRamp(skin.shade), alpha: 0.55 }, 0, 'hairShadow'));

  const lash: RGB = hex('#2a1a1f'); const hairC = colorOf.hair(a.face.browColor === 'hair' || !a.face.browColor ? a.hair.color : a.face.browColor);
  const browCol = mix(hex(hairC), [0.12, 0.08, 0.1], 0.45);
  const eyeR = ramp(colorOf.eye(a.face.eyeColor), 0.2, { shade: 0.32, deep: 0.7, hi: 0.55 });
  const ew = W * 0.45 * s.eyeSize, eh = ew * 0.62 * s.eyeOpen * ex.eyeOpen;
  for (const sd of [-1, 1]) {
    const exx = cx + sd * W * 0.44 * s.eyeSpacing, ey = r.head.eyeY; const tilt = s.eyeTilt * eh * 0.22;
    const L = (x: number, y: number): P => [exx + sd * x * ew * 0.5, ey + y * eh * 0.5 - (x > 0 ? tilt * x : 0)];
    const upper: P[] = [L(-1, 0.1), L(-0.6, -0.72), L(0, -1), L(0.6, -0.86), L(1.02, -0.15)];
    const lower: P[] = [L(1.02, -0.15), L(0.7, 0.55), L(0, 0.78), L(-0.6, 0.55), L(-1, 0.1)];
    const clip: [number, number, number, number] = [exx, ey - eh * 0.05, ew * 0.52, eh * 0.56];
    f.push(part(blob([...upper, ...lower.slice(1, -1)], { dome: 0.4 }), { kind: KIND.eyeWhite, ramp: { ...flatRamp(hex('#fbf6f3')), shade: hex('#d8c6cc') }, clip }, 0, 'eyeWhite'));
    const ir = Math.min(eh * 0.62, ew * 0.4) * s.irisSize; const ic: P = [exx + sd * ew * 0.02, ey + eh * 0.04];
    f.push(part(blob(ellipse(ic, ir * 0.92, ir, 0, 26)), { kind: KIND.iris, ramp: eyeR, clip, ctr: [ic[0], ic[1], ir] }, 0, 'iris'));
    f.push(part(blob(ellipse([ic[0], ic[1] + ir * 0.05], ir * 0.4, ir * 0.48, 0, 18)), { kind: KIND.flat, ramp: flatRamp(mix(eyeR.deep, [0.04, 0.03, 0.05], 0.6)), clip }, 0, 'pupil'));
    f.push(part(blob(ellipse([ic[0] - ir * 0.38, ic[1] - ir * 0.42], ir * 0.3, ir * 0.26, 0, 16)), { kind: KIND.flat, ramp: flatRamp([1, 1, 1]), clip, alpha: 0.95 }, 0, 'catch'));
    f.push(part(blob(ellipse([ic[0] + ir * 0.35, ic[1] + ir * 0.42], ir * 0.12, ir * 0.1, 0, 12)), { kind: KIND.flat, ramp: flatRamp([1, 1, 1]), clip, alpha: 0.8 }, 0, 'catch2'));
    // upper lid + lash line: thick, tapering in, flicking past the outer corner
    const lw = H * 0.016 * (a.face.lash ? 1.15 : 0.85);
    f.push(part(tube([L(-1.02, 0.12), L(-0.6, -0.76), L(0, -1.04), L(0.62, -0.9), L(1.05, -0.2), L(1.3 + (a.face.lash ? 0.12 : 0), -0.42)], [lw * 0.3, lw * 0.75, lw, lw, lw * 0.75, lw * 0.1]), { kind: KIND.flat, ramp: flatRamp(lash) }, 0, 'lid'));
    if (a.face.liner && a.face.liner !== 'none') f.push(part(tube([L(0.6, -0.9), L(1.05, -0.2), L(1.5, -0.6)], [lw * 0.5, lw * 0.7, lw * 0.05]), { kind: KIND.flat, ramp: flatRamp(lash) }, 0, 'liner'));
    f.push(part(tube([L(0.95, 0.1), L(0.55, 0.62), L(0, 0.8), L(-0.4, 0.66)], [lw * 0.08, lw * 0.32, lw * 0.25, lw * 0.05]), { kind: KIND.flat, ramp: flatRamp(mix(lash, skin.deep, 0.5)), alpha: 0.75 }, 0, 'lowerLid'));
    // brow
    const by = ey - eh * 0.5 - H * (0.07 + 0.025 * ex.browUp); const arch = H * 0.022 * s.browArch; const bw = H * 0.011 * s.browThick;
    const inY = H * 0.02 * ex.browIn;
    f.push(part(tube([[exx - sd * ew * 0.55, by + arch * 0.4 - inY], [exx + sd * ew * 0.05, by - arch], [exx + sd * ew * 0.62, by + arch * 0.3]], [bw * 1.1, bw, bw * 0.25]), { kind: KIND.flat, ramp: flatRamp(browCol) }, 0, 'brow'));
    // blush
    const blush = Math.max(0.18 * (r.masc ? 0.3 : 1), ex.blush * 0.5, a.skin.blush ? 0.3 : 0, a.makeup?.blush && a.makeup.blush !== 'none' && a.makeup.blush !== 'auto' ? 0.35 : 0);
    f.push(part(blob(ellipse([exx + sd * ew * 0.12, ey + eh * 1.15], ew * 0.55, eh * 0.38, 0, 20)), { kind: KIND.soft, ramp: flatRamp(hex('#f07a86')), alpha: blush }, 0, 'blush'));
  }
  // nose: a small shadow plane on the shaded side and a tick
  const ny = r.head.noseY, nw = W * 0.08 * s.noseW;
  f.push(part(blob(ellipse([cx + nw * 0.8, ny - H * 0.03 * s.noseL], nw * 0.7, H * 0.045 * s.noseL, 0.2, 14)), { kind: KIND.soft, ramp: flatRamp(skin.shade), alpha: 0.7 }, 0, 'noseShadow'));
  f.push(part(tube([[cx + nw * 0.5, ny - H * 0.01], [cx + nw * 0.1, ny + H * 0.012], [cx - nw * 0.4, ny + H * 0.008]], [0.25, 0.9, 0.2]), { kind: KIND.flat, ramp: flatRamp(skin.line) }, 0, 'nose'));
  // freckles (deterministic positions)
  const fr = a.skin.freckles ?? 0;
  for (let i = 0; i < fr * 14; i++) { const u = hash(i + 1) * 2 - 1, v = hash(i + 50); const p: P = [cx + u * W * 0.6, r.head.eyeY + H * (0.08 + v * 0.12)]; if (Math.abs(u) < 0.12) continue; f.push(part(blob(ellipse(p, 0.9 + hash(i + 9) * 0.7, 0.8 + hash(i + 3) * 0.6, 0, 8)), { kind: KIND.flat, ramp: flatRamp(mix(skin.deep, [0.55, 0.3, 0.25], 0.4)), alpha: 0.45 }, 0, 'freckle')); }
  // marks
  const spots: Record<string, P> = { cheekL: [cx - W * 0.5, r.head.eyeY + H * 0.14], cheekR: [cx + W * 0.5, r.head.eyeY + H * 0.14], lipL: [cx - W * 0.22, r.head.mouthY - H * 0.02], lipR: [cx + W * 0.22, r.head.mouthY - H * 0.02], eyeL: [cx - W * 0.62, r.head.eyeY + H * 0.06], eyeR: [cx + W * 0.62, r.head.eyeY + H * 0.06], chin: [cx + W * 0.12, r.y.chin - H * 0.05], neck: [cx - r.neckW * 0.5, r.y.neck] };
  for (const m of [...(a.skin.moles ?? []), ...(a.skin.beauty ?? [])]) if (spots[m]) f.push(part(blob(ellipse(spots[m], 1.4, 1.4, 0, 10)), { kind: KIND.flat, ramp: flatRamp(hex('#3a2226')) }, 0, 'mole'));
  // mouth
  const my = r.head.mouthY, mw = W * 0.2 * s.mouthW; const curve = H * 0.022 * ex.smile;
  const lipC = a.makeup?.lipstick && a.makeup.lipstick !== 'none' ? hex(a.face.lipColor ?? '#c0405a') : mix(skin.line, hex('#a0404a'), 0.4);
  if (ex.open > 0.05) {
    const oh = H * 0.05 * ex.open;
    f.push(part(blob([[cx - mw * 0.8, my], [cx, my - oh * 0.2 + curve * 0.3], [cx + mw * 0.8, my], [cx + mw * 0.4, my + oh], [cx - mw * 0.4, my + oh]]), { kind: KIND.flat, ramp: flatRamp(hex('#6a2632')) }, S.line.fine, 'mouthOpen'));
  } else {
    f.push(part(tube([[cx - mw, my - curve], [cx - mw * 0.4, my + curve * 0.25], [cx + mw * 0.3, my + curve * 0.3], [cx + mw, my - curve]], [0.3, 1.0, 1.0, 0.3]), { kind: KIND.flat, ramp: flatRamp(lipC) }, 0, 'mouth'));
    f.push(part(blob(ellipse([cx, my + H * 0.025], mw * 0.45, H * 0.012, 0, 14)), { kind: KIND.soft, ramp: flatRamp(a.makeup?.lipstick && a.makeup.lipstick !== 'none' ? lipC : skin.shade), alpha: 0.5 }, 0, 'lowerLip'));
  }
  // piercings
  for (const p of a.piercings ?? []) {
    const at: P | null = /ear|lobe|helix/.test(p) ? [cx - W * 0.97, r.head.eyeY + H * 0.14] : /nose/.test(p) ? [cx + W * 0.08, r.head.noseY] : /lip/.test(p) ? [cx + W * 0.12, my + H * 0.02] : /brow/.test(p) ? [cx + W * 0.6, r.head.eyeY - H * 0.12] : null;
    if (at) for (const q of /ear|lobe|helix/.test(p) ? [at, [2 * cx - at[0], at[1]] as P] : [at]) f.push(part(blob(ellipse(q, 1.8, 1.8, 0, 10)), { kind: KIND.lit, ramp: ramp('#d8d8e0', 0), hiAmt: 1 }, S.line.fine, 'piercing'));
  }
  f.push(...glasses(a, r, ew, eh));
  return { under, ears, head, features: f };
}

function glasses(a: Appearance, r: Rig, ew: number, eh: number): Part[] {
  const kind = a.face.glasses ?? 'none'; if (kind === 'none') return [];
  const col = hex(a.face.glassesColor ?? '#25272c'); const { cx, W } = r.head; const out: Part[] = [];
  const t = kind === 'thin' ? 0.9 : kind === 'half' ? 1.3 : 1.9; const ey = r.head.eyeY;
  const lens = (sd: number): P[] => {
    const exx = cx + sd * W * 0.44 * r.s.eyeSpacing; const rw = ew * 0.68, rh = Math.max(eh * 0.95, ew * 0.45);
    if (kind === 'round') return ellipse([exx, ey + rh * 0.08], rw, rh, 0, 30).concat([ellipse([exx, ey + rh * 0.08], rw, rh, 0, 30)[0]!]);
    const k = 0.25; const pts: P[] = [[exx - rw, ey - rh * 0.7], [exx + rw, ey - rh * 0.78], [exx + rw * (1 + k * 0.1), ey + rh * 0.5], [exx + rw * 0.7, ey + rh * 0.92], [exx - rw * 0.7, ey + rh * 0.92], [exx - rw * 1.02, ey + rh * 0.45], [exx - rw, ey - rh * 0.7]];
    return kind === 'half' ? pts.slice(0, 3) : pts;
  };
  for (const sd of [-1, 1]) {
    const L = lens(sd);
    out.push(part(blob(L.slice(0, -1), { smooth: true, n: 3 }), { kind: KIND.soft, ramp: flatRamp([0.85, 0.92, 1]), alpha: 0.18 }, 0, 'lens'));
    out.push(part(tube(L, L.map(() => t), { n: 4, cap: false }), { kind: KIND.lit, ramp: ramp(a.face.glassesColor ?? '#25272c', 0.1), hiAmt: 0.6 }, 0, 'frame'));
    const outerTop = sd < 0 ? L[0]! : L[1]!;
    out.push(part(tube([[outerTop[0], outerTop[1] + 1], [cx + sd * W * 0.9, ey - eh * 0.05]], [t * 0.9, t * 0.7]), { kind: KIND.flat, ramp: flatRamp(col) }, 0, 'temple'));
  }
  const l0 = lens(-1), l1 = lens(1);
  out.push(part(tube([[l0[1]![0], l0[1]![1] + 3], [cx, ey - eh * 0.45], [l1[0]![0], l1[0]![1] + 3]], [t * 0.8, t * 0.7, t * 0.8]), { kind: KIND.flat, ramp: flatRamp(col) }, 0, 'bridge'));
  return out;
}
