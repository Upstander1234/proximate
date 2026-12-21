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
// An SVG shown through <img> cannot fetch external images, so a sprite's layers must be data URLs by the time it is
// drawn. They ship as separate files and are fetched and converted on first use (inlining all of them made the main
// bundle 53 MiB). Until then spriteSvg returns "", and onSpriteChange listeners re-render once the layers arrive.
import { colorOf } from "./model.ts";
import { GARMENT_BY_ID } from "./art2/wear.ts";

const manifests = import.meta.glob("./sprites/*/manifest.json", { eager: true, import: "default" });
const layerFiles = import.meta.glob("./sprites/*/*.{png,webp}", { eager: true, query: "?url", import: "default" });
const overlays = import.meta.glob("./sprites/*/overlay.svg", { eager: true, query: "?raw", import: "default" });

// Body decals (tattoos): drawn right after the skin, clipped to the outfit's "legs" mask layer (see tattoos/manifest.json)
const tattooMan = import.meta.glob("./tattoos/manifest.json", { eager: true, import: "default" })["./tattoos/manifest.json"] ?? { tattoos: [] };
const tattooFiles = import.meta.glob("./tattoos/*.webp", { eager: true, query: "?inline", import: "default" });
export const TATTOOS = tattooMan.tattoos.map((t) => ({ ...t, src: tattooFiles["./tattoos/" + t.file] }));

export const SPRITES = {};
for (const [path, m] of Object.entries(manifests)) {
  const dir = path.slice(0, path.lastIndexOf("/") + 1);
  const files = Object.fromEntries(m.layers.map((l) => [l.name, layerFiles[dir + l.file]]));
  // the build inlines very small files itself; a sprite made only of those needs no fetch
  const loaded = Object.values(files).every((f) => !f || f.startsWith("data:"));
  SPRITES[m.id] = { ...m, files, overlaySvg: overlays[dir + "overlay.svg"] ?? "", loaded };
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
const fetchData = (url) => (url.startsWith("data:") ? Promise.resolve(url) : fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.blob(); }).then(blobData));
async function loadBundled(sp, read) {
  const files = {};
  await Promise.all(Object.entries(sp.files).map(async ([name, url]) => { if (url) files[name] = await read(url); }));
  Object.assign(sp, { files, loaded: true });
}
function loadSprite(sp) {
  if (sp.remote) return loadKitMember(sp);
  if (kitLoading.has(sp.id) || typeof document === "undefined") return; kitLoading.add(sp.id);
  loadBundled(sp, fetchData).then(notifyKit).catch(() => {}).finally(() => kitLoading.delete(sp.id));
}
/** Load every bundled sprite up front: for tools and checks that render synchronously. Node passes its own file reader. */
export const preloadSprites = (read = fetchData) => Promise.all(Object.values(SPRITES).filter((sp) => !sp.remote && !sp.loaded).map((sp) => loadBundled(sp, read)));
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
// With `outfit`, only styles that have a member drawn for that outfit kind are listed. In wardrobe mode the preview is
// drawn on the "underwear" kit; a style that exists only as a uniform sprite (afro, box braids, the p_* set...) has no
// such member, so resolveSprite fell back to the first underwear style and the picker showed 40 entries that all drew
// the same half-up hair. Falls back to the unfiltered list when nothing matches (a family without kits).
export function spriteStyles(family, outfit) {
  const f = SPRITE_FAMILIES[family]; if (!f) return [];
  const build = (members) => {
    const seen = new Map(); for (const m of members) if (m.hairStyle && !seen.has(m.hairStyle)) seen.set(m.hairStyle, { id: m.hairStyle, label: m.hairLabel ?? m.hairStyle, noGlasses: members.some((x) => x.hairStyle === m.hairStyle && x.glasses === false) });
    return [...seen.values()];
  };
  const all = build(f.members);
  if (!outfit) return all;
  const own = build(f.members.filter((m) => (m.outfitKind ?? "uniform") === outfit));
  return own.length > 1 ? own : all;
}
/** Which sprite draws this avatar (`want`), and the bundled drawing that may stand in while it loads. No loading here. */
function chooseSprite(a) {
  if (!a?.sprite) return {};
  loadKitIndex();
  // an exact member id (not a family id) is drawn as is (tools, contact sheets)
  if (SPRITES[a.sprite] && !SPRITE_FAMILIES[a.sprite]) return { want: SPRITES[a.sprite] };
  const fam = SPRITE_FAMILIES[a.sprite] ?? SPRITE_FAMILIES[SPRITES[a.sprite]?.family];
  if (!fam) return { want: SPRITES[a.sprite] };
  // dimensions, in priority order: outfit, hairstyle, glasses. Each narrows the pool only if something matches.
  const narrow = (pool, f) => { const p = pool.filter(f); return p.length ? p : pool; };
  let pool = fam.members;
  pool = narrow(pool, (m) => (m.outfitKind ?? "uniform") === (a.spriteOutfit ?? "uniform"));
  pool = narrow(pool, (m) => m.hairStyle === (a.spriteHair ?? fam.members.find((x) => x.id === fam.id)?.hairStyle));
  const wantGlasses = (a.face?.glasses ?? "none") !== "none";
  pool = narrow(pool, (m) => (m.glasses !== false) === wantGlasses);
  // bundled originals are the real drawings: prefer them
  const local = pool.find((m) => !m.remote); if (local && (local.outfitKind ?? "uniform") === (a.spriteOutfit ?? "uniform") && (local.hairStyle === (a.spriteHair ?? local.hairStyle))) return { want: local };
  const standIn = local ?? fam.members.find((m) => !m.remote && (m.outfitKind ?? "uniform") === (a.spriteOutfit ?? "uniform")) ?? fam.members.find((m) => !m.remote);
  return { want: pool.find((m) => m.remote) ?? standIn, standIn };
}
export const hasSprite = (a) => !!chooseSprite(a).want;
// The last drawing shown per family and outfit: it stays on screen while a new pick loads (same outfit only, so a
// change of clothes never shows the previous ones).
const lastShown = new Map();
const shownKey = (sp) => `${sp.family ?? sp.id}|${sp.outfitKind ?? "uniform"}`;
/** The sprite ready to draw now, or undefined while its layers are still loading (or `a` names none). */
export function resolveSprite(a) {
  const { want, standIn } = chooseSprite(a);
  if (!want) return undefined;
  if (want.loaded) { lastShown.set(shownKey(want), want); return want; }
  loadSprite(want);
  return lastShown.get(shownKey(want)) ?? (standIn?.loaded ? standIn : undefined);
}

