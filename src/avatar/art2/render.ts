// art2 renderer: Appearance -> one self-contained SVG string (viewBox 600x1100). Deterministic: same input, same bytes.
import { DEFAULT_APPEARANCE, colorOf, type Appearance, type OutfitItem } from '../model';
import { STYLE } from './style';
import { mixHex } from '../model';
import { cel, geo, hash36, ink, Ids, legSlice, limb, armLine, torsoBand, pantLeg, f, shade, smoothClosed, stroke, light, type Geo, type P, type PoseId2 , warm, lerp } from './geom';
import { drawLockBack, drawLockFront, isLockStyle } from './locks';
import { drawEarrings, drawGlasses, drawFace, drawHead, drawNeck, drawMarks, foldExpression, type Art2Expression } from './face';
import { drawBackHair, drawFrontHair } from './hair';
import { GARMENT_BY_ID } from './wear';
import { renderBackdrop } from './backdrop';

export const ART2_SIZE = { w: 600, h: 1100 } as const;
export interface Art2Options { expression?: string; /** stand | three (3/4 turn) | sit (at a desk) | lean; default from Appearance.pose */ pose?: PoseId2; /** 3/4 turn direction, default 1 (facing viewer's right) */ turn?: 1 | -1; /** draw a flat background colour (gallery/thumbs); default transparent */ bg?: string; underwear?: boolean; /** draw an empty outfit as just the underlayer instead of the default look (Studio, after the player removes everything) */ bare?: boolean; /** backdrop drawn behind the doll (see backdrop.ts) */ backdrop?: string;
  /** Painted finish for standing in painted scenes: scene-tinted light from one side, depth toward the feet,
   * softer tinted lineart and a blurred contact shadow. Off by default (output unchanged without it). */
  painted?: PaintedLight }
export interface PaintedLight { /** colour of the scene's key light */ light?: string; /** colour the shadows fall toward */ shadow?: string; /** side the light comes from */ from?: 'left' | 'right'; /** 0..1, how strongly the scene colours the figure */ strength?: number }

