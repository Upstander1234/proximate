// callVariety.js: each 3D call built at dispatch time from parts picked with a seed. Pure:
// no Babylon, no DOM, no condition data and no protected physiology. The clinical case is never
// changed; only the scene around it varies: place type, patient count and names, what bystanders
// know and do, time of day, weather, and one of several story shapes for the case code.
//
// Callers pass a case key and a seed (or a case code from scenarios/variation.js, which carries
// the same seed). A shift asks uniqueShiftSeeds for one seed per page so no two calls repeat the
// same recipe on that shift.

const PLACE_TYPES = [
  { id: "apartment", label: "Apartment" },
  { id: "house", label: "House" },
  { id: "street", label: "Street" },
  { id: "store", label: "Store" },
  { id: "workplace", label: "Workplace" },
  { id: "school", label: "School" },
  { id: "outdoors", label: "Park or outdoor event" },
  { id: "care_home", label: "Care home" },
];

const TIMES = [
  { id: "early_morning", label: "Early morning" },
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
  { id: "night", label: "Night" },
];

const WEATHERS = [
  { id: "clear", label: "Clear" },
  { id: "overcast", label: "Overcast" },
  { id: "rain", label: "Rain" },
  { id: "cold", label: "Cold" },
  { id: "wind", label: "Windy" },
  { id: "heat", label: "Hot" },
];

const BYSTANDER_PEOPLE = [
  { id: "alone", label: null },
  { id: "partner", label: "Partner" },
  { id: "friend", label: "Friend" },
  { id: "family", label: "Family member" },
  { id: "neighbor", label: "Neighbor" },
  { id: "coworker", label: "Coworker" },
  { id: "carer", label: "Care worker" },
  { id: "bystander", label: "Bystander" },
];

const KNOWS = ["what happened", "how long it has been going on", "medicines", "allergies", "medical history", "last meal", "who to call"];
const DOES = ["called 911", "waiting at the door", "keeps the patient still", "clears a path for the crew", "holds a light", "gathers medicines", "looks after a pet", "calls family"];
const PATIENT_FIRST = ["Alex", "Jordan", "Sam", "Casey", "Robin", "Morgan", "Taylor", "Jamie", "Avery", "Quinn", "Riley", "Drew", "Cameron", "Reese"];
const PATIENT_LAST = ["Bennett", "Carter", "Diaz", "Ellis", "Foster", "Grant", "Hayes", "Ibrahim", "Jensen", "Keller", "Lopez", "Mason", "Noor", "Owens"];

// Several story shapes per case code. The generic set applies to every case and the case map
// adds the shapes that fit that case's own scene; the pick only chooses how the call is told,
// never what is wrong with the patient.
export const GENERIC_SHAPES = [
  { id: "found_at_home", label: "Found at home" },
  { id: "after_activity", label: "Started after activity" },
  { id: "called_by_relative", label: "Called in by a relative" },
  { id: "public_place", label: "Happened in front of others" },
  { id: "quiet_onset", label: "Quiet onset over the day" },
  { id: "woke_with_it", label: "Woke with it" },
];

export const CASE_SHAPES = {
  od: [
    { id: "found_by_friend", label: "Found by a friend" },
    { id: "found_by_neighbor", label: "Found by a neighbor who just came in" },
    { id: "found_by_partner", label: "Found by a partner" },
    { id: "pills_on_table", label: "Pills left out on the table" },
  ],
  respArrest: [
    { id: "family_at_bedside", label: "Family at the bedside" },
    { id: "door_locked", label: "Family had to open the door" },
    { id: "found_on_arrival", label: "Found when the crew arrived" },
    { id: "called_from_work", label: "Family called from work" },
  ],
  panicAttackHyperventilation: [
    { id: "after_phone_call", label: "After an upsetting phone call" },
    { id: "crowded_room", label: "In a crowded room" },
    { id: "roommate_watching", label: "Roommate watching from the hall" },
    { id: "started_at_work", label: "Started at work" },
  ],
  fbao: [
    { id: "at_dinner", label: "At dinner" },
    { id: "at_a_party", label: "At a party" },
    { id: "at_work", label: "At work" },
    { id: "alone_at_home", label: "Alone at home" },
    { id: "bystander_helped", label: "Bystander already tried to help" },
  ],
  benignFaint: [
    { id: "after_standing", label: "After standing up" },
    { id: "after_heat", label: "After time in the heat" },
    { id: "after_skipped_meal", label: "After skipping a meal" },
    { id: "at_school", label: "At school" },
  ],
  chestPain: [
    { id: "at_home", label: "At home with family" },
    { id: "at_work", label: "At work" },
    { id: "after_exertion", label: "After exertion" },
    { id: "at_rest", label: "At rest" },
  ],
  strokeAlert: [
    { id: "family_noticed", label: "Family noticed the change" },
    { id: "coworker_noticed", label: "Coworker noticed the change" },
    { id: "at_home", label: "At home" },
    { id: "in_public", label: "In public" },
  ],
  seizure: [
    { id: "at_home", label: "At home" },
    { id: "at_school", label: "At school" },
    { id: "in_public", label: "In public" },
    { id: "first_ever", label: "First one seen by others" },
  ],
  anaphylaxis: [
    { id: "after_food", label: "After food" },
    { id: "after_medication", label: "After medication" },
    { id: "at_school", label: "At school" },
    { id: "at_restaurant", label: "At a restaurant" },
  ],
  asthmaAttack: [
    { id: "at_home", label: "At home" },
    { id: "after_exercise", label: "After exercise" },
    { id: "at_work", label: "At work" },
    { id: "after_cold_air", label: "After cold air" },
  ],
  hypoglycemia: [
    { id: "after_insulin", label: "After insulin" },
    { id: "missed_meal", label: "Missed a meal" },
    { id: "at_home", label: "At home" },
    { id: "at_work", label: "At work" },
  ],
  seizureFirstAid: [
    { id: "at_home", label: "At home" },
    { id: "at_school", label: "At school" },
    { id: "in_public", label: "In public" },
    { id: "after_illness", label: "During an illness" },
  ],
};

