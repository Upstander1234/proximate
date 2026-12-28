// partnerRoster.js: the partners a shift can be worked with, picked on the 3D start menu.
// Plain data in partnerTraits.js's own fields (the ones fleet.js's genPersonStats draws), so a mod
// or another platform can add a partner here without touching the menu or the call. No renderer.
import { taskSecs, volunteerGapS } from "./partnerTraits.js";

export const PARTNER_KEY = "proximate_partner";

export const PARTNERS = Object.freeze([
  // Sam is who every shift had before there was a choice: the same traits the default seed drew.
  { id: "sam", name: "Sam", voice: "male", look: { build: "b", hairStyle: "Hair_Pony" },
    person: { fatigue: 8, morale: 87, baseSkill: 78, yearsExp: 13 } },
  { id: "mateo", name: "Mateo", voice: "male", look: { build: "a", hairStyle: "Hair_Short", hair: "#1E1A1A", skin: "#B97F57" },
    person: { fatigue: 10, morale: 90, baseSkill: 65, yearsExp: 3 } },
  { id: "ama", name: "Ama", voice: "female", look: { build: "b", hairStyle: "Hair_Bob", hair: "#1E1A1A", skin: "#6A4029" },
    person: { fatigue: 4, morale: 98, baseSkill: 48, yearsExp: 1 } },
]);

/** The partner with this id, or null. */
export const partnerById = (id) => PARTNERS.find((p) => p.id === id) ?? null;

export function savedPartnerId() {
  try { return partnerById(localStorage.getItem(PARTNER_KEY))?.id ?? PARTNERS[0].id; }
  catch { return PARTNERS[0].id; }
}

export function savePartnerId(id) {
  try { localStorage.setItem(PARTNER_KEY, id); } catch { /* storage unavailable */ }
}

/** What a player can know about them before the shift, read off the same traits the call runs on. */
export function partnerNotes({ person }) {
  const yrs = person.yearsExp, pace = taskSecs(100, person), gap = volunteerGapS(person);
  return [
    `${yrs} ${yrs === 1 ? "year" : "years"} on the job`,
    pace < 95 ? "Quick hands" : pace > 105 ? "Still slow with the kit" : "Steady pace",
    gap < 75 ? "Speaks up early" : gap > 120 ? "Mostly waits to be told" : "Speaks up now and then",
  ];
}
