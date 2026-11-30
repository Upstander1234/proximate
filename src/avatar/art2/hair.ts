// art2 hair: a back layer (behind the body) and a front layer (fringe, face-framing locks, plaits, buns).
import { colorOf, type Appearance } from '../model';
import { mixHex } from '../model';
import { LOCK_STYLES } from './locks';
import { cel, cr, f, Ids, ink, lerp, light, shade, smoothClosed, stroke, type Geo, type P } from './geom';

type Fam = 'short' | 'bob' | 'long' | 'pony' | 'twin' | 'braid' | 'bun' | 'halfup';
const FAM: Record<Fam, string[]> = {
  short: ['buzz', 'short', 'pixie', 'undercut', 'sidecut', 'spiky', 'quiff', 'ruffled', 'swept', 'emo', 'shortmessy', 'shaved', 'mohawk', 'sideswept', 'shortwavy', 'shortcurly', 'neat', 'mullet', 'sidepart'],
  bob: ['bob', 'bobasym', 'lob', 'pageboy', 'messybob', 'shaggybob', 'curlybob', 'shag', 'hime', 'wolfcut'],
  long: ['long', 'longstraight', 'wavy', 'curly', 'ringlets', 'layered', 'curtain', 'straightcut', 'layeredlong', 'longmessy', 'neatlong', 'longframed', 'longasym', 'definedcurls', 'drills', 'dreads', 'twists', 'afro', 'afropuffs', 'curlysideup'],
  pony: ['ponytail', 'ponylow', 'ponyside', 'ponyfluffy', 'ponyflat', 'ponycurly', 'halfpony'],
  twin: ['twintail', 'twinlow', 'pigtails', 'pigtailscurly', 'pigtailsthick', 'twinthick', 'bubbletails', 'drillringlets', 'sidetails', 'sidethick'],
  braid: ['braid', 'sidebraid', 'french', 'dutch', 'fishtail', 'crownbraid', 'waterfall', 'heartbraid', 'loopbraid', 'twinfrench', 'halfbraids', 'twinbraid', 'scorpion', 'scorpionlong'],
  bun: ['bun', 'bunlow', 'messybun', 'spacebuns', 'sailorbuns', 'doublebuns', 'halfbun'],
  halfup: ['halfup'],
};
export const famOf = (style: string): Fam => ((Object.keys(FAM) as Fam[]).find((k) => FAM[k].includes(style)) ?? 'long');
const WAVY = new Set(['wavy', 'curly', 'ringlets', 'definedcurls', 'shortwavy', 'shortcurly', 'curlybob', 'curlysideup', 'ponycurly', 'pigtailscurly', 'afro', 'drillringlets', 'drills', 'messybun']);
type Bang = 'blunt' | 'side' | 'parted' | 'none';
const bangOf = (a: Appearance, fam: Fam): Bang => {
  const b = a.hair.bangs; const map: Record<string, Bang> = { blunt: 'blunt', straight: 'blunt', heavy: 'blunt', micro: 'blunt', flat: 'blunt', choppy: 'blunt', side: 'side', swoop: 'side', sideswept: 'side', sweptleft: 'side', sweptright: 'side', asym: 'side', feathered: 'side', curtain: 'parted', parted: 'parted', split: 'parted', wispy: 'parted', hime: 'parted', framed: 'parted', loose: 'parted', none: 'none', back: 'none', quiff: 'none', pompadour: 'none', mohawk: 'none', buzzcut: 'none' };
  if (b && map[b]) return map[b]!;
  return ({ short: 'side', bob: 'blunt', long: 'parted', pony: 'side', twin: 'blunt', braid: 'parted', bun: 'side', halfup: 'parted' } as Record<Fam, Bang>)[fam];
};