// Lighting pass over the finished figure, using the figure itself as the mask so nothing spills onto the page.
// Hard-edged form shadows over the torso (light from the upper left), the volume cues cel-shaded VN sprites
// carry: the chin's shadow on the collar, the shadow under the bust, and the far side of the waist. Multiplied,
// so they darken whatever garment (or skin) is there by the same proportion.
function formShadow(g: Geo, ids: Ids): string {
  const id = ids.next('fs'); const cx = g.cx, y = g.y; const t = g.tw(g.y.waist);
  const band = torsoBand(g, g.y.neck - 8, g.y.waist + 8, 0);
  const n0 = y.neck + 16; let d = `M${f(cx - 30)} ${f(n0)}Q${f(cx)} ${f(n0 + 22)} ${f(cx + 34)} ${f(n0 - 2)}Q${f(cx + 4)} ${f(n0 + 8)} ${f(cx - 30)} ${f(n0)}Z`;
  // under-bust: one soft shadow under each breast, kept to the outer two thirds so the two never merge into a band
  if (!g.masc) { const by = lerp(y.bust, y.under, 0.7) + g.bustN * 2, bw = 30 + g.bustN * 4; for (const s of [-1, 1]) { const bx = cx + s * (bw * 0.75); d += `M${f(bx - s * bw * 0.45)} ${f(by - 4)}Q${f(bx + s * bw * 0.1)} ${f(by + 13)} ${f(bx + s * bw * 0.6)} ${f(by - 10)}Q${f(bx + s * bw * 0.1)} ${f(by + 4)} ${f(bx - s * bw * 0.45)} ${f(by - 4)}Z`; } }
  d += `M${f(cx + t + 4)} ${f(y.armpit - 6)}Q${f(cx + t * 0.68)} ${f(lerp(y.armpit, y.waist, 0.55))} ${f(cx + t * 0.78)} ${f(y.waist)}Q${f(cx + t * 0.7)} ${f(lerp(y.waist, y.hip, 0.4))} ${f(cx + t + 6)} ${f(y.hip - 14)}L${f(cx + t + 40)} ${f(y.hip - 14)}L${f(cx + t + 40)} ${f(y.armpit - 6)}Z`;
  return `<clipPath id="${id}"><path d="${band}"/></clipPath><filter id="${id}b" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.4"/></filter><g clip-path="url(#${id})"><path d="${d}" filter="url(#${id}b)" fill="#56588c" opacity=".4" style="mix-blend-mode:multiply"/></g>`;
}
function paintedFinish(id: string, figure: string, tf: string, p: PaintedLight): { defs: string; over: string } {
  const light = p.light ?? '#ffe3b8', shadow = p.shadow ?? '#2a2340', k = p.strength ?? 0.5, left = (p.from ?? 'left') === 'left';
  const [x1, x2] = left ? ['0', '1'] : ['1', '0'];
  const defs = `<defs>
    <filter id="${id}w" x="-5%" y="-5%" width="110%" height="110%"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>
    <filter id="${id}soft"><feGaussianBlur stdDeviation="14"/></filter>
    <mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="600" height="1100"><g${tf} filter="url(#${id}w)">${figure}</g></mask>
    <linearGradient id="${id}side" x1="${x1}" y1="0" x2="${x2}" y2="0"><stop offset="0" stop-color="${light}" stop-opacity="${0.55 * k}"/><stop offset=".55" stop-color="${light}" stop-opacity="0"/><stop offset="1" stop-color="${shadow}" stop-opacity="${0.5 * k}"/></linearGradient>
    <linearGradient id="${id}depth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}" stop-opacity="${0.18 * k}"/><stop offset=".45" stop-color="${light}" stop-opacity="0"/><stop offset="1" stop-color="${shadow}" stop-opacity="${0.55 * k}"/></linearGradient>
  </defs>`;
  // Edge masks: the figure minus a copy of itself shifted away from (rim) or toward (core shadow) the light. What
  // remains is a thin band along the lit / shaded edge, which is how a painted figure picks up its environment.
  const dx = left ? 4 : -4;
  const edge = (n: string, sx: number, sy: number, col: string, op: number) => `<filter id="${id}${n}" x="-5%" y="-5%" width="110%" height="110%"><feOffset in="SourceAlpha" dx="${sx}" dy="${sy}" result="o"/><feComposite in="SourceAlpha" in2="o" operator="out" result="e"/><feGaussianBlur in="e" stdDeviation="1.2" result="eb"/><feComposite in="eb" in2="SourceAlpha" operator="in" result="ec"/><feFlood flood-color="${col}" flood-opacity="${op}"/><feComposite in2="ec" operator="in"/></filter>`;
  const defs2 = `<defs>${edge("rim", dx, 2, light, Math.min(0.8, 0.7 * k + 0.1))}${edge('core', -dx * 2.2, -2, shadow, 0.45 * k)}
    <filter id="${id}grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9 .55" numOctaves="2" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .55 0"/></filter>
    <filter id="${id}brush" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".012 .05" numOctaves="3" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 .7 0"/></filter></defs>`;
  const over = `${defs2}<g mask="url(#${id}m)">
    <rect width="600" height="1100" fill="${shadow}" opacity="${0.08 * k}" style="mix-blend-mode:color"/>
    <rect width="600" height="1100" fill="url(#${id}depth)" style="mix-blend-mode:multiply"/>
    <rect width="600" height="1100" fill="url(#${id}side)" style="mix-blend-mode:soft-light"/>
    <rect width="600" height="1100" fill="url(#${id}side)" opacity=".5"/>
    <rect width="600" height="1100" filter="url(#${id}brush)" opacity="${0.12 * k}" style="mix-blend-mode:soft-light"/>
    <rect width="600" height="1100" filter="url(#${id}grain)" opacity="${0.08 * k}" style="mix-blend-mode:overlay"/>
  </g>
  <g${tf} filter="url(#${id}core)" style="mix-blend-mode:multiply">${figure}</g>
  <g${tf} filter="url(#${id}rim)">${figure}</g>`;
  return { defs, over };
}
export const ART2_POSES: readonly PoseId2[] = ['stand', 'three', 'sit', 'lean', 'back'];
const POSE_MAP: Record<string, PoseId2> = { sitting: 'sit', sit: 'sit', leaning: 'lean', lean: 'lean', hip: 'lean', three: 'three', threequarter: 'three', back: 'back', behind: 'back' };
export const art2Pose = (a: Appearance, o?: PoseId2): PoseId2 => o ?? POSE_MAP[a.pose] ?? 'stand';

