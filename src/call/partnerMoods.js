// partnerMoods.js: who the partner is between calls. A small set of habits and pet peeves, and a
// mood carried from call to call. Pure plain state: no patient, no renderer, no engine import.
// The partner rules take a plain trait and mood input, so node can reproduce every line.
//
// Mood is a score from -3 to 3. A good call lifts it, a loss or a refusal lowers it, and it drifts
// toward steady one step at a time between shifts. Text is short, has no em dashes, and never
// mentions a patient or a reading: this file only knows the partner's own day.
export const PARTNER_MOOD_VERSION = 1;
export const TRAIT_IDS = Object.freeze(["coffee", "tidyKit", "radioVolume", "seat", "paperwork", "rushed"]);
export const TRAIT_NAMES = Object.freeze({
  coffee: "coffee", tidyKit: "tidy kit", radioVolume: "radio volume", seat: "the seat",
  paperwork: "paperwork", rushed: "being rushed",
});

export const HABIT_LINES = Object.freeze({
  coffee: ["I need a coffee before the tones drop.", "The pot at the station is always empty by noon."],
  tidyKit: ["I like the bags squared away before we roll.", "A tidy kit makes a fast call faster."],
  radioVolume: ["I keep the radio low until we are rolling.", "That radio is louder than the siren."],
  seat: ["The passenger seat never sits right for me.", "I have my seat set. Do not change it."],
  paperwork: ["I finish the chart before the next cup.", "Paperwork waits for nobody, but it waits for me."],
  rushed: ["I like a call done right, not done fast.", "Rushing turns a small job into two."],
});

export const PEEVE_LINES = Object.freeze({
  tidyKit: { mild: "The trauma bag is still loose back there.", sharp: "Strap the kit down. I am not fishing it off the floor." },
  radioVolume: { mild: "I can answer the radio, you know.", sharp: "You keep keying my radio. Let me take the calls." },
  seat: { mild: "Someone moved my seat back.", sharp: "That seat is mine. Stop moving it." },
  paperwork: { mild: "The chart is not done yet.", sharp: "I am not writing your chart for you." },
  rushed: { mild: "Easy. I am going as fast as I can.", sharp: "Stop rushing me. It makes me sloppy." },
  coffee: { mild: "I still have not had my coffee.", sharp: "You drank my coffee. I know it was you." },
});

export const MOOD_LINES = Object.freeze({
  good: ["Good call yesterday. I am ready for the next one.", "Good shift so far. Let us keep it that way."],
  steady: ["Quiet for now. I will take quiet.", "Another day, another call.", "I wonder what dispatch has for us."],
  bad: ["That last call is still sitting with me.", "I need a minute before the next one.", "I am not in the mood for a mess today."],
});

/** What each end-of-call event does to the mood score. */
export const MOOD_EVENTS = Object.freeze({ save: 2, calm: 1, loss: -2, refusal: -1, roughPartner: -1, ignored: -1 });
export const MOOD_SHIFT_DRIFT = 0.25;
export const MOOD_BAD_AT = -2, MOOD_GOOD_AT = 2;

/** Events that describe what happened on one call, for the mood drift. */
export function moodEventsForCall({ outcome = "calm", rough = false, ignored = false } = {}) {
  const out = [];
  if (outcome && outcome in MOOD_EVENTS) out.push(outcome);
  if (rough) out.push("roughPartner");
  if (ignored) out.push("ignored");
  return out;
}