export const hairLabel = (id: string): string => LABEL[id] ?? id;
const LABEL: Record<string, string> = {'pixie': 'Pixie', 'short': 'Short crop', 'undercut': 'Undercut', 'sidecut': 'Side cut', 'spiky': 'Spiky', 'quiff': 'Quiff', 'shortwavy': 'Short wavy', 'sidepart': 'Side part', 'shortmessy': 'Messy short', 'bob': 'Bob', 'bobasym': 'Asymmetric bob', 'lob': 'Long bob', 'pageboy': 'Pageboy', 'hime': 'Hime cut', 'shaggybob': 'Shaggy bob', 'curlybob': 'Curly bob', 'long': 'Long', 'straightcut': 'Straight cut', 'wavy': 'Long wavy', 'curly': 'Long curly', 'layered': 'Layered', 'curtain': 'Curtain', 'afro': 'Afro', 'ponytail': 'Ponytail', 'ponylow': 'Low ponytail', 'ponyside': 'Side ponytail', 'twintail': 'Twin tails', 'twinlow': 'Low twin tails', 'braid': 'Side braid', 'sidebraid': 'Braid, left', 'crownbraid': 'Crown braid', 'bun': 'High bun', 'bunlow': 'Low bun', 'spacebuns': 'Space buns', 'messybun': 'Messy bun', 'halfup': 'Half up'};
function tie(x: number, y: number, c: string, ids: Ids, bow = false): string {
  const col = mixHex(c, '#d8406a', 0.7); void ids;
  if (!bow) return '';
  return `<path d="M${f(x)} ${f(y)}c-14 -9 -17 6 -13 11c5 3 11 -3 13 -11c2 8 8 14 13 11c4 -5 1 -20 -13 -11z" fill="${col}" stroke="${ink(col)}" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${f(x)}" cy="${f(y)}" r="3.4" fill="${shade(col, 0.3)}" stroke="${ink(col)}" stroke-width="1.4"/>`;
}
/** Per-style tweaks on top of the family silhouette. The illustrated Studio offers ART2_HAIR (about 35 looks). */
interface Var { w?: number; fl?: number; amp?: number; vol?: number; bang?: Bang; back?: 'none'; spiky?: boolean; wavy?: boolean; len?: number; low?: boolean; asym?: boolean; sideShave?: boolean; side?: -1 | 1; long?: boolean; puffs?: boolean }
const VAR: Record<string, Var> = {
  pixie: { bang: 'side', back: 'none', vol: 2 }, short: {}, undercut: { back: 'none', bang: 'side', vol: 7, sideShave: true }, sidecut: { back: 'none', bang: 'side', vol: 7, sideShave: true }, spiky: { spiky: true, bang: 'none', back: 'none', vol: 6 }, quiff: { vol: 15, bang: 'none', back: 'none' },
  shortwavy: { wavy: true, vol: 8, bang: 'parted' }, sidepart: { bang: 'side', vol: 3 }, shortmessy: { vol: 9, bang: 'parted', wavy: true, back: 'none' },
  bob: {}, bobasym: { asym: true, bang: 'side' }, lob: { len: 0.55, w: 66 }, pageboy: { bang: 'blunt', w: 72, amp: 3 }, hime: { bang: 'blunt', long: true }, shaggybob: { wavy: true, amp: 12, vol: 5 }, curlybob: { wavy: true, vol: 9, w: 74, fl: 8 },
  long: {}, straightcut: { bang: 'blunt', amp: 2 }, wavy: { wavy: true }, curly: { wavy: true, vol: 10, w: 72, fl: 18 }, layered: { amp: 15, bang: 'parted' }, curtain: { bang: 'parted', w: 68 }, afro: { vol: 34, wavy: true, back: 'none', bang: 'none', puffs: true },
  ponytail: {}, ponylow: { low: true, bang: 'parted' }, ponyside: {}, twintail: {}, twinlow: { low: true },
  braid: {}, sidebraid: { side: -1, bang: 'side' }, crownbraid: { bang: 'parted' },
  bun: {}, bunlow: {}, spacebuns: {}, messybun: { wavy: true, vol: 4 }, halfup: {},
};
export const ART2_HAIR: { id: string; label: string }[] = [...Object.keys(VAR).map((id) => ({ id, label: hairLabel(id) })), ...Object.entries(LOCK_STYLES).map(([id, st]) => ({ id, label: st.label }))];
interface Pal { base: string; fill: string; sh: string; hl: string; line: string; defs: string }
function palette(a: Appearance, ids: Ids, g: Geo, endY: number): Pal {
  const base = colorOf.hair(a.hair.color); const tip = a.hair.tip ? colorOf.hair(a.hair.tip) : undefined; const roots = a.hair.roots ? colorOf.hair(a.hair.roots) : undefined;
  // Always a soft vertical gradient: a touch lighter at the crown, deeper toward the ends (flat fill read as plastic).
  // Dyed roots/tips, when set, replace the ends of that ramp.
  const id = ids.next('hg');
  const defs = `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(g.top - 20)}" x2="0" y2="${f(Math.max(endY, g.top + g.Hh * 1.2))}"><stop offset="0" stop-color="${roots ?? light(base, 0.1)}"/><stop offset=".3" stop-color="${base}"/><stop offset=".7" stop-color="${base}"/><stop offset="1" stop-color="${tip ?? shade(base, 0.22)}"/></linearGradient>`;
  const fill = `url(#${id})`;
  return { base, fill, sh: shade(base, 0.5), hl: light(base, 0.38), line: ink(base, 0.68), defs };
}
const baseL = (g: Geo): number => 0 * g.Hh;
void baseL;

