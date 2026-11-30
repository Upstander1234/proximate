// Canonical rig: one anatomical construction for every character. Continuous shape parameters (multipliers around 1)
// drive every landmark; garments and hair read the same landmarks, so changing a parameter moves everything attached
// to it (shoulder width moves the neck transition, collar, sleeves and arm roots together).
//
// Space: pixels in a 600 x 1100 frame (the art2 frame, so framing and the hub portrait crop are unchanged), y down.
import type { Appearance } from '../model';

export type P = [number, number];
/** Continuous anatomy and face parameters. 1 = the canonical default; the editor exposes about 0.75..1.25. */
export interface Shape {
  headW: number; headH: number; jawW: number; chin: number; cheek: number; forehead: number;
  shoulderW: number; chestW: number; ribW: number; waistW: number; hipW: number; torsoLen: number; bust: number;
  upperArm: number; forearm: number; armLen: number; hand: number;
  thigh: number; calf: number; legLen: number; foot: number;
  faceW: number; faceH: number; eyeSize: number; eyeSpacing: number; eyeTilt: number; eyeOpen: number; irisSize: number;
  browArch: number; browThick: number; noseW: number; noseL: number; mouthW: number; mouthY: number;
  hairVolume: number; hairLength: number;
}
export const SHAPE_KEYS: (keyof Shape)[] = ['headW', 'headH', 'jawW', 'chin', 'cheek', 'forehead', 'shoulderW', 'chestW', 'ribW', 'waistW', 'hipW', 'torsoLen', 'bust', 'upperArm', 'forearm', 'armLen', 'hand', 'thigh', 'calf', 'legLen', 'foot', 'faceW', 'faceH', 'eyeSize', 'eyeSpacing', 'eyeTilt', 'eyeOpen', 'irisSize', 'browArch', 'browThick', 'noseW', 'noseL', 'mouthW', 'mouthY', 'hairVolume', 'hairLength'];
export const SHAPE_LABELS: Record<keyof Shape, string> = { headW: 'Head width', headH: 'Head height', jawW: 'Jaw width', chin: 'Chin', cheek: 'Cheeks', forehead: 'Forehead', shoulderW: 'Shoulders', chestW: 'Chest', ribW: 'Ribcage', waistW: 'Waist', hipW: 'Hips', torsoLen: 'Torso length', bust: 'Bust', upperArm: 'Upper arms', forearm: 'Forearms', armLen: 'Arm length', hand: 'Hands', thigh: 'Thighs', calf: 'Calves', legLen: 'Leg length', foot: 'Feet', faceW: 'Face width', faceH: 'Face height', eyeSize: 'Eye size', eyeSpacing: 'Eye spacing', eyeTilt: 'Eye tilt', eyeOpen: 'Eye openness', irisSize: 'Iris size', browArch: 'Brow arch', browThick: 'Brow thickness', noseW: 'Nose width', noseL: 'Nose length', mouthW: 'Mouth width', mouthY: 'Mouth height', hairVolume: 'Hair volume', hairLength: 'Hair length' };

