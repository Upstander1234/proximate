// Renderer-neutral character API. renderCharacter() returns a RenderResult the app can show however it likes
// (canvas, data URL); it does not expose three.js. This module is imported dynamically so the GPU code is a lazy chunk.
import type { Appearance, OutfitItem } from '../model';
import { buildCharacter } from './character';
import { renderParts, webglAvailable } from './gpu';
import { ENGINE_STYLE } from './style';

export interface RenderOpts { outfit?: OutfitItem[]; expression?: string; width?: number; height?: number; painted?: { light?: string; shadow?: string; strength?: number } }
export const timing = { build: 0, gpu: 0, parts: 0 };
export interface RenderResult { canvas: HTMLCanvasElement; width: number; height: number; dataUrl: () => string; ms: number; landmarks: Record<string, [number, number]> }

const hexRgb = (h: string): [number, number, number] => { const n = parseInt(h.replace('#', ''), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export function renderCharacter(a: Appearance, o: RenderOpts = {}): RenderResult {
  const t0 = performance.now();
  const { rig, parts } = buildCharacter(a, { outfit: o.outfit, expression: o.expression });
  const w = o.width ?? ENGINE_STYLE.width, h = o.height ?? Math.round((w * ENGINE_STYLE.height) / ENGINE_STYLE.width);
  const tint = o.painted?.light ? hexRgb(o.painted.light) : undefined;
  const t1 = performance.now();
  const canvas = renderParts(parts, w, h, tint ? { tint, tintAmt: 0.25 * (o.painted?.strength ?? 1) } : {});
  timing.build = t1 - t0; timing.gpu = performance.now() - t1; timing.parts = parts.length;
  const k = w / ENGINE_STYLE.width;
  const lm = { crown: [rig.cx, rig.top], eyeL: [rig.cx - rig.head.W * 0.42 * rig.s.eyeSpacing, rig.head.eyeY], eyeR: [rig.cx + rig.head.W * 0.42 * rig.s.eyeSpacing, rig.head.eyeY], chin: [rig.cx, rig.y.chin], shL: [rig.cx - rig.shoulderW, rig.y.shoulder], shR: [rig.cx + rig.shoulderW, rig.y.shoulder], waistL: [rig.cx - rig.tw(rig.y.waist), rig.y.waist], waistR: [rig.cx + rig.tw(rig.y.waist), rig.y.waist], crotch: [rig.cx, rig.y.crotch] } as Record<string, [number, number]>;
  for (const key of Object.keys(lm)) lm[key] = [lm[key]![0] * k, lm[key]![1] * k];
  let url: string | null = null;
  return { canvas, width: w, height: h, dataUrl: () => (url ??= canvas.toDataURL('image/png')), ms: performance.now() - t0, landmarks: lm };
}
export { webglAvailable };
export { SHAPE_KEYS, SHAPE_LABELS, resolveShape } from './rig';