function endYOf(a: Appearance, g: Geo, fam: Fam): number {
  const T = g.top, H = g.Hh, len = a.hair.length;
  switch (fam) {
    case 'short': return T + H * (0.78 + len * 0.0006);
    case 'bob': return T + H * 1.1 + len * 0.0009 * H;
    case 'long': return T + H * (1.4 + len * 0.0152);
    case 'pony': return g.y.waist + (len - 50) * 0.5;
    case 'twin': return g.y.bust + H * 0.5 + (len - 50) * 0.8;
    case 'braid': return g.y.waist + H * 0.3 + (len - 50) * 0.6;
    case 'bun': return T + H * 1.0;
    default: return g.y.bust + H * 0.8;
  }
}

/** Tapering lock path: a flowing ribbon of hair from p0 to p1 with a pointed end. */
function lock(p0: P, p1: P, w0: number, w1: number, bend: number): string {
  const mid: P = [lerp(p0[0], p1[0], 0.5) + bend, lerp(p0[1], p1[1], 0.5)];
  const A: P[] = [[p0[0] - w0, p0[1]], [mid[0] - (w0 + w1) / 2, mid[1]], [p1[0] - w1 * 0.4, p1[1] - 8]]; const B: P[] = [[p1[0] + w1 * 0.4, p1[1] - 8], [mid[0] + (w0 + w1) / 2, mid[1]], [p0[0] + w0, p0[1]]];
  return `M${f(p0[0])} ${f(p0[1] - 6)}Q${f(p0[0] - w0 * 0.9)} ${f(p0[1] - 4)} ${f(A[0]![0])} ${f(A[0]![1])}${cr(A)}Q${f(p1[0] - w1 * 0.55)} ${f(p1[1] + 3)} ${f(p1[0])} ${f(p1[1] + 5)}Q${f(p1[0] + w1 * 0.55)} ${f(p1[1] + 3)} ${f(B[0]![0])} ${f(B[0]![1])}${cr(B)}Q${f(p0[0] + w0 * 0.9)} ${f(p0[1] - 4)} ${f(p0[0])} ${f(p0[1] - 6)}Z`;
}
const wavyEdge = (x0: number, x1: number, y: number, n0: number, amp0: number, wavy: boolean): P[] => { const out: P[] = []; const n = wavy ? Math.min(n0, 8) : Math.min(n0, 5), amp = amp0 * (wavy ? 1 : 0.8); for (let i = 0; i <= n; i++) { const t = i / n; out.push([lerp(x0, x1, t), y + (i % 2 ? amp * (wavy ? 1.6 : 1) : -amp * 0.3) + (wavy ? Math.sin(i * 1.7) * amp * 0.5 : 0)]); } return out; };

