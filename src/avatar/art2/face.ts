// art2 head: face shape, ears, big expressive eyes, brows, nose, mouth, blush. Ten named expressions.
import { colorOf, type Appearance } from '../model';
import { STYLE } from './style';
import { mixHex } from '../model';
import { cel, cr, f, ink, Ids, light, lerp, shade, smoothClosed, smoothOpen, stroke, TOP, CX, type Geo, type P , warm } from './geom';

export const ART2_EXPRESSIONS = ['neutral', 'happy', 'laugh', 'sad', 'angry', 'surprised', 'smirk', 'shy', 'wink', 'worried', 'blush', 'pout', 'tired', 'flustered', 'thinking', 'cry'] as const;
export type Art2Expression = (typeof ART2_EXPRESSIONS)[number];
/** Pixel-doll expressions the Studio offers, folded onto the ten we draw. */
const FOLD: Record<string, Art2Expression> = { smiling: 'happy', laughing: 'laugh', crying: 'cry', tearful: 'sad', flirty: 'wink', winking: 'wink', embarrassed: 'blush', blushing: 'blush', flustered: 'flustered', aroused: 'blush', scared: 'worried', fearful: 'worried', nervous: 'flustered', uncomfortable: 'worried', pain: 'worried', tired: 'tired', sleepy: 'tired', exhausted: 'tired', shocked: 'surprised', annoyed: 'angry', disgusted: 'angry', determined: 'angry', pouting: 'pout', pout: 'pout', smug: 'smirk', confused: 'thinking', thinking: 'thinking', bored: 'tired' };
export const foldExpression = (e: string): Art2Expression => ((ART2_EXPRESSIONS as readonly string[]).includes(e) ? (e as Art2Expression) : FOLD[e] ?? 'neutral');

type Mouth = 'smile' | 'grin' | 'flat' | 'frown' | 'o' | 'smirk' | 'wobble' | 'shout' | 'small' | 'pout' | 'side' | 'cry';
interface Ex { open: number; lid: number; brow: number; tilt: number; mouth: Mouth; blush: number; look: P; arc: 'none' | 'both' | 'right'; tear?: boolean; streams?: boolean; bags?: boolean; puff?: boolean; dots?: boolean; sweat?: boolean; irisK?: number; browL?: number; browR?: number }
const EX: Record<Art2Expression, Ex> = {
  neutral: { open: 1, lid: 0, brow: 0, tilt: 0, mouth: 'small', blush: 0, look: [0, 0], arc: 'none' },
  happy: { open: 0.95, lid: 0, brow: -2, tilt: 0, mouth: 'smile', blush: 0.35, look: [0, 0], arc: 'none' },
  laugh: { open: 1, lid: 0, brow: -5, tilt: 0, mouth: 'grin', blush: 0.5, look: [0, 0], arc: 'both' },
  sad: { open: 0.85, lid: 0.1, brow: 1, tilt: 6, mouth: 'frown', blush: 0, look: [0, 3], arc: 'none', tear: true },
  angry: { open: 0.85, lid: 0.35, brow: 3, tilt: -9, mouth: 'shout', blush: 0, look: [0, 0], arc: 'none' },
  surprised: { open: 1.2, lid: 0, brow: -8, tilt: 0, mouth: 'o', blush: 0, look: [0, 0], arc: 'none', irisK: 0.78 },
  smirk: { open: 0.82, lid: 0.22, brow: 0, tilt: -3, mouth: 'smirk', blush: 0, look: [3, 0], arc: 'none', browL: 3 },
  shy: { open: 0.9, lid: 0.08, brow: 1, tilt: 4, mouth: 'wobble', blush: 1, look: [-5, 5], arc: 'none', sweat: true },
  wink: { open: 1, lid: 0, brow: -2, tilt: 0, mouth: 'smile', blush: 0.4, look: [0, 0], arc: 'right' },
  blush: { open: 0.92, lid: 0.06, brow: -1, tilt: 3, mouth: 'smile', blush: 1, look: [-5, 4], arc: 'none' },
  pout: { open: 0.92, lid: 0.14, brow: 1, tilt: -3, mouth: 'pout', blush: 0.45, look: [5, 0], arc: 'none', puff: true },
  tired: { open: 0.55, lid: 0.5, brow: 3, tilt: 3, mouth: 'flat', blush: 0, look: [0, 4], arc: 'none', bags: true },
  flustered: { open: 1.12, lid: 0, brow: -6, tilt: 8, mouth: 'wobble', blush: 1, look: [-3, -1], arc: 'none', sweat: true },
  thinking: { open: 0.92, lid: 0.1, brow: -1, tilt: 0, mouth: 'side', blush: 0, look: [9, -7], arc: 'none', browL: 4, dots: true },
  cry: { open: 0.78, lid: 0.18, brow: 0, tilt: 9, mouth: 'cry', blush: 0.7, look: [0, 4], arc: 'none', tear: true, streams: true },
  worried: { open: 1, lid: 0, brow: -2, tilt: 9, mouth: 'wobble', blush: 0, look: [0, 1], arc: 'none', sweat: true },
};