const step = (v: number, n: number, lo: number, hi: number) => lo + ((hi - lo) * Math.max(0, Math.min(n, v))) / n;
/** v1 integer appearance steps -> continuous shape, then any explicit `a.shape` overrides. Old saves need nothing new. */
export function resolveShape(a: Appearance): Shape & { masc: boolean } {
  const b = a.body; const masc = String(b.base ?? '').startsWith('masculine'); const k = b.base === 'masculine_broad' ? 1 : b.base === 'masculine_lean' ? -1 : 0;
  const s: Shape = {
    headW: 1, headH: 1, jawW: masc ? 1.12 : 1, chin: masc ? 1.25 : 1, cheek: 1, forehead: 1,
    shoulderW: step(b.shoulders, 2, 0.94, 1.08) * (masc ? 1.16 + 0.06 * k : 1), chestW: masc ? 1.1 : 1, ribW: masc ? 1.08 : 1,
    waistW: step(b.build, 5, 0.9, 1.22) * (masc ? 1.22 + 0.05 * k : 1), hipW: step(b.hips, 4, 0.9, 1.12) * (masc ? 0.92 : 1),
    torsoLen: 1, bust: masc ? 0 : step(b.bust, 4, 0.55, 1.35),
    upperArm: step(b.build, 5, 0.9, 1.2) * step(b.muscle, 2, 1, 1.15) * (masc ? 1.12 : 1), forearm: step(b.build, 5, 0.92, 1.15) * (masc ? 1.12 : 1), armLen: 1, hand: masc ? 1.1 : 1,
    thigh: step(b.build, 5, 0.9, 1.2) * step(b.hips, 4, 0.95, 1.08), calf: step(b.build, 5, 0.92, 1.15), legLen: step(b.height, 4, 0.92, 1.08), foot: masc ? 1.12 : 1,
    faceW: 1, faceH: 1, eyeSize: masc ? 0.88 : 1, eyeSpacing: 1, eyeTilt: 0, eyeOpen: 1, irisSize: 1, browArch: 1, browThick: masc ? 1.4 : 1, noseW: 1, noseL: 1, mouthW: 1, mouthY: 1,
    hairVolume: 1, hairLength: 1,
  };
  const eyeShape: Record<string, Partial<Shape>> = { large: { eyeSize: 1.12 }, narrow: { eyeOpen: 0.78 }, sleepy: { eyeOpen: 0.72 }, hooded: { eyeOpen: 0.8 }, wide: { eyeSpacing: 1.08 }, upturned: { eyeTilt: 0.6 }, catty: { eyeTilt: 0.8 }, sharp: { eyeTilt: 0.5, eyeOpen: 0.85 }, downturned: { eyeTilt: -0.5 }, droopy: { eyeTilt: -0.7 }, doe: { eyeSize: 1.1, eyeOpen: 1.08 }, round: { eyeOpen: 1.08 }, almond: {} };
  Object.assign(s, eyeShape[a.face.eyeShape] ?? {});
  const jaw: Record<string, Partial<Shape>> = { round: { jawW: s.jawW * 1.12, chin: 1.4, cheek: 1.08 }, square: { jawW: s.jawW * 1.2, chin: 1.6 }, heart: { jawW: s.jawW * 0.9, chin: 0.8 }, long: { faceH: 1.06, headH: 1.04 }, oval: {} };
  Object.assign(s, jaw[a.face.jaw] ?? {});
  Object.assign(s, (a as { shape?: Partial<Shape> }).shape ?? {});
  return { ...s, masc };
}

