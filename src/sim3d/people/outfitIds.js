// outfitIds.js: the player outfits by id, with no Babylon in it (the life rules and node checks read it).
// BASE_OUTFITS are built into the player model, in tools/blender/outfits.json order: bit k of the model's
// second UV says outfit k covers that skin. MORE_OUTFITS each load from their own file (playerOutfit.js).

export const BASE_OUTFITS = ["breton", "hoodie", "tshirtjeans", "tankcargoq", "sweater", "bizcasual", "pinkdress", "polkadress", "flannel", "scrubsteal", "emsuniform"];

// The order of tools/blender/outfits_more.json, which is the bit order of the hide2 mask
// (src/scripts/verifyPlayerOutfit.mjs checks the two agree).
// The ones in the player model's "hide2" mask, which is full at 48: add nothing here.
const MASKED_OUTFITS = [
  ["aodaipink", "Pink ao dai"], ["baggyshirt", "Baggy shirt and leggings"], ["bardot", "Bardot top and jeans"],
  ["bikini", "Bikini"], ["blazer", "Blazer and slacks"], ["blazerdress", "Blazer and black dress"],
  ["blazerskirt", "Blazer and skirt"], ["cheongsam", "Cheongsam"], ["cheongsampink", "Pink cheongsam"],
  ["croptee", "Crop tee and mom jeans"], ["deepvtee", "V-neck tee and jeans"], ["denimmini", "Denim jacket and mini skirt"],
  ["denimpinafore", "Denim pinafore"], ["denimskirt", "Denim skirt"], ["denimskirt2", "Denim skirt (white top)"],
  ["dungarees", "Short dungarees"], ["emsclassb", "EMS Class B"], ["fitsweater", "Fitted sweater and jeans"],
  ["flaredskirt", "Sweater and floral skirt"], ["floralwrapq", "Floral wrap dress"], ["frillydress", "Frilly lace dress"],
  ["gothlolita", "Gothic lolita"], ["gothstreet", "Goth streetwear"], ["greenwrap", "Green wrap dress"],
  ["halterdress", "Green halter dress"], ["lifeguard", "Lifeguard"], ["lifeguardjacket", "Lifeguard jacket"],
  ["loosetee", "Loose tee and jeans"], ["pajamas", "Pajamas"], ["pajamasbraid", "Pajamas"],
  ["pleatskirt", "Tee and pleated skirt"], ["scrubs", "Scrubs"], ["scrubsprint", "Printed scrubs"],
  ["shouldertop", "Off-shoulder sweater and jeans"], ["sleevelessturtle", "Sleeveless turtleneck"],
  ["sportyshorts", "Hoodie and running shorts"], ["tattoodenim", "Denim skirt"], ["teeshorts", "Tee and shorts"],
  ["tornshorts", "Knotted tee and torn shorts"], ["turnoutq", "Fire turnout gear"], ["volleyball", "Volleyball kit"],
  ["workout", "Workout clothes"], ["wrapskirt", "Cardigan and wrap skirt"], ["yukata", "Yukata"],
];
// Each of these files carries its own cover mask ("cover": "file" in outfits_more.json), so an outfit is added
// with its two .glb files, a spec entry and a line here, and the player model is left alone. New ones go here.
export const CARRIED_OUTFITS = [
  ["doctor", "Doctor's coat"], ["doctorq", "Doctor's coat (teal scrubs)"], ["nurse", "Nurse scrubs"],
  ["flightsuit", "Flight suit"], ["hivis", "Hi-vis jacket"], ["wildland", "Wildland firefighter"],
  ["chefedit", "Chef whites"], ["workshirt", "Work shirt and cargos"],
  ["parka", "Winter parka"], ["parkaq", "Long winter parka"], ["raincoat", "Raincoat"], ["raincoatq", "Long raincoat"],
  ["leather", "Leather jacket"], ["patrolq", "Police uniform"], ["emscrop", "EMS polo, cropped"],
  ["pencilskirt", "Blouse and pencil skirt"], ["teedress", "T-shirt dress"], ["aodaibrocade", "Brocade ao dai"],
  ["aodaifloral", "Floral ao dai"], ["gothicdress", "Gothic dress"], ["sportyskirt", "Sports top, skirt and jacket"],
  ["sportsset", "Sports bra and shorts"], ["rave", "Festival outfit"], ["scrubshijab", "Scrubs with hijab"],
];
export const MORE_OUTFITS = [...MASKED_OUTFITS, ...CARRIED_OUTFITS];
export const CARRIED = new Set(CARRIED_OUTFITS.map(([id]) => id));
export const MORE_INDEX = new Map(MORE_OUTFITS.map(([id], j) => [id, j]));
// The same clothes under a second 2D id (a hair or tattoo variant): left out of the picker.
export const SAME_AS = { pajamasbraid: "pajamas", tattoodenim: "denimskirt" };

/** Is outfit index j set in a hide2 mask value (u, v)? */
export function coversMore(u, v, j) {
  return j < 24 ? (Math.round(u) >> j) & 1 : (Math.round(v) >> (j - 24)) & 1;
}

/** Outfits that cover the hair ("hidesHair" in outfits_more.json): the hair is not drawn with them on. */
export const HIDES_HAIR = new Set(["scrubshijab"]);

/** A carried cover mask (base64, one bit per vertex) as a test of vertex i. */
export function coverBits(b64) {
  const bytes = atob(b64);
  return (i) => (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1;
}

/** Is this a 3D outfit at all? */
export const hasOutfit3d = (id) => BASE_OUTFITS.includes(id) || MORE_INDEX.has(id);

/**
 * Re-point skin weights from one skeleton's bone indices to another's, matched by bone name.
 * src and dst are lists of { name, index } (index: the matrix slot vertices name). Unknown bones go to slot 0
 * with their weight dropped by the caller's renormalization (none are expected: both files share one rig).
 */
export function boneRemap(src, dst) {
  const byName = new Map(dst.map((b) => [b.name, b.index]));
  const map = [];
  for (const b of src) map[b.index] = byName.get(b.name) ?? -1;
  return map;
}