/** Head outline points (clockwise from the left temple). Jaw ids come from the pixel doll's vocabulary. */
function outline(g: Geo, jaw: string, turn = 0): P[] {
  const T = g.top, H = g.Hh, cx = g.cx;
  const J: Record<string, { cheek: number; jaw: number; chin: number; low: number }> = { oval: { cheek: 52, jaw: 35, chin: 7, low: 0.99 }, round: { cheek: 55, jaw: 47, chin: 17, low: 0.95 }, heart: { cheek: 54, jaw: 32, chin: 5, low: 1.01 }, square: { cheek: 53, jaw: 48, chin: 20, low: 0.96 }, long: { cheek: 49, jaw: 34, chin: 8, low: 1.04 } };
  const j = g.masc && (jaw === 'oval' || !J[jaw]) ? { cheek: 54, jaw: 49, chin: 20, low: 0.98 } : g.masc ? { ...(J[jaw] ?? J.oval!), jaw: (J[jaw] ?? J.oval!).jaw + 5, chin: (J[jaw] ?? J.oval!).chin + 4 } : J[jaw] ?? J.oval!; const hy = (m: number) => T + H * m; const bottom = hy(j.low);
  const left: P[] = [[cx - 46, hy(0.1)], [cx - 53, hy(0.3)], [cx - j.cheek, hy(0.56)], [cx - j.jaw, hy(0.8)], [cx - j.chin, bottom - 5]];
  const pts: P[] = [[cx, T - 2], ...[...left.map(([x, y]): P => [x, y])].map((p) => p), [cx, bottom + 2], ...[...left].reverse().map(([x, y]): P => [2 * cx - x, y])];
  if (!turn) return pts;
  return pts.map(([x, y]): P => { const side = Math.sign(x - cx) * turn; return [x + turn * 5 - (side > 0 ? turn * 8 : 0) + (Math.abs(x - cx) < 1 && y > T + H * 0.5 ? turn * 4 : 0), y]; });
}
export const faceMid = (g: Geo) => ({ ey: g.top + g.Hh * STYLE.face.eyeLine, ex: 27, ny: g.top + g.Hh * STYLE.face.noseLine, my: g.top + g.Hh * STYLE.face.mouthLine });

export function headPath(g: Geo, jaw: string, turn = 0): string { return smoothClosed(outline(g, jaw, turn)); }

function eyeShapeParams(shape: string) { // [width, openness, outerLift, lowerDrop, lashFlick]
  switch (shape) { case 'almond': return [1.05, 0.92, 1, 0, 1]; case 'upturned': return [1.05, 0.95, 3.5, 0, 1.2]; case 'downturned': return [1.02, 0.95, -3, 1, 0.6]; case 'sleepy': return [1.05, 0.78, -1.5, 0, 0.8]; case 'sharp': return [1.08, 0.82, 4, -1, 1.4]; case 'large': return [1.12, 1.12, 0, 1, 1]; case 'narrow': return [1.0, 0.7, 0, -1, 1]; case 'catty': return [1.1, 0.78, 5, -1, 1.5]; case 'doe': return [1.1, 1.14, -2, 1.5, 0.8]; case 'hooded': return [1.04, 0.74, 0.5, 0, 1]; case 'wide': return [1.2, 1.0, 0, 0.5, 1]; case 'droopy': return [1.04, 0.9, -4, 1, 0.7]; default: return [1, 1.04, 0, 0, 1]; }
}

