// Body-aware garments. Every garment is generated from the rig (torso width function, arm and leg lines), so it
// follows the body parameters automatically: wider shoulders widen the shirt and move the sleeve roots; longer legs
// lengthen the trousers. Panels use the cloth material (folds, cool shadows); details (collars, plackets, buttons,
// pockets, seams with stitching, belts, cuffs) are extra meshes in the same style.
// Any garment id from the existing registry renders: the shape comes from its slot plus a few id features.
import type { Appearance, OutfitItem } from '../model';
import { GARMENT_BY_ID } from '../art2/wear';
import { mix, ramp, type Ramp } from './color';
import { blob, ellipse, tube } from './mesh';
import { KIND, flatRamp, part, type Part } from './parts';
import { mx, type P, type Rig } from './rig';
import { armLine, legLine, torsoPts } from './body';
import { ENGINE_STYLE as S } from './style';

const has = (id: string, ...k: string[]) => k.some((x) => id.includes(x));
/** Truncate a centre line at a fraction of its length (by point index, interpolated). */
function cut(l: { pts: P[]; w: number[] }, frac: number, from = 0): { pts: P[]; w: number[] } {
  const n = l.pts.length - 1; const at = (f: number) => { const x = f * n, i = Math.min(n - 1, Math.floor(x)), t = x - i; const a = l.pts[i]!, b = l.pts[i + 1]!; return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as P, w: l.w[i]! + (l.w[i + 1]! - l.w[i]!) * t }; };
  const pts: P[] = [], w: number[] = []; const k = 6; for (let i = 0; i <= k; i++) { const q = at(from + ((frac - from) * i) / k); pts.push(q.p); w.push(q.w); } return { pts, w };
}
const clothMat = (rp: Ramp, seed: number) => ({ kind: KIND.cloth, ramp: rp, hiAmt: S.highlight.cloth, seed });

export interface GarmentLayers { legwear: Part[]; feet: Part[]; lower: Part[]; upper: Part[]; outer: Part[]; acc: Part[]; head: Part[]; face: Part[] }

export function buildGarments(a: Appearance, r: Rig, outfit: OutfitItem[]): GarmentLayers {
  const L: GarmentLayers = { legwear: [], feet: [], lower: [], upper: [], outer: [], acc: [], head: [], face: [] }; let seed = 11;
  for (const it of outfit) {
    const id = String(it.id).split(':')[0]!; const slot = GARMENT_BY_ID.get(id)?.slot ?? (has(id, 'belt') ? 'acc' : 'upper');
    const rp = ramp(it.main, 0.05); const trim = ramp(it.trim ?? it.main, 0.05); const acc = ramp(it.accent ?? it.trim ?? it.main, 0.05); const m = clothMat(rp, seed++);
    if (id === 'belt' || id === 'beltwide') { L.acc.push(...belt(r, rp, id === 'beltwide')); continue; }
    if (slot === 'legwear') { const top = has(id, 'thigh', 'pantyhose', 'fishnet') ? (has(id, 'thigh') ? 0.25 : 0) : has(id, 'knee', 'warmer') ? 0.5 : 0.78; for (const s of [-1, 1]) { const l = cut(legLine(r, s, 1), 1, top); L.legwear.push(part(tube(l.pts, l.w), { ...m, alpha: has(id, 'pantyhose', 'fishnet') ? 0.45 : 1 }, S.line.inner, id)); } continue; }
    if (slot === 'footwear') { L.feet.push(...shoes(r, id, rp)); continue; }
    if (slot === 'lower') { L.lower.push(...lower(r, id, rp, m)); continue; }
    if (slot === 'full') {
      const skirtish = has(id, 'kimono', 'bathrobe', 'apron', 'swim', 'romper');
      L.lower.push(...lower(r, skirtish ? (has(id, 'swim') ? 'hotpants' : has(id, 'romper') ? 'shorts' : 'longskirt') : 'pants', rp, m));
      L.upper.push(...upper(r, id, rp, trim, acc, m));
      continue;
    }
    if (slot === 'upper') { L.upper.push(...upper(r, id, rp, trim, acc, m)); continue; }
    if (slot === 'outer') { L.outer.push(...outerwear(r, id, rp, trim, m)); continue; }
    if (slot === 'acc') { L.acc.push(...accessory(r, id, rp)); continue; }
    if (slot === 'head') { L.head.push(...headwear(r, id, rp)); continue; }
    if (slot === 'face') { L.face.push(...facewear(r, id, rp)); continue; }
  }
  return L;
}