// Strand lines down one side of a hair mass: varied lengths and spacing (evenly spaced, equal lines read as a comb).
function strandLines(g: Geo, endY: number, s: number, spread: number): string {
  const T = g.top; let d = '';
  const reach = [0.62, 0.95, 0.74, 0.88, 0.55, 0.98];
  for (let i = 0; i < 6; i++) { const k = (i + 1) / 7; const x0 = g.cx + s * (6 + k * 52), y1 = lerp(T + g.Hh * 0.9, endY - 10, reach[i]!); d += `M${f(x0)} ${f(T + g.Hh * (0.18 + (i % 3) * 0.05))}Q${f(x0 + s * spread * (0.5 + k))} ${f(lerp(T, y1, 0.6))} ${f(x0 + s * spread * (0.9 + k * 0.9))} ${f(y1)}`; }
  return d;
}
// A few lighter strands catching the light, on the lit (left) side.
function shineStrands(g: Geo, endY: number): string {
  const T = g.top; let d = '';
  for (const [x, r] of [[-46, 0.5], [-34, 0.72], [-58, 0.4]] as [number, number][]) { const y1 = lerp(T + g.Hh * 0.9, endY - 20, r); d += `M${f(g.cx + x)} ${f(T + g.Hh * 0.5)}Q${f(g.cx + x - 10)} ${f(lerp(T + g.Hh * 0.5, y1, 0.5))} ${f(g.cx + x - 14)} ${f(y1)}`; }
  return d;
}