/** All the face-plane drawing, to sit above the head skin and below the front hair. */
export function drawFace(a: Appearance, g: Geo, ids: Ids, exName: Art2Expression, skin: string, turn = 0): string {
  const ex = EX[exName]; const cx = g.cx; const m = faceMid(g); const H = g.Hh;
  const hairCol = colorOf.hair(a.hair.color); const line = '#2a1824';
  const eyeCol = colorOf.eye(a.face.eyeColor); const eyeLow = a.face.eyeLow ? colorOf.eye(a.face.eyeLow) : light(eyeCol, 0.42);
  const [wK0, oK0, lift, drop, flick0] = eyeShapeParams(a.face.eyeShape) as [number, number, number, number, number];
  const wK = g.masc ? wK0 * 0.94 : wK0, oK = g.masc ? oK0 * 0.88 : oK0, flick = g.masc ? flick0 * 0.5 : flick0;
  const browCol = a.face.browColor === 'hair' ? mixHex(hairCol, '#1c1226', 0.25) : (a.face.browColor === 'black' ? '#1c1a1e' : a.face.browColor === 'brown' ? '#4a3020' : a.face.browColor === 'blond' ? '#9a7a48' : a.face.browColor === 'grey' ? '#808088' : mixHex(hairCol, '#1c1226', 0.25));
  let out = '';
  // blush (cheeks), warm and soft
  const blushHex = a.makeup.blush === 'auto' || !a.makeup.blush ? '#ee7c88' : ({ rose: '#ee7c88', peach: '#f0a080', coral: '#e8786c', berry: '#c8607a', lilac: '#c890c8' } as Record<string, string>)[a.makeup.blush] ?? '#ee7c88';
  const bl = clamp01(Math.max(ex.blush, a.skin.blush / 3));
  const bid = ids.next('g'); out += `<defs><radialGradient id="${bid}"><stop offset="0" stop-color="${blushHex}" stop-opacity=".85"/><stop offset="1" stop-color="${blushHex}" stop-opacity="0"/></radialGradient></defs>`;
  const bo = 0.28 + bl * 0.6; for (const s of [-1, 1]) out += `<ellipse cx="${f(cx + s * 36)}" cy="${f(m.ny + 3)}" rx="${f(14 + bl * 4)}" ry="${f(8 + bl * 2)}" fill="url(#${bid})" opacity="${f(bo)}"/>`;
  if (bl > 0.8) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) out += stroke(`M${f(cx + s * (30 + i * 5))} ${f(m.ny - 1)}l${f(s * -2.5)} 6`, '#e06a80', 1.3, ' opacity=".6"');
  // freckles
  // freckles: scattered, varied in size and strength (a regular grid reads as a pattern, not skin)
  for (let i = 0; i < a.skin.freckles * 7; i++) { const r1 = Math.sin(i * 12.9898) * 43758.5453, r2 = Math.sin(i * 78.233) * 12345.678, u = r1 - Math.floor(r1), v = r2 - Math.floor(r2); const s = i % 2 ? 1 : -1; out += `<circle cx="${f(cx + s * (16 + u * 26))}" cy="${f(m.ny - 7 + v * 12 + u * 3)}" r="${f(0.5 + v * 0.6)}" fill="#a8604e" opacity="${f(0.18 + u * 0.3)}"/>`; }
  // eyes
  for (const s of [-1, 1]) {
    const startLen = out.length; const wrapEye = (): void => { if (!turn) return; const k = s === turn ? 0.8 : 1.07; const ex0 = cx + s * m.ex; out = out.slice(0, startLen) + `<g transform="translate(${f(ex0 * (1 - k))} 0) scale(${k} 1)">` + out.slice(startLen) + '</g>'; };
    const arc = ex.arc === 'both' || (ex.arc === 'right' && s === 1);
    const ecx = cx + s * m.ex; const ey = m.ey + (s === 1 ? 0 : 0); const w = 17.5 * wK; const o = ex.open * oK;
    const inner: P = [ecx - s * w * 0.92, ey + 3], outer: P = [ecx + s * w, ey + 1 - lift * 0.6];
    const lidK = ex.lid; const topY = ey - 16 * o + lidK * 11; const botY = ey + 12 * o + drop;
    const angle = ex.tilt * 0.28 * (s === -1 ? 1 : 1);
    if (arc) { // closed, happy arch
      const d = `M${f(inner[0])} ${f(ey + 4)}Q${f(ecx)} ${f(ey - 13)} ${f(outer[0])} ${f(ey + 3 - lift * 0.5)}`;
      out += stroke(d, line, 4.2) + stroke(`M${f(outer[0])} ${f(ey + 3 - lift * 0.5)}l${f(s * 5 * flick)} ${f(-3 * flick)}`, line, 3.4);
      if (a.face.lash > 0) out += stroke(`M${f(ecx + s * 3)} ${f(ey - 7)}l${f(s * 4)} ${f(-4)}`, line, 1.8);
      wrapEye(); continue;
    }
    const lidShape: P[] = [inner, [ecx - s * w * 0.55, topY + 3 - angle * s * 0.5], [ecx + s * w * 0.1, topY - 0.5 + angle * s * 0.1], [ecx + s * w * 0.62, topY + 2 + lidK * 3 + angle * -s * 0.2], outer];
    const lowShape: P[] = [outer, [ecx + s * w * 0.5, botY - 1], [ecx - s * w * 0.1, botY + 1.4], [ecx - s * w * 0.62, botY - 0.5], inner];
    const eyePath = `M${f(inner[0])} ${f(inner[1])}${cr(lidShape)}${cr(lowShape)}Z`;
    const cid = ids.next('e'); out += `<clipPath id="${cid}"><path d="${eyePath}"/></clipPath>`;
    out += `<path d="${eyePath}" fill="#fffaf7"/>`;
    // iris, pupil, lights (clipped by the lid)
    const ik = ex.irisK ?? 1; const ix = ecx + ex.look[0] * 0.6 * (1) + s * 0.8, iy = ey - 1 + ex.look[1] * 0.5 + (1 - o) * -3 + (1 - o) * 0;
    const gid = ids.next('g'); out += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(eyeCol, 0.62)}"/><stop offset=".5" stop-color="${eyeCol}"/><stop offset="1" stop-color="${eyeLow}"/></linearGradient></defs>`;
    out += `<g clip-path="url(#${cid})"><ellipse cx="${f(ix)}" cy="${f(iy)}" rx="${f(11.8 * ik)}" ry="${f(14.6 * ik * Math.min(1, o + 0.1))}" fill="url(#${gid})"/><ellipse cx="${f(ix)}" cy="${f(iy + 1)}" rx="${f(4.6 * ik)}" ry="${f(6.6 * ik * Math.min(1, o + 0.1))}" fill="#1a1020"/>`;
    out += `<ellipse cx="${f(ix)}" cy="${f(iy + 8 * ik)}" rx="${f(8 * ik)}" ry="3" fill="#fff" opacity=".22"/>`;
    out += `<ellipse cx="${f(ix)}" cy="${f(iy)}" rx="${f(11.8 * ik)}" ry="${f(14.6 * ik * Math.min(1, o + 0.1))}" fill="none" stroke="${shade(eyeCol, 0.7)}" stroke-width="1.4"/>`;
    out += `<path d="M${f(ix - 8 * ik)} ${f(iy + 6 * ik)}Q${f(ix)} ${f(iy + 15 * ik)} ${f(ix + 8 * ik)} ${f(iy + 6 * ik)}Q${f(ix)} ${f(iy + 10 * ik)} ${f(ix - 8 * ik)} ${f(iy + 6 * ik)}Z" fill="${light(eyeCol, 0.55)}" opacity=".85"/>`;
    out += `<ellipse cx="${f(ix - 4.5)}" cy="${f(iy - 6)}" rx="4.6" ry="3.8" fill="#fff"/><circle cx="${f(ix + 5)}" cy="${f(iy + 4.5)}" r="1.9" fill="#fff" opacity=".95"/><circle cx="${f(ix - 6)}" cy="${f(iy + 6)}" r="1" fill="#fff" opacity=".8"/>`;
    out += `<path d="M${f(inner[0] - 4)} ${f(topY - 4)}L${f(outer[0] + 4)} ${f(topY - 4)}L${f(outer[0] + 4)} ${f(topY + 6 + lidK * 6)}Q${f(ecx)} ${f(topY + 3)} ${f(inner[0] - 4)} ${f(topY + 7)}Z" fill="#241830" opacity=".28"/></g>`;
    // lashes + lids
    const lashW = 2.6 + a.face.lash * 1.1;
    out += `<path d="M${f(inner[0])} ${f(inner[1])}${cr(lidShape)}" fill="none" stroke="${line}" stroke-width="${f(lashW + 0.8)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    out += stroke(`M${f(outer[0] - s * 3)} ${f(outer[1] - 1)}q${f(s * 6 * flick)} ${f(-1.5 * flick)} ${f(s * 8 * flick)} ${f(-4.5 * flick - lift * 0.4)}`, line, lashW);
    if (a.face.lash >= 1) out += stroke(`M${f(ecx + s * w * 0.35)} ${f(topY + 0.6)}l${f(s * 3.6)} ${f(-3.2)}`, line, 1.6);
    if (a.face.lash >= 2) out += stroke(`M${f(ecx - s * w * 0.15)} ${f(topY - 0.2)}l${f(s * 1.2)} ${f(-4)}`, line, 1.5) + stroke(`M${f(ecx + s * w * 0.62)} ${f(topY + 2.4)}l${f(s * 4)} ${f(-1.6)}`, line, 1.5);
    out += `<path d="M${f(outer[0])} ${f(outer[1])}${cr(lowShape)}" fill="none" stroke="${warm(skin, 0.6)}" stroke-width="1.2" opacity=".65" stroke-linecap="round"/>`;
    if (a.face.liner !== 'none' && a.face.liner) out += stroke(`M${f(inner[0])} ${f(inner[1] - 1)}${cr(lidShape)}`, '#1c1226', lashW + 1.6, ' opacity=".5"');
    if (a.face.liner === 'wing') out += `<path d="M${f(outer[0] - s * 4)} ${f(outer[1] - 2)}L${f(outer[0] + s * 9)} ${f(outer[1] - 8)}L${f(outer[0] + s * 1)} ${f(outer[1] + 1)}Z" fill="#1c1226" opacity=".85"/>`;
    // lid crease and shadow
    out += `<path d="M${f(ecx - s * w * 0.7)} ${f(topY - 4.5)}Q${f(ecx)} ${f(topY - 9.5)} ${f(ecx + s * w * 0.95)} ${f(topY - 2.5 - lift * 0.4)}" fill="none" stroke="${warm(skin, 0.7)}" stroke-width="1.5" stroke-linecap="round" opacity=".6"/>`;
    if (a.makeup.shadow && a.makeup.shadow !== 'none') { const sc = ({ rose: '#d8788c', peach: '#e8a080', lilac: '#a890d0', violet: '#7a58a8', blue: '#6a8ad0', teal: '#4aa8a8', green: '#7ab070', gold: '#d8b058', bronze: '#a8703c', smoky: '#606070' } as Record<string, string>)[a.makeup.shadow] ?? '#d8788c'; out += `<path d="M${f(ecx - s * w * 0.85)} ${f(topY - 1)}Q${f(ecx)} ${f(topY - 13)} ${f(ecx + s * w * 1.05)} ${f(topY - 1)}Q${f(ecx)} ${f(topY - 5)} ${f(ecx - s * w * 0.85)} ${f(topY - 1)}Z" fill="${sc}" opacity=".6"/>`; }
    if (ex.tear && (s === 1 || ex.streams)) out += `<path d="M${f(ecx + s * 2)} ${f(botY)}c-3 6 -4 11 -1 15c4 -1 5 -9 1 -15z" fill="#bfe4ff" stroke="#6fa8d8" stroke-width="1" opacity=".9"/>`;
    if (ex.streams) out += `<path d="M${f(ecx + s * 4)} ${f(botY)}c${f(s * 3)} 14 ${f(s * 6)} 30 ${f(s * 3)} 44c${f(-s * 5)} -2 ${f(-s * 6)} -22 ${f(-s * 3)} -44z" fill="#bfe4ff" stroke="#6fa8d8" stroke-width="1" opacity=".85"/>`;
    if (ex.bags) out += `<path d="M${f(ecx - s * w * 0.6)} ${f(botY + 5)}Q${f(ecx)} ${f(botY + 11)} ${f(ecx + s * w * 0.7)} ${f(botY + 4)}" fill="none" stroke="${warm(skin, 0.7)}" stroke-width="2" stroke-linecap="round" opacity=".55"/>`;
    // brows
    const by = ey - 24 + ex.brow; const bl2 = (s === 1 ? ex.browR : ex.browL) ?? 0; const bw = (a.face.brow === 'thick' ? 4.2 : a.face.brow === 'thin' ? 2.2 : a.face.brow === 'tapered' ? 3.6 : 3.2) + (g.masc ? 1.3 : 0);
    const tI = ex.tilt, bi: P = [ecx - s * 14, by - tI * 0.55 - bl2], bm: P = [ecx, by - 3 - bl2 * 0.8], bo2: P = [ecx + s * 15, by + 1.5 + tI * 0.35 - bl2 * 0.4];
    const arch = a.face.brow === 'arched' ? -3.5 : a.face.brow === 'rounded' ? -2 : a.face.brow === 'straight' || a.face.brow === 'flat' ? 2.5 : g.masc ? 1.5 : 0;
    if (a.face.brow === 'angled') bo2[1] += 3.5; if (g.masc) { bi[1] += 2; bo2[1] += 2; }
    out += `<path d="M${f(bi[0])} ${f(bi[1])}Q${f(bm[0])} ${f(bm[1] + arch)} ${f(bo2[0])} ${f(bo2[1])}" fill="none" stroke="${browCol}" stroke-width="${bw}" stroke-linecap="round"/>`;
    if (ex.sweat === true && s === 1 && exName === 'worried') out += `<path d="M${f(cx + 55)} ${f(ey - 22)}c-4 6 -5 10 -2 13c4 -1 5 -7 2 -13z" fill="#bfe4ff" stroke="#6fa8d8" stroke-width="1"/>`;
    wrapEye();
  }
  // nose: a soft shadow tick and tiny highlight
  // shadow down the shaded side of the bridge, the underside of the nose, and a soft highlight on the tip
  out += `<path d="M${f(cx + 1)} ${f(m.ny - 5)}L${f(cx + 4.5)} ${f(m.ny + 0.5)}L${f(cx - 1.5)} ${f(m.ny + 1)}Z" fill="${warm(skin, 0.5)}" opacity=".55"/>`;
  out += mouth(a, ex.mouth, cx, m.my, skin, H);
  if (ex.puff) for (const s2 of [-1, 1]) out += `<path d="M${f(cx + s2 * 30)} ${f(m.my - 6)}q${f(s2 * 12)} 6 0 16" fill="none" stroke="${warm(skin, 0.5)}" stroke-width="1.6" stroke-linecap="round" opacity=".5"/>`;
  if (ex.dots) out += `<g fill="#6a5a78" opacity=".75"><circle cx="${f(cx + 58)}" cy="${f(m.ey - 40)}" r="2.6"/><circle cx="${f(cx + 67)}" cy="${f(m.ey - 46)}" r="3.2"/><circle cx="${f(cx + 78)}" cy="${f(m.ey - 54)}" r="4"/></g>`;
  if (turn) out = `<g transform="translate(${turn * 13} 0) translate(${cx} 0) scale(.94 1) translate(${-cx} 0)">${out}</g>`;
  if (exName === 'shy') out += `<path d="M${f(cx + 40)} ${f(m.ey + 20)}c-4 6 -4 11 0 14c4 -2 4 -9 0 -14z" fill="#bfe4ff" opacity=".85" stroke="#6fa8d8" stroke-width="1"/>`;
  void light; void TOP; void CX; void lerp; void cel; void ink; void smoothOpen;
  return out;
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function mouth(a: Appearance, kind: Mouth, cx: number, my: number, skin: string, H: number): string {
  const lipHex = a.makeup.lipstick && a.makeup.lipstick !== 'none' ? ({ nude: '#c88a7a', rose: '#d8607a', coral: '#e8705c', red: '#c0283c', wine: '#7a2038', berry: '#9a2a68', plum: '#6a2a6a', pink: '#f08aa8', orange: '#e07038', brown: '#6a3a30' } as Record<string, string>)[a.makeup.lipstick] ?? '#d8607a' : mixHex(skin, '#c8505e', 0.55);
  const lip = !!(a.makeup.lipstick && a.makeup.lipstick !== 'none'); const ln = lip ? shade(lipHex, 0.45) : '#4a2030'; const full = (a.face.lips === 'full' ? 1.5 : a.face.lips === 'plump' ? 2.6 : a.face.lips === 'thin' ? -1.2 : 0) + (lip ? 1 : 0); void H;
  const gloss = a.makeup.gloss ? `<ellipse cx="${f(cx + 2)}" cy="${f(my + 1.5)}" rx="3.6" ry="1.2" fill="#fff" opacity=".55"/>` : '';
  switch (kind) {
    case 'smile': return `<path d="M${f(cx - 14)} ${f(my - 2)}Q${f(cx)} ${f(my + 9 + full)} ${f(cx + 14)} ${f(my - 2)}Q${f(cx)} ${f(my + 2)} ${f(cx - 14)} ${f(my - 2)}Z" fill="${lipHex}" stroke="${ln}" stroke-width="1.8" stroke-linejoin="round"/>${gloss}`;
    case 'grin': return `<path d="M${f(cx - 17)} ${f(my - 3)}Q${f(cx)} ${f(my + 1)} ${f(cx + 17)} ${f(my - 3)}Q${f(cx + 13)} ${f(my + 18)} ${f(cx)} ${f(my + 18)}Q${f(cx - 13)} ${f(my + 18)} ${f(cx - 17)} ${f(my - 3)}Z" fill="#8a2a3a" stroke="${ln}" stroke-width="2" stroke-linejoin="round"/><path d="M${f(cx - 15)} ${f(my - 2.4)}Q${f(cx)} ${f(my + 1.6)} ${f(cx + 15)} ${f(my - 2.4)}L${f(cx + 14)} ${f(my + 4)}Q${f(cx)} ${f(my + 7)} ${f(cx - 14)} ${f(my + 4)}Z" fill="#fffaf5"/><ellipse cx="${f(cx)}" cy="${f(my + 13.5)}" rx="8" ry="4" fill="#e8607a"/>`;
    case 'pout': return `<path d="M${f(cx - 7)} ${f(my + 2)}Q${f(cx)} ${f(my - 3)} ${f(cx + 7)} ${f(my + 2)}Q${f(cx + 8)} ${f(my + 8)} ${f(cx)} ${f(my + 9)}Q${f(cx - 8)} ${f(my + 8)} ${f(cx - 7)} ${f(my + 2)}Z" fill="${lipHex}" stroke="${ln}" stroke-width="1.8" stroke-linejoin="round"/><path d="M${f(cx - 3)} ${f(my + 5)}Q${f(cx)} ${f(my + 6.6)} ${f(cx + 3)} ${f(my + 5)}" fill="none" stroke="#fff" stroke-width="1.4" opacity=".5"/>`;
    case 'side': return `<path d="M${f(cx - 8)} ${f(my + 3)}Q${f(cx + 4)} ${f(my + 1)} ${f(cx + 11)} ${f(my - 2)}" fill="none" stroke="${ln}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'cry': return `<path d="M${f(cx - 12)} ${f(my + 9)}Q${f(cx - 6)} ${f(my - 4)} ${f(cx)} ${f(my - 3)}Q${f(cx + 6)} ${f(my - 4)} ${f(cx + 12)} ${f(my + 9)}Q${f(cx)} ${f(my + 4)} ${f(cx - 12)} ${f(my + 9)}Z" fill="#8a2a3a" stroke="${ln}" stroke-width="2" stroke-linejoin="round"/><path d="M${f(cx - 6)} ${f(my + 6)}Q${f(cx)} ${f(my + 3)} ${f(cx + 6)} ${f(my + 6)}Q${f(cx)} ${f(my + 8)} ${f(cx - 6)} ${f(my + 6)}Z" fill="#e8607a"/>`;
    case 'flat': return stroke(`M${f(cx - 10)} ${f(my + 1)}L${f(cx + 10)} ${f(my + 1)}`, ln, 2.2);
    case 'frown': return `<path d="M${f(cx - 11)} ${f(my + 5)}Q${f(cx)} ${f(my - 4)} ${f(cx + 11)} ${f(my + 5)}" fill="none" stroke="${ln}" stroke-width="2.4" stroke-linecap="round"/><path d="M${f(cx - 6)} ${f(my + 2)}Q${f(cx)} ${f(my - 1.5)} ${f(cx + 6)} ${f(my + 2)}Q${f(cx)} ${f(my + 4)} ${f(cx - 6)} ${f(my + 2)}Z" fill="${lipHex}" opacity=".7"/>`;
    case 'o': return `<ellipse cx="${f(cx)}" cy="${f(my + 4)}" rx="7" ry="9" fill="#8a2a3a" stroke="${ln}" stroke-width="2"/><ellipse cx="${f(cx)}" cy="${f(my + 9)}" rx="4" ry="2.4" fill="#e8607a"/>`;
    case 'smirk': return `<path d="M${f(cx - 11)} ${f(my + 2)}Q${f(cx + 2)} ${f(my + 5)} ${f(cx + 15)} ${f(my - 4)}Q${f(cx + 3)} ${f(my + 1)} ${f(cx - 11)} ${f(my + 2)}Z" fill="${lipHex}" stroke="${ln}" stroke-width="1.8" stroke-linejoin="round"/>${stroke(`M${f(cx + 15)} ${f(my - 4)}l3 -2`, ln, 1.6)}`;
    case 'wobble': return `<path d="M${f(cx - 11)} ${f(my + 2)}q${f(5.5)} ${f(-5)} ${f(11)} ${f(0)}t${f(11)} ${f(0)}" fill="none" stroke="${ln}" stroke-width="2.2" stroke-linecap="round"/>`;
    case 'shout': return `<path d="M${f(cx - 13)} ${f(my - 1)}Q${f(cx)} ${f(my - 5)} ${f(cx + 13)} ${f(my - 1)}L${f(cx + 10)} ${f(my + 11)}Q${f(cx)} ${f(my + 15)} ${f(cx - 10)} ${f(my + 11)}Z" fill="#8a2a3a" stroke="${ln}" stroke-width="2" stroke-linejoin="round"/><path d="M${f(cx - 11)} ${f(my)}Q${f(cx)} ${f(my - 3)} ${f(cx + 11)} ${f(my)}L${f(cx + 10)} ${f(my + 4)}Q${f(cx)} ${f(my + 2)} ${f(cx - 10)} ${f(my + 4)}Z" fill="#fffaf5"/>`;
    default: return `<path d="M${f(cx - 8)} ${f(my)}Q${f(cx)} ${f(my + 5 + full)} ${f(cx + 8)} ${f(my)}Q${f(cx)} ${f(my + 1.6)} ${f(cx - 8)} ${f(my)}Z" fill="${lipHex}" stroke="${ln}" stroke-width="1.7" stroke-linejoin="round"/>${gloss}`;
  }
}

