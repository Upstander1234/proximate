// The player's avatar: VignetteHub's illustrated doll renderer (src/avatar/art2, original procedural
// SVG, copied from the owner's VignetteHub project) plus Proximate's work uniforms.
//
// g.avatar holds the Appearance (model.ts shape). Its own outfit is the off-duty look;
// on shift the job's uniform replaces it.
import { DEFAULT_APPEARANCE, EYE_PALETTE, HAIR_NATURAL, SKIN_PALETTE, clone } from "./model.ts";
import { ART2_HAIR } from "./art2/hair.ts";
import { renderDoll } from "./art2/render.ts";
import { GARMENT_BY_ID } from "./art2/wear.ts";
import { starterWardrobe } from "../campaign/clothing.js";
import { SPRITES, SPRITE_FAMILIES, spriteSvg, spriteFraming, spriteStyles, spriteOutfits, resolveSprite, onSpriteChange, hasSprite, preloadSprites } from "./sprite.js";
export { SPRITES, SPRITE_FAMILIES, spriteFraming, spriteStyles, spriteOutfits, resolveSprite, preloadSprites };

const item = (id, main, trim, accent) => ({ id, main, trim: trim ?? main, accent: accent ?? trim ?? main });
const NAVY = "#1f2a44", BLACK = "#1c1d21", KHAKI = "#8a7d5c", WHITE = "#f2f2f0", RED = "#b03030", GRAY = "#4a5058";

// One uniform per kind of work. Every id is a garment art2 can draw.
export const UNIFORMS = {
  casual: [item("tee", "#5b7fc0"), item("jeans2", "#34435e"), item("sneakers2", "#e8e8e8", "#c0c0c0")],
  patrol: [item("polotucked", NAVY, WHITE), item("cargo", KHAKI), item("workboots", BLACK), item("belt", BLACK)],
  cprInstructor: [item("polo", RED, WHITE), item("chinos", KHAKI), item("sneakers2", WHITE)],
  eventMedic: [item("polo", RED, WHITE), item("cargo", BLACK), item("sneakers2", BLACK), item("backpack", RED)],
  dispatcher: [item("polo", GRAY, WHITE), item("chinos", NAVY), item("loafers", BLACK)],
  edTech: [item("scrubs", "#2f5f7a"), item("sneakers2", WHITE)],
  ift: [item("shirttucked", WHITE, NAVY), item("cargo", NAVY), item("workboots", BLACK), item("belt", BLACK)],
  ems911: [item("shirttucked", NAVY, NAVY), item("cargo", NAVY), item("combat", BLACK), item("belt", BLACK)],
  medic: [item("shirttucked", NAVY, "#c9a227"), item("cargo", NAVY), item("combat", BLACK), item("belt", BLACK)],
};
for (const [k, list] of Object.entries(UNIFORMS)) for (const o of list) {
  if (!GARMENT_BY_ID.has(o.id)) throw new Error(`Uniform ${k} uses ${o.id}, which the avatar renderer cannot draw`);
}

// A random look from options the illustrated renderer draws (natural hair colours only).
const EYE_SHAPES = ["round", "almond", "upturned", "downturned", "sleepy", "sharp", "large", "narrow", "doe", "catty", "hooded", "wide", "droopy"];
const BROWS = ["soft", "arched", "straight", "flat", "thick", "thin", "angled", "rounded", "tapered"];
const BASES = ["standard", "masculine_lean", "masculine", "masculine_broad"];
function randomAvatar(seed) {
  let x = (seed >>> 0) || 1;
  const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const a = clone(DEFAULT_APPEARANCE);
  a.body.base = pick(BASES);
  const masc = a.body.base.startsWith("masculine");
  a.body.height = Math.floor(rnd() * 5); a.body.build = Math.floor(rnd() * 6); a.body.hips = Math.floor(rnd() * 5);
  a.body.shoulders = masc ? 1 + Math.floor(rnd() * 2) : Math.floor(rnd() * 2);
  a.body.bust = masc ? 0 : Math.floor(rnd() * 5);
  a.face.lash = masc ? 0 : 1;
  a.skin.tone = pick(SKIN_PALETTE).id;
  a.hair.style = pick(ART2_HAIR).id; a.hair.color = pick(HAIR_NATURAL).id; a.hair.length = 25 * Math.floor(rnd() * 5);
  a.face.eyeShape = pick(EYE_SHAPES); a.face.eyeColor = pick(EYE_PALETTE).id; a.face.brow = pick(BROWS);
  return a;
}
// New player avatars use the illustrated sprites (the game's art style); the classic doll and the procedural engine
// remain only for saves made before 2026-11-30. The sprite family follows the body type.
export const familyForBody = (base) => (base?.startsWith("masculine") && SPRITE_FAMILIES.masc ? "masc" : "medic");
export const newAvatar = (seed) => {
  const a = { ...(seed == null ? clone(DEFAULT_APPEARANCE) : randomAvatar(seed)), outfit: clone(UNIFORMS.casual) };
  if (!SPRITE_FAMILIES.medic) return a;
  const sprite = familyForBody(a.body?.base);
  // you start with one outfit, a plain tee and jeans (campaign/clothing.js); more is bought in the life sim
  return sprite === "medic" ? { ...a, sprite, wardrobe: starterWardrobe() } : { ...a, sprite };
};

// SVG markup for the avatar, optionally in a uniform and with an expression.
// painted: { light, shadow, from, strength } lights the avatar to sit in a painted scene (see render.ts).
export function avatarSvg(avatar, { uniform, expression, pose, painted, name, rank } = {}) {
  if (!avatar) return "";
  const a = uniform && UNIFORMS[uniform] ? { ...avatar, outfit: UNIFORMS[uniform] } : avatar;
  // An illustrated sprite (artist-drawn, recolourable layers) when the player picked one; else the procedural doll.
  if (a.sprite && hasSprite(a)) return spriteSvg(a, a.outfit, { name, rank });   // "" while its layers load
  return renderDoll(a, { expression, pose, painted });
}

// ---- procedural raster engine: removed 2026-11-30 together with three.js (the game dropped its 3D scenes and the
// illustrated sprites are now the art style). Saves that picked renderer "engine" render as the classic doll; these
// exports stay so callers need no change.
const listeners = new Set(); let avatarVer = 0;
export const usesEngine = () => false;
export const subscribeAvatars = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
// kit sprites arrive asynchronously: bump the version, drop cached placeholders, notify subscribers
onSpriteChange(() => { avatarVer++; cache.clear(); for (const fn of listeners) fn(); });
export const avatarVersion = () => avatarVer;
export async function engineSrc() { return null; }

const cache = new Map();
// A data URL for <img src>. Cached because rendering is deterministic but not free.
export function avatarSrc(avatar, opts = {}) {
  if (!avatar) return null;
  const key = JSON.stringify([avatar, opts]);
  if (!cache.has(key)) {
    if (cache.size > 40) cache.clear();
    const svg = avatarSvg(avatar, opts);
    cache.set(key, svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null);   // cleared when art arrives
  }
  return cache.get(key);
}