function upper(r: Rig, id: string, rp: Ramp, trim: Ramp, acc: Ramp, m: ReturnType<typeof clothMat>): Part[] {
  const out: Part[] = []; const H = r.H;
  const sleeveless = has(id, 'tank', 'cami', 'tube', 'sportsbra', 'turtlesl', 'swim', 'overall', 'apron');
  const shortSl = has(id, 'tee', 'polo', 'short', 'puff', 'crop', 'romper', 'scrubs', 'henley') && !has(id, 'sweater');
  const hem = has(id, 'crop', 'sportsbra', 'tube') ? r.y.under + H * 0.12 : has(id, 'tucked', 'uniform', 'shirttucked', 'scrubs') ? r.y.waist + H * 0.3 : r.y.hip + H * 0.12;
  const yTop = has(id, 'tube', 'offshoulder') ? r.y.armpit - H * 0.05 : r.y.neck + H * 0.07;
  if (!sleeveless) for (const s of [-1, 1]) { const l = cut(armLine(r, s, 3.5), shortSl ? 0.4 : 0.97); out.push(part(tube(l.pts, l.w.map((w, i) => w + (shortSl ? i * 0.6 : 0))), m, S.line.outer, 'sleeve'));
    if (shortSl) { const e = l.pts[l.pts.length - 1]!, e2 = l.pts[l.pts.length - 2]!; out.push(part(tube([e2, e], [l.w[l.w.length - 1]! + 0.5, l.w[l.w.length - 1]! + 0.5]), { ...m, ramp: { ...rp, base: mix(rp.base, rp.shade, 0.3) } }, S.line.inner, 'cuff')); } }
  const T = torsoPts(r, yTop, hem, 4);
  out.push(part(tube(T.pts, T.w.map((w, i) => w + i * 0.4), { cap: false }), m, S.line.outer, 'torso'));
  // side seams with stitching
  for (const s of [-1, 1]) { const pts = T.pts.slice(3).map((p, i) => [p[0] + s * (T.w[i + 3]! - 5), p[1]] as P); out.push(part(tube(pts, pts.map(() => 0.5)), { kind: KIND.stitch, ramp: flatRamp(mix(rp.line, rp.base, 0.4)) }, 0, 'seam')); }
  // neckline / collar
  const collar = has(id, 'shirt', 'polo', 'uniform', 'oxford', 'scrubs', 'pajama', 'suit');
  if (collar) for (const s of [-1, 1]) {
    const nx = r.cx + s * r.neckW * 1.05;
    out.push(part(blob([[nx, r.y.neck - H * 0.03], [r.cx + s * 2, r.y.neck + H * 0.2], [r.cx + s * r.neckW * 2.3, r.y.neck + H * 0.15], [r.cx + s * r.neckW * 1.9, r.y.neck + H * 0.02]], { dome: 0.4, n: 3 }), clothMat(trim, 99 + s), S.line.inner, 'collar'));
  } else {
    out.push(part(tube([[r.cx - r.neckW * 1.15, r.y.neck + H * 0.06], [r.cx, r.y.neck + H * 0.15], [r.cx + r.neckW * 1.15, r.y.neck + H * 0.06]], [1.6, 2, 1.6]), { kind: KIND.flat, ramp: flatRamp(mix(rp.shade, rp.line, 0.4)) }, 0, 'neckline'));
  }
  if (has(id, 'shirt', 'oxford', 'uniform', 'polo', 'henley', 'pajama')) {
    const yb = r.y.neck + H * 0.2; const ye = has(id, 'polo', 'henley') ? r.y.neck + H * 0.6 : hem - 4;
    out.push(part(tube([[r.cx + 3, yb], [r.cx + 3, ye]], [0.55, 0.55]), { kind: KIND.flat, ramp: flatRamp(rp.line) }, 0, 'placket'));
    const nB = Math.max(2, Math.round((ye - yb) / (H * 0.3))); for (let i = 0; i <= nB; i++) out.push(part(blob(ellipse([r.cx + 0.5, yb + ((ye - yb) * i) / nB], 1.9, 1.9, 0, 10)), { kind: KIND.lit, ramp: has(id, 'uniform') ? acc : ramp('#e9e6e2', 0), hiAmt: 0.5 }, S.line.fine, 'button'));
  }
  if (has(id, 'uniform', 'shirttucked', 'oxford')) for (const s of [-1, 1]) {
    // chest pockets with flaps, and epaulettes on a uniform
    const px = r.cx + s * r.tw(r.y.bust) * 0.48, py = r.y.armpit + H * 0.02, pw = H * 0.13, ph = H * 0.15;
    out.push(part(blob([[px - pw, py], [px + pw, py], [px + pw, py + ph], [px - pw, py + ph]], { smooth: false, dome: 0.3 }), clothMat(rp, 200 + s), S.line.inner, 'pocket'));
    out.push(part(blob([[px - pw * 1.05, py - 2], [px + pw * 1.05, py - 2], [px + pw, py + ph * 0.35], [px - pw, py + ph * 0.35]], { smooth: false, dome: 0.3 }), clothMat(rp, 210 + s), S.line.inner, 'flap'));
    if (has(id, 'uniform')) { const sh = [s < 0 ? r.arm.sh[0] : mx(r, r.arm.sh[0]), r.y.shoulder - H * 0.02] as P; out.push(part(tube([[r.cx + s * r.neckW * 1.3, r.y.neck + H * 0.05], sh], [3.2, 3.6]), clothMat({ ...rp, base: rp.shade }, 300 + s), S.line.inner, 'epaulette')); }
  }
  return out;
}