/** Head skin: face plane with cel shade, ears, plus neck. */
export function drawHead(g: Geo, ids: Ids, jaw: string, skin: string, hairShadow: string, turn = 0, opts: { noNeck?: boolean; neckOnly?: boolean } = {}): string {
  const d = headPath(g, jaw, turn); const m = faceMid(g);
  const earY = m.ey + 8; let ears = '';
  for (const s of [-1, 1]) if (s !== turn) ears += cel(ids, `M${f(g.cx + s * 50 + turn * 5)} ${f(earY - 12)}Q${f(g.cx + s * 62 + turn * 5)} ${f(earY - 8)} ${f(g.cx + s * 60 + turn * 5)} ${f(earY + 5)}Q${f(g.cx + s * 56 + turn * 5)} ${f(earY + 15)} ${f(g.cx + s * 48 + turn * 5)} ${f(earY + 14)}Z`, skin, { shift: [0, -2] });
  const nw = g.neckW + 5, nw2 = g.neckW + 2; const neckD = `M${f(g.cx - nw)} ${f(g.y.chin - 14)}L${f(g.cx - nw2)} ${f(g.y.neck + 14)}Q${f(g.cx)} ${f(g.y.neck + 22)} ${f(g.cx + nw2)} ${f(g.y.neck + 14)}L${f(g.cx + nw)} ${f(g.y.chin - 14)}Z`;
  // the jaw casts a shadow on the neck: a band under the chin, deepest at the centre
  const chinShadow = `<path d="M${f(g.cx - nw - 2)} ${f(g.y.chin - 16)}Q${f(g.cx)} ${f(g.y.chin + 14)} ${f(g.cx + nw + 2)} ${f(g.y.chin - 16)}L${f(g.cx + nw + 2)} ${f(g.y.chin - 26)}L${f(g.cx - nw - 2)} ${f(g.y.chin - 26)}Z" fill="${warm(skin, 0.5)}" opacity=".45"/>`;
  // No outline round the neck: its bottom edge melts into the chest skin (an outline there reads as a pasted box);
  // only the two sides get a line, as in the sprite.
  const neckOut = (): string => cel(ids, neckD, skin, { shift: [-3, -9], shade: warm(skin, 0.22), extra: chinShadow, line: null })
    + stroke(`M${f(g.cx - nw)} ${f(g.y.chin - 14)}L${f(g.cx - nw2)} ${f(g.y.neck + 8)}`, ink(skin), 2) + stroke(`M${f(g.cx + nw)} ${f(g.y.chin - 14)}L${f(g.cx + nw2)} ${f(g.y.neck + 8)}`, ink(skin), 2);
  if (opts.neckOnly) return neckOut();
  const neck = opts.noNeck ? '' : neckOut();
  const id = ids.next('h');
  const head = `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${skin}"/><g clip-path="url(#${id})"><path d="${d}" transform="translate(5 4)" fill="none" stroke="${warm(skin, 0.35)}" stroke-width="10" opacity=".7"/><ellipse cx="${f(g.cx)}" cy="${f(g.top + g.Hh * 0.28)}" rx="60" ry="${f(g.Hh * 0.22)}" fill="${hairShadow}" opacity=".12"/></g><path d="${d}" fill="none" stroke="${ink(skin)}" stroke-width="2.2" stroke-linejoin="round"/>`;
  return opts.noNeck ? ears + head : neck + ears + head;
}
/** The neck alone, drawn unscaled under the enlarged head so it joins the shoulders at body scale. */
export function drawNeck(g: Geo, ids: Ids, jaw: string, skin: string, hairShadow: string): string {
  return drawHead(g, ids, jaw, skin, hairShadow, 0, { neckOnly: true });
}