// ---- the wardrobe (tools/avatar/transfer/exportwardrobe.py): outfits split into slots the player mixes freely, DoL
// style. Drawn over the hairstyle's own underwear body: underwear, legwear, bottom, top or dress, outer layer,
// then accessories, one per body location (several locations at once). Items load on first use, like the kit.
const WARD = KIT.replace(/kit\/$/, "wardrobe/");
export const WARDROBE = { state: "idle", slots: [], items: new Map(), body: null, bodyFill: null, base: "underwear", base2: null };
// The blank base (public/avatars/base): bald, bare, original pose, face baked in. When it has loaded, the wardrobe path draws it
// instead of the underwear kit's skin, and layers go base -> tattoos -> accessories -> clothing -> hair (see spriteSvg).
export function loadWardrobe() {
  if (WARDROBE.state !== "idle" || typeof fetch === "undefined" || typeof document === "undefined") return;
  WARDROBE.state = "loading";
  fetch(WARD + "index.json").then((r) => (r.ok ? r.json() : null)).then(async (ix) => {
    if (!ix) { WARDROBE.state = "done"; return; }
    WARDROBE.slots = ix.slots; WARDROBE.base = ix.base; for (const it of ix.items) WARDROBE.items.set(it.id, { ...it, files: {}, loaded: false });
    WARDROBE.body = await fetch(WARD + ix.body).then((r) => r.blob()).then(blobData).catch(() => null);
    if (ix.bodyFill) WARDROBE.bodyFill = await fetch(WARD + ix.bodyFill).then((r) => r.blob()).then(blobData).catch(() => null);
    try {
      const bm = await fetch(WARD.replace(/wardrobe\/$/, "base/") + "manifest.json").then((r) => (r.ok ? r.json() : null));
      if (bm) {
        const dir = WARD.replace(/wardrobe\/$/, "base/");
        const src = await fetch(dir + bm.file).then((r) => r.blob()).then(blobData);
        const face = bm.face ? await fetch(dir + bm.face).then((r) => r.blob()).then(blobData) : null;   // eyes, brows, nose, mouth: never recoloured
        WARDROBE.base2 = { src, face, base: bm.base, Lb: bm.Lb };
      }
    } catch { WARDROBE.base2 = null; }
    WARDROBE.state = "done"; notifyKit();
  }).catch(() => { WARDROBE.state = "done"; });
}
const blobData = (blob) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
const wardLoading = new Set();
function loadWardItem(it) {
  if (it.loaded || wardLoading.has(it.id)) return; wardLoading.add(it.id);
  const files = [...it.layers.map((l) => [l.name, l.file]), ...Object.entries(it.wrist || {}).map(([acc, f]) => [`wrist:${acc}`, f]), ...(it.bandMask ? [["bandmask", it.bandMask]] : [])];
  Promise.all(files.map(([name, file]) => fetch(WARD + file).then((r) => r.blob()).then(blobData).then((d) => { it.files[name] = d; })))
    .then(() => { it.loaded = true; notifyKit(); }).catch(() => {}).finally(() => wardLoading.delete(it.id));
}
/** Wardrobe items for a slot (the editor's picker list). */
export const wardrobeItems = (slot) => [...WARDROBE.items.values()].filter((it) => it.slot === slot);
const WEAR_ORDER = ["underwear", "legwear", "bottom", "top", "dress", "outer"];
const OVER_HAIR = new Set(["acc_head", "acc_face"]);   // drawn after hair, eyes and outlines (glasses, caps, clips)
// Layer order under the hair: base -> tattoos -> accessories (unless worn over) -> clothing -> accessories worn over. Wrist pieces are drawn after the clothing because the
// arms they sit on are part of the garment (a top brings its own arm); every other accessory goes under it.
function wardrobeLayers(a, id, w, h, overHair = false, skinRef = null, cut = (x) => x, bareBase = false) {
  const wd = a.wardrobe || {}; let defs = "", body = "";
  const accs = (WARDROBE.slots || []).filter((s) => s.startsWith("acc_") && OVER_HAIR.has(s) === overHair);
  // Each worn accessory carries `over` (set in the Dresser): true draws it on top of the clothing, otherwise under it.
  const below = accs.filter((s) => s !== "acc_wrists" && !wd[s]?.over), above = accs.filter((s) => s !== "acc_wrists" && wd[s]?.over);
  const slots = overHair ? accs : below
    .concat(WEAR_ORDER.filter((s) => !(wd.dress?.id && (s === "top" || s === "bottom"))), above, accs.filter((s) => s === "acc_wrists"));
  for (const slot of slots) {
    const pick = wd[slot]; const it = pick?.id && WARDROBE.items.get(pick.id); if (!it) continue;
    if (!it.loaded) { loadWardItem(it); continue; }
    // wrist pieces were drawn on the underwear body's arm; a top brings its own arm in its own pose. A top can carry
    // the accessory drawn on its own wrist (index.json `wrist`, e.g. the tee's watch); otherwise the band is clipped to
    // the top's arm so it never floats off the wrist. 2026-12-01.
    let armMask = "";
    if (slot === "acc_wrists") {
      const wearer = ["outer", "top", "dress"].map((s) => WARDROBE.items.get(wd[s]?.id)).find((x) => x?.loaded);
      const own = wearer?.files[`wrist:${pick.id}`];
      if (own) { body += `<image data-layer="${slot}" href="${own}" width="${w}" height="${h}"/>`; continue; }
      const arm = wearer?.layers.find((l) => l.bind === "skin");
      if (arm && wearer.files[arm.name]) {
        defs += `<mask id="${id}arm" mask-type="alpha"><image href="${wearer.files[arm.name]}" width="${w}" height="${h}"/></mask>`;
        armMask = ` mask="url(#${id}arm)"`;
      }
    }
    for (const l of it.layers) {
      if (bareBase && slot === "underwear" && l.bind === "skin") continue;   // the blank base already is the body
      const tgt = l.bind === "slot" ? pick.main : l.bind === "slotTrim" ? (pick.trimSet ? pick.trim : undefined) : l.bind === "skin" ? colorOf.skin(a) : undefined;
      let filt = "";
      // skin pieces (arms, thigh shading) share the body's own skin ramp, so one skin tone matches everywhere
      const ref = l.bind === "skin" && skinRef ? skinRef : l;
      if (tgt && /^#[0-9a-f]{6}$/i.test(tgt) && !close(tgt, ref.base)) {
        const [r, g, b] = ramp(tgt, ref.Lb); const fid = `${id}w${slot}${l.name}`;
        defs += `<filter id="${fid}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".299 .587 .114 0 0  .299 .587 .114 0 0  .299 .587 .114 0 0  0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues="${r}"/><feFuncG type="table" tableValues="${g}"/><feFuncB type="table" tableValues="${b}"/></feComponentTransfer></filter>`;
        filt = ` filter="url(#${fid})"`;
      }
      // The underwear item's fill/line stop at the crotch (its fill carries a stray strip down between the thighs that
      // showed under every skirt), and a top's or outer's own skin pieces stop at the thighs (its leg slivers are
      // fragments of whatever trousers it was drawn with, and read as slabs once the legs are bare).
      // with the blank base, trousers or a dress hide the briefs: above a low waistband the player sees skin, not underwear
      const legClip = (slot === "underwear" && l.bind !== "skin") ? ` clip-path="url(#${id}${bareBase && (wd.bottom?.id || wd.dress?.id) ? "bra" : "crotch"})"` : (l.bind === "skin" && (slot === "top" || slot === "outer")) ? ` clip-path="url(#${id}thighs)"` : "";
      // with the blank base the legs come from the base: a top's, outer's or dress's own leg slivers (fragments of the trousers it was
      // drawn with) are cut away, so they cannot show as bare patches on a worn pair of jeans. Hanging hands lie outside the zone.
      const noLegs = bareBase && l.bind === "skin" && (slot === "top" || slot === "outer" || slot === "dress") ? ` mask="url(#${id}nolegs)"` : "";
      const img0 = `<image data-layer="${slot}" href="${it.files[l.name]}" width="${w}" height="${h}"${filt}${armMask}${noLegs}/>`;
      const img = slot === "underwear" ? cut(img0) : img0;
      body += legClip ? `<g${legClip}>${img}</g>` : img;
    }
  }
  return { defs, body };
}
const LEG_ZONE = { x: 88, y: 690, w: 215 };   // where the base's legs are: garment skin pieces are removed here (blank base mode)
const BRA_END_Y = 560;   // rows below this belong to the briefs (the bra ends near row 512, the briefs start near 600)
const CROTCH_Y = 720, THIGH_Y = 850;   // sprite rows (1024 high): where the underwear item stops / where a top's own skin pieces stop
const GARMENT_LAYER = /^(top|bottom|topline|bottomline|toptrim|bottomtrim|fixed)$/;