function lower(r: Rig, id: string, rp: Ramp, m: ReturnType<typeof clothMat>): Part[] {
  const out: Part[] = []; const H = r.H;
  const skirt = has(id, 'skirt') && !has(id, 'short');
  const len = has(id, 'hotpants') ? 0.12 : has(id, 'shorts', 'bermuda') ? (has(id, 'bermuda') ? 0.42 : 0.25) : has(id, 'capri', 'pencil', 'culotte') ? 0.78 : 1;
  if (skirt) {
    const long = has(id, 'long', 'maxi'); const yb = long ? r.y.ankle - H * 0.3 : r.y.crotch + H * (has(id, 'mini') ? 0.35 : 0.75); const fl = has(id, 'pleat', 'flare', 'aline') ? H * 0.3 : H * 0.12;
    const wt = r.tw(r.y.waist) + 3, wh = r.tw(r.y.hip) + 5;
    out.push(part(blob([[r.cx - wt, r.y.waist], [r.cx + wt, r.y.waist], [r.cx + wh, r.y.hip], [r.cx + wh + fl, yb], [r.cx - wh - fl, yb], [r.cx - wh, r.y.hip]], { n: 4, dome: 0.6 }), m, S.line.outer, 'skirt'));
    if (has(id, 'pleat')) for (let i = -2; i <= 2; i++) out.push(part(tube([[r.cx + i * wh * 0.35, r.y.hip], [r.cx + i * (wh + fl) * 0.38, yb - 2]], [0.6, 0.9]), { kind: KIND.flat, ramp: flatRamp(rp.shade) }, 0, 'pleat'));
    return out;
  }
  const T = torsoPts(r, r.y.waist - H * 0.02, r.y.crotch + H * 0.08, 3, 5);
  out.push(part(tube(T.pts, T.w, { cap: false }), m, S.line.outer, 'pantsTop'));
  for (const s of [-1, 1]) { const l = cut(legLine(r, s, has(id, 'wide', 'palazzo', 'culotte', 'cargo', 'boot') ? 6 : 3.5), len); out.push(part(tube(l.pts, l.w.map((w, i) => w + (has(id, 'wide', 'palazzo', 'boot') ? i * 2.5 : 0))), m, S.line.outer, 'pantLeg'));
    // outer seam stitching
    const sp = l.pts.map((p, i) => [p[0] + s * (l.w[i]! - 4), p[1]] as P); out.push(part(tube(sp.slice(1), sp.slice(1).map(() => 0.5)), { kind: KIND.stitch, ramp: flatRamp(mix(rp.line, rp.base, 0.45)) }, 0, 'seam'));
    if (has(id, 'cargo')) { const k = l.pts[Math.min(2, l.pts.length - 1)]!; const px = k[0] + s * l.w[2]! * 0.5, py = (r.y.crotch + r.y.knee) / 2 - H * 0.2, pw = H * 0.17, ph = H * 0.42;
      out.push(part(blob([[px - pw, py], [px + pw, py], [px + pw, py + ph], [px - pw, py + ph]], { smooth: false, dome: 0.35 }), clothMat(rp, 400 + s), S.line.inner, 'cargoPocket'));
      out.push(part(blob([[px - pw * 1.05, py - 3], [px + pw * 1.05, py - 3], [px + pw, py + ph * 0.25], [px - pw, py + ph * 0.25]], { smooth: false, dome: 0.35 }), clothMat(rp, 410 + s), S.line.inner, 'cargoFlap')); }
  }
  out.push(part(tube([[r.cx + 2, r.y.waist + H * 0.05], [r.cx + 4, r.y.crotch - H * 0.05]], [0.7, 0.5]), { kind: KIND.stitch, ramp: flatRamp(mix(rp.line, rp.base, 0.3)) }, 0, 'fly'));
  return out;
}

