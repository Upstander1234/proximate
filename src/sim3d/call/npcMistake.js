// npcMistake.js: people around a call get things wrong. Pure state and fixed random draws so node
// can reproduce one mistake from one number. No Babylon, no DOM, no patient engine import.
//
// A mistake is a wrong word or a wrong action, never a new history or a new clinical reading. The
// helpers here only corrupt a number the person already holds, drop a step from a report they were
// given, or pick a wrong task or item from the list the call already has.
export const MISTAKE_ROLES = Object.freeze(["partner", "bystander", "family", "patient", "otherUnit"]);
export const MISTAKE_KINDS = Object.freeze(["wrongTask", "wrongItem", "wrongNumber", "omitStep"]);

/** [G] Baseline chance by role, before the person's state moves it. */
export const BASE_CHANCE = Object.freeze({ partner: 0.04, bystander: 0.1, family: 0.08, patient: 0.05, otherUnit: 0.06 });
/** [G] How much each state adds to the chance. */
export const STATE_WEIGHT = Object.freeze({
  panic: 0.18, badMood: 0.1, notNear: 0.12, poorHearing: 0.25, running: 0.12, languageMismatch: 0.2,
});
export const MAX_CHANCE = 0.55;

const KINDS_FOR = Object.freeze({
  partner: ["wrongTask", "wrongItem", "omitStep"],
  bystander: ["wrongTask", "wrongItem"],
  family: ["wrongNumber", "wrongItem"],
  patient: ["wrongNumber"],
  otherUnit: ["omitStep", "wrongNumber"],
});

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const pick = (list, rng) => list[Math.min(list.length - 1, Math.max(0, Math.floor(clamp(rng()) * list.length)))];
const moodLabel = (m) => typeof m === "string" ? m : typeof m === "number" ? (m <= -2 ? "bad" : m >= 2 ? "good" : "steady")
  : (m?.mood ?? (Number(m?.score) <= -2 ? "bad" : Number(m?.score) >= 2 ? "good" : "steady"));

/** The mistake kinds this role can make. */
export function mistakeKindsFor(role = "bystander") {
  return [...(KINDS_FOR[role] ?? KINDS_FOR.bystander)];
}

/**
 * Chance of a mistake, 0..MAX_CHANCE. `role` and the person's state drive it: panic (0..1), mood
 * (good, steady, bad, or a mood state), near (not near adds), hearing (1 normal, lower is poorer),
 * running, and languageMismatch (0..1).
 */
export function mistakeChance(state = {}) {
  const role = state.role ?? "bystander";
  let p = BASE_CHANCE[role] ?? BASE_CHANCE.bystander;
  const panic = clamp(state.panic ?? 0);
  p += panic * STATE_WEIGHT.panic;
  if (moodLabel(state.mood ?? "steady") === "bad") p += STATE_WEIGHT.badMood;
  if (state.near === false) p += STATE_WEIGHT.notNear;
  const hearing = state.hearing == null ? 1 : clamp(state.hearing);
  p += (1 - hearing) * STATE_WEIGHT.poorHearing;
  if (state.running) p += STATE_WEIGHT.running;
  p += clamp(state.languageMismatch ?? 0) * STATE_WEIGHT.languageMismatch;
  return Math.min(MAX_CHANCE, Math.max(0, p));
}

/**
 * Roll for one mistake. `rng` is called once for the roll, then once for the kind. A fixed rng
 * sequence reproduces the same result on every run. Returns null when no mistake is made.
 */
export function rollMistake(state = {}, rng = Math.random) {
  const chance = mistakeChance(state);
  const roll = clamp(rng());
  if (roll >= chance) return null;
  const kinds = mistakeKindsFor(state.role);
  const kind = pick(kinds, rng);
  return { kind, role: state.role ?? "bystander", chance, roll };
}

/**
 * Repeat a held number wrongly: swap its digits, or for a single digit move it by one. It only ever
 * changes a number the caller already supplied; it never makes a new clinical value.
 */
function wrongDigits(digits) {
  if (digits.length === 1) return String(Math.min(9, Number(digits) + 1));
  if (digits.length === 2) {
    const a = Number(digits[0]), b = Number(digits[1]);
    if (a === b) return String(Math.min(9, a + 1)) + digits[1];
    if (b === 0) return "1" + digits[0];
    return digits[1] + digits[0];
  }
  const chars = digits.split("");
  if (chars[1] !== "0") [chars[0], chars[1]] = [chars[1], chars[0]];
  else if (chars[2] !== chars[0]) [chars[1], chars[2]] = [chars[2], chars[1]];
  else chars[0] = String(Number(chars[0]) === 9 ? 8 : Number(chars[0]) + 1);
  return chars.join("");
}
export function wrongNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const n = Math.max(0, Math.trunc(value));
    const next = Number(wrongDigits(String(n)));
    return Number.isFinite(next) ? next : n;
  }
  const text = String(value ?? "");
  return text.replace(/\d+/, (digits) => wrongDigits(digits));
}

/** Drop one step from a list of steps the person was given. Returns the kept steps and the one lost. */
export function omitStep(steps = [], rng = Math.random) {
  const list = Array.isArray(steps) ? steps.filter(Boolean) : [];
  if (list.length <= 1) return { kept: [...list], omitted: null };
  const i = Math.min(list.length - 1, Math.max(0, Math.floor(clamp(rng()) * list.length)));
  return { kept: list.filter((_, j) => j !== i), omitted: list[i] };
}

/** Pick a wrong task from choices, never the requested one. Null if there is no alternative. */
export function wrongTaskFor(requested, choices = [], rng = Math.random) {
  const alt = choices.filter((c) => c && c !== requested);
  return alt.length ? pick(alt, rng) : null;
}

/** Pick a wrong item from items, never the requested one. Null if there is no alternative. */
export function wrongItemFor(requested, items = [], rng = Math.random) {
  const alt = items.filter((i) => i && i !== requested);
  return alt.length ? pick(alt, rng) : null;
}