/** Mulberry32, the same seeded generator the scenario variation uses. */
export function seededPick(seed) {
  let a = (Number(seed) || 0) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const one = (rand, list) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
function some(rand, list, n) {
  const pool = [...list], out = [];
  while (out.length < Math.min(n, list.length) && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}

/** Story shapes available for a case code: at least four, shared ones first when no map entry. */
export function storyShapes(scenKey) {
  const key = String(scenKey ?? "call");
  const own = CASE_SHAPES[key];
  if (own && own.length >= 3) return own;
  return GENERIC_SHAPES;
}

/**
 * Build one call's dispatch recipe. Deterministic for (scenKey, seed); every field is plain data.
 * `scen` is only an opaque case code label and is never read for clinical facts here.
 */
export function buildCallRecipe(scenKey, seed = 0) {
  const sd = Math.abs(Math.trunc(Number(seed) || 0)) % 32768;
  const rand = seededPick((sd ^ Math.imul(hashText(String(scenKey ?? "call")), 0x9e3779b1)) >>> 0);
  const place = one(rand, PLACE_TYPES);
  const patientCount = rand() < 0.16 ? 2 : 1;
  const names = Array.from({ length: patientCount }, () => `${one(rand, PATIENT_FIRST)} ${one(rand, PATIENT_LAST)}`);
  const bystanderPerson = one(rand, BYSTANDER_PEOPLE);
  const knows = bystanderPerson.id === "alone" ? [] : some(rand, KNOWS, 1 + Math.floor(rand() * 2));
  const does = bystanderPerson.id === "alone" ? [] : some(rand, DOES, 1 + Math.floor(rand() * 2));
  const time = one(rand, TIMES);
  const weather = one(rand, WEATHERS);
  const shapes = storyShapes(scenKey);
  const story = one(rand, shapes);
  return {
    scen: String(scenKey ?? "call"),
    seed: sd,
    key: `${place.id}:${patientCount}:${studyKey(names)}:${bystanderPerson.id}:${knows.join("+")}:${does.join("+")}:${time.id}:${weather.id}:${story.id}`,
    place: { ...place },
    patients: { count: patientCount, names },
    bystander: { ...bystanderPerson, present: bystanderPerson.id !== "alone", knows, does },
    timeOfDay: { ...time },
    weather: { ...weather },
    story: { ...story },
  };
}

function studyKey(names) { return names.join("|").replace(/\s+/g, "_").toLowerCase(); }
function hashText(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}

/**
 * One seed per call on a shift, chosen so no two pages build the same recipe. `scenKeys` is the
 * shift's page list in order; `baseSeed` is the shift's own seed (day and job hash).
 */
export function uniqueShiftSeeds(scenKeys, baseSeed = 1) {
  const base = Math.abs(Math.trunc(Number(baseSeed) || 1));
  const used = new Set();
  const out = [];
  for (let i = 0; i < scenKeys.length; i++) {
    let seed = (base + i * 977) % 32768, guard = 0;
    let recipe = buildCallRecipe(scenKeys[i], seed);
    while (used.has(recipe.key) && guard++ < 32768) {
      seed = (seed + 131) % 32768;
      recipe = buildCallRecipe(scenKeys[i], seed);
    }
    used.add(recipe.key);
    out.push({ scen: scenKeys[i], seed, recipe });
  }
  return out;
}

/** Apply the non-clinical recipe parts to a staging copy; the case's own staging is untouched. */
export function applyCallRecipe(staging, recipe) {
  if (!recipe) return staging;
  const next = { ...staging };
  if (next.bystander) {
    next.bystander = {
      ...next.bystander,
      ...(recipe.bystander.label ? { label: recipe.bystander.label.toLowerCase() } : {}),
      knows: [...recipe.bystander.knows],
      does: [...recipe.bystander.does],
    };
  }
  return { ...next, variety: { place: recipe.place, timeOfDay: recipe.timeOfDay, weather: recipe.weather,
    story: recipe.story, patients: recipe.patients, bystander: recipe.bystander } };
}

export const CALL_VARIETY_PARTS = { PLACE_TYPES, TIMES, WEATHERS, BYSTANDER_PEOPLE, KNOWS, DOES };
