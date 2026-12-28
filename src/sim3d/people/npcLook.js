// npcLook.js: which of the built people (public/models/npc_*.glb, tools/blender/npc.py) a look gets, and the
// colors that go over its textures. Pure, so node can check it; person.js loads and dresses them.
// Build "a" is the male body, "b" the female one.

export const CIVILIANS = { m: ["m1", "m2", "m3", "m4", "m5", "m6"], f: ["f1", "f2", "f3", "f4", "f5", "f6"] };
// Who dresses for a job. "staff" is a shop's own shirt: the tee and jeans with the top colored.
export const ROLES = ["ems", "scrubs", "doctor", "police", "office"];
export const HAIR_FILES = { Hair_Short: "short", Hair_Bob: "bob", Hair_Pony: "pony", Hair_Long: "long" };

// The skin textures are light; these go over them, in the order of person.js SKIN_TONES. Greyer than
// the character screen's tints (ui/customize.js), which read orange in daylight. [G] by eye.
export const NPC_SKIN = ["#FFFFFF", "#F2E6DF", "#E0CCC0", "#C0A597", "#978074", "#6E5A52"];
const FAIR_HAIR = new Set(["#8A6A48", "#C9A76E"]);
const DARK_HAIR = "#1E1A1A";

/** A number from what a look already draws, so the same seed gives the same person without a new draw. */
function hash(look) {
  const s = [look.build, look.skin, look.hair, look.hairStyle, look.eyes, look.top, look.bottom, look.shoes].join("|");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const dim = (hex, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

/** Skin and hair colors for any skinned person, from a look. */
export function tintFor(look, skinTones) {
  const tone = skinTones.indexOf(look.skin);
  let hair = look.hair ?? "#3A2A24";
  if (tone >= 3 && FAIR_HAIR.has(hair)) hair = DARK_HAIR; // fair hair on a dark complexion reads as a wig
  return { skin: tone >= 0 ? NPC_SKIN[tone] : "#FFFFFF", hair, brows: dim(hair, 0.7) };
}

/**
 * look: a person.js look, with an optional role (ROLES or "staff"); anyone else is a civilian.
 * Returns { model, hair (file name, or null), tint: { skin, hair, brows, shoes, top } }.
 */
export function npcFor(look, skinTones) {
  const sex = look.build === "b" ? "f" : "m";
  const list = CIVILIANS[sex];
  const model = ROLES.includes(look.role) ? `npc_${sex}_${look.role}`
    : look.role === "staff" ? `npc_${sex}1` : `npc_${list[hash(look) % list.length]}`;
  const style = HAIR_FILES[look.hairStyle ?? "Hair_Short"];
  return {
    model,
    hair: style ? `npc_hair_${sex}_${style}` : null,
    tint: { ...tintFor(look, skinTones), shoes: look.shoes ?? "#2A2A2E", top: look.topTint ?? null },
  };
}
