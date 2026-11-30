// The player's avatar: VignetteHub's illustrated doll renderer (src/avatar/art2, original procedural
// SVG, copied from the owner's VignetteHub project) plus Proximate's work uniforms.
//
// g.avatar holds the Appearance (model.ts shape). Its own outfit is the off-duty look;
// on shift the job's uniform replaces it.
import { DEFAULT_APPEARANCE, EYE_PALETTE, HAIR_NATURAL, SKIN_PALETTE, clone } from "./model.ts";
import { ART2_HAIR } from "./art2/hair.ts";
import { renderDoll } from "./art2/render.ts";
import { GARMENT_BY_ID } from "./art2/wear.ts";
import { SPRITES, SPRITE_FAMILIES, spriteSvg, spriteFraming, spriteStyles, spriteOutfits, resolveSprite, onSpriteChange } from "./sprite.js";
export { SPRITES, SPRITE_FAMILIES, spriteFraming, spriteStyles, spriteOutfits, resolveSprite };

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
export const newAvatar = (seed) => ({ ...(seed == null ? clone(DEFAULT_APPEARANCE) : randomAvatar(seed)), outfit: clone(UNIFORMS.casual) });

// SVG markup for the avatar, optionally in a uniform and with an expression.
// painted: { light, shadow, from, strength } lights the avatar to sit in a painted scene (see render.ts).
export function avatarSvg(avatar, { uniform, expression, pose, painted, name, rank } = {}) {
  if (!avatar) return "";
  const a = uniform && UNIFORMS[uniform] ? { ...avatar, outfit: UNIFORMS[uniform] } : avatar;
  // An illustrated sprite (artist-drawn, recolourable layers) when the player picked one; else the procedural doll.
  if (a.sprite && resolveSprite(a)) return spriteSvg(a, a.outfit, { name, rank });
  return renderDoll(a, { expression, pose, painted });
}

// ---- procedural raster engine (src/avatar/engine) ------------------------------------------------------------------
// Avatars with renderer: "engine" are drawn by the GPU engine. The engine module (and three.js) loads on demand; until
// a render is ready, avatarSrc returns the classic doll as a placeholder and notifies subscribers when the raster is
// done, so useAvatarVersion() re-renders the consumer. No WebGL (or node) means the classic doll stays.
const engineCache = new Map(); const enginePending = new Set(); const listeners = new Set(); let engineVersion = 0; let engineMod = null; let engineFailed = false;
export const usesEngine = (a) => !!a && a.renderer === "engine" && !a.sprite;
export const subscribeAvatars = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
// kit sprites arrive asynchronously too: bump the version, drop cached placeholders, notify the same subscribers
onSpriteChange(() => { engineVersion++; cache.clear(); for (const fn of listeners) fn(); });
export const avatarVersion = () => engineVersion;
function engineRequest(key, a, opts) {
  if (enginePending.has(key) || engineFailed || typeof document === "undefined") return;
  enginePending.add(key);
  (engineMod ? Promise.resolve(engineMod) : import("./engine/index.ts")).then((m) => {
    engineMod = m; if (!m.webglAvailable()) { engineFailed = true; return; }
    const r = m.renderCharacter(a, { outfit: a.outfit, expression: opts.expression ?? a.expression, painted: opts.painted });
    if (engineCache.size > 40) engineCache.clear();
    engineCache.set(key, r.dataUrl());
  }).catch((e) => { engineFailed = true; console.warn("avatar engine unavailable, using the classic renderer", e); })
    .finally(() => { enginePending.delete(key); engineVersion++; for (const fn of listeners) fn(); });
}
/** Promise of the engine's data URL (editor, tools). Resolves to null when the engine cannot run. */
export async function engineSrc(avatar, opts = {}) {
  const a = opts.uniform && UNIFORMS[opts.uniform] ? { ...avatar, outfit: UNIFORMS[opts.uniform] } : avatar;
  try { const m = engineMod ?? (engineMod = await import("./engine/index.ts")); if (!m.webglAvailable()) return null; return m.renderCharacter(a, { outfit: a.outfit, expression: opts.expression ?? a.expression, painted: opts.painted }).dataUrl(); } catch { return null; }
}

const cache = new Map();
// A data URL for <img src>. Cached because rendering is deterministic but not free.
export function avatarSrc(avatar, opts = {}) {
  if (!avatar) return null;
  const key = JSON.stringify([avatar, opts]);
  if (usesEngine(avatar)) {
    if (engineCache.has(key)) return engineCache.get(key);
    const a = opts.uniform && UNIFORMS[opts.uniform] ? { ...avatar, outfit: UNIFORMS[opts.uniform] } : avatar;
    engineRequest(key, a, opts);
  }
  if (!cache.has(key)) {
    if (cache.size > 40) cache.clear();
    cache.set(key, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(avatarSvg(avatar, opts))}`);
  }
  return cache.get(key);
}