export interface Rig {
  cx: number; H: number; top: number; masc: boolean; s: Shape;
  head: { cx: number; top: number; H: number; W: number; eyeY: number; noseY: number; mouthY: number; chinY: number };
  y: { chin: number; neck: number; shoulder: number; armpit: number; bust: number; under: number; waist: number; hip: number; crotch: number; knee: number; ankle: number; sole: number };
  /** torso half width at any y */ tw: (y: number) => number;
  neckW: number; shoulderW: number;
  arm: { sh: P; el: P; wr: P; w: [number, number, number] }; hand: { c: P; r: number };
  leg: { hip: P; knee: P; ankle: P; w: [number, number, number, number] }; foot: { c: P; len: number; h: number };
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

export function buildRig(a: Appearance): Rig {
  const s = resolveShape(a); const masc = s.masc; const cx = 300, top = 52;
  // height budget 1030 px from crown to sole: about 7 heads (sprite measurement), legs take the height parameter
  const H = 150 * s.headH; const legK = s.legLen, torsoK = s.torsoLen;
  const y = { chin: top + H * s.faceH, neck: 0, shoulder: 0, armpit: 0, bust: 0, under: 0, waist: 0, hip: 0, crotch: 0, knee: 0, ankle: 0, sole: 0 };
  const T = (u: number) => y.chin + (u - 1) * H * torsoK;
  y.neck = y.chin + H * 0.12; y.shoulder = T(1.27); y.armpit = T(1.66); y.bust = T(1.95); y.under = T(2.2); y.waist = T(2.62); y.hip = T(3.18); y.crotch = T(3.56);
  y.knee = y.crotch + H * 1.62 * legK; y.ankle = y.crotch + H * 3.15 * legK; y.sole = y.ankle + H * 0.22;
  const scale = Math.min(1, (1080 - top) / (y.sole - top)); // keep the figure inside the frame for tall settings
  if (scale < 1) for (const k of Object.keys(y) as (keyof typeof y)[]) y[k] = top + (y[k] - top) * scale;
  const shoulderW = H * 0.6 * s.shoulderW, neckW = H * (masc ? 0.15 : 0.125) * Math.sqrt(s.shoulderW);
  const ctrl: [number, number][] = [
    [y.neck, neckW], [y.shoulder - H * 0.05, shoulderW * 0.62], [y.shoulder + H * 0.06, shoulderW * 0.9], [y.armpit, H * 0.46 * s.ribW * (masc ? 1.08 : 1)],
    [y.bust, H * (masc ? 0.48 : 0.44) * s.chestW + (masc ? 0 : H * 0.03 * s.bust)], [y.under, H * 0.38 * s.ribW * (masc ? 1.12 : 1)],
    [y.waist, H * 0.315 * s.waistW], [lerp(y.waist, y.hip, 0.55), H * 0.43 * lerp(s.waistW, s.hipW, 0.7)], [y.hip, H * 0.49 * s.hipW], [y.crotch, H * 0.47 * s.hipW],
  ];
  const tw = (yy: number) => { if (yy <= ctrl[0]![0]) return ctrl[0]![1]; for (let i = 1; i < ctrl.length; i++) if (yy <= ctrl[i]![0]) { const [y0, w0] = ctrl[i - 1]!, [y1, w1] = ctrl[i]!; return lerp(w0, w1, smooth((yy - y0) / (y1 - y0))); } return ctrl[ctrl.length - 1]![1]; };
  const armK = s.armLen;
  const sh: P = [cx - shoulderW + H * 0.1, y.shoulder + H * 0.08];
  const el: P = [cx - tw(y.waist) - H * 0.115 * s.upperArm - H * 0.09, sh[1] + H * 1.1 * armK];
  const wr: P = [cx - tw(y.hip) - H * 0.07 * s.forearm - H * 0.06, el[1] + H * 0.98 * armK];
  const handR = H * 0.13 * s.hand;
  const legX = cx - H * 0.22 * s.hipW;
  const leg = { hip: [legX, y.hip] as P, knee: [legX + H * 0.03, y.knee] as P, ankle: [legX + H * 0.05, y.ankle] as P, w: [H * 0.27 * s.thigh, H * 0.14 * s.calf, H * 0.155 * s.calf, H * 0.075] as [number, number, number, number] };
  const headW = H * 0.43 * s.headW * s.faceW;
  return {
    cx, H, top, masc, s, neckW, shoulderW, y, tw,
    head: { cx, top, H: H * s.faceH, W: headW, eyeY: top + H * s.faceH * 0.6, noseY: top + H * s.faceH * (0.74 + 0.02 * (s.noseL - 1)), mouthY: top + H * s.faceH * (0.84 + 0.04 * (s.mouthY - 1)), chinY: y.chin },
    arm: { sh, el, wr, w: [H * 0.115 * s.upperArm, H * 0.088 * s.forearm, H * 0.062 * s.forearm] }, hand: { c: [wr[0], wr[1] + handR * 0.9], r: handR },
    leg, foot: { c: [leg.ankle[0] - H * 0.02, y.sole - H * 0.06], len: H * 0.34 * s.foot, h: H * 0.14 },
  };
}
/** Mirror an x about the centre line (right side of the body). */
export const mx = (r: Rig, x: number) => 2 * r.cx - x;