/** Default outfit for the illustrated style: a styled everyday look (clothed by default). */
export const ART2_DEFAULT_OUTFIT: OutfitItem[] = [
  { id: 'blouse', main: '#f6f1f4', trim: '#ffffff', accent: '#c0405a' }, { id: 'pleatedskirt', main: '#3a4170', trim: '#2a2f58', accent: '#c0405a' }, { id: 'kneehighs', main: '#f1eef6', trim: '#3a4170' }, { id: 'maryjanes', main: '#3a2a30', trim: '#c0405a' },
];
export const art2Appearance = (a: Appearance): Appearance => (a.outfit.length ? a : { ...a, outfit: ART2_DEFAULT_OUTFIT });

function underlayer(g: Geo, ids: Ids, col = '#f4eef2'): string {
  const bra = cel(ids, `M${f(g.cx - g.tw(g.y.bust) - 1)} ${f(g.y.bust - 18)}L${f(g.cx + g.tw(g.y.bust) + 1)} ${f(g.y.bust - 18)}L${f(g.cx + g.tw(g.y.bust))} ${f(g.y.bust + 22)}Q${f(g.cx)} ${f(g.y.bust + 30)} ${f(g.cx - g.tw(g.y.bust))} ${f(g.y.bust + 22)}Z`, col, { lw: 1.6 });
  const yb = g.y.hip - 24; const briefs = cel(ids, `M${f(g.cx - g.tw(yb))} ${f(yb)}L${f(g.cx + g.tw(yb))} ${f(yb)}L${f(g.cx + g.tw(g.y.hip) )} ${f(g.y.hip + 6)}Q${f(g.cx + 20)} ${f(g.y.crotch + 18)} ${f(g.cx)} ${f(g.y.crotch + 18)}Q${f(g.cx - 20)} ${f(g.y.crotch + 18)} ${f(g.cx - g.tw(g.y.hip))} ${f(g.y.hip + 6)}Z`, col, { lw: 1.6 });
  return bra + briefs;
}

/** Hand in the arm's own frame (wrist at the origin, fingers along +y), rotated onto the forearm direction. */
function hand(g: Geo, ids: Ids, s: number, skin: string): string {
  const { pts, dir } = armLine(g, s); const wr = pts[4]!; const ang = (Math.atan2(-dir[0], dir[1]) * 180) / Math.PI; const m = -s; const sc = g.masc ? 1.4 : 1.25; // hands were about two-thirds of natural size
  const palm: P[] = [[-7, -4], [-8, 8], [-7.5, 20], [-5.5, 31], [-1, 36], [3.5, 34], [6.5, 26], [8, 12], [7, -4]]; const thumb: P[] = [[5, 4], [10, 10], [12, 20], [9, 23], [6, 14]];
  const T = (p: P): P => [p[0] * sc, p[1] * sc];
  const body = cel(ids, smoothClosed(palm.map(T)), skin, { lw: 2, shift: [-3, -3] }); const th = cel(ids, smoothClosed(thumb.map(([x, y]): P => [m * x * sc, y * sc])), skin, { lw: 1.8, shift: [-2, -2] });
  const fl = stroke(`M${f(-2.5 * sc)} 22L${f(-2.5 * sc)} 33M${f(1.5 * sc)} 22L${f(1.5 * sc)} 35`, warm(skin, 0.6), 1.2, ' opacity=".6"');
  return `<g transform="translate(${f(wr[0])} ${f(wr[1])}) rotate(${f(ang)})">${th}${body}${fl}</g>`;
}
function underMasc(g: Geo, ids: Ids): string {
  const vest = cel(ids, `${torsoBand(g, g.y.armpit - 16, g.y.waist + 36, 1.5)}`, '#f2eef0', { lw: 1.6 });
  const yb = g.y.hip - 14; const tr = [-1, 1].map((k) => cel(ids, pantLeg(g, k, g.y.crotch + 46, 0.5, 0), '#4a5068', { lw: 1.6 })).join('');
  const band = `<path d="M${f(g.cx - g.tw(yb))} ${f(yb)}L${f(g.cx + g.tw(yb))} ${f(yb)}" stroke="#2a2f44" stroke-width="5"/>`;
  return vest + tr + band;
}

