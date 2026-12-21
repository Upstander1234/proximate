// playerAvatar.js: the saved 2D avatar (g.avatar, the Appearance in avatar/model.ts) as a person.js look.
// The mapping is pure (no scene, no Babylon, no sprite loader), so node can test it; only
// spawnPlayerAvatar loads person.js. The rigs are coarse: two builds, four hair meshes, and six flat colors.
import { DEFAULT_APPEARANCE, colorOf } from "../../avatar/model.ts";

// Used when the save names no garment for a slot (same as the 2D casual outfit in avatar/index.js).
export const DEFAULT_CLOTHES = { top: "#5b7fc0", bottom: "#34435e", shoes: "#e8e8e8" };

// Height slider (0..4, HEIGHT_LABELS) as a uniform scale. Gameplay approximation, no anthropometric anchor.
export const HEIGHT_SCALE = [0.95, 0.975, 1, 1.025, 1.05];

// Same id patterns as the fallback in avatar/sprite.js. Lower is tested first ("uniformshort" is legwear).
const SHOES = /boot|shoe|sneaker|loafer|heel|combat|maryjane|sandal/i;
const LOWER = /pant|cargo|jean|chino|trouser|slack|jogger|skirt|short(?!s?leeve)/i;
const UPPER = /shirt|polo|tee|top|scrub|uniform|blouse|sweater|hoodie|jacket|coat/i;
const FULL = /dress|gown|suit|romper|overall/i;
function slotFromId(id) {
  if (SHOES.test(id)) return "footwear";
  if (LOWER.test(id)) return "lower";
  if (UPPER.test(id)) return "upper";   // before FULL: none of the upper words name a one-piece
  if (FULL.test(id)) return "full";
  return undefined;
}

// Hair style ids (2D doll, sprite and kit ids) to the four meshes, or "none". First match wins.
const HAIR_RULES = [
  [/^(bald|shaved|buzz)$/, (id) => (id === "buzz" ? "Hair_Short" : "none")],
  [/pony|twin|pigtail|minitail|bubbletail|sidetail|odango/, "Hair_Pony"],
  [/bun(?!ny)|braid|french|dutch|fishtail|cornrows/, "Hair_Pony"],   // tied back: the nearest silhouette
  [/short_bob|bob|lob$|pageboy|hime|mushroom|wolfcut|shag|locs_half|halfup_bob/, "Hair_Bob"],
  [/pixie|crew|undercut|sidecut|spiky|quiff|mohawk|sidepart|sideswept|ruffled|swept|emo|messy$|shortmessy|shortwavy|shortcurly|neat$|mullet|curtains|^short$|curly$|afro$|tucked_behind|waisted_short|short_wolf/, "Hair_Short"],
  [/./, "Hair_Long"],
];
// Ids the broad patterns above would get wrong.
const HAIR_EXACT = {
  curly: "Hair_Long",          // the doll's "curly" is long; the sprite "Curly top" is overridden for masc below
  shaggy: "Hair_Bob", wolf: "Hair_Bob", halfup: "Hair_Pony", locs: "Hair_Long", afro: "Hair_Short",
  messy: "Hair_Short", curlybun: "Hair_Pony", messybun: "Hair_Pony", ponylocks: "Hair_Pony",
};
export function hairMesh(styleId, { masc = false } = {}) {
  const id = String(styleId ?? "");
  if (masc && id === "curly") return "Hair_Short";
  if (HAIR_EXACT[id]) return HAIR_EXACT[id];
  const [, mesh] = HAIR_RULES.find(([re]) => re.test(id)) ?? [null, "Hair_Short"];
  return typeof mesh === "function" ? mesh(id) : mesh;
}

// A sprite avatar's hairstyle is spriteHair; hair.style belongs to the older drawn doll. With no spriteHair the
// 2D picker falls back to a family member: these two ids mirror what resolveSprite draws today.
function styleOf(a) {
  if (!a.sprite) return a.hair?.style ?? DEFAULT_APPEARANCE.hair.style;
  return a.spriteHair ?? (String(a.sprite).startsWith("masc") ? "afro" : "halfup");
}

/** Base fill color of every wardrobe item, from public/avatars/wardrobe/index.json (for items never recolored). */
export function wardrobeBaseColors(index) {
  const out = {};
  for (const it of index?.items ?? []) {
    const fill = it.layers?.find((l) => l.bind === "slot");
    if (fill?.base) out[it.id] = fill.base;
  }
  return out;
}

const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

function clothes(a, { uniform, slotOf, wardrobeBase }) {
  const c = {};
  const put = (slot, color) => {
    if (!isHex(color)) return;
    if (slot === "full") { c.top ??= color; c.bottom ??= color; }
    if (slot === "upper") c.top ??= color;
    if (slot === "lower") c.bottom ??= color;
    if (slot === "footwear") c.shoes ??= color;
  };
  if (!uniform && a.wardrobe) {
    const worn = (s) => a.wardrobe[s]?.id && (a.wardrobe[s].main ?? wardrobeBase?.[a.wardrobe[s].id]);
    // the outer layer hides the top; a dress replaces top and bottom (sprite.js wardrobeLayers)
    put("upper", worn("outer"));
    put("full", worn("dress"));
    put("upper", worn("top"));
    put("lower", worn("bottom") || worn("legwear"));
    put("footwear", worn("shoes") || worn("footwear"));
  } else {
    for (const o of uniform ?? a.outfit ?? []) {
      const id = String(o.id).split(":")[0];
      put(slotOf?.(id) ?? slotFromId(id), o.main);
    }
  }
  return { ...DEFAULT_CLOTHES, ...c };
}

/**
 * Saved avatar to { build, skin, hair, hairStyle, eyes, top, bottom, shoes, scale }.
 * opts.uniform: outfit items that replace the player's own (UNIFORMS[job] from avatar/index.js, on shift).
 * opts.slotOf: (garmentId) => slot, normally GARMENT_BY_ID.get(id)?.slot; id patterns are used without it.
 * opts.wardrobeBase: wardrobeBaseColors(index), for wardrobe items the player never recolored.
 * A missing or partial avatar gets the 2D default for whatever it lacks.
 */
export function playerLook(avatar, opts = {}) {
  const a = avatar ?? DEFAULT_APPEARANCE;
  const masc = String(a.body?.base ?? DEFAULT_APPEARANCE.body.base).startsWith("masculine");
  const filled = { ...DEFAULT_APPEARANCE, ...a, skin: { ...DEFAULT_APPEARANCE.skin, ...a.skin } };
  return {
    build: masc ? "a" : "b",
    skin: colorOf.skin(filled),
    hair: colorOf.hair(a.hair?.color ?? DEFAULT_APPEARANCE.hair.color),
    hairStyle: hairMesh(styleOf(a), { masc }),
    eyes: colorOf.eye(a.face?.eyeColor ?? DEFAULT_APPEARANCE.face.eyeColor),
    ...clothes(avatar ? a : DEFAULT_APPEARANCE, opts),
    scale: HEIGHT_SCALE[a.body?.height ?? 2] ?? 1,
  };
}

/** Spawn the player's body. Returns the person.js instance plus the look used. */
export async function spawnPlayerAvatar(scene, avatar, { uniform, slotOf, wardrobeBase, name = "player", lightDir } = {}) {
  const { spawnPerson } = await import("./person.js");
  const look = playerLook(avatar, { uniform, slotOf, wardrobeBase });
  const person = await spawnPerson(scene, look, { name, lightDir });
  person.root.scaling.scaleInPlace(look.scale);   // multiply: the loader's root already carries the handedness flip
  return Object.assign(person, { look });
}
