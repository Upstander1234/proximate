// Colour maths for the engine: hex <-> linear-ish RGB triples (0..1) and the material ramps.
// A ramp is derived from one player colour the same way for every render, so recolouring keeps the lighting structure.
export type RGB = [number, number, number];
export const hex = (h: string): RGB => { const s = h.replace('#', ''); const n = parseInt(s.length === 3 ? s.replace(/./g, (c) => c + c) : s, 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export const toHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const lum = (c: RGB) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

export interface Ramp { base: RGB; shade: RGB; deep: RGB; hi: RGB; line: RGB }
/**
 * Shadow colours are not just darker: the reference sprites shift skin shadows toward warm rose and cloth/hair shadows
 * toward cool blue-violet. `warmth` picks the shift (1 warm, 0 cool). Very dark colours get lighter lines so the
 * outline still reads (a black uniform keeps a visible dark-grey edge, as in the sprite's charcoal trousers).
 */
export function ramp(h: string, warmth: number, k = { shade: 0.32, deep: 0.55, hi: 0.35 }): Ramp {
  const base = hex(h); const warmShadow: RGB = [0.62, 0.22, 0.3], coolShadow: RGB = [0.17, 0.19, 0.33];
  const sc = mix(coolShadow, warmShadow, warmth);
  const shade = mix(base, mix(base, sc, 0.6), Math.min(1, (k.shade / 0.32) * 0.8));
  const deep = mix(base, mix([0.08, 0.06, 0.1], sc, 0.4), k.deep);
  const hi = mix(base, mix([1, 0.97, 0.94], base, 0.25), k.hi);
  const L = lum(base); const line = L < 0.16 ? mix(base, [0.32, 0.31, 0.36], 0.45) : mix(base, [0.12, 0.08, 0.1], 0.68);
  return { base, shade, deep, hi, line };
}