/** SVG markup for a sprite avatar. opts: { name, rank } fill the overlay's text slots. */
export function spriteSvg(a, outfit = a.outfit ?? [], opts = {}) {
  const ward = !!a.wardrobe; if (ward) loadWardrobe();
  const sp = resolveSprite(ward ? { ...a, spriteOutfit: WARDROBE.base } : a); const id = `sp${Math.random().toString(36).slice(2, 8)}`;
  if (!sp) return "";   // still loading
  let defs = "", body = "";
  const nb = ward && WARDROBE.base2 && !a.oldBase ? WARDROBE.base2 : null;   // the blank base, once loaded
  const hairHidden = ward && Object.values(a.wardrobe).some((w) => w?.id && WARDROBE.items.get(w.id)?.hidesHair);
  // the kit's ink layer also holds the old face's line art; with the blank base only the strokes beside the hair are kept
  if (nb && sp.files.hair && !hairHidden) defs += `<filter id="${id}hd" x="-5%" y="-5%" width="110%" height="110%"><feMorphology operator="dilate" radius="4"/></filter><mask id="${id}hm" mask-type="alpha"><image href="${sp.files.hair}" width="${sp.width}" height="${sp.height}" filter="url(#${id}hd)"/></mask>`;
  // wardrobe: the body's own arms are hidden when a top/dress/outer brings its own (arm positions differ per outfit)
  const clip = ward && WARDROBE.body && ["top", "dress", "outer"].some((s) => a.wardrobe[s]?.id);
  if (clip) defs += `<mask id="${id}body" mask-type="alpha"><image href="${WARDROBE.body}" width="${sp.width}" height="${sp.height}"/></mask>`;
  // ...and its torso and legs are hidden between the waist and hem of a worn bottom or dress (index.json `band`), so
  // only the garment's own legs show: garments were drawn on slimmer poses and the body's thigh stuck out beside jeans.
  // Only with a top on, since the body's arms (hidden by then) can hang inside that band.
  // The body is hidden only where it would stick out beside the worn bottom/dress, never through its openings or below its
  // hem: each banded item carries a mask (tools/avatar/makeBandMasks.py; alpha = body visible).
  const bandIt = clip ? ["dress", "bottom"].map((sl) => WARDROBE.items.get(a.wardrobe[sl]?.id)).find((it) => it?.loaded && it.files?.bandmask) : null;
  const band = !!bandIt;
  if (band) defs += `<mask id="${id}band" mask-type="alpha"><image href="${bandIt.files.bandmask}" width="${sp.width}" height="${sp.height}"/></mask>`;
  const cut = (inner) => (band ? `<g mask="url(#${id}band)">${inner}</g>` : inner);
  if (nb) defs += `<mask id="${id}nolegs" maskUnits="userSpaceOnUse" x="0" y="0" width="${sp.width}" height="${sp.height}"><rect width="${sp.width}" height="${sp.height}" fill="#fff"/><rect x="${LEG_ZONE.x}" y="${LEG_ZONE.y}" width="${LEG_ZONE.w}" height="${sp.height - LEG_ZONE.y}" fill="#000"/></mask>`;
  if (nb) defs += `<clipPath id="${id}bra"><rect x="0" y="0" width="${sp.width}" height="${BRA_END_Y}"/></clipPath>`;
  if (ward) defs += `<clipPath id="${id}crotch"><rect x="0" y="0" width="${sp.width}" height="${CROTCH_Y}"/></clipPath><clipPath id="${id}thighs"><rect x="0" y="0" width="${sp.width}" height="${THIGH_Y}"/></clipPath>`;
  for (const name of sp.order) {
    const layer = sp.layers.find((l) => l.name === name); if (!layer || !sp.files[name]) continue;
    if (ward && GARMENT_LAYER.test(name)) continue;
    // head coverings such as a hijab hide every hairstyle under them
    if (ward && name === "hair" && hairHidden) continue;
    if (nb && name === "eyes") continue;                       // the blank base carries its own face
    if (nb && name === "ink" && (hairHidden || !sp.files.hair)) continue;
    const tgt = bound(sp.bind[name], a, outfit); let filt = "";
    const meta = nb && name === "skin" ? nb : layer;           // tint ramp reference: the blank base's own colour for the base image
    if (tgt && /^#[0-9a-f]{6}$/i.test(tgt) && !close(tgt, meta.base)) {
      const [r, g, b] = ramp(tgt, meta.Lb);
      defs += `<filter id="${id}${name}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".299 .587 .114 0 0  .299 .587 .114 0 0  .299 .587 .114 0 0  0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues="${r}"/><feFuncG type="table" tableValues="${g}"/><feFuncB type="table" tableValues="${b}"/></feComponentTransfer></filter>`;
      filt = ` filter="url(#${id}${name})"`;
    }
    const msk = clip && (name === "skin" || name === "ink") ? ` mask="url(#${id}body)"` : "";
    const kimg = `<image data-layer="${nb && name === "skin" ? "base" : name}" href="${nb && name === "skin" ? nb.src : sp.files[name]}" width="${sp.width}" height="${sp.height}"${filt}${msk}/>`;
    const kout = msk ? cut(kimg) : kimg;
    body += nb && name === "ink" ? `<g mask="url(#${id}hm)">${kout}</g>` : kout;
    if (name === "skin" && a.tattoos?.length) {
      for (const t of TATTOOS) {
        if (!a.tattoos.includes(t.id) || t.family !== sp.family || !sp.files[t.mask] || !t.src) continue;
        defs += `<mask id="${id}m${t.id}" mask-type="alpha"><image href="${sp.files[t.mask]}" width="${sp.width}" height="${sp.height}"/></mask>`;
        body += cut(`<g><image data-layer="tattoo" href="${t.src}" width="${sp.width}" height="${sp.height}" mask="url(#${id}m${t.id})"/></g>`);
      }
    }
    // flat skin under the chest and belly where the kit's skin has gaps (open necklines showed black holes there)
    if (nb && name === "skin" && nb.face) body += `<image data-layer="face" href="${nb.face}" width="${sp.width}" height="${sp.height}"/>`;   // the face sits on the skin, under clothing and hair
    if (ward && !nb && name === "skin" && WARDROBE.bodyFill) body += cut(`<image href="${WARDROBE.bodyFill}" width="${sp.width}" height="${sp.height}"${filt}/>`);
    // the wardrobe goes over the skin and tattoos, under the hair, eyes and outlines
    if (ward && name === "skin") { const w = wardrobeLayers(a, id, sp.width, sp.height, false, nb || layer, cut, !!nb); defs += w.defs; body += w.body; }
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
export const spriteFraming = (a) => chooseSprite(a).want?.framing || null;
