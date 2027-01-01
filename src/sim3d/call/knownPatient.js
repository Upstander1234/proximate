// knownPatient.js: sometimes the patient on a call is somebody the player knows from class, work
// or their street. Pure text only. The relation is picked from the call's own existing data (case
// key, age, sex and who else is there), never from physiology, and it changes no condition or vital.
// The patient stays the same patient; the call only gains a line or two about knowing the player.

const RELATIONS = [
  {
    id: "classmate", label: "classmate", from: "class",
    card: "You know them from class.",
    greet: "Wait, I know you. We had class together.",
    awkward: "This is awkward. I did not want anyone from class to see me like this.",
    relief: "I'm glad it's you. I did not want a stranger here.",
    followNarr: "It is awkward to see someone you know from class on a call like this.",
  },
  {
    id: "coworker", label: "coworker", from: "work",
    card: "You know them from work.",
    greet: "Wait, I know you. We work together.",
    awkward: "This is awkward. I did not want anyone from work to see me like this.",
    relief: "I'm glad it's you. I did not want a stranger here.",
    followNarr: "It is awkward to see someone you know from work on a call like this.",
  },
  {
    id: "neighbor", label: "neighbor", from: "your street",
    card: "You know them from your street.",
    greet: "Wait, I know you. You live on my street.",
    awkward: "This is awkward. I did not want a neighbor to see me like this.",
    relief: "I'm glad it's you. I did not want a stranger here.",
    followNarr: "It is awkward to see someone you know from your street on a call like this.",
  },
];

const hash = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/**
 * The known-person relation for this call, or null when this call is to a stranger.
 * Same call data always gives the same answer. Only about one call in three is someone the
 * player knows, so the case can still play exactly as it always does.
 */
export function knownPatientFor({ key = "", age = null, sex = "", bystander = null, name = "" } = {}) {
  const label = typeof bystander === "string" ? bystander : bystander?.label ?? "";
  const source = [key, age ?? "", sex ?? "", label].join("|");
  const seed = hash(source);
  if (seed % 3 !== 0) return null;
  const rel = RELATIONS[Math.floor(seed / 3) % RELATIONS.length];
  const tone = Math.floor(seed / 9) % 2 ? "awkward" : "relief";
  const who = String(name ?? "").trim();
  const them = who || "them";
  return {
    id: rel.id,
    label: rel.label,
    from: rel.from,
    card: rel.card,
    greet: rel.greet,
    follow: tone === "awkward" ? rel.awkward : rel.relief,
    followNarr: rel.followNarr,
    tone,
    seen: `You recognise ${them} from ${rel.from}.`,
    review: `You knew ${them} from ${rel.from}.`,
  };
}

export const KNOWN_RELATIONS = RELATIONS.map((r) => r.id);