function outerwear(r: Rig, id: string, rp: Ramp, trim: Ramp, m: ReturnType<typeof clothMat>): Part[] {
  const out: Part[] = []; const H = r.H; const vest = has(id, 'vest');
  const hem = has(id, 'long', 'lab', 'parka', 'peacoat') ? r.y.knee - H * (has(id, 'peacoat') ? 0.7 : 0.1) : has(id, 'crop', 'shrug') ? r.y.under : r.y.hip + H * 0.2;
  if (!vest) for (const s of [-1, 1]) { const l = cut(armLine(r, s, 6), has(id, 'shrug') ? 0.45 : 1); out.push(part(tube(l.pts, l.w), m, S.line.outer, 'coatSleeve')); }
  for (const s of [-1, 1]) {
    // two front panels that leave the garment underneath visible down the middle
    const pts: P[] = [], w: number[] = []; for (let i = 0; i <= 8; i++) { const y = r.y.neck + H * 0.06 + ((hem - r.y.neck - H * 0.06) * i) / 8; const tw = Math.max(r.tw(Math.min(y, r.y.crotch)), r.tw(r.y.hip)) + 7 + (y > r.y.hip ? (y - r.y.hip) * 0.06 : 0); const gap = r.neckW * (i < 3 ? 1.3 - i * 0.35 : 0.3); pts.push([r.cx + s * (gap + tw) / 2, y]); w.push((tw - gap) / 2); }
    out.push(part(tube(pts, w, { cap: false }), m, S.line.outer, 'coatPanel'));
    out.push(part(blob([[r.cx + s * r.neckW * 1.1, r.y.neck - H * 0.04], [r.cx + s * r.neckW * 0.9, r.y.neck + H * 0.5], [r.cx + s * r.neckW * 2.6, r.y.neck + H * 0.2]], { dome: 0.4, n: 3 }), clothMat(trim, 500 + s), S.line.inner, 'lapel'));
  }
  return out;
}

