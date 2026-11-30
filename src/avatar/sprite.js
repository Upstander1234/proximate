// Sprite avatars: artist-drawn characters split into material layers by tools/avatar/buildSpriteLayers.mjs.
//
// Every folder in ./sprites/ with a manifest.json is picked up automatically, so adding a character is: write a
// config (source image, a few seed points per material, bindings), run the builder, done. No renderer code changes.
//
// Rendering: layers stack in the manifest's order. A layer whose bound appearance colour matches the art's own colour
// is drawn untouched (pixel-exact); a changed one is re-tinted by a lightness ramp built around the new colour, so the
// artist's shading and highlights carry over. An optional overlay (SVG in the image's pixel space) draws clean text
// and badges on top; {{NAME}} and {{RANK}} slots are filled per character.
//
// Layers bundle inline because an SVG shown through <img> cannot fetch external images.
import { colorOf } from "./model.ts";
import { GARMENT_BY_ID } from "./art2/wear.ts";

const manifests = import.meta.glob("./sprites/*/manifest.json", { eager: true, import: "default" });
const layerFiles = import.meta.glob("./sprites/*/*.{png,webp}", { eager: true, query: "?inline", import: "default" });
const overlays = import.meta.glob("./sprites/*/overlay.svg", { eager: true, query: "?raw", import: "default" });

// Body decals (tattoos): drawn right after the skin, clipped to the outfit's "legs" mask layer (see tattoos/manifest.json)
const tattooMan = import.meta.glob("./tattoos/manifest.json", { eager: true, import: "default" })["./tattoos/manifest.json"] ?? { tattoos: [] };
const tattooFiles = import.meta.glob("./tattoos/*.webp", { eager: true, query: "?inline", import: "default" });
export const TATTOOS = tattooMan.tattoos.map((t) => ({ ...t, src: tattooFiles["./tattoos/" + t.file] }));

export const SPRITES = {};
for (const [path, m] of Object.entries(manifests)) {
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  const files = Object.fromEntries(m.layers.map((l) => [l.name, layerFiles[dir + l.file]]));
  SPRITES[m.id] = { ...m, files, overlaySvg: overlays[dir + "overlay.svg"] ?? "" };
}

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255); };
const close = (a, b) => rgb(a).every((v, i) => Math.abs(v - rgb(b)[i]) < 0.03);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Lightness ramp: the layer's base lightness Lb maps to the target colour; darker tones scale it down (slight gamma
// keeps saturation in the shadows), lighter tones blend toward white.
function ramp(target, Lb) {
  const T = rgb(target); const n = 24; const ch = [[], [], []];
  for (let i = 0; i <= n; i++) { const t = i / n; for (let c = 0; c < 3; c++) ch[c].push((t <= Lb ? T[c] * Math.pow(t / Lb, 0.85) : T[c] + (1 - T[c]) * ((t - Lb) / (1 - Lb))).toFixed(4)); }
  return ch.map((v) => v.join(" "));
}

// Binding names a manifest may use for a layer, resolved against an Appearance and an outfit.
const SLOT_OF = { upper: /shirt|polo|tee|top|scrub|uniform|blouse|sweater|hoodie|jacket|coat/i, lower: /pant|cargo|jean|chino|trouser|slack|jogger|skirt|short/i, shoes: /boot|shoe|sneaker|loafer|heel|combat/i };
function bound(bind, a, outfit) {
  switch (bind) {
    case "hair": return colorOf.hair(a.hair.color);
    case "skin": return colorOf.skin(a);
    case "eyes": return colorOf.eye(a.face.eyeColor);
    case "upperTrim": case "lowerTrim": {
      // second colour region of a garment (hi-vis bands, shoulder panels), split out by tools/avatar/transfer/materialize.py
      const item = bound.item(bind === "upperTrim" ? "upper" : "lower", outfit);
      // only a trim colour the player chose: every item carries a default trim that would bleach the art's own trim
      return item?.trimSet ? item.trim : undefined;
    }
    case "upper": case "lower": case "shoes": {
      // The renderer's garment registry knows each garment's slot; the name pattern is only a fallback for ids it
      // does not know (a name test alone put "uniformshort" on the legs).
      const slotOf = (o) => GARMENT_BY_ID.get(String(o.id).split(":")[0])?.slot;
      const want = { upper: ["upper", "full"], lower: ["lower", "full"], shoes: ["footwear"] }[bind];
      return (outfit.find((o) => want.includes(slotOf(o))) ?? outfit.find((o) => !slotOf(o) && SLOT_OF[bind].test(o.id)))?.main;
    }
    default: return undefined;
  }
}

