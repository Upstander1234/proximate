// Hierarchical procedural hair. A hairstyle is a small parameter set (HairDef); geometry is generated in layers:
//  1. back mass     (silhouette behind the body, with pointed tips)
//  2. tails/buns/braids (attached at defined scalp points)
//  3. crown cap     (covers the skull down to the hairline)
//  4. side locks    (frame the face, in front of the shoulders)
//  5. bang clumps   (pointed clumps from the part)
//  6. flyaways      (thin strands at the silhouette)
// Strand separations and gloss bands are generated per clump by the hair material, so every clump shades the same way.
import type { Appearance } from '../model';
import { colorOf } from '../model';
import { mix, ramp, type Ramp } from './color';
import { blob, ellipse, tube } from './mesh';
import { KIND, part, type Part } from './parts';
import type { P, Rig } from './rig';
import { ENGINE_STYLE as S } from './style';

export type Back = 'none' | 'nape' | 'chin' | 'shoulder' | 'long' | 'ponytail' | 'bun' | 'twintails' | 'braid' | 'twinbraids' | 'odango' | 'halfup';
export type Bangs = 'side' | 'curtain' | 'blunt' | 'swept' | 'none' | 'parted' | 'spiky';
export interface HairDef { back: Back; bangs: Bangs; volume: number; curl: number; part: number; sideLen: number }

/** Map any existing hairstyle id (art2 catalogue, lock styles, sprite styles) to a HairDef. */
export function hairDef(a: Appearance): HairDef {
  const id = String(a.hair.style ?? '').toLowerCase(); const len = (a.hair.length ?? 50) / 100;
  const d: HairDef = { back: len < 0.2 ? 'nape' : len < 0.45 ? 'chin' : len < 0.7 ? 'shoulder' : 'long', bangs: 'side', volume: 1, curl: 0, part: 0.35, sideLen: 0 };
  const has = (...k: string[]) => k.some((x) => id.includes(x));
  if (has('pixie', 'short', 'undercut', 'sidecut', 'spiky', 'quiff', 'buzz', 'crew', 'messy')) d.back = 'nape';
  if (has('bob', 'pageboy', 'lob')) d.back = has('lob') ? 'shoulder' : 'chin';
  if (has('long', 'hime', 'straight', 'wisp')) d.back = 'long';
  if (has('pony')) d.back = 'ponytail';
  if (has('bun', 'chignon', 'updo')) d.back = has('half') ? 'halfup' : 'bun';
  if (has('odango', 'spacebun', 'twinbun')) d.back = 'odango';
  if (has('twintail', 'pigtail', 'twin')) d.back = has('braid') ? 'twinbraids' : 'twintails';
  else if (has('braid', 'plait')) d.back = 'braid';
  if (has('halfup')) d.back = 'halfup';
  if (has('spiky')) d.bangs = 'spiky'; else if (has('blunt', 'hime', 'pageboy')) d.bangs = 'blunt'; else if (has('curtain', 'parted', 'middle')) d.bangs = 'curtain'; else if (has('quiff', 'slick', 'undercut')) d.bangs = 'swept';
  if (a.hair.bangs) d.bangs = (({ none: 'none', blunt: 'blunt', side: 'side', curtain: 'curtain', parted: 'curtain', swept: 'swept' } as Record<string, Bangs>)[a.hair.bangs] ?? d.bangs);
  if (has('wavy', 'curly', 'perm', 'afro', 'coily')) d.curl = has('curly', 'afro', 'coily') ? 1 : 0.5;
  if (has('afro')) d.volume = 1.5;
  d.sideLen = { none: 0.55, nape: 0.75, chin: 1.0, shoulder: 1.25, long: 1.45, ponytail: 0.85, bun: 0.8, twintails: 0.9, braid: 0.9, twinbraids: 0.9, odango: 1.4, halfup: 1.4 }[d.back];
  return d;
}
const LEN: Record<Back, number> = { none: 0, nape: 0.88, chin: 1.12, shoulder: 1.8, long: 3.0, ponytail: 0, bun: 0.9, twintails: 0, braid: 0.9, twinbraids: 0.9, odango: 3.0, halfup: 3.0 };

