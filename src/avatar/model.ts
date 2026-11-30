// Character model for the illustrated avatar renderer (art2): palettes, the Appearance shape, defaults and colour
// lookups. Copied from VignetteHub's src/art/appearance.ts and cut free of the pixel-art generator, which Proximate
// does not use. Field names match VignetteHub so looks stay interchangeable.

const hexToRgb = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
export const mixHex = (a: string, b: string, t: number) => { const [r, g, bb] = hexToRgb(a), [r2, g2, b2] = hexToRgb(b); return rgbToHex(r + (r2 - r) * t, g + (g2 - g) * t, bb + (b2 - bb) * t); };
export const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

// ---- palettes -----------------------------------------------------------------------------------------------------
export interface Swatch { id: string; label: string; hex: string; group?: string }
const S = (id: string, label: string, hex: string, group?: string): Swatch => ({ id, label, hex, group });
export const SKIN_PALETTE: Swatch[] = [
  S('porcelain', 'Porcelain (cool)', '#f8e0d4', 'cool'), S('fair', 'Fair (neutral)', '#f6d7be', 'neutral'), S('light', 'Light (warm)', '#f0c8a0', 'warm'), S('peach', 'Peach (pink)', '#efc0a8', 'cool'),
  S('tan', 'Tan (golden)', '#d9a47b', 'warm'), S('gyaru', 'Gyaru tan', '#c88a5c', 'warm'), S('olive', 'Olive', '#c49a6c', 'olive'), S('bronze', 'Bronze', '#b97c55', 'warm'),
  S('brown', 'Brown (red)', '#9a5f3f', 'red'), S('deep', 'Deep brown', '#8d5a3b', 'neutral'), S('ebony', 'Ebony', '#6b4229', 'cool'), S('espresso', 'Espresso', '#4a2d1c', 'neutral'),
];
export const HAIR_NATURAL: Swatch[] = [S('jet', 'Jet black', '#1c1a1e', 'natural'), S('black', 'Black', '#2c2226', 'natural'), S('darkbrown', 'Dark brown', '#3a2616', 'natural'), S('brown', 'Brown', '#5b3a20', 'natural'), S('softbrown', 'Soft brown', '#6b4423', 'natural'), S('lightbrown', 'Light brown', '#8a5a30', 'natural'),
  S('auburn', 'Auburn', '#7a3320', 'natural'), S('red', 'Red', '#9c3b24', 'natural'), S('ginger', 'Ginger', '#c0602c', 'natural'), S('burnt', 'Burnt orange', '#cc7a30', 'natural'), S('strawberry', 'Strawberry blond', '#d89a64', 'natural'), S('blond', 'Blond', '#d8b46a', 'natural'), S('platinum', 'Platinum blond', '#ece0b8', 'natural'), S('ashy', 'Ashy blond', '#bfb08a', 'natural'), S('grey', 'Silver grey', '#c9c9d2', 'natural')];
export const HAIR_FANTASY: Swatch[] = [S('pink', 'Pink', '#e8789c', 'fantasy'), S('hotpink', 'Hot pink', '#d8408a', 'fantasy'), S('lilac', 'Lilac', '#b890e0', 'fantasy'), S('purple', 'Purple', '#7a3f8f', 'fantasy'), S('navy', 'Navy', '#2b3a70', 'fantasy'), S('blue', 'Blue', '#4b6fb8', 'fantasy'), S('sky', 'Sky blue', '#7ab8e8', 'fantasy'),
  S('teal', 'Teal', '#2f8f8a', 'fantasy'), S('mint', 'Mint', '#7fd8b0', 'fantasy'), S('green', 'Green', '#4f9f4a', 'fantasy'), S('lime', 'Lime', '#a8d848', 'fantasy'), S('crimson', 'Crimson', '#c0283c', 'fantasy'), S('coral', 'Coral', '#f0806c', 'fantasy'), S('white', 'Snow white', '#f4f2f8', 'fantasy')];
export const HAIR_COLORS_ALL = [...HAIR_NATURAL, ...HAIR_FANTASY];
export const EYE_PALETTE: Swatch[] = [S('brown', 'Brown', '#5b3a1e'), S('darkbrown', 'Dark brown', '#2d1b12'), S('amber', 'Amber', '#c8862c'), S('hazel', 'Hazel', '#8a6a2c'), S('green', 'Green', '#4f8f5a'), S('lime', 'Lime green', '#8fc83c'), S('teal', 'Teal', '#2f9a9a'), S('lightblue', 'Light blue', '#6fa8d8'),
  S('blue', 'Blue', '#3f6f9f'), S('darkblue', 'Dark blue', '#2a3f8f'), S('grey', 'Grey', '#6b6f78'), S('lightgrey', 'Light grey', '#a8aeb8'), S('purple', 'Purple', '#7a4fd0'), S('violet', 'Violet', '#8a5fa8'), S('pink', 'Pink', '#d86a9a'), S('red', 'Red', '#c0303c'), S('gold', 'Gold', '#e0b030'), S('rose', 'Rose', '#c85a78'), S('aqua', 'Aqua', '#40c8d8'), S('emerald', 'Emerald', '#1f8f58')];
