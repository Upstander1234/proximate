// A Part is one mesh plus its material. Builders (body, face, hair, garments) return ordered Part lists; the renderer
// draws them back to front, each preceded by its own outline (inverted hull), so a later part's line sits on top of
// what it overlaps, the way an illustrator inks overlapping shapes.
import type { Geo } from './mesh';
import type { Ramp, RGB } from './color';
import { ENGINE_STYLE } from './style';

export const KIND = { lit: 0, hair: 1, cloth: 2, flat: 3, iris: 4, soft: 5, stitch: 6, eyeWhite: 7 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];
export interface Mat { kind: Kind; ramp: Ramp; alpha?: number; seed?: number; hiAmt?: number; clip?: [number, number, number, number]; ctr?: [number, number, number] }
export interface Part { geo: Geo; mat: Mat; line?: number; lineColor?: RGB; tag?: string }

export const part = (geo: Geo, mat: Mat, line: number = ENGINE_STYLE.line.outer, tag?: string): Part => ({ geo, mat, line, tag });
/** A flat ramp (unlit colour). */
export const flatRamp = (c: RGB): Ramp => ({ base: c, shade: c, deep: c, hi: c, line: c });