bound.item = (bind, outfit) => {
  const slotOf = (o) => GARMENT_BY_ID.get(String(o.id).split(":")[0])?.slot;
  const want = { upper: ["upper", "full"], lower: ["lower", "full"] }[bind];
  return outfit.find((o) => want.includes(slotOf(o))) ?? outfit.find((o) => !slotOf(o) && SLOT_OF[bind].test(o.id));
};

/**
 * Sprite families (the layered-image approach visual novels use): one character drawn in several artist variants
 * (hairstyles, with and without glasses). An avatar names the family in `sprite`; its hair style and glasses pick the
 * member. Returns the manifest to draw, or undefined when `a.sprite` names nothing known.
 */
export const SPRITE_FAMILIES = {};
for (const sp of Object.values(SPRITES)) (SPRITE_FAMILIES[sp.family ?? sp.id] ??= { id: sp.family ?? sp.id, label: sp.familyLabel ?? sp.label, members: [] }).members.push(sp);

// ---- the parts kit (tools/avatar/composeKit.mjs): hairstyle x outfit x glasses combinations served from
// public/avatars/kit and fetched only when a player picks one. Members join their family as soon as the index arrives;
// their layers load on first use, then onSpriteChange listeners re-render (avatarSrc shows a bundled stand-in until then).
const kitListeners = new Set(); export const onSpriteChange = (fn) => { kitListeners.add(fn); return () => kitListeners.delete(fn); };
const notifyKit = () => { for (const fn of kitListeners) fn(); };
const KIT = (typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/") + "avatars/kit/";
let kitIndexState = "idle";
export function loadKitIndex() {
  if (kitIndexState !== "idle" || typeof fetch === "undefined" || typeof document === "undefined") return;
  kitIndexState = "loading";
  fetch(KIT + "index.json").then((r) => (r.ok ? r.json() : null)).then((ix) => {
    kitIndexState = "done"; if (!ix) return;
    for (const m of ix.members) { if (SPRITES[m.id]) continue; const sp = { ...m, family: ix.family, remote: true, loaded: false, files: {}, layers: [], order: [], bind: {} }; SPRITES[m.id] = sp; (SPRITE_FAMILIES[ix.family] ??= { id: ix.family, label: ix.family, members: [] }).members.push(sp); }
    notifyKit();
  }).catch(() => { kitIndexState = "done"; });
}
const kitLoading = new Set();
function loadKitMember(sp) {
  if (sp.loaded || kitLoading.has(sp.id)) return; kitLoading.add(sp.id);
  const dir = KIT + sp.id + "/"; const toData = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  fetch(dir + "manifest.json").then((r) => r.json()).then(async (m) => {
    const files = {}; for (const l of m.layers) files[l.name] = await fetch(dir + l.file).then((r) => r.blob()).then(toData);
    const overlaySvg = m.overlay ? await fetch(dir + m.overlay).then((r) => r.text()) : "";
    Object.assign(sp, m, { files, overlaySvg, loaded: true, remote: true }); notifyKit();
  }).catch(() => {}).finally(() => kitLoading.delete(sp.id));
}
export function spriteOutfits(family) {
  const f = SPRITE_FAMILIES[family]; if (!f) return [];
  const seen = new Map(); for (const m of f.members) { const k = m.outfitKind ?? "uniform"; if (!seen.has(k)) seen.set(k, { id: k, label: m.outfitLabel ?? k }); }
  return [...seen.values()];
}
export function spriteStyles(family) {
  const f = SPRITE_FAMILIES[family]; if (!f) return [];
  const seen = new Map(); for (const m of f.members) if (m.hairStyle && !seen.has(m.hairStyle)) seen.set(m.hairStyle, { id: m.hairStyle, label: m.hairLabel ?? m.hairStyle, noGlasses: f.members.some((x) => x.hairStyle === m.hairStyle && x.glasses === false) });
  return [...seen.values()];
}
export function resolveSprite(a) {
  if (!a?.sprite) return undefined;
  loadKitIndex();
  // an exact member id (not a family id) is drawn as is (tools, contact sheets)
  if (SPRITES[a.sprite] && !SPRITE_FAMILIES[a.sprite]) { const sp = SPRITES[a.sprite]; if (sp.remote && !sp.loaded) { loadKitMember(sp); return undefined; } return sp; }
  const fam = SPRITE_FAMILIES[a.sprite] ?? SPRITE_FAMILIES[SPRITES[a.sprite]?.family];
  if (!fam) return SPRITES[a.sprite];
  // dimensions, in priority order: outfit, hairstyle, glasses. Each narrows the pool only if something matches.
  const narrow = (pool, f) => { const p = pool.filter(f); return p.length ? p : pool; };
  let pool = fam.members;
  pool = narrow(pool, (m) => (m.outfitKind ?? "uniform") === (a.spriteOutfit ?? "uniform"));
  pool = narrow(pool, (m) => m.hairStyle === (a.spriteHair ?? fam.members.find((x) => x.id === fam.id)?.hairStyle));
  const wantGlasses = (a.face?.glasses ?? "none") !== "none";
  pool = narrow(pool, (m) => (m.glasses !== false) === wantGlasses);
  // bundled originals are the real drawings: prefer them; a kit member is used once its layers have arrived
  const local = pool.find((m) => !m.remote); if (local && (local.outfitKind ?? "uniform") === (a.spriteOutfit ?? "uniform") && (local.hairStyle === (a.spriteHair ?? local.hairStyle))) return local;
  const remote = pool.find((m) => m.remote);
  if (remote) { if (remote.loaded) return remote; loadKitMember(remote); }
  return local ?? fam.members.find((m) => !m.remote && (m.outfitKind ?? "uniform") === (a.spriteOutfit ?? "uniform")) ?? fam.members.find((m) => !m.remote);
}

// ---- the wardrobe (tools/avatar/transfer/exportwardrobe.py): outfits split into slots the player mixes freely, DoL
// style. Drawn over the hairstyle's own underwear body: underwear, legwear, bottom, top or dress, outer layer,
// then accessories, one per body location (several locations at once). Items load on first use, like the kit.
const WARD = KIT.replace(/kit\/$/, "wardrobe/");
export const WARDROBE = { state: "idle", slots: [], items: new Map(), body: null, base: "underwear" };
export function loadWardrobe() {
  if (WARDROBE.state !== "idle" || typeof fetch === "undefined" || typeof document === "undefined") return;
  WARDROBE.state = "loading";
  fetch(WARD + "index.json").then((r) => (r.ok ? r.json() : null)).then(async (ix) => {
    if (!ix) { WARDROBE.state = "done"; return; }
    WARDROBE.slots = ix.slots; WARDROBE.base = ix.base; for (const it of ix.items) WARDROBE.items.set(it.id, { ...it, files: {}, loaded: false });
    WARDROBE.body = await fetch(WARD + ix.body).then((r) => r.blob()).then(blobData).catch(() => null);
    WARDROBE.state = "done"; notifyKit();
  }).catch(() => { WARDROBE.state = "done"; });
}
const blobData = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
const wardLoading = new Set();
function loadWardItem(it) {
  if (it.loaded || wardLoading.has(it.id)) return; wardLoading.add(it.id);
  Promise.all(it.layers.map((l) => fetch(WARD + l.file).then((r) => r.blob()).then(blobData).then((d) => { it.files[l.name] = d; })))
    .then(() => { it.loaded = true; notifyKit(); }).catch(() => {}).finally(() => wardLoading.delete(it.id));
}
/** Wardrobe items for a slot (the editor's picker list). */
export const wardrobeItems = (slot) => [...WARDROBE.items.values()].filter((it) => it.slot === slot);
const WEAR_ORDER = ["underwear", "legwear", "bottom", "top", "dress", "outer"];
const OVER_HAIR = new Set(["acc_head", "acc_face"]);   // drawn after hair, eyes and outlines (glasses, caps, clips)
function wardrobeLayers(a, id, w, h, overHair = false, skinRef = null) {
  const wd = a.wardrobe || {}; let defs = "", body = "";
  const slots = (overHair ? [] : WEAR_ORDER.filter((s) => !(wd.dress?.id && (s === "top" || s === "bottom"))))
    .concat((WARDROBE.slots || []).filter((s) => s.startsWith("acc_") && OVER_HAIR.has(s) === overHair));
  for (const slot of slots) {
    const pick = wd[slot]; const it = pick?.id && WARDROBE.items.get(pick.id); if (!it) continue;
    if (!it.loaded) { loadWardItem(it); continue; }
    for (const l of it.layers) {
      const tgt = l.bind === "slot" ? pick.main : l.bind === "slotTrim" ? (pick.trimSet ? pick.trim : undefined) : l.bind === "skin" ? colorOf.skin(a) : undefined;
      let filt = "";
      // skin pieces (arms, thigh shading) share the body's own skin ramp, so one skin tone matches everywhere
      const ref = l.bind === "skin" && skinRef ? skinRef : l;
      if (tgt && /^#[0-9a-f]{6}$/i.test(tgt) && !close(tgt, ref.base)) {
        const [r, g, b] = ramp(tgt, ref.Lb); const fid = `${id}w${slot}${l.name}`;
        defs += `<filter id="${fid}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".299 .587 .114 0 0  .299 .587 .114 0 0  .299 .587 .114 0 0  0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues="${r}"/><feFuncG type="table" tableValues="${g}"/><feFuncB type="table" tableValues="${b}"/></feComponentTransfer></filter>`;
        filt = ` filter="url(#${fid})"`;
      }
      body += `<image href="${it.files[l.name]}" width="${w}" height="${h}"${filt}/>`;
    }
  }
  return { defs, body };
}
const GARMENT_LAYER = /^(top|bottom|topline|bottomline|toptrim|bottomtrim|fixed)$/;

/** SVG markup for a sprite avatar. opts: { name, rank } fill the overlay's text slots. */
export function spriteSvg(a, outfit = a.outfit ?? [], opts = {}) {
  const ward = !!a.wardrobe; if (ward) loadWardrobe();
  const sp = resolveSprite(ward ? { ...a, spriteOutfit: WARDROBE.base } : a); const id = `sp${Math.random().toString(36).slice(2, 8)}`;
  let defs = "", body = "";
  // wardrobe: the body's own arms are hidden when a top/dress/outer brings its own (arm positions differ per outfit)
  const clip = ward && WARDROBE.body && ["top", "dress", "outer"].some((s) => a.wardrobe[s]?.id);
  if (clip) defs += `<mask id="${id}body" mask-type="alpha"><image href="${WARDROBE.body}" width="${sp.width}" height="${sp.height}"/></mask>`;
  for (const name of sp.order) {
    const layer = sp.layers.find((l) => l.name === name); if (!layer || !sp.files[name]) continue;
    if (ward && GARMENT_LAYER.test(name)) continue;
    // head coverings such as a hijab hide every hairstyle under them
    if (ward && name === "hair" && Object.values(a.wardrobe).some((w) => w?.id && WARDROBE.items.get(w.id)?.hidesHair)) continue;
    const tgt = bound(sp.bind[name], a, outfit); let filt = "";
    if (tgt && /^#[0-9a-f]{6}$/i.test(tgt) && !close(tgt, layer.base)) {
      const [r, g, b] = ramp(tgt, layer.Lb);
      defs += `<filter id="${id}${name}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".299 .587 .114 0 0  .299 .587 .114 0 0  .299 .587 .114 0 0  0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues="${r}"/><feFuncG type="table" tableValues="${g}"/><feFuncB type="table" tableValues="${b}"/></feComponentTransfer></filter>`;
      filt = ` filter="url(#${id}${name})"`;
    }
    const msk = clip && (name === "skin" || name === "ink") ? ` mask="url(#${id}body)"` : "";
    body += `<image href="${sp.files[name]}" width="${sp.width}" height="${sp.height}"${filt}${msk}/>`;
    if (name === "skin" && a.tattoos?.length) {
      for (const t of TATTOOS) {
        if (!a.tattoos.includes(t.id) || t.family !== sp.family || !sp.files[t.mask] || !t.src) continue;
        defs += `<mask id="${id}m${t.id}" mask-type="alpha"><image href="${sp.files[t.mask]}" width="${sp.width}" height="${sp.height}"/></mask>`;
        body += `<image href="${t.src}" width="${sp.width}" height="${sp.height}" mask="url(#${id}m${t.id})"/>`;
      }
    }
    // the wardrobe goes over the skin and tattoos, under the hair, eyes and outlines
    if (ward && name === "skin") { const w = wardrobeLayers(a, id, sp.width, sp.height, false, layer); defs += w.defs; body += w.body; }
  }
  if (ward) { const w = wardrobeLayers(a, id, sp.width, sp.height, true); defs += w.defs; body += w.body; }
  const nm = String(opts.name ?? a.name ?? "").toUpperCase().slice(0, 14);
  const overlay = sp.overlaySvg
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\{\{NAME\}\}/g, esc(nm)).replace(/\{\{NAMESIZE\}\}/g, String(Math.min(7.4, 38 / Math.max(1, nm.length * 0.66)).toFixed(2)))
    .replace(/\{\{RANK\}\}/g, esc(opts.rank ?? "EMS"))
    .replace(/id="([^"]+)"/g, `id="${id}$1"`).replace(/href="#([^"]+)"/g, `href="#${id}$1"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sp.width} ${sp.height}" width="${sp.width}" height="${sp.height}" data-sprite="${a.sprite}"><defs>${defs}</defs>${body}${overlay}</svg>`;
}

/** How a sprite sits in a scene portrait (the art may be cropped differently from the procedural doll). */
export const spriteFraming = (a) => resolveSprite(a)?.framing || null;
