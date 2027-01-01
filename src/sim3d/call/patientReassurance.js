// patientReassurance.js: a scared, awake patient sometimes asks "Am I going to be okay?" and
// reacts to the player's short answer in their own words and manner for the rest of the call.
// Pure: no Babylon, no DOM, and it reads patient presentation only. It never writes a vital or
// any physiology field. No em dashes in the text.
export const ASK_LINE = "Am I going to be okay?";
export const FIRST_ASK_S = 14;
export const ASK_CHANCE = 0.65;
export const SCARED_AGITATION = 0.35;
export const SCARED_SWEAT = 0.35;
export const SCARED_WITHDRAWAL = 0.2;

export const ANSWERS = {
  reassure: {
    id: "reassure", label: "Reassure plainly",
    say: "We're going to take good care of you.",
    reaction: "Okay. Okay. I trust you.",
    manner: { rate: 0.92 }, mannerName: "steady",
  },
  honest: {
    id: "honest", label: "Be honest",
    say: "I don't know yet, but we're doing everything we can.",
    reaction: "I'd rather hear the truth. Okay.",
    manner: { rate: 1.0 }, mannerName: "level",
  },
  silent: {
    id: "silent", label: "Say nothing",
    say: null,
    reaction: "You're not going to tell me anything?",
    manner: { slow: true, rate: 0.86 }, mannerName: "quiet",
  },
  comfort: {
    id: "comfort", label: "Offer comfort",
    say: "I'm right here with you.",
    reaction: "Thank you. That helps.",
    manner: { slow: true, rate: 0.9 }, mannerName: "warm",
  },
};

export const ANSWER_CHOICES = Object.values(ANSWERS).map(({ id, label }) => ({ id, label }));

/** A scared patient: awake, and showing fear or distress that is already there. Reads only. */
export function isScared({ signs = {}, patient = {} } = {}) {
  if (signs.awake === false) return false;
  const agitation = Math.max(signs.agitation ?? 0, patient.agitation ?? 0);
  const withdrawal = patient.opioidWithdrawal ?? 0;
  return agitation >= SCARED_AGITATION
    || (signs.sweat ?? 0) >= SCARED_SWEAT
    || signs.rate === "fast"
    || signs.breathing === "shallow"
    || withdrawal >= SCARED_WITHDRAWAL;
}

export function createReassurance({ rng = Math.random, firstAfterS = FIRST_ASK_S, chance = ASK_CHANCE } = {}) {
  let asked = 0, nextAt = null, askedAt = null, answered = null, rolled = false;

  function update({ now = 0, atSide = false, awake = false, scared = false, quiet = true } = {}) {
    if (asked || !atSide || !awake || !scared || !quiet) return null;
    if (nextAt == null) { nextAt = now + firstAfterS; return null; }
    if (now < nextAt) return null;
    if (!rolled) { rolled = true; if (rng() >= chance) return null; }
    asked = 1; askedAt = now;
    return ASK_LINE;
  }

  /** The player's chosen answer. Returns the answer record, or null for an unknown choice. */
  function answer(id) {
    const a = ANSWERS[id];
    if (!a) return null;
    answered = { id: a.id, said: a.say, reaction: a.reaction, manner: a.manner, mannerName: a.mannerName };
    return answered;
  }

  function reset() { asked = 0; nextAt = null; askedAt = null; answered = null; rolled = false; }

  return {
    update, answer, reset,
    get asked() { return asked; },
    get askedAt() { return askedAt; },
    get answered() { return answered; },
    get manner() { return answered?.manner ?? {}; },
    get mannerName() { return answered?.mannerName ?? null; },
  };
}
