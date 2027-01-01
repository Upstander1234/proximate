// cast.js: who stands in a 3D story scene. Pure (no Babylon, no DOM). Entries are what the screen
// reports: { speakers, current } from its dialogue box and { sprite } from each character picture.
// A screen that knows its speakers (the week screen's events) adds known: { name: { gender, role } }.

// Voices with no body in the room: the radio, a video on the laptop, the player. Rook is a dog (no model).
const UNSEEN = /^(you|me|rook|radio|dispatch|dispatcher|phone|text|pa|announcer|video|patient)$|^jason \(|\bradio\b/i;
// Roles that are at work when the story meets them, so they wear the uniform.
const UNIFORMED = /patrol|supervisor|partner|crew|captain|chief|officer|emr\b|emt\b|paramedic|preceptor/i;
import { fixedLookFor } from "./castLooks.js";
export const MAX_PEOPLE = 3;

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** The save's relationship a speaker name belongs to (speakers are mostly first names), or null. */
export function relationshipFor(save, speaker) {
  const want = speaker.trim().toLowerCase();
  return Object.values(save?.relationships ?? {}).find((r) => {
    const name = (r?.name ?? "").toLowerCase();
    return name && (name === want || name.split(" ")[0] === want);
  }) ?? null;
}

/** Gender and role from a portrait path (…/portraits/<role>_<gender>_<nn>.png). */
export function fromPortrait(src) {
  const m = /\/portraits\/([a-z_]+?)_(male|female|nonbinary)_\d+\.png/.exec(src ?? "");
  return m ? { role: m[1].replace(/_/g, " "), gender: m[2] } : null;
}

const person = (key, name, gender, role = "") =>
  ({ key, name, gender, seed: hash(key), uniform: UNIFORMED.test(role) && !/classmate|student/i.test(role) });

export function castFor(entries, save) {
  const me = String(save?.playerFirst ?? "").toLowerCase();
  const sprites = entries.map((e) => fromPortrait(e.sprite)).filter(Boolean);
  const speakers = [...new Set(entries.flatMap((e) => e.speakers ?? []))]
    .filter((s) => typeof s === "string" && !UNSEEN.test(s.trim()) && s.trim().toLowerCase() !== me);
  const talking = entries.map((e) => e.current).find(Boolean) ?? null;
  const cast = speakers.length
    ? speakers.map((name) => {
        const rel = relationshipFor(save, name);
        const known = entries.find((e) => e.known?.[name])?.known[name];
        return person(name, name, rel?.gender ?? known?.gender ?? (hash(name) % 2 ? "female" : "male"), rel?.role ?? known?.role ?? name);
      })
    : sprites.map((s, i) => person(`${s.role}_${s.gender}_${i}`, null, s.gender, s.role));
  return cast.slice(0, MAX_PEOPLE).map((p) => ({ ...p, talking: p.name != null && p.name === talking }));
}

const HAIR = { f: ["braid", "ponytail", "halfup", "bob", "longstraight", "longwavy", "messybun"], m: ["pixie", "shaggy"] };
const CASUAL = ["tshirtjeans", "breton", "hoodie", "sweater", "flannel"];
const HAIR_COLORS = ["#141012", "#3A261E", "#6B4330", "#A9562F", "#C9A46A"];
const SKIN = ["#FFFFFF", "#F3DCCB", "#E2BB9E", "#C4946F", "#9C6B4A", "#6E4A33"];
const EYES = ["#4C8A6A", "#3F6FA8", "#6A4A2E", "#3A2A20"];

/** What a member of the cast looks like on the player body (ui/customize.js look shape). The same name, the same face. */
export function lookFor({ seed, gender, uniform, key, name, id, cast }) {
  // Named story people dress and look the same every time, from their own fixed details.
  const fixed = fixedLookFor({ seed, key, name, id, cast });
  if (fixed) return fixed;
  const pick = (list, salt) => list[hash(`${seed}:${salt}`) % list.length];
  const body = gender === "female" ? "f" : gender === "male" ? "m" : pick(["f", "m"], "body");
  const hair = pick(HAIR[body], "hair");
  // One color per style: two people with the same style share its material (vnStage.js).
  return { body, hair, hairColor: HAIR_COLORS[hash(`${body}:${hair}`) % HAIR_COLORS.length], skin: pick(SKIN, "skin"),
    eyes: pick(EYES, "eyes"), outfit: uniform ? "emsclassb" : pick(CASUAL, "outfit"), height: 1, shapes: {} };
}