function belt(r: Rig, rp: Ramp, wide: boolean): Part[] {
  const y = r.y.waist + r.H * 0.03, h = r.H * (wide ? 0.12 : 0.075), w = r.tw(y) + 5;
  return [part(tube([[r.cx - w, y], [r.cx + w, y]], [h / 2, h / 2], { cap: false }), { kind: KIND.lit, ramp: rp, hiAmt: 0.35 }, S.line.outer, 'belt'),
    part(blob([[r.cx - h * 0.55, y - h * 0.6], [r.cx + h * 0.55, y - h * 0.6], [r.cx + h * 0.55, y + h * 0.6], [r.cx - h * 0.55, y + h * 0.6]], { smooth: false, dome: 0.5 }), { kind: KIND.lit, ramp: ramp('#b9b4a8', 0), hiAmt: 1 }, S.line.inner, 'buckle')];
}

function shoes(r: Rig, id: string, rp: Ramp): Part[] {
  const out: Part[] = []; const f = r.foot; const boot = has(id, 'boot', 'combat');
  for (const s of [-1, 1]) {
    const X = (x: number) => (s < 0 ? x : mx(r, x));
    if (boot) { const top = has(id, 'thigh') ? 0.2 : has(id, 'rain') ? 0.55 : 0.72; const l = cut(legLine(r, s, 3.5), 1, top); out.push(part(tube([...l.pts, [X(f.c[0]), f.c[1]] as P], [...l.w, l.w[l.w.length - 1]!]), { kind: KIND.lit, ramp: rp, hiAmt: 0.4 }, S.line.outer, 'bootShaft')); }
    const heel = has(id, 'pump', 'stiletto', 'wedge', 'heel') ? f.h * 0.25 : 0;
    out.push(part(blob([[X(f.c[0] - f.len * 0.5), f.c[1] + f.h * 0.5], [X(f.c[0] - f.len * 0.35), f.c[1] - f.h * 0.7 - heel], [X(f.c[0] + f.len * 0.3), f.c[1] - f.h * 0.75 - heel], [X(f.c[0] + f.len * 0.36), f.c[1] + f.h * 0.5]], { dome: 0.75 }), { kind: KIND.lit, ramp: rp, hiAmt: 0.5 }, S.line.outer, 'shoe'));
    out.push(part(tube([[X(f.c[0] - f.len * 0.52), f.c[1] + f.h * 0.5], [X(f.c[0] + f.len * 0.38), f.c[1] + f.h * 0.5]], [1.6, 1.6]), { kind: KIND.flat, ramp: flatRamp(mix(rp.line, [0.9, 0.9, 0.9], has(id, 'sneaker') ? 0.8 : 0)) }, 0, 'sole'));
  }
  return out;
}