// ---- marks: moles, beauty marks, scars and piercings ---------------------------------------------------------------
// Positions are named so the editor can offer them; each is relative to the face midline (faceMid) so they track
// head size. Ear piercings are returned separately because they must sit over the front hair.
export const MOLE_SPOTS = ['cheekL', 'cheekR', 'lipL', 'lipR', 'eyeL', 'eyeR', 'chin', 'neck'] as const;
export const SCAR_SPOTS = ['browL', 'browR', 'cheekL', 'cheekR', 'nose', 'chin', 'lip'] as const;
export const PIERCE_SPOTS = ['earL', 'earR', 'earCuffL', 'earCuffR', 'nose', 'septum', 'lip', 'browL', 'browR'] as const;
function spot(g: Geo, id: string): P {
  const m = faceMid(g), c = g.cx; const S = id.endsWith('L') ? -1 : 1;
  switch (id.replace(/[LR]$/, '')) {
    case 'cheek': return [c + S * 30, m.ny + 10];
    case 'lip': return [c + S * 13, m.my - 3];
    case 'eye': return [c + S * 40, m.ey + 10];
    case 'chin': return [c + 6, m.my + 16];
    case 'neck': return [c - 10, g.top + g.Hh * 1.12];
    case 'brow': return [c + S * 38, m.ey - 20];
    case 'nose': return [c + 4, m.ny - 2];
    default: return [c, m.ny];
  }
}
export function drawMarks(a: Appearance, g: Geo, skin: string): string {
  let out = '';
  for (const id of a.skin.moles ?? []) { const [x, y] = spot(g, id); out += `<circle cx="${f(x)}" cy="${f(y)}" r="1.9" fill="${warm(skin, 0.62)}"/>`; }
  for (const id of a.skin.beauty ?? []) { const [x, y] = spot(g, id); out += `<circle cx="${f(x)}" cy="${f(y)}" r="2.2" fill="#2a1a1e"/>`; }
  for (const id of a.skin.scars ?? []) {
    const [x, y] = spot(g, id); const v = id.startsWith('brow') ? [-3, -6, 4, 8] : id === 'lip' ? [-1, -5, 2, 9] : [-7, -4, 13, 9];
    const d = `M${f(x + v[0]!)} ${f(y + v[1]!)}l${f(v[2]!)} ${f(v[3]!)}`;
    out += stroke(d, light(skin, 0.3), 3.2) + stroke(d, warm(skin, 0.3), 1.1, ' opacity=".7"');
    if (!id.startsWith('brow') && id !== 'lip') for (const t of [0.3, 0.6]) out += stroke(`M${f(x + v[0]! + v[2]! * t - 2.5)} ${f(y + v[1]! + v[3]! * t + 2)}l5 -3.5`, warm(skin, 0.3), 0.9, ' opacity=".55"');
  }
  const stud = (x: number, y: number, r = 2.2) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="#e8e4dc" stroke="#6a6870" stroke-width=".9"/><circle cx="${f(x - 0.6)}" cy="${f(y - 0.6)}" r=".7" fill="#fff"/>`;
  const m = faceMid(g);
  for (const id of a.piercings ?? []) {
    if (id === 'nose') out += stroke(`M${f(g.cx + 8)} ${f(m.ny - 3)}a3.4 3.4 0 1 1 -1 6`, '#c8c4bc', 1.6);
    else if (id === 'septum') out += `<path d="M${f(g.cx - 4)} ${f(m.ny + 1)}q4 6 8 0" fill="none" stroke="#c8c4bc" stroke-width="1.8"/>`;
    else if (id === 'lip') out += stroke(`M${f(g.cx + 6)} ${f(m.my - 1)}a3.6 3.6 0 1 0 2 6.6`, '#c8c4bc', 1.6);
    else if (id.startsWith('brow')) { const [x, y] = spot(g, id); out += stud(x, y - 1, 1.6) + stud(x + (id.endsWith('L') ? -3 : 3), y + 6, 1.6); }
  }
  return out;
}
export function drawEarrings(a: Appearance, g: Geo): string {
  const m = faceMid(g); const ey = m.ey + 8; let out = '';
  for (const id of a.piercings ?? []) {
    const s = id.endsWith('L') ? -1 : 1;
    if (id.startsWith('earCuff')) out += stroke(`M${f(g.cx + s * 58)} ${f(ey - 9)}a3 3 0 1 ${s > 0 ? 1 : 0} 0 6`, '#d8c070', 1.8);
    else if (id.startsWith('ear')) out += `<path d="M${f(g.cx + s * 55)} ${f(ey + 12)}a4.5 4.5 0 1 0 .1 0" fill="none" stroke="#d8c070" stroke-width="2"/><circle cx="${f(g.cx + s * 55)}" cy="${f(ey + 21.5)}" r="2.2" fill="#f0dc90" stroke="#8a7030" stroke-width=".8"/>`;
  }
  return out;
}

// ---- glasses: separate geometry over the eyes, under the front hair ----------------------------------------------
export const GLASSES = ['none', 'rect', 'round', 'thin', 'half'] as const;
export function drawGlasses(a: Appearance, g: Geo): string {
  const kind = a.face.glasses ?? 'none'; if (kind === 'none') return '';
  const m = faceMid(g); const col = a.face.glassesColor ?? '#25272c'; const W = kind === 'thin' ? 2.6 : 6.2;
  const lw = 52, lh = kind === 'round' ? 44 : 36, cy = m.ey - 1; let out = ''; const lens = '#cfe4f4';
  for (const s of [-1, 1]) {
    const cx = g.cx + s * m.ex; const x0 = cx - lw / 2, y0 = cy - lh / 2, r = kind === 'round' ? lh / 2 : 7;
    const rect = `M${f(x0 + r)} ${f(y0)}H${f(x0 + lw - r)}Q${f(x0 + lw)} ${f(y0)} ${f(x0 + lw)} ${f(y0 + r)}V${f(y0 + lh - r)}Q${f(x0 + lw)} ${f(y0 + lh)} ${f(x0 + lw - r)} ${f(y0 + lh)}H${f(x0 + r)}Q${f(x0)} ${f(y0 + lh)} ${f(x0)} ${f(y0 + lh - r)}V${f(y0 + r)}Q${f(x0)} ${f(y0)} ${f(x0 + r)} ${f(y0)}Z`;
    out += `<path d="${rect}" fill="${lens}" opacity=".12"/>`;
    // a single diagonal glint across the upper corner
    out += `<path d="M${f(x0 + lw * 0.62)} ${f(y0 + 3)}l${f(lw * 0.22)} 0l${f(-lw * 0.3)} ${f(lh * 0.5)}l${f(-lw * 0.12)} 0Z" fill="#fff" opacity=".22"/>`;
    if (kind === 'half') out += `<path d="M${f(x0)} ${f(y0 + lh * 0.45)}V${f(y0 + r)}Q${f(x0)} ${f(y0)} ${f(x0 + r)} ${f(y0)}H${f(x0 + lw - r)}Q${f(x0 + lw)} ${f(y0)} ${f(x0 + lw)} ${f(y0 + r)}V${f(y0 + lh * 0.45)}" fill="none" stroke="${col}" stroke-width="${W}" stroke-linejoin="round"/>`;
    else out += `<path d="${rect}" fill="none" stroke="${col}" stroke-width="${W}" stroke-linejoin="round"/>`;
    // temple arm back to the side of the head (hidden under the side hair)
    out += `<path d="M${f(cx + s * lw / 2)} ${f(y0 + 5)}L${f(g.cx + s * 56)} ${f(y0 + 2)}" fill="none" stroke="${col}" stroke-width="${W * 0.8}" stroke-linecap="round"/>`;
  }
  out += `<path d="M${f(g.cx - m.ex + lw / 2)} ${f(cy - 4)}Q${f(g.cx)} ${f(cy - 9)} ${f(g.cx + m.ex - lw / 2)} ${f(cy - 4)}" fill="none" stroke="${col}" stroke-width="${W * 0.85}" stroke-linecap="round"/>`;
  return out;
}