/** Hair behind the head and body. */
export function drawBackHair(a: Appearance, g: Geo, ids: Ids): string {
  const fam = famOf(a.hair.style); const V = VAR[a.hair.style] ?? {}; const T = g.top, H = g.Hh, cx = g.cx; const endY = endYOf(a, g, fam) + (V.len ?? 0) * H; const P = palette(a, ids, g, endY); const wavy = V.wavy ?? WAVY.has(a.hair.style);
  let out = P.defs ? `<defs>${P.defs}</defs>` : '';
  const vol = V.vol ?? 0;
  const topArc: P[] = [[cx - 60 - vol * 0.5, T + H * 0.18], [cx - 34 - vol * 0.3, T - 6 - vol * 0.7], [cx, T - 11 - vol], [cx + 34 + vol * 0.3, T - 6 - vol * 0.7], [cx + 60 + vol * 0.5, T + H * 0.18]];
  // Long-hair mass: widest at the shoulders, tapering in toward the ends, finishing in staggered pointed clumps of
  // uneven length (a straight or gently wavy bottom edge read as a cut-off slab).
  const mass = (width: number, flare: number, y0: number, y1: number, tips: number, amp = 12, taper = 0): string => {
    void y0;
    const span = y1 - g.y.shoulder;
    if (span < 90 || fam === 'bob') { // bobs and other short cuts: a blunt line is the look, keep the gentle original edge
      // the side comes straight down to a corner point just above where the bottom edge starts, so the outline turns
      // the corner cleanly (it used to overshoot into a thin outward hook)
      const bx0 = cx - width - flare + taper + 9;
      const L0: P[] = [[cx - 62, T + H * 0.4], [cx - width, T + H * 0.8], [bx0 - 4, lerp(T + H * 0.8, y1, 0.55)], [bx0 - 1, y1 - 14]];
      const bottom0 = wavyEdge(bx0, 2 * cx - bx0, y1, tips, amp, wavy);
      const R0 = [...L0].reverse().map(([x, y]): P => [2 * cx - x, y]).reverse();
      return smoothClosed([...topArc, ...R0, ...[...bottom0].reverse(), ...[...L0].reverse()]);
    }
    const L: P[] = [[cx - 62, T + H * 0.4], [cx - width, T + H * 0.8], [cx - width - flare * 0.7, lerp(g.y.shoulder, y1, 0.25)],
      [cx - width - flare * 0.55 + taper, lerp(g.y.shoulder, y1, 0.62)]];
    const n = Math.max(5, Math.min(wavy ? 9 : 7, tips));
    const x0 = cx - width - flare * 0.3 + taper, x1 = cx + width + flare * 0.3 - taper;
    const depth = Math.max(18, Math.min(46, span * 0.12)) + amp * 0.6;
    const bottom: P[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = lerp(x0, x1, t);
      const edge = Math.abs(t - 0.5) * 2; // 0 centre .. 1 sides: outer clumps end higher
      const jitter = ((i * 37) % 5) * 4 - 8;
      bottom.push([x, y1 - edge * depth * 0.9 + jitter + (wavy ? Math.sin(i * 1.7) * amp * 0.4 : 0)]); // tip
      if (i < n) bottom.push([lerp(x0, x1, t + 0.5 / n), y1 - depth - edge * depth * 0.5]); // valley between clumps
    }
    const Rr = [...L].reverse().map(([x, y]): P => [2 * cx - x, y]).reverse();
    return smoothClosed([...topArc, ...Rr, ...[...bottom].reverse(), ...[...L].reverse()]);
  };
  const mk = (d: string, extraLines = '') => cel(ids, d, P.fill, { shade: P.sh, line: P.line, shift: [-7, -6], extra: extraLines, hl: undefined });
  const lines = (s: number) => stroke(strandLines(g, endY, s, 8), P.sh, 2.2, ' opacity=".5"') + (s < 0 ? stroke(shineStrands(g, endY), P.hl, 2.4, ' opacity=".45"') : '');
  const ys = (g.y.shoulder);
  if (V.back === 'none' && fam === 'short') { // cropped styles: only the skull mass behind the head
    out += mk(smoothClosed([...topArc, [cx + 64 + vol * 0.5, T + H * 0.5], [cx + 58, T + H * 0.72], [cx - 58, T + H * 0.72], [cx - 64 - vol * 0.5, T + H * 0.5]]));
    return out;
  }
  const W = V.w, Fl = V.fl;
  switch (fam) {
    case 'long': out += mk(mass(W ?? 66, Fl ?? 14, ys, endY, wavy ? 9 : 7, V.amp ?? (wavy ? 14 : 9), 0), lines(-1) + lines(1)); break;
    case 'bob': out += mk(mass(W ?? 68, Fl ?? 7, ys, V.asym ? endY + 14 : endY, 6, V.amp ?? 7, -8), lines(-1) + lines(1)); break;
    case 'short': out += mk(smoothClosed([...topArc, [cx + 64, T + H * 0.5], [cx + 60, T + H * 0.8], [cx + 40, endY], [cx - 40, endY], [cx - 60, T + H * 0.8], [cx - 64, T + H * 0.5]]), lines(-1)); break;
    case 'halfup': out += mk(mass(64, 10, ys, endY, 7, 10, 0), lines(-1) + lines(1)); break;
    case 'pony': {
      const side = a.hair.style === 'ponyside' ? 1 : 0; const tx = cx + (side ? 70 : 0); const low = V.low;
      out += mk(smoothClosed([...topArc, [cx + 62, T + H * 0.6], [cx + 50, T + H * 1.0], [cx - 50, T + H * 1.0], [cx - 62, T + H * 0.6]]));
      if (side) out += mk(lock([tx - 8, T + H * 0.35], [tx + 4, endY], 28, 12, 22), '');
      else { const y0 = low ? T + H * 1.0 : T + H * 0.7; out += mk(`M${f(cx - 24)} ${f(y0)}Q${f(cx - 50)} ${f(g.y.armpit)} ${f(cx - 32)} ${f(endY - 20)}Q${f(cx - 22)} ${f(endY + 12)} ${f(cx - 8)} ${f(endY - 4)}Q${f(cx + 4)} ${f(endY + 16)} ${f(cx + 16)} ${f(endY - 4)}Q${f(cx + 26)} ${f(endY + 10)} ${f(cx + 34)} ${f(endY - 22)}Q${f(cx + 54)} ${f(g.y.armpit)} ${f(cx + 24)} ${f(y0)}Z`, lines(-1) + lines(1)); }
      break;
    }
    case 'twin': {
      out += mk(smoothClosed([...topArc, [cx + 62, T + H * 0.6], [cx + 50, T + H * 1.0], [cx - 50, T + H * 1.0], [cx - 62, T + H * 0.6]]));
      const y0 = V.low ? T + H * 0.85 : T + H * 0.42;
      for (const s of [-1, 1]) out += mk(lock([cx + s * 62, y0], [cx + s * (V.low ? 74 : 88), endY], V.low ? 15 : 17, 7, s * (V.low ? 4 : 10)), '');
      break;
    }
    case 'braid': out += mk(smoothClosed([...topArc, [cx + 64, T + H * 0.6], [cx + 56, g.y.shoulder + 10], [cx + 30, T + H * 1.05], [cx - 30, T + H * 1.05], [cx - 56, g.y.shoulder + 10], [cx - 64, T + H * 0.6]])); break;
    case 'bun': {
      out += mk(smoothClosed([...topArc, [cx + 62, T + H * 0.6], [cx + 46, T + H * 0.98], [cx - 46, T + H * 0.98], [cx - 62, T + H * 0.6]]));
      if (a.hair.style === 'bunlow') out += mk(`M${f(cx)} ${f(T + H * 0.9)}m-26 0a26 24 0 1 0 52 0a26 24 0 1 0 -52 0Z`, '');
      break;
    }
  }
  return out;
}