function chair(g: Geo, ids: Ids): string {
  const top = g.y.shoulder - 6, bot = g.y.waist + 50, w = g.sh + 22;
  return cel(ids, `M${f(g.cx - w)} ${f(bot)}L${f(g.cx - w)} ${f(top + 14)}Q${f(g.cx - w)} ${f(top)} ${f(g.cx - w + 14)} ${f(top)}L${f(g.cx + w - 14)} ${f(top)}Q${f(g.cx + w)} ${f(top)} ${f(g.cx + w)} ${f(top + 14)}L${f(g.cx + w)} ${f(bot)}Z`, '#6a4a60', { lw: 2.4 });
}
function desk(g: Geo, ids: Ids): { ty: number; svg: string } {
  const ty = g.y.waist + 40; const top = `M30 ${f(ty)}L570 ${f(ty)}L596 ${f(ty + 22)}L4 ${f(ty + 22)}Z`;
  return { ty, svg: cel(ids, `M4 ${f(ty + 22)}L596 ${f(ty + 22)}L596 1120L4 1120Z`, '#8a6446', { lw: 2.4, shift: [0, 0] }) + cel(ids, top, '#c79a68', { lw: 2.4, shift: [0, -4] }) };
}

export function renderDoll(input: Appearance, opts: Art2Options = {}): string {
  const a = opts.bare ? (input ?? DEFAULT_APPEARANCE) : art2Appearance(input ?? DEFAULT_APPEARANCE); const pose = art2Pose(a, opts.pose); const turn: 1 | -1 = opts.turn ?? 1;
  const ids = new Ids(hash36(JSON.stringify(a) + (opts.expression ?? '') + pose + turn) + '_'); const skin = colorOf.skin(a); const g = geo(a, skin, pose);
  const ex: Art2Expression = foldExpression(opts.expression ?? a.expression);
  const items = a.outfit.map((it, i) => ({ it, gm: GARMENT_BY_ID.get(it.id.split(':')[0]!), i })).filter((x) => x.gm);
  const ctx = (it: OutfitItem) => ({ g, ids, it, main: it.main, trim: it.trim ?? shade(it.main, 0.2), accent: it.accent ?? it.trim ?? it.main, skin });
  const ordered = [...items].sort((p, q) => p.gm!.z - q.gm!.z || p.i - q.i);
  const worn = ordered.filter((x) => !x.gm!.late).map((x) => x.gm!.draw(ctx(x.it))).join('');
  const late = ordered.filter((x) => x.gm!.late).map((x) => x.gm!.draw(ctx(x.it))).join('');
  const body: string[] = [];
  // legs, feet, torso, bare arms (hands are drawn after the clothes so sleeves and hems never cover them)
  for (const s of [-1, 1]) body.push(cel(ids, legSlice(g, s, g.y.crotch - 14, g.y.ankle + 8, 0), skin, { shift: [-7, -4] }));
  for (const s of [-1, 1]) { const x = g.cx + s * (g.leg.cx - 5); body.push(cel(ids, smoothClosed([[x - 12, g.y.ankle], [x - 13, g.sole - 12], [x - 12 + s * 2, g.sole - 3], [x + s * 7 + 2, g.sole - 1], [x + s * 6 + 12, g.sole - 6], [x + 13, g.y.ankle + 20], [x + 11, g.y.ankle]]), skin, { lw: 2 })); }
  body.push(cel(ids, torsoBand(g, g.y.neck - 8, g.y.crotch + 6, 0), skin, { shift: [-8, -2], shade: warm(skin, 0.4) }));
  if (opts.underwear !== false) body.push(g.masc ? underMasc(g, ids) : underlayer(g, ids));
  const hands: string[] = [];
  // 'back': forearms tuck behind the torso, so the arms go under the body layer and the hands are hidden.
  const behind: string[] = [];
  for (const s of [-1, 1]) { const { pts, w } = armLine(g, s); const arm = cel(ids, limb(pts, w), skin, { shift: [-5, -3], shade: warm(skin, 0.36) }); if (pose === 'back') behind.push(arm); else { body.push(arm); hands.push(hand(g, ids, s, skin)); } }
  const hairShadow = shade(colorOf.hair(a.hair.color), 0.4);
  const tn = pose === 'three' ? turn : 0;
  const head = drawHead(g, ids, a.face.jaw, skin, hairShadow, tn, { noNeck: true }); const neckSvg = drawNeck(g, ids, a.face.jaw, skin, hairShadow);
  const face = drawFace(a, g, ids, ex, skin, tn) + drawMarks(a, g, skin) + drawGlasses(a, g);
  const locky = isLockStyle(a.hair.style);
  const back = locky ? drawLockBack(a, g, ids) : drawBackHair(a, g, ids), front = locky ? drawLockFront(a, g, ids, skin) : drawFrontHair(a, g, ids);
  const bg = opts.bg ? `<rect width="600" height="1100" fill="${opts.bg}"/>` : '';
  const ground = pose === 'sit' ? '' : `<ellipse cx="300" cy="${g.sole}" rx="120" ry="12" fill="#000" opacity=".14"/>`;
  void ink; void mixHex; void light;
  const dk = pose === 'sit' ? desk(g, ids) : undefined;
  const handsDrawn = hands.join('');
  // Anime proportion: the head is drawn larger than the body grid implies; scale the head group about the chin.
  const HEAD_K = STYLE.headScale; const headTf = ` transform="translate(${g.cx} ${f(g.y.chin)}) scale(${HEAD_K}) translate(${-g.cx} ${f(-g.y.chin)})"`;
  const figure = `${pose === 'sit' ? chair(g, ids) : ''}<g class="back-hair"${headTf}>${back}</g><g class="arms-behind">${behind.join('')}</g><g class="body">${body.join('')}${neckSvg}</g><g class="clothes">${worn}${formShadow(g, ids)}</g><g class="hands">${handsDrawn}</g><g class="head"${headTf}>${head}${face}</g><g class="front-hair"${headTf}>${front}${drawEarrings(a, g)}</g><g class="late">${late}</g>${dk ? `<g class="desk">${dk.svg}</g>` : ''}`;
  // Lineart weight: thin, even ink like a cel-shaded VN sprite (The Fixer / LoSeSB style), not marker strokes.
  const inked = figure.replace(/stroke-width="([\d.]+)"/g, (_m, w: string) => { const v = parseFloat(w); return `stroke-width="${f(Math.max(STYLE.line.min, v * (v >= 3 ? STYLE.line.outerK : STYLE.line.innerK)))}"`; });
  const tf = pose === 'sit' ? ' transform="translate(0 78)"' : pose === 'lean' ? ` transform="rotate(-4.5 ${g.cx} ${g.sole}) translate(10 0)"` : (pose === 'three' || pose === 'back') ? ` transform="translate(${turn * 6} 0) translate(${g.cx} 0) scale(.93 1) translate(${-g.cx} 0)"` : '';
  const back2 = opts.backdrop ? renderBackdrop(opts.backdrop) : '';
  if (opts.painted) {
    // Softer, scene-tinted lineart: the ink outlines read as cartoon against painted backgrounds.
    const sh = opts.painted.shadow ?? '#2a2340';
    const soft = inked.replace(/stroke="(#[0-9a-fA-F]{6})" stroke-width="([\d.]+)"/g, (_m, c: string, w: string) =>
      `stroke="${mixHex(c, sh, 0.25)}" stroke-width="${f(Math.max(0.8, parseFloat(w)))}" stroke-opacity=".75"`);
    const pid = ids.next('pt');
    const { defs, over } = paintedFinish(pid, soft, tf, opts.painted);
    const contact = pose === 'sit' ? '' : `<ellipse cx="300" cy="${g.sole + 2}" rx="135" ry="18" fill="${sh}" opacity=".45" filter="url(#${pid}soft)"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART2_SIZE.w} ${ART2_SIZE.h}" width="${ART2_SIZE.w}" height="${ART2_SIZE.h}" data-pose="${pose}"><defs><filter id="csoft" x="-2%" y="-2%" width="104%" height="104%"><feGaussianBlur stdDeviation="1.4"/></filter></defs>${defs}${bg}${back2}${contact}<g${tf}>${soft}</g>${over}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ART2_SIZE.w} ${ART2_SIZE.h}" width="${ART2_SIZE.w}" height="${ART2_SIZE.h}" data-pose="${pose}"><defs><filter id="csoft" x="-2%" y="-2%" width="104%" height="104%"><feGaussianBlur stdDeviation="1.4"/></filter></defs>${bg}${back2}${ground}<g${tf}>${inked}</g></svg>`;
}

export const headCount = (a: Appearance) => geo(a, '#fff').heads;
