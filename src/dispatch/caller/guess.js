// guess.js: how a caller who does not share a household with the patient answers a medical
// question they can only guess at. A friend, neighbor or coworker often says "none" with
// confidence; sometimes that is wrong, and the call record holds what they said, not the truth.
// Family and the patient themselves know; a stranger says so. Pure data and functions: no DOM, no
// engine, and the truth never leaves this file except as the caller's own claim.

// [G] How often a caller who knows the patient only as a friend says "none" when there is some.
// No source: a setting, chosen so most guesses are right and a wrong one is not a surprise.
export const WRONG_NONE_RATE = 0.3;

// What the caller knows (profile.js RELATIONS): "family" | "friend" | "stranger".
// has: the patient really has a history, medicines or allergy. rng: () -> [0, 1).
// Returns one of:
//   "unknown"    no idea, and says so (stranger, or a friend who already said they were unsure)
//   "wrongNone"  says there is none, and there is some
//   "none"       says there is none, and there is none
//   "has"        names what they know
export function guessMedical({ knows, has = false, rng = Math.random } = {}) {
  if (knows === "stranger") return "unknown";
  if (knows === "friend" && has && rng() < WRONG_NONE_RATE) return "wrongNone";
  return has ? "has" : "none";
}