export function buildHair(a: Appearance, r: Rig): { back: Part[]; front: Part[]; def: HairDef } {
  const d = hairDef(a); const vol = d.volume * r.s.hairVolume; const lenK = r.s.hairLength;
  const { cx, top: T, H, W } = r.head;
  const rp0: Ramp = ramp(colorOf.hair(a.hair.color), 0.35, { shade: 0.3, deep: 0.55, hi: 0.5 });
  // hair lines are a dark of the hair colour, softer than skin/cloth ink (sprite: pink hair has rose-brown lines)
  const rp: Ramp = { ...rp0, line: mix(rp0.base, [0.18, 0.1, 0.12], 0.55) };
  const hsh = (n: number) => { const x = Math.sin(n * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };
  let seed = 1; const mat = () => ({ kind: KIND.hair, ramp: rp, hiAmt: S.highlight.hair, seed: seed++ });
  const back: Part[] = [], front: Part[] = [];
  const wv = (x: number, i: number) => x + d.curl * Math.sin(i * 1.7) * W * 0.06;

  // 1. back mass: skull-hugging top, falling sides, pointed tips
  const L = LEN[d.back] * lenK;
  if (L > 0) {
    const bottom = T + H * L; const sw = W * 1.12 * vol + (L > 1.5 ? W * 0.12 : 0);
    const pts: P[] = [[cx, T - H * 0.08 * vol], [cx + W * 0.85 * vol, T + H * 0.05], [cx + W * 1.1 * vol, T + H * 0.35]];
    const n = 7; for (let i = 0; i <= n; i++) { const t = i / n; const y = T + H * 0.45 + (bottom - T - H * 0.45) * t; pts.push([wv(cx + sw * (1 - 0.15 * t), i), y]); }
    const tips = 7; for (let i = 0; i <= tips; i++) { const x = cx + sw * 0.85 - (2 * sw * 0.85 * i) / tips; pts.push([x, bottom + (i % 2 ? -H * 0.12 : H * 0.03)]); }
    for (let i = n; i >= 0; i--) { const t = i / n; const y = T + H * 0.45 + (bottom - T - H * 0.45) * t; pts.push([wv(cx - sw * (1 - 0.15 * t), i + 3), y]); }
    pts.push([cx - W * 1.1 * vol, T + H * 0.35], [cx - W * 0.85 * vol, T + H * 0.05]);
    back.push(part(blob(pts, { c: [cx, T + H * 0.3], dome: 0.55, n: 3 }), mat(), S.line.outer, 'backMass'));
  }
  // 2. tails, buns, braids
  const tail = (root: P, mid: P, tip: P, w: number, side: number, braided = false) => {
    if (braided) {
      const seg = 9; for (let i = 0; i < seg; i++) { const t = i / seg, t2 = (i + 1) / seg; const q = (u: number): P => [root[0] + (mid[0] - root[0]) * 2 * u * (1 - u) * 2 + (tip[0] - root[0]) * u * u, root[1] + (tip[1] - root[1]) * u];
        const a0 = q(t), a1 = q(t2); const ww = w * (1 - 0.35 * t); const off = (i % 2 ? 1 : -1) * ww * 0.25;
        (side === 0 ? back : front).push(part(tube([[a0[0] + off, a0[1]], [(a0[0] + a1[0]) / 2 - off, (a0[1] + a1[1]) / 2], [a1[0] + off, a1[1] + 3]], [ww * 0.7, ww, ww * 0.6]), mat(), S.line.inner, 'braid')); }
      (side === 0 ? back : front).push(part(tube([[tip[0], tip[1]], [tip[0] + side * 3, tip[1] + H * 0.35]], [w * 0.55, 0.5]), mat(), S.line.inner, 'braidTip'));
      return;
    }
    back.push(part(tube([root, mid, [tip[0] - w * 0.3, tip[1] - H * 0.4], tip], [w * 0.7, w, w * 0.85, 0.5]), mat(), S.line.outer, 'tail'));
    back.push(part(tube([[root[0], root[1] + 4], [mid[0] + side * w * 0.3, mid[1] + H * 0.2], [tip[0] + side * w * 0.5, tip[1] - H * 0.15]], [w * 0.4, w * 0.55, 0.4]), mat(), S.line.inner, 'tailLock'));
  };
  const bun = (c: P, R: number) => { back.push(part(blob(ellipse(c, R, R * 0.92, 0, 26), { dome: 0.9 }), mat(), S.line.outer, 'bun')); back.push(part(tube([[c[0] - R * 0.6, c[1] - R * 0.2], [c[0], c[1] - R * 0.7], [c[0] + R * 0.6, c[1] - R * 0.1], [c[0] + R * 0.1, c[1] + R * 0.5]], [R * 0.2, R * 0.28, R * 0.24, 0.5]), mat(), S.line.fine, 'bunWrap')); };
  const tl = H * 2.6 * lenK;
  if (d.back === 'ponytail') tail([cx + W * 0.7, T + H * 0.12], [cx + W * 1.6, T + H * 0.5], [cx + W * 1.5, T + tl], W * 0.42, 1);
  if (d.back === 'twintails') for (const sd of [-1, 1]) tail([cx + sd * W * 0.92, T + H * 0.22], [cx + sd * W * 1.8, T + H * 0.7], [cx + sd * W * 1.6, T + tl], W * 0.4, sd);
  if (d.back === 'bun') bun([cx + W * 0.25, T - H * 0.02], W * 0.48);
  if (d.back === 'halfup') bun([cx + W * 0.7, T + H * 0.1], W * 0.34);
  if (d.back === 'odango') for (const sd of [-1, 1]) bun([cx + sd * W * 0.78, T + H * 0.02], W * 0.38);
  if (d.back === 'braid') tail([cx + W * 0.75, T + H * 0.85], [cx + W * 0.6, T + H * 1.6], [cx + W * 0.45, T + H * 0.85 + tl * 0.75], W * 0.3, 1, true);
  if (d.back === 'twinbraids') for (const sd of [-1, 1]) tail([cx + sd * W * 0.9, T + H * 0.85], [cx + sd * W * 1.05, T + H * 1.6], [cx + sd * W * 1.0, T + H * 0.85 + tl * 0.7], W * 0.24, sd, true);

  // 3. crown cap: covers the skull to the hairline
  const crownPts: P[] = [[cx, T - H * 0.07 * vol], [cx + W * 0.8 * vol, T + H * 0.02], [cx + W * 1.08 * vol, T + H * 0.3], [cx + W * 1.04, T + H * 0.56], [cx + W * 0.9, T + H * 0.42], [cx + W * 0.55, T + H * 0.26], [cx, T + H * 0.22], [cx - W * 0.55, T + H * 0.26], [cx - W * 0.9, T + H * 0.42], [cx - W * 1.04, T + H * 0.56], [cx - W * 1.08 * vol, T + H * 0.3], [cx - W * 0.8 * vol, T + H * 0.02]];
  // fanned from the part so strand lines radiate from it down the skull
  front.push(part(blob(crownPts, { c: [cx + d.part * W * 0.45, T - H * 0.03], dome: 0.75, n: 4 }), mat(), S.line.outer, 'crown'));

  // 4. side locks framing the face
  if (d.back !== 'bun' || true) {
    const sl = d.sideLen * lenK;
    for (const sd of [-1, 1]) for (const [k, off, ww] of [[0, 0, 0.24], [1, 0.14, 0.18], [2, -0.1, 0.16]] as [number, number, number][]) {
      const x0 = cx + sd * W * (0.9 - off * 0.6), y0 = T + H * 0.18; const yEnd = T + H * (sl - k * 0.12);
      front.push(part(tube([[x0, y0], [x0 + sd * W * 0.12 * vol, T + H * 0.6], [wv(x0 + sd * W * (0.08 + off), k + sd), (y0 + yEnd) / 2 + H * 0.2], [x0 + sd * W * (0.02 + off * 1.4), yEnd]], [W * ww * 0.3, W * ww * 1.05, W * ww * 0.8, 0.4]), mat(), S.line.inner, 'sideLock'));
    }
  }
  // 5. bangs: clumps from the part to pointed tips over the forehead
  const pX = cx + d.part * W * 0.45, pY = T + H * 0.02; const bang: { tip: P; w: number; bend: number }[] = [];
  const bl = T + H * 0.5;
  if (d.bangs === 'side' || d.bangs === 'swept') for (let i = 0; i < 11; i++) { const u = -1 + (2 * i) / 10; bang.push({ tip: [cx + u * W * 0.95 - W * 0.12, bl + H * (0.1 - 0.1 * Math.abs(u) + (hsh(i) - 0.5) * 0.12) * (d.bangs === 'swept' ? 0.4 : 1)], w: W * (0.15 + 0.08 * hsh(i + 7)), bend: -W * (0.12 + 0.1 * hsh(i + 3)) }); }
  if (d.bangs === 'curtain' || d.bangs === 'parted') for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) bang.push({ tip: [cx + sd * W * (0.25 + 0.17 * i), bl + H * (0.02 + 0.05 * i + (hsh(i * sd + 4) - 0.5) * 0.06)], w: W * (0.15 + 0.06 * hsh(i + 2)), bend: sd * W * 0.12 });
  if (d.bangs === 'blunt') for (let i = 0; i < 9; i++) { const u = -1 + (2 * i) / 8; bang.push({ tip: [cx + u * W * 0.85, bl + H * 0.06], w: W * 0.2, bend: 0 }); }
  if (d.bangs === 'spiky') for (let i = 0; i < 5; i++) { const u = -1 + (2 * i) / 4; bang.push({ tip: [cx + u * W * 0.9, T + H * 0.38 + (i % 2) * H * 0.06], w: W * 0.3, bend: u * W * 0.1 }); }
  for (const b of bang) {
    const root: P = [pX + (b.tip[0] - pX) * 0.25, pY]; const mid: P = [(root[0] + b.tip[0]) / 2 + b.bend, (root[1] + b.tip[1]) / 2];
    front.push(part(tube([root, mid, b.tip], [b.w * 0.75, b.w, d.bangs === 'blunt' ? b.w * 0.55 : 0.4]), mat(), S.line.inner, 'bang'));
  }
  // 6. flyaways
  return { back, front, def: d };
}
