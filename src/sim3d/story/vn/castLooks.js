// castLooks.js: fixed faces and outfits for every named person in the story. Pure data, no
// Babylon and no protected physiology. Keys are the campaign CAST ids; the first name and full
// name of each person resolve to the same look, so a line that says "Dana" and a beat that says
// "dana" dress alike. Unknown names still get a stable look from their own name in cast.js.

/** A fixed look per named person: face, hair and outfit chosen once, not drawn at play time. */
export const CAST_LOOKS = {
  dana: { body: "f", hair: "ponytail", hairColor: "#3A261E", skin: "#E2BB9E", eyes: "#4C8A6A", outfit: "emsclassb" },
  priya: { body: "f", hair: "braid", hairColor: "#141012", skin: "#9C6B4A", eyes: "#3A2A20", outfit: "emsclassb" },
  marcus: { body: "m", hair: "pixie", hairColor: "#141012", skin: "#6E4A33", eyes: "#3A2A20", outfit: "emsclassb" },
  yolanda: { body: "f", hair: "halfup", hairColor: "#C9A46A", skin: "#C4946F", eyes: "#6A4A2E", outfit: "sweater" },
  harper: { body: "f", hair: "bob", hairColor: "#6B4330", skin: "#F3DCCB", eyes: "#3F6FA8", outfit: "hoodie" },
  renee: { body: "f", hair: "messybun", hairColor: "#3A261E", skin: "#E2BB9E", eyes: "#3A2A20", outfit: "emsclassb" },
  nathan: { body: "m", hair: "shaggy", hairColor: "#6B4330", skin: "#C4946F", eyes: "#6A4A2E", outfit: "flannel" },
  leo: { body: "m", hair: "pixie", hairColor: "#141012", skin: "#9C6B4A", eyes: "#3A2A20", outfit: "emsclassb" },
  jenna: { body: "f", hair: "longstraight", hairColor: "#C9A46A", skin: "#F3DCCB", eyes: "#4C8A6A", outfit: "breton" },
  sal: { body: "m", hair: "pixie", hairColor: "#141012", skin: "#C4946F", eyes: "#3A2A20", outfit: "tshirtjeans" },
  bea: { body: "f", hair: "messybun", hairColor: "#C9A46A", skin: "#6E4A33", eyes: "#3A2A20", outfit: "sweater" },
  theo: { body: "m", hair: "shaggy", hairColor: "#3A261E", skin: "#E2BB9E", eyes: "#3F6FA8", outfit: "hoodie" },
  gus: { body: "m", hair: "pixie", hairColor: "#C9A46A", skin: "#6E4A33", eyes: "#3A2A20", outfit: "flannel" },
  maya: { body: "f", hair: "ponytail", hairColor: "#141012", skin: "#9C6B4A", eyes: "#3A2A20", outfit: "breton" },
  kit: { body: "f", hair: "braid", hairColor: "#3A261E", skin: "#E2BB9E", eyes: "#6A4A2E", outfit: "sweater" },
  ames: { body: "m", hair: "shaggy", hairColor: "#C9A46A", skin: "#F3DCCB", eyes: "#3F6FA8", outfit: "flannel" },
  // People named in the opening scenes who are not campaign cast members.
  collapsed_man: { body: "m", hair: "pixie", hairColor: "#3A261E", skin: "#C4946F", eyes: "#3A2A20", outfit: "hoodie" },
  student: { body: "f", hair: "ponytail", hairColor: "#6B4330", skin: "#F3DCCB", eyes: "#4C8A6A", outfit: "tshirtjeans" },
  student_two: { body: "m", hair: "shaggy", hairColor: "#141012", skin: "#9C6B4A", eyes: "#3A2A20", outfit: "hoodie" },
  instructor: { body: "f", hair: "ponytail", hairColor: "#3A261E", skin: "#E2BB9E", eyes: "#4C8A6A", outfit: "emsclassb" },
};

/** NPC body look (people/person.js) for the same fixed cast entry. */
export function npcLookFor(key) {
  const l = CAST_LOOKS[String(key ?? "").toLowerCase()];
  if (!l) return null;
  const style = l.hair === "pixie" || l.hair === "shaggy" ? "Hair_Short"
    : l.hair === "bob" ? "Hair_Bob"
      : l.hair === "ponytail" || l.hair === "braid" ? "Hair_Pony" : "Hair_Long";
  const ems = l.outfit === "emsclassb";
  return { build: l.body === "f" ? "b" : "a", skin: l.skin, hair: l.hairColor, hairStyle: style, eyes: l.eyes,
    top: ems ? "#26344F" : "#5B7FA6", bottom: ems ? "#1F2A40" : "#3A4150", shoes: "#2A2A2E", role: ems ? "ems" : undefined };
}

const BY_NAME = { dana: "dana", "dana reyes": "dana", sal: "sal", "sal moreno": "sal", bea: "bea", beatrice: "bea",
  "beatrice okafor": "bea", priya: "priya", "priya anand": "priya", marcus: "marcus", "marcus webb": "marcus",
  yolanda: "yolanda", "yolanda briggs": "yolanda", harper: "harper", "harper nakamura": "harper", renee: "renee",
  "renee fischer": "renee", nathan: "nathan", "nathan cole": "nathan", leo: "leo", "leo bautista": "leo",
  jenna: "jenna", "jenna whitfield": "jenna", theo: "theo", "theo lin": "theo", gus: "gus", "gus halvorsen": "gus",
  maya: "maya", "maya ortiz": "maya", kit: "kit", "kit ramsey": "kit", ames: "ames", "dr. ames": "ames",
  "collapsed man": "collapsed_man", "man in work jacket": "collapsed_man", student: "student", "student two": "student_two" };

/** The fixed look for a cast id, name or speaker label, or null when this person is not named. */
export function fixedLookFor(member) {
  const keys = [member?.id, member?.cast, member?.key, member?.name].filter((v) => typeof v === "string");
  for (const raw of keys) {
    const k = raw.trim().toLowerCase();
    const hit = CAST_LOOKS[k] ?? CAST_LOOKS[BY_NAME[k]] ?? CAST_LOOKS[BY_NAME[k.split(/\s+/)[0]]];
    if (hit) return { ...hit, shapes: {} , height: 1 };
  }
  return null;
}

export const CAST_LOOK_KEYS = Object.keys(CAST_LOOKS);