/** Fringe edge: rounded clumps (never a zig-zag). Points run from the right temple to the left temple. */
function fringeEdge(bang: Bang, cx: number, T: number, H: number, vol: number): { d: string; pts: P[] } {
  const yb = (y: number) => T + H * y; let pts: P[];
  if (bang === 'blunt') { // soft scallops: five rounded clumps
    const xs = [58, 40, 20, 0, -20, -40, -58]; pts = xs.map((x, i): P => [cx + x, yb(i === 0 || i === 6 ? 0.56 : 0.38 + (i % 2 ? 0.015 : 0))]);
    let d = `L${f(pts[0]![0])} ${f(pts[0]![1])}`; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1]!, q = pts[i]!; d += `Q${f((p[0] + q[0]) / 2)} ${f(Math.max(p[1], q[1]) + 9)} ${f(q[0])} ${f(q[1])}`; }
    return { d, pts };
  }
  const raw: [number, number][] = bang === 'side' ? [[58, 0.55], [48, 0.28], [30, 0.2], [8, 0.24], [-14, 0.36], [-34, 0.5], [-50, 0.4], [-58, 0.55]]
    : bang === 'parted' ? [[58, 0.62], [50, 0.42], [34, 0.24], [14, 0.14], [2, 0.1], [-8, 0.12], [-30, 0.22], [-50, 0.4], [-58, 0.62]]
    : [[58, 0.55], [50, 0.3], [30, 0.15], [0, 0.1], [-30, 0.15], [-50, 0.3], [-58, 0.55]];
  void vol; pts = raw.map(([x, y]): P => [cx + x, yb(y)]);
  return { d: `L${f(pts[0]![0])} ${f(pts[0]![1])}${cr(pts)}`, pts };
}

