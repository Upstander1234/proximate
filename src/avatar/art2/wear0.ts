// art2 wardrobe: ~50 garments and accessories drawn from the body measurements. Ids reuse the pixel doll's catalog ids.
import type { OutfitItem } from '../model';
import { armLine, cel, cr, f, ink, lerp, light, legAt, legSlice, pantLeg, shade, shirtBand, sleeve, smoothClosed, stroke, torsoBand, type Geo, type Ids, type P , warm } from './geom';

export interface Ctx { g: Geo; ids: Ids; it: OutfitItem; main: string; trim: string; accent: string; skin: string }
export type Slot = 'legwear' | 'footwear' | 'lower' | 'upper' | 'full' | 'outer' | 'acc' | 'head' | 'face';
export interface Garment { id: string; label: string; slot: Slot; z: number; /** drawn after the front hair */ late?: boolean; draw: (c: Ctx) => string }
export const GARMENTS: Garment[] = [];
export const reg = (id: string, label: string, slot: Slot, z: number, draw: (c: Ctx) => string, late = false) => { GARMENTS.push({ id, label, slot, z, draw, late }); };
export const GARMENT_BY_ID = new Map<string, Garment>();

export const pattern = (c: Ctx, col: string): string => {
  const p = c.it.pattern; if (!p || p === 'solid') return '';
  const dk = shade(col, 0.5); let s = '';
  if (p === 'stripes') for (let y = 0; y < 1100; y += 22) s += `<rect x="0" y="${y}" width="600" height="9" fill="${dk}" opacity=".45"/>`;
  else if (p === 'dots' || p === 'hearts' || p === 'stars') for (let y = 0; y < 1100; y += 26) for (let x = (y / 26) % 2 ? 0 : 13; x < 600; x += 26) s += `<circle cx="${x}" cy="${y}" r="3.4" fill="${p === 'dots' ? light(col, 0.5) : dk}" opacity=".6"/>`;
  else if (p === 'floral') for (let y = 0; y < 1100; y += 34) for (let x = (y / 34) % 2 ? 0 : 17; x < 600; x += 34) s += `<circle cx="${x}" cy="${y}" r="4" fill="${c.accent}" opacity=".55"/><circle cx="${x}" cy="${y}" r="1.5" fill="#fff" opacity=".7"/>`;
  else { for (let y = 0; y < 1100; y += 24) s += `<rect x="0" y="${y}" width="600" height="${p === 'gingham' ? 12 : 5}" fill="${dk}" opacity=".35"/>`; for (let x = 0; x < 600; x += 24) s += `<rect x="${x}" y="0" width="${p === 'gingham' ? 12 : 5}" height="1100" fill="${dk}" opacity=".35"/>`; }
  return s;
};
export const fillOf = (c: Ctx, col = c.main, d = '', extra = '', o: { lw?: number; shift?: P } = {}) => cel(c.ids, d, col, { extra: pattern(c, col) + extra, ...o });
// Sleeves; long ones crease at the inside of the elbow, short ones get a fold near the shoulder.
export const sleevesOf = (c: Ctx, t: number, grow = 3, col = c.main, flare = 0) => [-1, 1].map((s) => {
  const { pts } = armLine(c.g, s); const el = pts[2]!, sh = pts[0]!;
  const fold = t > 0.6
    ? stroke(`M${f(el[0] - 9)} ${f(el[1] - 6)}q9 7 18 2M${f(el[0] - 7)} ${f(el[1] + 8)}q8 5 15 0`, shade(col, 0.6), 1.8, ' opacity=".35"')
    : stroke(`M${f(sh[0] - s * 4)} ${f(sh[1] + 16)}q${f(s * 6)} 10 ${f(s * 4)} 22`, shade(col, 0.6), 1.6, ' opacity=".28"');
  return fillOf(c, col, sleeve(c.g, s, t, grow, flare), fold);
}).join('');
export const buttons = (c: Ctx, y0: number, y1: number, n: number, col = c.trim) => { let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${c.g.cx}" cy="${f(lerp(y0, y1, i / Math.max(1, n - 1)))}" r="2.6" fill="${col}" stroke="${ink(col)}" stroke-width="1"/>`; return s; };
/** Bust shaping: soft shadow under each breast and a highlight, in the garment's own tones. */
// One soft fold under the bust across the whole width. (The earlier per-side curve plus a white highlight dot read as
// marks on the chest at small sizes.)
const bustShade = (c: Ctx, col: string) => {
  const { g } = c; if (g.masc || g.bustN < 1) return '';
  const w = g.tw(g.y.bust) * 0.78, y = g.y.bust + 18;
  return `<path d="M${f(g.cx - w)} ${f(y)}Q${f(g.cx)} ${f(y + 10)} ${f(g.cx + w)} ${f(y)}" fill="none" stroke="${shade(col, 0.5)}" stroke-width="2" stroke-linecap="round" opacity=".22"/>`;
};
/** Neckline: a skin-coloured cut-out over the garment, with its own shading and line. */
export const neck = (c: Ctx, kind: 'crew' | 'v' | 'scoop' | 'high' | 'square' | 'boat', depth = 1): string => {
  const { g } = c; const y0 = g.y.neck - 10; const cx = g.cx;
  if (kind === 'high') return '';
  const w = kind === 'boat' ? 58 : kind === 'square' ? 30 : kind === 'scoop' ? 34 : 18; const d = kind === 'v' ? `M${f(cx - w - 4)} ${f(y0)}L${f(cx)} ${f(y0 + 52 * depth)}L${f(cx + w + 4)} ${f(y0)}Z` : kind === 'square' ? `M${f(cx - w)} ${f(y0)}L${f(cx - w)} ${f(y0 + 24 * depth)}L${f(cx + w)} ${f(y0 + 24 * depth)}L${f(cx + w)} ${f(y0)}Z` : `M${f(cx - w - 2)} ${f(y0)}Q${f(cx - w)} ${f(y0 + 30 * depth)} ${f(cx)} ${f(y0 + 30 * depth)}Q${f(cx + w)} ${f(y0 + 30 * depth)} ${f(cx + w + 2)} ${f(y0)}Z`;
  return cel(c.ids, d, c.skin, { shift: [-2, -6], shade: warm(c.skin, 0.4), line: ink(c.main, 0.5), lw: 2 });
};

// Side folds from under each arm toward the waist, and a little gathering where the hem meets the hips.
function topFolds(c: Ctx, hem: number): string {
  const g = c.g; const col = c.main; let s = '';
  for (const k of [-1, 1]) {
    const xa = g.cx + k * (g.tw(g.y.armpit) - 4), xw = g.cx + k * (g.tw(g.y.waist) - 6);
    s += stroke(`M${f(xa)} ${f(g.y.armpit + 4)}Q${f(xa - k * 22)} ${f(lerp(g.y.armpit, g.y.waist, 0.45))} ${f(xw - k * 10)} ${f(g.y.waist - 4)}`, shade(col, 0.6), 2, ' opacity=".3"');
    s += stroke(`M${f(xa - k * 6)} ${f(g.y.armpit + 22)}Q${f(xa - k * 30)} ${f(lerp(g.y.armpit, g.y.waist, 0.4))} ${f(xa - k * 38)} ${f(lerp(g.y.armpit, g.y.waist, 0.72))}`, shade(col, 0.6), 1.6, ' opacity=".22"');
    if (hem > g.y.waist + 20) { const xh = g.cx + k * (g.tw(hem) * 0.55); s += stroke(`M${f(xh)} ${f(hem - 4)}q${f(-k * 8)} -16 ${f(-k * 4)} -30`, shade(col, 0.6), 1.6, ' opacity=".28"'); }
  }
  return s;
}

export interface TopOpts { hem: number; sl: number; neck: 'crew' | 'v' | 'scoop' | 'high' | 'square' | 'boat'; m?: number; flare?: number; hemTrim?: boolean; cuff?: boolean; depth?: number; collar?: boolean; extra?: string; sleeveGrow?: number; sleeveFlare?: number; strap?: boolean }
export function top(c: Ctx, o: TopOpts): string {
  const { g } = c; const m = o.m ?? 3; const y0 = o.strap ? g.y.armpit - 10 : g.y.shoulder - 6;
  // Strappy tops start under the arms; everything else covers the shoulders up to the neck.
  const body = o.strap || o.neck === 'boat' ? torsoBand(g, y0, o.hem, m, o.flare ?? 0) : shirtBand(g, o.hem, m, o.flare ?? 0);
  let s = '';
  if (o.sl > 0) s += sleevesOf(c, o.sl, o.sleeveGrow ?? 3, c.main, o.sleeveFlare ?? 0);
  s += fillOf(c, c.main, body, topFolds(c, o.hem) + bustShade(c, c.main) + (o.hemTrim ? `<rect x="0" y="${f(o.hem - 9)}" width="600" height="14" fill="${c.trim}"/>` : '') + (o.extra ?? ''));
  if (o.strap) { for (const k of [-1, 1]) s += fillOf(c, c.main, `M${f(g.cx + k * 36)} ${f(g.y.armpit - 6)}L${f(g.cx + k * 28)} ${f(g.y.shoulder - 10)}L${f(g.cx + k * 40)} ${f(g.y.shoulder - 10)}L${f(g.cx + k * 46)} ${f(g.y.armpit - 6)}Z`, '', { lw: 1.8 }); }
  else s += neck(c, o.neck, o.depth);
  if (o.collar) s += `<path d="M${f(g.cx - 18)} ${f(g.y.neck - 8)}L${f(g.cx - 6)} ${f(g.y.neck + 24)}L${f(g.cx)} ${f(g.y.neck + 10)}L${f(g.cx + 6)} ${f(g.y.neck + 24)}L${f(g.cx + 18)} ${f(g.y.neck - 8)}Q${f(g.cx)} ${f(g.y.neck + 2)} ${f(g.cx - 18)} ${f(g.y.neck - 8)}Z" fill="${c.trim}" stroke="${ink(c.trim)}" stroke-width="1.8" stroke-linejoin="round"/>`;
  return s;
}
export const H = (c: Ctx, m: number) => c.g.y.waist + (c.g.y.hip - c.g.y.waist) * m;

// ---- tops ---------------------------------------------------------------------------------------------------------
reg('tee', 'T-shirt', 'upper', 30, (c) => top(c, { hem: H(c, 0.85), sl: 0.42, neck: 'crew' }));
reg('tank', 'Tank top', 'upper', 30, (c) => top(c, { hem: H(c, 0.7), sl: 0, neck: 'scoop', strap: true }));
reg('croptop', 'Crop top', 'upper', 30, (c) => top(c, { hem: c.g.y.under + 14, sl: 0.4, neck: 'scoop', m: 2 }));
reg('camisole', 'Camisole', 'upper', 30, (c) => top(c, { hem: H(c, 0.5), sl: 0, neck: 'v', strap: true, hemTrim: true }));
reg('blouse', 'Blouse', 'upper', 30, (c) => top(c, { hem: H(c, 0.95), sl: 0.9, neck: 'v', collar: true, m: 4, sleeveGrow: 5, extra: buttons(c, c.g.y.neck + 30, H(c, 0.9), 5, c.accent) }));
reg('sweater', 'Sweater', 'upper', 30, (c) => top(c, { hem: H(c, 1.05), sl: 1, neck: 'crew', m: 6, sleeveGrow: 7, hemTrim: true, extra: `<rect x="0" y="${f(c.g.y.neck)}" width="600" height="8" fill="none"/>` }));
reg('turtleneck', 'Turtleneck', 'upper', 30, (c) => top(c, { hem: H(c, 0.9), sl: 1, neck: 'high', m: 3 }) + fillOf(c, c.main, `M${f(c.g.cx - 20)} ${f(c.g.y.chin - 6)}L${f(c.g.cx - 20)} ${f(c.g.y.neck + 8)}Q${f(c.g.cx)} ${f(c.g.y.neck + 14)} ${f(c.g.cx + 20)} ${f(c.g.y.neck + 8)}L${f(c.g.cx + 20)} ${f(c.g.y.chin - 6)}Z`));
reg('hoodie', 'Hoodie', 'upper', 31, (c) => top(c, { hem: H(c, 1.05), sl: 1, neck: 'crew', m: 8, sleeveGrow: 8, hemTrim: true, extra: `<rect x="${f(c.g.cx - 30)}" y="${f(c.g.y.under + 8)}" width="60" height="28" rx="8" fill="${shade(c.main, 0.2)}" opacity=".5"/>` }) + `<path d="M${f(c.g.cx - 30)} ${f(c.g.y.neck - 8)}Q${f(c.g.cx)} ${f(c.g.y.neck + 36)} ${f(c.g.cx + 30)} ${f(c.g.y.neck - 8)}Q${f(c.g.cx)} ${f(c.g.y.neck - 16)} ${f(c.g.cx - 30)} ${f(c.g.y.neck - 8)}Z" fill="${shade(c.main, 0.25)}" stroke="${ink(c.main)}" stroke-width="2"/>` + stroke(`M${f(c.g.cx - 8)} ${f(c.g.y.neck + 22)}l-2 26M${f(c.g.cx + 8)} ${f(c.g.y.neck + 22)}l2 26`, c.trim, 2.4));
reg('cardigan', 'Cardigan', 'outer', 40, (c) => top(c, { hem: H(c, 1.1), sl: 1, neck: 'v', m: 5, sleeveGrow: 5, depth: 1.1, extra: buttons(c, c.g.y.neck + 40, H(c, 1.0), 4, c.trim) }));
reg('corsettop', 'Corset top', 'upper', 30, (c) => { const g = c.g; let lace = ''; for (let i = 0; i < 7; i++) lace += stroke(`M${f(g.cx - 7)} ${f(g.y.bust + 6 + i * 12)}L${f(g.cx + 7)} ${f(g.y.bust + 16 + i * 12)}M${f(g.cx + 7)} ${f(g.y.bust + 6 + i * 12)}L${f(g.cx - 7)} ${f(g.y.bust + 16 + i * 12)}`, c.trim, 1.6); return top(c, { hem: H(c, 0.55), sl: 0, neck: 'square', strap: true, extra: lace }); });

// ---- bottoms ------------------------------------------------------------------------------------------------------
export function skirt(c: Ctx, len: number, flare: number, o: { pleats?: boolean; tight?: boolean; tiers?: boolean; waistband?: boolean } = {}): string {
  const g = c.g; const yE = g.y.hip + (g.y.knee - g.y.hip) * len * (len > 1.5 ? 0.9 : 1) - (len > 1.5 ? 0 : 0); const hemY = len > 1.5 ? g.y.ankle - 6 : yE; const hipW = g.tw(g.y.hip) + 4;
  const wy = g.y.waist - 6; const n = 10; const L: P[] = [], R: P[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n; const yy = lerp(wy, hemY, t); const w = yy < g.y.hip ? g.tw(yy) + 3 : hipW + (o.tight ? -t * 10 : flare * ((yy - g.y.hip) / (hemY - g.y.hip)) ** 0.8); L.push([g.cx - w, yy]); R.push([g.cx + w, yy]); }
  const Rr = [...R].reverse(); const sag = 5;
  const d = `M${f(L[0]![0])} ${f(L[0]![1])}${cr(L)}Q${f(g.cx)} ${f(hemY + sag * 2)} ${f(Rr[0]![0])} ${f(Rr[0]![1])}${cr(Rr)}Z`;
  let fold = ''; const cnt = o.pleats ? 9 : 5; for (let i = 0; i < cnt; i++) { const t = (i + 0.5) / cnt; const x0 = g.cx + lerp(-hipW + 6, hipW - 6, t); const x1 = g.cx + lerp(-hipW - flare, hipW + flare, t) * (o.tight ? 0.9 : 1); fold += stroke(`M${f(x0)} ${f(g.y.hip - 8)}Q${f((x0 + x1) / 2)} ${f((g.y.hip + hemY) / 2)} ${f(x1)} ${f(hemY - 3)}`, shade(c.main, 0.5), o.pleats ? 2 : 1.6, ` opacity="${o.pleats ? 0.55 : 0.32}"`); }
  const band = `<rect x="0" y="${f(wy)}" width="600" height="11" fill="${c.trim}" opacity=".0"/>`;
  let s = fillOf(c, c.main, d, fold + band + (o.tiers ? stroke(`M${f(g.cx - hipW - flare)} ${f(lerp(g.y.hip, hemY, 0.55))}Q${f(g.cx)} ${f(lerp(g.y.hip, hemY, 0.55) + 9)} ${f(g.cx + hipW + flare)} ${f(lerp(g.y.hip, hemY, 0.55))}`, shade(c.main, 0.6), 2) : ''));
  if (o.waistband !== false) s += fillOf(c, c.trim, `M${f(g.cx - g.tw(wy) - 3)} ${f(wy)}Q${f(g.cx)} ${f(wy + 4)} ${f(g.cx + g.tw(wy) + 3)} ${f(wy)}L${f(g.cx + g.tw(wy + 10) + 3)} ${f(wy + 11)}Q${f(g.cx)} ${f(wy + 15)} ${f(g.cx - g.tw(wy + 10) - 3)} ${f(wy + 11)}Z`, '', { lw: 1.8 });
  return s;
}
reg('skirt', 'Skirt', 'lower', 20, (c) => skirt(c, 0.78, 20));
reg('miniskirt', 'Mini skirt', 'lower', 20, (c) => skirt(c, 0.42, 14));
reg('pleatedskirt', 'Pleated skirt', 'lower', 20, (c) => skirt(c, 0.62, 26, { pleats: true }));
reg('pencilskirt', 'Pencil skirt', 'lower', 20, (c) => skirt(c, 0.95, 0, { tight: true }));
reg('maxiskirt', 'Maxi skirt', 'lower', 20, (c) => skirt(c, 2, 30, { tiers: true }));
// Fabric folds, drawn inside the garment (cel clips extras to the shape). Without them clothes read as flat fills.
const foldLine = (d: string, col: string, o = 0.4, w = 2) => stroke(d, shade(col, 0.6), w * 1.2, ` opacity="${Math.min(0.6, o * 1.35)}"`);
function legFolds(c: Ctx, k: number, hemY: number): string {
  const g = c.g; const col = c.main; if (grow0(hemY, g)) return '';
  const at = (y: number) => legAt(g, k, y);
  const h = at(g.y.hip + 18), kn = at(g.y.knee), an = at(Math.min(hemY - 18, g.y.ankle - 20));
  let s = '';
  // crotch pull: two diagonal creases from the inner thigh toward the hip
  s += foldLine(`M${f(h.c - k * h.w * 0.32)} ${f(g.y.crotch - 4)}Q${f(h.c)} ${f(g.y.crotch - 22)} ${f(h.c + k * h.w * 0.25)} ${f(g.y.hip + 6)}`, col, 0.35);
  s += foldLine(`M${f(h.c - k * h.w * 0.3)} ${f(g.y.crotch + 10)}Q${f(h.c - k * 4)} ${f(g.y.crotch + 2)} ${f(h.c + k * h.w * 0.12)} ${f(g.y.crotch - 10)}`, col, 0.28);
  if (hemY > g.y.knee + 30) {
    // knee: a soft bunch of two short curves
    s += foldLine(`M${f(kn.c - kn.w * 0.34)} ${f(g.y.knee - 6)}Q${f(kn.c)} ${f(g.y.knee + 4)} ${f(kn.c + kn.w * 0.3)} ${f(g.y.knee - 10)}`, col, 0.32);
    s += foldLine(`M${f(kn.c - kn.w * 0.24)} ${f(g.y.knee + 12)}Q${f(kn.c + 2)} ${f(g.y.knee + 18)} ${f(kn.c + kn.w * 0.26)} ${f(g.y.knee + 8)}`, col, 0.25);
    // fabric breaking over the shoe
    s += foldLine(`M${f(an.c - an.w * 0.4)} ${f(an.c ? Math.min(hemY - 10, g.y.ankle - 8) : 0)}q${f(an.w * 0.4)} -9 ${f(an.w * 0.8)} -2`, col, 0.3);
  }
  // outer seam
  s += foldLine(`M${f(h.c + k * h.w * 0.46)} ${f(g.y.hip)}Q${f(kn.c + k * kn.w * 0.5)} ${f(g.y.knee)} ${f(an.c + k * an.w * 0.48)} ${f(hemY - 4)}`, col, 0.22, 1.6);
  return s;
}
const grow0 = (hemY: number, g: Geo) => hemY < g.y.crotch + 20; // very short legs get no folds

export function pants(c: Ctx, hemY: number, grow: number, flare: number, extra = ''): string {
  const g = c.g; let s = [-1, 1].map((k) => fillOf(c, c.main, pantLeg(g, k, hemY, grow, flare), legFolds(c, k, hemY) + extra)).join('');
  s += stroke(`M${f(g.cx)} ${f(g.y.waist + 14)}L${f(g.cx)} ${f(g.y.crotch + 2)}`, shade(c.main, 0.6), 1.8) + stroke(`M${f(g.cx - 7)} ${f(g.y.waist + 14)}q7 9 0 20`, shade(c.main, 0.6), 1.6);
  s += fillOf(c, c.trim, `M${f(g.cx - g.tw(g.y.waist - 4) - 3)} ${f(g.y.waist - 5)}L${f(g.cx + g.tw(g.y.waist - 4) + 3)} ${f(g.y.waist - 5)}L${f(g.cx + g.tw(g.y.waist + 6) + 3)} ${f(g.y.waist + 6)}L${f(g.cx - g.tw(g.y.waist + 6) - 3)} ${f(g.y.waist + 6)}Z`, '', { lw: 1.8 });
  return s;
}
reg('trousers', 'Trousers', 'lower', 20, (c) => pants(c, c.g.y.ankle - 4, 3, 2));
reg('jeans2', 'Jeans', 'lower', 20, (c) => pants(c, c.g.y.ankle - 2, 1.5, 3, [-1, 1].map((k) => stroke(`M${f(c.g.cx + k * (c.g.leg.cx + 8))} ${f(c.g.y.knee - 10)}l${f(k * 4)} 10`, light(c.main, 0.3), 2, ' opacity=".5"')).join('')));
reg('widelegs', 'Wide-leg trousers', 'lower', 20, (c) => pants(c, c.g.y.ankle + 4, 5, 22));
reg('leggings', 'Leggings', 'lower', 20, (c) => pants(c, c.g.y.ankle - 2, -1, 0));
reg('shorts', 'Shorts', 'lower', 20, (c) => pants(c, c.g.y.crotch + (c.g.y.knee - c.g.y.crotch) * 0.38, 4, 4));
reg('cycleshorts', 'Cycle shorts', 'lower', 20, (c) => pants(c, c.g.y.crotch + (c.g.y.knee - c.g.y.crotch) * 0.55, -1, 0));

// ---- dresses ------------------------------------------------------------------------------------------------------
export function dress(c: Ctx, o: { sk: number; fl: number; tight?: boolean; sl: number; neck: TopOpts['neck']; strap?: boolean; pleats?: boolean; collar?: boolean; slit?: boolean; tiers?: boolean; belt?: boolean }): string {
  const g = c.g; let s = skirt(c, o.sk, o.fl, { tight: o.tight, pleats: o.pleats, tiers: o.tiers, waistband: false });
  s += top(c, { hem: g.y.waist + 6, sl: o.sl, neck: o.neck, strap: o.strap, collar: o.collar, m: 3, depth: 1.1 });
  if (o.belt !== false) s += stroke(`M${f(g.cx - g.tw(g.y.waist) - 3)} ${f(g.y.waist + 4)}Q${f(g.cx)} ${f(g.y.waist + 9)} ${f(g.cx + g.tw(g.y.waist) + 3)} ${f(g.y.waist + 4)}`, c.trim, 5);
  if (o.slit) s += stroke(`M${f(g.cx + g.tw(g.y.hip) - 8)} ${f(g.y.knee)}L${f(g.cx + g.tw(g.y.hip) - 2)} ${f(g.y.knee + 90)}`, shade(c.main, 0.6), 2);
  return s;
}
reg('dress', 'Dress', 'full', 25, (c) => dress(c, { sk: 0.8, fl: 22, sl: 0.4, neck: 'scoop' }));
reg('sundress', 'Sundress', 'full', 25, (c) => dress(c, { sk: 0.72, fl: 26, sl: 0, neck: 'scoop', strap: true }));
reg('bodycon', 'Bodycon dress', 'full', 25, (c) => dress(c, { sk: 0.85, fl: 0, tight: true, sl: 0, neck: 'scoop', strap: true, belt: false }));
reg('cocktail', 'Cocktail dress', 'full', 25, (c) => dress(c, { sk: 0.6, fl: 18, sl: 0, neck: 'v', strap: true, tiers: false }));
reg('gown', 'Evening gown', 'full', 25, (c) => dress(c, { sk: 2, fl: 36, sl: 0, neck: 'scoop', strap: true, belt: false }));
reg('maiddress', 'Maid dress', 'full', 25, (c) => dress(c, { sk: 0.6, fl: 24, sl: 0.4, neck: 'square', collar: false, belt: false, pleats: true }));
reg('sailordress', 'Sailor dress', 'full', 25, (c) => dress(c, { sk: 0.58, fl: 24, sl: 0.42, neck: 'v', pleats: true }) + `<path d="M${f(c.g.cx - 30)} ${f(c.g.y.shoulder - 6)}L${f(c.g.cx)} ${f(c.g.y.neck + 40)}L${f(c.g.cx + 30)} ${f(c.g.y.shoulder - 6)}L${f(c.g.cx + 36)} ${f(c.g.y.shoulder + 18)}L${f(c.g.cx)} ${f(c.g.y.neck + 56)}L${f(c.g.cx - 36)} ${f(c.g.y.shoulder + 18)}Z" fill="${c.trim}" stroke="${ink(c.trim)}" stroke-width="1.8" stroke-linejoin="round"/>` + `<path d="M${f(c.g.cx - 5)} ${f(c.g.y.neck + 44)}l-9 18l9 -4l9 4z" fill="${c.accent}" stroke="${ink(c.accent)}" stroke-width="1.6" stroke-linejoin="round"/>`);
reg('qipao', 'Qipao', 'full', 25, (c) => dress(c, { sk: 0.95, fl: 0, tight: true, sl: 0.25, neck: 'high', slit: true, belt: false }) + fillOf(c, c.trim, `M${f(c.g.cx - 18)} ${f(c.g.y.chin - 4)}L${f(c.g.cx - 18)} ${f(c.g.y.neck + 10)}Q${f(c.g.cx)} ${f(c.g.y.neck + 16)} ${f(c.g.cx + 18)} ${f(c.g.y.neck + 10)}L${f(c.g.cx + 18)} ${f(c.g.y.chin - 4)}Z`));
reg('nursedress', 'Nurse dress', 'full', 25, (c) => dress(c, { sk: 0.62, fl: 14, sl: 0.4, neck: 'v', collar: true }) + `<path d="M${f(c.g.cx - 8)} ${f(c.g.y.bust - 10)}h16M${f(c.g.cx)} ${f(c.g.y.bust - 18)}v16" stroke="${c.accent}" stroke-width="4" transform="translate(${f(c.g.tw(c.g.y.bust) * 0.55)} 0)"/>`);
reg('jumpsuit', 'Jumpsuit', 'full', 25, (c) => pants(c, c.g.y.ankle - 4, 3, 5) + top(c, { hem: c.g.y.waist + 6, sl: 0.4, neck: 'v', collar: true }));

// ---- outerwear ----------------------------------------------------------------------------------------------------
export function jacket(c: Ctx, hem: number, o: { lapel?: boolean; zip?: boolean; belt?: boolean; m?: number; sl?: number; grow?: number }): string {
  const g = c.g; const m = o.m ?? 6; let s = sleevesOf(c, o.sl ?? 1, o.grow ?? 6);
  // two fronts leave the centre open to show what is underneath
  for (const k of [-1, 1]) {
    // Outer edge rises over the shoulder to the neck (a flat top at shoulder height left the shoulders bare).
    const L: P[] = [[g.cx + k * (g.neckW + 6), g.y.neck - 6], [g.cx + k * (g.sh + m * 0.6 - 8), g.y.shoulder - 3], [g.cx + k * (g.sh + m * 0.6), g.y.shoulder + 14]];
    const R: P[] = [[g.cx + k * (g.neckW + 4), g.y.neck - 5], [g.cx + k * 16, g.y.shoulder + 8]];
    for (let i = 0; i <= 8; i++) { const yy = lerp(g.y.armpit, hem, i / 8); L.push([g.cx + k * (g.tw(yy) + m + (i / 8) ** 2 * (hem > g.y.hip + 40 ? 10 : 0)), yy]); R.push([g.cx + k * (i < 1 ? 12 : 7), yy]); }
    const d = `M${f(L[0]![0])} ${f(L[0]![1])}${cr(L)}L${f(R[R.length - 1]![0])} ${f(R[R.length - 1]![1])}${cr([...R].reverse())}Z`;
    s += fillOf(c, c.main, d, k === 1 ? bustShade(c, c.main) : '');
    if (o.lapel) s += `<path d="M${f(g.cx + k * 14)} ${f(g.y.neck - 4)}L${f(g.cx + k * 36)} ${f(g.y.shoulder + 4)}L${f(g.cx + k * 18)} ${f(g.y.bust + 18)}L${f(g.cx + k * 7)} ${f(g.y.bust + 34)}Z" fill="${shade(c.main, 0.15)}" stroke="${ink(c.main)}" stroke-width="2" stroke-linejoin="round"/>`;
  }
  if (o.zip) s += stroke(`M${f(g.cx)} ${f(g.y.neck + 6)}L${f(g.cx)} ${f(hem)}`, c.trim, 2.6);
  if (o.belt) s += fillOf(c, c.trim, `M${f(g.cx - g.tw(g.y.waist) - 8)} ${f(g.y.waist - 3)}L${f(g.cx + g.tw(g.y.waist) + 8)} ${f(g.y.waist - 3)}L${f(g.cx + g.tw(g.y.waist) + 8)} ${f(g.y.waist + 8)}L${f(g.cx - g.tw(g.y.waist) - 8)} ${f(g.y.waist + 8)}Z`, '', { lw: 1.8 });
  return s;
}
reg('jacket', 'Jacket', 'outer', 40, (c) => jacket(c, H(c, 1), { lapel: false, zip: true }));
reg('blazer', 'Blazer', 'outer', 40, (c) => jacket(c, H(c, 1.2), { lapel: true }) + buttons(c, c.g.y.under + 12, c.g.y.waist + 18, 2));
reg('coat', 'Coat', 'outer', 40, (c) => jacket(c, c.g.y.knee - 10, { lapel: true, grow: 8 }) + buttons(c, c.g.y.under, c.g.y.hip, 3));
reg('leatherjacket', 'Leather jacket', 'outer', 40, (c) => jacket(c, H(c, 0.9), { zip: true, m: 4 }));
reg('trench', 'Trench coat', 'outer', 40, (c) => jacket(c, c.g.y.knee + 10, { lapel: true, belt: true, grow: 8 }));

// ---- legwear / footwear -------------------------------------------------------------------------------------------
export const legs = (c: Ctx, y0: number, y1: number, grow: number, col = c.main, extra = '', op?: number) => [-1, 1].map((k) => cel(c.ids, legSlice(c.g, k, y0, y1, grow), col, { extra: pattern(c, col) + extra, opacity: op })).join('');
reg('socks', 'Ankle socks', 'legwear', 10, (c) => legs(c, c.g.y.ankle - 20, c.g.y.ankle + 6, 1.5));
reg('kneehighs', 'Knee-high socks', 'legwear', 10, (c) => legs(c, c.g.y.knee + 10, c.g.y.ankle + 6, 1.5, c.main, `<rect x="0" y="${f(c.g.y.knee + 10)}" width="600" height="7" fill="${c.trim}"/>`));
reg('stockings', 'Stockings', 'legwear', 10, (c) => legs(c, c.g.y.crotch - 40, c.g.y.ankle + 6, 1, c.main, '', 0.78));
reg('tights', 'Tights', 'legwear', 10, (c) => legs(c, c.g.y.crotch - 14, c.g.y.ankle + 6, 1, c.main, '', 0.85));
reg('thighlace', 'Thigh-high lace', 'legwear', 10, (c) => legs(c, c.g.y.crotch + 40, c.g.y.ankle + 6, 1.5, c.main, `<rect x="0" y="${f(c.g.y.crotch + 40)}" width="600" height="9" fill="${c.trim}"/>`, 0.9));

function foot(c: Ctx, k: number, o: { toe?: number; heel?: number; up?: number; sole?: number; col?: string; open?: boolean }): string {
  const g = c.g; const col = o.col ?? c.main; const ax = g.cx + k * legAt(g, k, g.y.ankle).c - k * g.cx + k * 0; void ax;
  // Front view: the shoe flares from the ankle into a wide, rounded toe box that turns slightly outward.
  // (The earlier 28 px foot was about two-thirds of natural size next to the legs.)
  const cxA = legAt(g, k, g.y.ankle - 2).c; const top0 = o.up ?? g.y.ankle - 6; const sole = g.sole - 2; const toe = (o.toe ?? 7) + 5; const hh = o.heel ?? 0;
  const pts: P[] = [[cxA - 14, top0], [cxA - 16, lerp(top0, sole, 0.5)], [cxA - 20 + k * -2, sole - 5 - hh], [cxA + k * toe - 6, sole - hh * 0.2], [cxA + k * toe + 14, sole - 7 - hh * 0.3], [cxA + 18, lerp(top0, sole, 0.62)], [cxA + 14, top0]];
  const d = `M${f(pts[0]![0])} ${f(pts[0]![1])}${cr(pts)}Z`;
  const toeShine = `<ellipse cx="${f(cxA + k * toe * 0.4 - 2)}" cy="${f(sole - 16 - hh * 0.5)}" rx="7" ry="3.5" fill="#fff" opacity=".14"/>`;
  let s = cel(c.ids, d, col, { extra: pattern(c, col) + toeShine, lw: 2 });
  s += `<path d="M${f(cxA - 20 + k * -2)} ${f(sole - 5 - hh)}L${f(cxA + k * toe + 14)} ${f(sole - 7 - hh * 0.3)}" stroke="${o.sole ? c.trim : ink(col)}" stroke-width="${o.sole ?? 2.4}" stroke-linecap="round" opacity="${o.sole ? 1 : 0.8}"/>`;
  return s;
}
export const shoes = (c: Ctx, o: Parameters<typeof foot>[2]) => foot(c, -1, o) + foot(c, 1, o);
reg('shoes', 'Shoes', 'footwear', 15, (c) => shoes(c, { sole: 4 }));
reg('maryjanes', 'Mary Janes', 'footwear', 15, (c) => shoes(c, { sole: 3 }) + [-1, 1].map((k) => stroke(`M${f(legAt(c.g, k, c.g.y.ankle).c - 12)} ${f(c.g.y.ankle + 22)}L${f(legAt(c.g, k, c.g.y.ankle).c + 12)} ${f(c.g.y.ankle + 22)}`, c.trim, 3)).join(''));
reg('flats', 'Ballet flats', 'footwear', 15, (c) => shoes(c, { up: c.g.y.ankle + 14, toe: 5 }));
reg('loafers', 'Loafers', 'footwear', 15, (c) => shoes(c, { sole: 4, up: c.g.y.ankle + 2 }));
reg('sneakers2', 'Sneakers', 'footwear', 15, (c) => shoes(c, { sole: 6, col: c.main, toe: 8 }) + [-1, 1].map((k) => stroke(`M${f(legAt(c.g, k, c.g.y.ankle).c - 8)} ${f(c.g.y.ankle + 12)}l16 6M${f(legAt(c.g, k, c.g.y.ankle).c - 8)} ${f(c.g.y.ankle + 20)}l16 6`, light(c.trim, 0.5), 2)).join(''));
reg('heels', 'High heels', 'footwear', 15, (c) => shoes(c, { heel: 12, up: c.g.y.ankle + 10, toe: 3 }));
reg('sandals', 'Sandals', 'footwear', 15, (c) => shoes(c, { up: c.g.y.ankle + 14, toe: 6, open: true }) + [-1, 1].map((k) => stroke(`M${f(legAt(c.g, k, c.g.y.ankle).c - 12)} ${f(c.g.y.ankle + 14)}L${f(legAt(c.g, k, c.g.y.ankle).c + 12)} ${f(c.g.y.ankle + 14)}`, c.trim, 2.6)).join(''));
export const bootShaft = (c: Ctx, top0: number): string => [-1, 1].map((k) => cel(c.ids, legSlice(c.g, k, top0, c.g.y.ankle + 10, 2.5), c.main, { extra: pattern(c, c.main) })).join('');
reg('ankleboots', 'Ankle boots', 'footwear', 16, (c) => bootShaft(c, c.g.y.ankle - 28) + shoes(c, { sole: 5, up: c.g.y.ankle - 8, heel: 4 }));
reg('boots', 'Boots', 'footwear', 16, (c) => bootShaft(c, c.g.y.knee + 22) + shoes(c, { sole: 5, up: c.g.y.ankle - 8, heel: 4 }));
reg('kneeboots', 'Knee boots', 'footwear', 16, (c) => bootShaft(c, c.g.y.knee - 8) + shoes(c, { sole: 5, up: c.g.y.ankle - 8, heel: 6 }));

// ---- accessories --------------------------------------------------------------------------------------------------
reg('belt', 'Belt', 'acc', 45, (c) => fillOf(c, c.main, `M${f(c.g.cx - c.g.tw(c.g.y.waist) - 4)} ${f(c.g.y.waist - 2)}L${f(c.g.cx + c.g.tw(c.g.y.waist) + 4)} ${f(c.g.y.waist - 2)}L${f(c.g.cx + c.g.tw(c.g.y.waist) + 4)} ${f(c.g.y.waist + 8)}L${f(c.g.cx - c.g.tw(c.g.y.waist) - 4)} ${f(c.g.y.waist + 8)}Z`, '', { lw: 1.8 }) + `<rect x="${f(c.g.cx - 7)}" y="${f(c.g.y.waist - 3)}" width="14" height="12" rx="2" fill="${c.accent}" stroke="${ink(c.accent)}" stroke-width="1.6"/>`);
reg('tie', 'Tie', 'acc', 46, (c) => fillOf(c, c.main, `M${f(c.g.cx - 6)} ${f(c.g.y.neck + 16)}L${f(c.g.cx + 6)} ${f(c.g.y.neck + 16)}L${f(c.g.cx + 9)} ${f(c.g.y.under + 40)}L${f(c.g.cx)} ${f(c.g.y.under + 52)}L${f(c.g.cx - 9)} ${f(c.g.y.under + 40)}Z`, '', { lw: 1.8 }));
reg('scarf', 'Scarf', 'acc', 46, (c) => fillOf(c, c.main, `M${f(c.g.cx - 26)} ${f(c.g.y.chin - 4)}Q${f(c.g.cx)} ${f(c.g.y.neck + 22)} ${f(c.g.cx + 26)} ${f(c.g.y.chin - 4)}L${f(c.g.cx + 34)} ${f(c.g.y.neck + 18)}Q${f(c.g.cx)} ${f(c.g.y.neck + 38)} ${f(c.g.cx - 34)} ${f(c.g.y.neck + 18)}Z`) + fillOf(c, c.main, `M${f(c.g.cx + 10)} ${f(c.g.y.neck + 24)}L${f(c.g.cx + 32)} ${f(c.g.y.neck + 28)}L${f(c.g.cx + 36)} ${f(c.g.y.bust + 26)}L${f(c.g.cx + 16)} ${f(c.g.y.bust + 22)}Z`));
reg('necklace', 'Necklace', 'acc', 47, (c) => stroke(`M${f(c.g.cx - 20)} ${f(c.g.y.neck - 2)}Q${f(c.g.cx)} ${f(c.g.y.neck + 36)} ${f(c.g.cx + 20)} ${f(c.g.y.neck - 2)}`, c.accent, 2.2) + `<circle cx="${f(c.g.cx)}" cy="${f(c.g.y.neck + 24)}" r="5" fill="${c.accent}" stroke="${ink(c.accent)}" stroke-width="1.4"/><circle cx="${f(c.g.cx - 1.5)}" cy="${f(c.g.y.neck + 22.5)}" r="1.6" fill="#fff" opacity=".8"/>`);
reg('apron', 'Apron', 'acc', 44, (c) => fillOf(c, c.main, `M${f(c.g.cx - 30)} ${f(c.g.y.bust - 6)}L${f(c.g.cx + 30)} ${f(c.g.y.bust - 6)}L${f(c.g.cx + c.g.tw(c.g.y.waist) + 4)} ${f(c.g.y.waist)}L${f(c.g.cx + c.g.tw(c.g.y.hip) + 18)} ${f(c.g.y.hip + 70)}Q${f(c.g.cx)} ${f(c.g.y.hip + 82)} ${f(c.g.cx - c.g.tw(c.g.y.hip) - 18)} ${f(c.g.y.hip + 70)}L${f(c.g.cx - c.g.tw(c.g.y.waist) - 4)} ${f(c.g.y.waist)}Z`, stroke(`M${f(c.g.cx - 60)} ${f(c.g.y.hip + 62)}h120`, c.trim, 5)));
reg('bag', 'Shoulder bag', 'acc', 48, (c) => stroke(`M${f(c.g.cx - c.g.sh + 12)} ${f(c.g.y.shoulder)}L${f(c.g.cx + c.g.sh - 24)} ${f(c.g.y.hip + 8)}`, shade(c.main, 0.3), 3.4) + fillOf(c, c.main, `M${f(c.g.cx + c.g.sh - 40)} ${f(c.g.y.hip - 4)}h46v34h-46Z`, `<rect x="${f(c.g.cx + c.g.sh - 40)}" y="${f(c.g.y.hip - 4)}" width="46" height="9" fill="${shade(c.main, 0.3)}"/>`));
reg('gloves', 'Gloves', 'acc', 47, (c) => [-1, 1].map((k) => { const { pts, dir } = armLine(c.g, k); const wr = pts[4]!; const ang = (Math.atan2(-dir[0], dir[1]) * 180) / Math.PI; return `<g transform="translate(${f(wr[0])} ${f(wr[1])}) rotate(${f(ang)})">${fillOf(c, c.main, `M-10 -20L10 -20L11 28Q0 40 -11 28Z`)}</g>`; }).join(''), true);
// late accessories (over the front hair)
const headTop = (c: Ctx) => c.g.top;
reg('hat', 'Hat', 'head', 90, (c) => { const T = headTop(c), cx = c.g.cx; return fillOf(c, c.main, `M${f(cx - 82)} ${f(T + 22)}Q${f(cx)} ${f(T + 6)} ${f(cx + 82)} ${f(T + 22)}Q${f(cx + 60)} ${f(T + 38)} ${f(cx)} ${f(T + 36)}Q${f(cx - 60)} ${f(T + 38)} ${f(cx - 82)} ${f(T + 22)}Z`) + fillOf(c, c.main, `M${f(cx - 52)} ${f(T + 24)}Q${f(cx - 54)} ${f(T - 34)} ${f(cx)} ${f(T - 36)}Q${f(cx + 54)} ${f(T - 34)} ${f(cx + 52)} ${f(T + 24)}Q${f(cx)} ${f(T + 32)} ${f(cx - 52)} ${f(T + 24)}Z`) + `<path d="M${f(cx - 52)} ${f(T + 10)}Q${f(cx)} ${f(T + 20)} ${f(cx + 52)} ${f(T + 10)}L${f(cx + 52)} ${f(T + 22)}Q${f(cx)} ${f(T + 32)} ${f(cx - 52)} ${f(T + 22)}Z" fill="${c.trim}" stroke="${ink(c.trim)}" stroke-width="1.6"/>`; }, true);
reg('headband', 'Headband', 'head', 90, (c) => { const T = headTop(c), cx = c.g.cx; return `<path d="M${f(cx - 60)} ${f(T + c.g.Hh * 0.4)}Q${f(cx)} ${f(T - 30)} ${f(cx + 60)} ${f(T + c.g.Hh * 0.4)}" fill="none" stroke="${ink(c.main)}" stroke-width="12" stroke-linecap="round"/><path d="M${f(cx - 60)} ${f(T + c.g.Hh * 0.4)}Q${f(cx)} ${f(T - 30)} ${f(cx + 60)} ${f(T + c.g.Hh * 0.4)}" fill="none" stroke="${c.main}" stroke-width="8" stroke-linecap="round"/>`; }, true);
reg('hairbow', 'Hair bow', 'head', 91, (c) => { const T = headTop(c), cx = c.g.cx, x = cx + 44, y = T + 6; return `<path d="M${f(x)} ${f(y)}c-26 -18 -32 10 -24 20c10 6 22 -6 24 -20c2 14 14 26 24 20c8 -10 2 -38 -24 -20z" fill="${c.main}" stroke="${ink(c.main)}" stroke-width="2" stroke-linejoin="round"/><circle cx="${f(x)}" cy="${f(y)}" r="5" fill="${shade(c.main, 0.25)}" stroke="${ink(c.main)}" stroke-width="1.6"/>`; }, true);
reg('hairclip', 'Hair clips', 'head', 91, (c) => { const T = headTop(c), cx = c.g.cx; return stroke(`M${f(cx - 44)} ${f(T + c.g.Hh * 0.26)}l16 -6M${f(cx - 42)} ${f(T + c.g.Hh * 0.33)}l16 -6`, c.main, 4.5); }, true);
reg('glasses', 'Glasses', 'face', 80, (c) => { const T = headTop(c), cx = c.g.cx, y = T + c.g.Hh * 0.585 + 2; return [-1, 1].map((k) => `<rect x="${f(cx + k * 26 - 22)}" y="${f(y - 18)}" width="44" height="34" rx="12" fill="#cfe8ff" fill-opacity=".18" stroke="${c.main}" stroke-width="3"/>`).join('') + stroke(`M${f(cx - 4)} ${f(y - 4)}Q${f(cx)} ${f(y - 8)} ${f(cx + 4)} ${f(y - 4)}M${f(cx - 48)} ${f(y - 8)}L${f(cx - 58)} ${f(y - 12)}M${f(cx + 48)} ${f(y - 8)}L${f(cx + 58)} ${f(y - 12)}`, c.main, 3); }, true);
reg('earrings', 'Earrings', 'face', 80, (c) => { const T = headTop(c), cx = c.g.cx, y = T + c.g.Hh * 0.585 + 24; return [-1, 1].map((k) => `<line x1="${f(cx + k * 56)}" y1="${f(y)}" x2="${f(cx + k * 57)}" y2="${f(y + 10)}" stroke="${c.accent}" stroke-width="1.6"/><circle cx="${f(cx + k * 57)}" cy="${f(y + 15)}" r="5.4" fill="${c.accent}" stroke="${ink(c.accent)}" stroke-width="1.4"/><circle cx="${f(cx + k * 55.5)}" cy="${f(y + 13)}" r="1.6" fill="#fff" opacity=".8"/>`).join(''); }, true);
for (const gm of GARMENTS) GARMENT_BY_ID.set(gm.id, gm);
void smoothClosed;