function rngFrom(seed) {
  let a = (Number(seed) || 0) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const copy = (v) => JSON.parse(JSON.stringify(v));
const pick = (list, rng) => list[Math.min(list.length - 1, Math.max(0, Math.floor(rng() * list.length)))];

/** A saved mood record if it has the right shape, otherwise null. */
export function readPartnerMood(saved) {
  if (!saved || typeof saved !== "object" || saved.version !== PARTNER_MOOD_VERSION) return null;
  if (!Array.isArray(saved.habits) || !Array.isArray(saved.petPeeves)) return null;
  return copy(saved);
}

/**
 * Draw a partner's habits and pet peeves and start their mood. Two habits and two pet peeves are
 * drawn without replacement from the six traits. `seed` or `rng` pins the draw; `saved` restores a
 * run. A run with no save starts steady.
 */
export function createPartnerMood({ seed = 0, rng = null, saved = null } = {}) {
  const old = readPartnerMood(saved);
  if (old) return old;
  const r = rng ?? rngFrom(seed);
  const deck = [...TRAIT_IDS];
  const draw = () => deck.splice(Math.floor(r() * deck.length), 1)[0];
  const habits = [draw(), draw()];
  const petPeeves = [draw(), draw()];
  return { version: PARTNER_MOOD_VERSION, habits, petPeeves, mood: "steady", score: 0, triggers: {}, calls: 0 };
}

/** The plain mood label: good, steady or bad. Takes a mood state or a bare score/string. */
export function moodOf(input) {
  if (typeof input === "string") return ["good", "steady", "bad"].includes(input) ? input : "steady";
  if (typeof input === "number") return input >= MOOD_GOOD_AT ? "good" : input <= MOOD_BAD_AT ? "bad" : "steady";
  const label = input?.mood;
  if (label === "good" || label === "steady" || label === "bad") return label;
  return moodOf(Number(input?.score) || 0);
}

/** Add one event to the mood and return a new state. Unknown events do nothing. */
export function applyMoodEvent(state, event) {
  const next = copy(state);
  const delta = MOOD_EVENTS[event];
  if (!delta) return next;
  next.score = clamp((Number(next.score) || 0) + delta, -3, 3);
  next.mood = moodOf(next.score);
  next.lastEvent = event;
  return next;
}

/** Apply several events in order. */
export function applyMoodEvents(state, events = []) {
  return events.reduce((s, e) => applyMoodEvent(s, e), copy(state));
}

/** Drift one step toward steady between shifts. */
export function driftMood(state, steps = 1) {
  const next = copy(state);
  for (let i = 0; i < steps; i++) {
    const s = Number(next.score) || 0;
    if (s > 0) next.score = clamp(s - MOOD_SHIFT_DRIFT, 0, 3);
    else if (s < 0) next.score = clamp(s + MOOD_SHIFT_DRIFT, -3, 0);
  }
  next.mood = moodOf(next.score);
  return next;
}

/** Which trait a player trigger speaks to. A trigger can also be a trait id itself. */
export const TRIGGER_TRAIT = Object.freeze({
  looseKit: "tidyKit", answerRadio: "radioVolume", rushed: "rushed", seat: "seat",
  paperwork: "paperwork", coffee: "coffee",
});

/**
 * The player set off one of the partner's pet peeves. The first time is mild; the same one again
 * is sharper. Returns a new state and the line, or no line if that trait is not one of their peeves.
 */
export function notePeeve(state, trigger) {
  const trait = TRIGGER_TRAIT[trigger] ?? trigger;
  const next = copy(state);
  if (!next.petPeeves?.includes(trait)) return { state: next, line: null, sharp: false, trigger: trait, count: 0 };
  const count = (next.triggers?.[trait] ?? 0) + 1;
  next.triggers ??= {};
  next.triggers[trait] = count;
  const sharp = count >= 2;
  const lines = PEEVE_LINES[trait];
  return { state: next, line: sharp ? lines.sharp : lines.mild, sharp, trigger: trait, count };
}

/**
 * A short line when there is nothing else to say. Picks from mood, a habit or a pet peeve. All are
 * between calls or on the way in, never patient care.
 */
export function lullLine(state, { rng = Math.random } = {}) {
  const mood = moodOf(state);
  const habits = state?.habits?.length ? state.habits : ["coffee"];
  const peeves = state?.petPeeves?.length ? state.petPeeves : ["rushed"];
  const roll = rng();
  if (roll < 0.45) return pick(MOOD_LINES[mood], rng);
  if (roll < 0.8) return pick(HABIT_LINES[pick(habits, rng)], rng);
  return PEEVE_LINES[pick(peeves, rng)].mild;
}

/** [G] Seconds between two lull lines while the partner is still willing to talk. */
export const LULL_GAP_S = 10;
/** [G] How many lines the partner says in one lull before going quiet. */
export const LULL_MAX_LINES = 2;

/**
 * Between-call chatter. Begin a lull for the station or the cab; tick it on the call clock. At most
 * two lines per lull, then the partner goes quiet until the next lull. No patient input is read.
 */
export function createPartnerChatter({ mood, maxLines = LULL_MAX_LINES, gapS = LULL_GAP_S, firstDelayS = 4, rng = Math.random } = {}) {
  let state = mood, lull = null, count = 0, lastAt = -Infinity, lastLine = "";
  return {
    get lull() { return lull; },
    get count() { return count; },
    begin(kind, t = 0) {
      if (lull === kind) return;
      lull = kind; count = 0; lastAt = t - gapS + firstDelayS; lastLine = "";
    },
    end() { lull = null; count = 0; },
    tick({ t = 0, busy = false, state: now = null } = {}) {
      if (now) state = now;
      if (!lull || busy || count >= maxLines) return null;
      if (t - lastAt < gapS) return null;
      let line = lullLine(state, { rng, kind: lull });
      if (line === lastLine) line = lullLine(state, { rng, kind: lull });
      lastAt = t; count += 1; lastLine = line;
      return { line, kind: lull, count };
    },
  };
}

/** [G] The largest existing order delay (runMemory.obeyDelay's cool delay is 1.2 s). */
export const MAX_OBEY_S = 1.2;
export const MOOD_SLOW_S = 0.6, MOOD_QUICK_S = 0.3;

/**
 * A bad mood makes the partner slower to do what they are asked, within the delay the call already
 * uses. A good mood takes a little off. Never longer than MAX_OBEY_S and never negative.
 */
export function moodObeyDelay(baseDelay = 0, state = null) {
  const base = Number.isFinite(baseDelay) ? Math.max(0, baseDelay) : 0;
  const mood = moodOf(state);
  const want = mood === "bad" ? base + MOOD_SLOW_S : mood === "good" ? base - MOOD_QUICK_S : base;
  return clamp(want, 0, MAX_OBEY_S);
}
