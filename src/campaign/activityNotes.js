// A short account of what happened during a long hub activity (class, ED observation, a shift, study...).
// Pure: no imports, no Math.random, no Date. The same activity on the same day and hour always reads the same;
// a different day reads differently (seeded hash of day + hour + activity).
// Lines say what happened and nothing more: no rewards, stats, numbers or promised effects, and no patient cases
// or emergencies (an activity that produced a call already has its own content).

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// mulberry32 on the hashed seed: a small deterministic stream for the shuffle below
function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const POOLS = {
  class: [
    "The instructor runs long and nobody minds.",
    "You take more notes than you will ever read.",
    "Someone asks the question you were too embarrassed to ask.",
    "Half the room is watching the clock by the end.",
    "You get partnered with a classmate you had not talked to before.",
    "The slides move faster than your pen.",
    "A side story from the instructor sticks with you better than the lecture does.",
  ],
  edObserve: [
    "Nobody has time to explain much, so you watch and stay out of the way.",
    "A nurse lets you stand in on triage for a while.",
    "A tech shows you how the rooms are turned over between patients.",
    "You spend a good part of the time just learning where everything is kept.",
    "The waiting room fills and empties and fills again.",
    "You keep a running list of words to look up later.",
    "A physician asks if you are a student, then goes straight back to work.",
  ],
  study: [
    "You reread the same paragraph until it finally lands.",
    "The flashcards split into a pile you know and a pile you don't yet.",
    "A chapter that looked short isn't.",
    "You quiz yourself out loud and feel a little silly about it.",
    "You draw the heart from memory and check it against the book.",
    "Your attention wanders, and you drag it back.",
  ],
  laundry: [
    "The dryer needs a second run, like always.",
    "Somebody left a single sock in the washer before you.",
    "You fold everything on the bed while the next load spins.",
    "A neighbor waits for your machine with a full basket.",
    "You find a receipt in a pocket that went through the wash.",
  ],
  shift: [
    "The first hour drags. After that the work finds a rhythm.",
    "A coworker shows you a faster way to do something you had been doing the slow way.",
    "You actually get to sit down for your break.",
    "Most of the shift is the same few tasks, over and over.",
    "The last shift left a mess, and you clean it up before anything else.",
    "The supervisor walks through once and keeps going.",
    "By the end your feet ache.",
    "You hand off to the next person and head out.",
  ],
  // an on-call shift that ended with no calls
  quietShift: [
    "The radio stays quiet for hours.",
    "You check the bag again because there is nothing else to do.",
    "You restock what the last crew used and wipe down the equipment.",
    "Someone puts on a movie and nobody gets to the end of it.",
    "Every time a phone buzzes, everyone looks up.",
    "You go over the protocols in your head and wait.",
  ],
  // anything without its own pool: true of any way to spend a couple of hours
  generic: [
    "The time goes faster than you expected.",
    "You lose track of the clock for a while.",
    "Your phone stays in your pocket most of the time.",
    "Your mind keeps drifting to the rest of the week.",
    "You check the time once and are surprised how late it is.",
  ],
};

const STUDY = new Set(["study", "readText", "coffeeStudy", "studyGroup"]);

function poolFor(activity, quiet) {
  const a = String(activity || "");
  if (a.startsWith("shift:")) return quiet ? POOLS.quietShift : POOLS.shift;
  if (a === "class" || a === "edObserve" || a === "laundry") return POOLS[a];
  if (STUDY.has(a)) return POOLS.study;
  return POOLS.generic;
}

/**
 * 2 or 3 distinct lines for an activity of `hours` starting at `day`/`hour`, or [] under 2 hours.
 * `activity` is an activity id, "class", or "shift:<jobId>"; `quiet` marks an on-call shift with no calls.
 */
export function activityNotes({ activity, day, hour, hours, quiet = false } = {}) {
  if (!(hours >= 2)) return [];
  const pool = poolFor(activity, quiet);
  const rnd = stream(hash(`${activity}|${day}|${hour}|${quiet ? "q" : ""}`));
  const order = pool.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const count = rnd() < 0.5 ? 2 : 3;
  return order.slice(0, count).map((i) => pool[i]);
}

/** Append the notes to g.life.log, stamped with the start day/hour. Returns a new g; the input is not touched. */
export function logActivityNotes(g, opts) {
  const lines = activityNotes(opts);
  if (!lines.length) return g;
  const entries = lines.map((text) => ({ day: opts.day, hour: opts.hour, text }));
  return { ...g, life: { ...g.life, log: [...(g.life.log || []), ...entries] } };
}