export const SHADOW_PALETTE: Swatch[] = [S('none', 'None', ''), S('rose', 'Rose', '#d8788c'), S('peach', 'Peach', '#e8a080'), S('lilac', 'Lilac', '#a890d0'), S('violet', 'Violet', '#7a58a8'), S('blue', 'Blue', '#6a8ad0'), S('teal', 'Teal', '#4aa8a8'), S('green', 'Green', '#7ab070'), S('gold', 'Gold', '#d8b058'), S('bronze', 'Bronze', '#a8703c'), S('smoky', 'Smoky grey', '#606070')];
export const LIPSTICK_PALETTE: Swatch[] = [S('none', 'None', ''), S('nude', 'Nude', '#c88a7a'), S('rose', 'Rose', '#d8607a'), S('coral', 'Coral', '#e8705c'), S('red', 'Red', '#c0283c'), S('wine', 'Wine', '#7a2038'), S('berry', 'Berry', '#9a2a68'), S('plum', 'Plum', '#6a2a6a'), S('pink', 'Pink', '#f08aa8'), S('orange', 'Orange', '#e07038'), S('brown', 'Chocolate', '#6a3a30')];
export const BLUSH_PALETTE: Swatch[] = [S('auto', 'Auto', ''), S('rose', 'Rose', '#ee7c88'), S('peach', 'Peach', '#f0a080'), S('coral', 'Coral', '#e8786c'), S('berry', 'Berry', '#c8607a'), S('lilac', 'Lilac', '#c890c8')];
export const BROW_COLORS: Swatch[] = [S('hair', 'Match hair', ''), S('black', 'Black', '#1c1a1e'), S('brown', 'Brown', '#4a3020'), S('blond', 'Blond', '#9a7a48'), S('grey', 'Grey', '#808088')];
export const TATTOO_COLORS = ['#33465f', '#5a2a3a', '#2f5a3f', '#1c1a1e'] as const;

// ---- the model ----------------------------------------------------------------------------------------------------
export interface OutfitItem { /** Catalog option id of a wearable (e.g. `tee`, `hat:beret`). */ id: string; main: string; trim?: string; /** True once the player picked a trim colour (sprite trim layers stay as drawn until then). */ trimSet?: boolean; accent?: string; pattern?: string; material?: string; condition?: string; /** Extra template options (sleeves, length ...). */ o?: Record<string, string>; seed?: number }
export interface Appearance {
  v: 1; name?: string;
  body: { base: string; height: number; build: number; bust: number; hips: number; shoulders: number; muscle: number };
  skin: { tone: string; hex?: string; freckles: number; moles: string[]; beauty: string[]; scars: string[]; vitiligo: string[]; blush: number };
  face: { jaw: string; eyeShape: string; eyeColor: string; eyeColor2?: string; eyeLow?: string; lash: number; liner: string; brow: string; browColor: string; nose: string; lips: string; lipColor?: string; glasses?: string; glassesColor?: string };
  makeup: { shadow: string; lipstick: string; blush: string; highlighter: boolean; gloss: boolean };
  hair: { style: string; color: string; bangs?: string; highlight?: string; tip?: string; roots?: string; streak?: string; length: number };
  tattoos: { id: string; color?: string }[]; piercings: string[];
  outfit: OutfitItem[];
  pose: string; expression: string; state: string[];
}
export const HEIGHT_LABELS = ['Petite', 'Short', 'Average', 'Tall', 'Very tall'], BUILD_LABELS = ['Willowy', 'Slim', 'Average', 'Soft', 'Sturdy', 'Broad'], BUST_LABELS = ['Small', 'Modest', 'Average', 'Full', 'Very full'], HIPS_LABELS = ['Narrow', 'Slight', 'Average', 'Wide', 'Very wide'], SHOULDER_LABELS = ['Narrow', 'Average', 'Broad'], MUSCLE_LABELS = ['Soft', 'Toned', 'Muscular'];

export const DEFAULT_APPEARANCE: Appearance = {
  v: 1, body: { base: 'standard', height: 2, build: 2, bust: 2, hips: 2, shoulders: 1, muscle: 0 },
  skin: { tone: 'fair', freckles: 0, moles: [], beauty: [], scars: [], vitiligo: [], blush: 0 },
  face: { jaw: 'oval', eyeShape: 'round', eyeColor: 'purple', lash: 1, liner: 'none', brow: 'soft', browColor: 'hair', nose: 'dot', lips: 'neutral' },
  makeup: { shadow: 'none', lipstick: 'none', blush: 'auto', highlighter: false, gloss: false },
  hair: { style: 'bob', color: 'crimson', length: 50 }, tattoos: [], piercings: [],
  outfit: [{ id: 'tee', main: '#f4f2fa', trim: '#ffffff', accent: '#8f6fd8' }, { id: 'pleatedskirt', main: '#3a3f6a', trim: '#2a2f50', accent: '#8f6fd8' }, { id: 'maryjanes', main: '#3a2a30', trim: '#2a1f26' }],
  pose: 'stand', expression: 'neutral', state: [],
};
const sw = (list: Swatch[], id: string | undefined, fallback = '#888888') => list.find((s) => s.id === id)?.hex || (id && id.startsWith('#') ? id : fallback);
export const colorOf = { skin: (a: Appearance) => a.skin.hex ?? sw(SKIN_PALETTE, a.skin.tone), hair: (id: string) => sw(HAIR_COLORS_ALL, id), eye: (id: string) => sw(EYE_PALETTE, id) };