/** Hair in front of the face/body: cap, fringe, face-framing locks, plaits, buns, ties. */
export function drawFrontHair(a: Appearance, g: Geo, ids: Ids, plain = false): string {
  void plain;
  const fam = famOf(a.hair.style); const V = VAR[a.hair.style] ?? {}; const T = g.top, H = g.Hh, cx = g.cx; const endY = endYOf(a, g, fam) + (V.len ?? 0) * H; const P = palette(a, ids, g, endY); const bang = V.bang ?? bangOf(a, fam);
  let out = P.defs ? `<defs>${P.defs}</defs>` : ''; const vol = V.vol ?? 0;
  const cap = (extra = '') => {
    const { d: edgeD, pts } = fringeEdge(bang, cx, T, H, vol);
    // Strands from the crown down to each fringe clump, bowing outward with the skull, so the top of the head
    // reads as hair rather than a smooth helmet.
    const crown: P = [cx + (bang === 'side' ? 22 : bang === 'parted' ? 4 : 0), T - 10 - vol * 0.8];
    let strands = '';
    if (!V.spiky) pts.slice(1, -1).forEach(([px, py], i) => {
      // start fanned out along the crown (not all from one point) with only a slight outward bow, so strands
      // never meet in loops at the top
      const bow = (px - cx) * 0.12;
      strands += `M${f(crown[0] + (px - cx) * 0.45)} ${f(crown[1] + 10 + Math.abs(px - cx) * 0.18)}Q${f(px + bow)} ${f(lerp(crown[1], py, 0.5))} ${f(px + (i % 2 ? 2 : -2))} ${f(py - 6)}`;
    });
    let top: string;
    if (V.spiky) { const xs = [-64, -54, -42, -30, -16, -2, 12, 26, 40, 52, 64]; const ps: P[] = xs.map((x, i): P => [cx + x, T - (i % 2 ? 22 : 8) - vol * 0.5 - (i === 5 ? 6 : 0) + (Math.abs(x) > 50 ? 22 : 0)]);
      top = `M${f(cx - 62)} ${f(T + H * 0.52)}L${ps.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}L${f(cx + 62)} ${f(T + H * 0.52)}`; }
    else if (vol > 14) { const r = 66 + vol * 0.9; top = `M${f(cx - 62 - vol * 0.5)} ${f(T + H * 0.52)}C${f(cx - r - 8)} ${f(T - vol * 1.5)} ${f(cx - 40)} ${f(T - 16 - vol * 1.5)} ${f(cx)} ${f(T - 16 - vol * 1.5)}C${f(cx + 40)} ${f(T - 16 - vol * 1.5)} ${f(cx + r + 8)} ${f(T - vol * 1.5)} ${f(cx + 62 + vol * 0.5)} ${f(T + H * 0.52)}`; }
    else top = `M${f(cx - 62 - vol * 0.4)} ${f(T + H * 0.52)}C${f(cx - 66 - vol * 0.6)} ${f(T + H * 0.0 - vol * 0.4)} ${f(cx - 34)} ${f(T - 14 - vol)} ${f(cx)} ${f(T - 14 - vol)}C${f(cx + 34)} ${f(T - 14 - vol)} ${f(cx + 66 + vol * 0.6)} ${f(T + H * 0.0 - vol * 0.4)} ${f(cx + 62 + vol * 0.4)} ${f(T + H * 0.52)}`;
    const d2 = `${top}${edgeD}Z`;
    const hlId = ids.next('hl');
    // Anime "angel ring": one jagged band of light across the crown, following the head's curve.
    const ringY = T + H * 0.2 - vol * 0.5; let up = '', dn = '';
    for (let k = 0; k <= 8; k++) { const t = k / 8, x = cx - 54 + 108 * t, bow = Math.sin(t * Math.PI) * -H * 0.07; up += `${k ? 'L' : 'M'}${f(x)} ${f(ringY + bow - (k % 2 ? 3 : 0))}`; dn = `L${f(x + (k % 2 ? 2 : -2))} ${f(ringY + bow + (k % 2 ? 13 : 7))}` + dn; }
    const shine = `<clipPath id="${hlId}"><path d="${d2}"/></clipPath><g clip-path="url(#${hlId})"><path d="${up}${dn}Z" fill="${P.hl}" opacity=".55"/></g>`;
    const capStrands = strands ? `<g clip-path="url(#${hlId})">${stroke(strands, P.sh, 1.8, ' opacity=".38"')}</g>` : '';
    return cel(ids, d2, P.fill, { shade: P.sh, line: P.line, shift: [-4, -5], extra: capStrands + shine + extra });
  };
  // Side locks start under the cap so their flat tops never show.
  const sideLock = (s: number, endAt: number, w = 13) => cel(ids, lock([cx + s * 45, T + H * 0.26], [cx + s * (49 + (endAt > T + H * 1.2 ? 14 : 0)), endAt], w, Math.max(4, w * 0.4), s * 3), P.fill, { shade: P.sh, line: P.line, shift: [-4, -5] });
  // Face-framing hair for long styles: two overlapping locks per side, different lengths and widths, sweeping out over
  // the shoulder, each with a strand line (one straight lock read as a plank).
  const longLock = (s: number) => {
    const end = Math.min(endY - 10, g.y.under);
    const back = lock([cx + s * 40, T + H * 0.2], [cx + s * (g.sh + 2), end], 13, 8, s * 18);
    const front = lock([cx + s * 38, T + H * 0.24], [cx + s * (g.sh - 18), lerp(T + H * 1.2, end, 0.78)], 10, 5, s * 12);
    const strand = (x0: number, x1: number, y1: number, bend: number) => stroke(`M${f(cx + s * x0)} ${f(T + H * 0.55)}Q${f(cx + s * (x0 + bend))} ${f(lerp(T + H * 0.55, y1, 0.5))} ${f(cx + s * x1)} ${f(y1 - 14)}`, P.sh, 1.6, ' opacity=".45"');
    return cel(ids, back, P.fill, { shade: P.sh, line: P.line, shift: [-4, -5], extra: strand(60, g.sh - 2, end, 10) })
      + cel(ids, front, P.fill, { shade: P.sh, line: P.line, shift: [-3, -4], extra: strand(54, g.sh - 20, lerp(T + H * 1.2, end, 0.78), 6) });
  };
  const shave = V.sideShave ? '' : undefined;
  switch (fam) {
    case 'long': case 'halfup': out += (fam === 'long' && !V.puffs ? longLock(-1) + longLock(1) : '') + cap(); if (fam === 'halfup') out += tie(cx, T - 4, P.hl, ids); break;
    case 'bob': out += sideLock(-1, T + H * (V.long ? 1.42 : 1.04) + (V.asym ? 22 : 0), V.long ? 12 : 17) + sideLock(1, T + H * (V.long ? 1.42 : 1.04) - (V.asym ? 14 : 0), V.long ? 12 : 17) + cap(); break;
    case 'short': out += (shave === undefined ? sideLock(-1, T + H * 0.72, 9) + sideLock(1, T + H * 0.72, 9) : '') + cap(); break;
    case 'pony': out += sideLock(-1, T + H * 0.98, 8) + sideLock(1, T + H * 0.98, 8) + cap() + (a.hair.style === 'ponyside' ? tie(cx + 66, T + H * 0.36, P.hl, ids, true) : V.low ? tie(cx, T + H * 1.02, P.hl, ids, true) : tie(cx + 6, T - 12, P.hl, ids, true)); break;
    case 'twin': { const ty = V.low ? T + H * 0.84 : T + H * 0.44; out += sideLock(-1, T + H * 0.98, 8) + sideLock(1, T + H * 0.98, 8) + cap() + tie(cx - 62, ty, P.hl, ids, true) + tie(cx + 62, ty, P.hl, ids, true); break; }
    case 'braid': {
      const s = (V.side ?? 1) as number; const crown = a.hair.style === 'crownbraid';
      const bc = P.fill; const parts: string[] = []; const seg = (bx: number, by: number, r: number) => cel(ids, `M${f(bx - r)} ${f(by)}Q${f(bx - r)} ${f(by - 13)} ${f(bx)} ${f(by - 13)}Q${f(bx + r)} ${f(by - 13)} ${f(bx + r)} ${f(by)}Q${f(bx + r)} ${f(by + 14)} ${f(bx)} ${f(by + 15)}Q${f(bx - r)} ${f(by + 14)} ${f(bx - r)} ${f(by)}Z`, bc, { shade: P.sh, line: P.line, lw: 1.8, shift: [-3, -3] });
      if (crown) { out += cap(); for (let i = 0; i < 9; i++) { const t = i / 8; const ang = Math.PI * (1.06 + t * 0.88); parts.push(seg(cx + Math.cos(ang) * 58, T + H * 0.34 + Math.sin(ang) * 50, 9)); } out += parts.join('') + tie(cx + 52, T + H * 0.3, P.hl, ids, true); break; }
      out += sideLock(-s, T + H * 0.95, 9) + cap(); const x = cx + s * 50, y = T + H * 0.78; const segs = Math.max(8, Math.round((endY - y) / 22));
      for (let i = 0; i < segs; i++) { const t = i / segs; parts.push(seg(x + s * (Math.sin(t * 2.4) * 4 + t * 22), y + i * ((endY - y) / segs), 15 - t * 6)); }
      out += parts.join('') + tie(x + s * 22, endY + 10, P.hl, ids, true); break;
    }
    case 'bun': {
      const two = ['spacebuns', 'sailorbuns', 'doublebuns'].includes(a.hair.style); const pos: P[] = two ? [[cx - 46, T - 12], [cx + 46, T - 12]] : a.hair.style === 'bunlow' ? [] : [[cx, T - 24]]; const mess = a.hair.style === 'messybun';
      for (const [bx, by] of pos) out += cel(ids, `M${f(bx - 28)} ${f(by)}a28 26 0 1 1 56 0a28 26 0 1 1 -56 0Z`, P.fill, { shade: P.sh, line: P.line, shift: [-6, -6], extra: stroke(`M${f(bx - 14)} ${f(by - 12)}q14 -8 28 4M${f(bx - 18)} ${f(by + 2)}q18 -10 36 2`, P.sh, 2, ' opacity=".5"') + (mess ? stroke(`M${f(bx + 20)} ${f(by - 14)}q10 -6 14 -14M${f(bx - 22)} ${f(by - 10)}q-10 -4 -14 -12`, P.line, 2.2) : '') });
      out += (a.hair.style === 'bunlow' || two ? sideLock(-1, T + H * 0.9, 8) + sideLock(1, T + H * 0.9, 8) : '') + cap() + pos.map(([bx, by]) => tie(bx, by + 20, P.hl, ids, true)).join(''); break;
    }
  }
  return out;
}