function accessory(r: Rig, id: string, rp: Ramp): Part[] {
  const H = r.H;
  if (has(id, 'backpack')) return [-1, 1].map((s) => part(tube([[r.cx + s * r.neckW * 1.6, r.y.neck + H * 0.08], [r.cx + s * r.tw(r.y.bust) * 0.62, r.y.under]], [H * 0.06, H * 0.055]), clothMat(rp, 600 + s), S.line.inner, 'strap'));
  if (has(id, 'necktie')) return [part(tube([[r.cx, r.y.neck + H * 0.12], [r.cx + 1, r.y.under], [r.cx, r.y.waist]], [H * 0.04, H * 0.06, 0.6]), clothMat(rp, 610), S.line.inner, 'tie')];
  if (has(id, 'bowtie')) return [-1, 1].map((s) => part(blob([[r.cx, r.y.neck + H * 0.1], [r.cx + s * H * 0.11, r.y.neck + H * 0.04], [r.cx + s * H * 0.11, r.y.neck + H * 0.17]], { n: 3 }), clothMat(rp, 620 + s), S.line.inner, 'bow'));
  if (has(id, 'choker')) return [part(tube([[r.cx - r.neckW, r.y.neck - H * 0.02], [r.cx, r.y.neck + H * 0.01], [r.cx + r.neckW, r.y.neck - H * 0.02]], [2, 2.2, 2], { cap: false }), { kind: KIND.lit, ramp: rp, hiAmt: 0.5 }, S.line.fine, 'choker')];
  if (has(id, 'pendant', 'pearl')) return [part(tube([[r.cx - r.neckW * 1.2, r.y.neck + H * 0.04], [r.cx, r.y.neck + H * 0.35], [r.cx + r.neckW * 1.2, r.y.neck + H * 0.04]], [0.8, 0.8, 0.8], { cap: false }), { kind: KIND.flat, ramp: flatRamp(rp.base) }, 0, 'chain'), part(blob(ellipse([r.cx, r.y.neck + H * 0.37], 3, 3.5)), { kind: KIND.lit, ramp: rp, hiAmt: 1 }, S.line.fine, 'pendant')];
  if (has(id, 'tote', 'bag')) return [part(tube([[r.cx + r.neckW * 1.4, r.y.neck + H * 0.08], [r.cx - r.tw(r.y.hip) * 0.8, r.y.hip]], [H * 0.035, H * 0.035]), clothMat(rp, 630), S.line.inner, 'bagStrap')];
  if (has(id, 'shawl')) return [part(blob([[r.cx - r.shoulderW, r.y.shoulder], [r.cx + r.shoulderW, r.y.shoulder], [r.cx + r.shoulderW * 0.8, r.y.under], [r.cx, r.y.bust], [r.cx - r.shoulderW * 0.8, r.y.under]], { n: 4 }), clothMat(rp, 640), S.line.outer, 'shawl')];
  return [];
}
function headwear(r: Rig, id: string, rp: Ramp): Part[] {
  const { cx, top: T, H, W } = r.head;
  if (has(id, 'cap', 'beanie')) { const out = [part(blob([[cx - W * 1.12, T + H * 0.3], [cx - W * 0.9, T - H * 0.05], [cx, T - H * 0.14], [cx + W * 0.9, T - H * 0.05], [cx + W * 1.12, T + H * 0.3]], { c: [cx, T + H * 0.15], n: 5 }), clothMat(rp, 700), S.line.outer, 'hat')]; if (has(id, 'cap')) out.push(part(blob([[cx - W * 1.1, T + H * 0.3], [cx + W * 0.4, T + H * 0.26], [cx + W * 1.0, T + H * 0.36], [cx - W * 1.0, T + H * 0.38]], { n: 3, dome: 0.5 }), clothMat(rp, 701), S.line.outer, 'brim')); return out; }
  if (has(id, 'ribbon')) return [-1, 1].map((s) => part(blob([[cx + W * 0.7, T + H * 0.1], [cx + W * 0.7 + s * W * 0.35, T - H * 0.02], [cx + W * 0.7 + s * W * 0.35, T + H * 0.2]], { n: 3 }), clothMat(rp, 710 + s), S.line.inner, 'ribbon'));
  if (has(id, 'pin')) return [part(tube([[cx - W * 0.7, T + H * 0.3], [cx - W * 0.4, T + H * 0.26]], [1.6, 1.6]), { kind: KIND.lit, ramp: rp, hiAmt: 1 }, S.line.fine, 'pin')];
  return [];
}
function facewear(r: Rig, id: string, rp: Ramp): Part[] {
  const { cx, H, W } = r.head;
  if (has(id, 'mask')) return [part(blob([[cx - W * 0.9, r.head.noseY - H * 0.05], [cx + W * 0.9, r.head.noseY - H * 0.05], [cx + W * 0.7, r.y.chin - H * 0.02], [cx - W * 0.7, r.y.chin - H * 0.02]], { n: 4, dome: 0.6 }), clothMat(rp, 800), S.line.inner, 'mask')];
  if (has(id, 'sunglass')) return [-1, 1].map((s) => part(blob(ellipse([cx + s * W * 0.42, r.head.eyeY], W * 0.3, H * 0.075)), { kind: KIND.lit, ramp: ramp('#1c1c22', 0), hiAmt: 1 }, S.line.inner, 'shade'));
  if (has(id, 'hoop')) return [-1, 1].map((s) => part(tube(ellipse([cx + s * W * 0.98, r.head.eyeY + H * 0.22], 5, 6, 0, 16).concat([[cx + s * W * 0.98 + 5, r.head.eyeY + H * 0.22]]), Array(17).fill(0.9), { cap: false, n: 2 }), { kind: KIND.lit, ramp: rp, hiAmt: 1 }, 0, 'hoop'));
  return [];
}
