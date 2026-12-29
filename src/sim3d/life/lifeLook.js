// lifeLook.js: what the player's 3D body wears in Zero-To-Hero. Pure: no scene, no Babylon.
// The save keeps its own 3D character (g.avatar.look3d: build, height, sliders, skin, hair, a chosen outfit),
// made on the character screen the first time the save is played in 3D. Off duty the body wears the 2D
// wardrobe's outfit (g.avatar.wardrobe, campaign/clothing.js) when that outfit has a 3D model; on shift it
// wears the job's uniform, the nearest 3D outfit to avatar/index.js UNIFORMS (or to the job, where 2D has none).
import { JOBS } from "../../campaign/life.js";
import { hasOutfit3d } from "../people/outfitIds.js";
import { hasAccessory3d } from "../people/accessoryShapes.js";
import { outfitKey } from "../../campaign/clothing.js";

// UNIFORMS keys (JOBS[id].uniform) to 3D outfits.
export const UNIFORM_3D = {
  patrol: "emsclassb", cprInstructor: "emsclassb", eventMedic: "emsclassb", dispatcher: "emsclassb",
  edTech: "scrubs", ift: "emsuniform", ems911: "emsuniform", medic: "emsuniform",
  // Jobs whose 2D uniform is not drawn yet (the 2D body wears its own clothes there).
  cna: "scrubs", explorer: "turnoutq", volunteerFire: "turnoutq", ranger: "emsclassb", campMedic: "emsclassb", skiPatrol: "emsclassb",
};
// Jobs with no 2D uniform that still have work clothes in 3D.
export const JOB_3D = { lifeguard: "lifeguard" };

// The wardrobe slot that says the most about the outfit comes first: a dress, the outer layer, the top.
const SLOTS = ["dress", "outer", "top", "bottom", "underwear"];

/** The 3D outfit for the worn 2D wardrobe, or null when nothing worn has one. */
export function outfitFromWardrobe(wardrobe) {
  for (const slot of SLOTS) {
    const id = wardrobe?.[slot]?.id;
    if (!id) continue;
    const outfit = String(id).split(":")[0].replace(/__inner$/, "");
    if (outfit === "underwear") continue;
    if (hasOutfit3d(outfit)) return outfit;
  }
  return null;
}

// Jewelry and legwear the 2D wardrobe wears, one a slot; on shift only what a crew keeps on with a uniform.
const ACC_SLOTS = ["legwear", "acc_head", "acc_face", "acc_ears", "acc_neck", "acc_wrists", "acc_waist", "acc_navel", "acc_bag"];
const ON_DUTY = new Set(["acc_rectglasses", "acc_roundglasses", "acc_studs", "acc_watch"]);

/** [{ id, color }] for the worn wardrobe's accessories and legwear that have a 3D model. */
export function accessoriesFromWardrobe(wardrobe, { onShift = false } = {}) {
  return ACC_SLOTS.flatMap((slot) => {
    const item = wardrobe?.[slot];
    if (!item?.id) return [];
    const id = outfitKey(item.id);
    if (!hasAccessory3d(id) || (onShift && !ON_DUTY.has(id))) return [];
    return [/^#[0-9a-f]{6}$/i.test(item.main ?? "") ? { id, color: item.main } : { id }];
  });
}

/** The job's work clothes in 3D, or null (wear your own). */
export function uniformFor(jobId) {
  const job = JOBS[jobId];
  if (!job) return null;
  return (job.uniform && UNIFORM_3D[job.uniform]) || JOB_3D[jobId] || null;
}

/** The look to wear now. fallback: the browser's default look, for a save with none of its own yet. */
export function lifeLook(g, fallback) {
  const base = { ...fallback, ...(g?.avatar?.look3d ?? {}) };
  const shift = g?.life?.onShift?.jobId;
  const outfit = (shift && uniformFor(shift)) || outfitFromWardrobe(g?.avatar?.wardrobe) || base.outfit;
  return { ...base, outfit, accessories: accessoriesFromWardrobe(g?.avatar?.wardrobe, { onShift: !!shift }) };
}

/** g with its 3D character set (a new object; the avatar is kept, or the given 2D one is used). */
export function withLook3d(g, look, newAvatar = () => ({})) {
  return { ...g, avatar: { ...(g.avatar ?? newAvatar()), look3d: look } };
}

/**
 * The save's avatar for a character made in 3D: the look itself, and a 2D portrait that goes with the
 * body chosen (the illustrated screens still draw it). The wardrobe belongs to the first body's
 * drawings only (avatar/index.js newAvatar), so it comes and goes with it.
 */
export function characterAvatar(avatar, look, { familyForBody, starterWardrobe }) {
  const masc = look.body === "m";
  const base = masc ? "masculine" : "standard";
  const sprite = familyForBody(base);
  const next = { ...avatar, body: { ...avatar.body, base }, sprite, look3d: look };
  if (sprite === "medic") next.wardrobe = avatar.wardrobe ?? starterWardrobe();
  else delete next.wardrobe;
  return next;
}
