// patrolActions.js: what an officer can do in a police contact on a 3D call: approach, question,
// warn, cite, arrest or release. Each action returns a plain result, writes one line to the
// patrol log and records it on the call record. Rules are simple and game-like on purpose:
// approach first, question before a citation or an arrest, release ends the contact.
// [G] Every number and rule here is a game value, not real police procedure.

export const PATROL_ACTION_LABELS = {
  approach: "Approach", question: "Question", warn: "Warn", cite: "Cite", arrest: "Arrest", release: "Release",
};

/**
 * createPatrolActions({ rng, record, note, now })
 * record(kind, extra) adds to the call record; note(text) adds to the call feed; now() is sim time.
 * Returns { state, log(), status(), actions: { approach, question, warn, cite, arrest, release }, reset() }.
 */
export function createPatrolActions({ rng = Math.random, record = () => {}, note = () => {}, now = () => 0 } = {}) {
  const state = {
    approached: false, questioned: false, answered: null, warned: false,
    cited: false, arrested: false, released: false, closed: false,
  };
  const entries = [];

  const logged = (action, text, extra = {}) => {
    const entry = { t: now(), action, text, ...extra };
    entries.push(entry);
    record("patrol", { action, text, ...extra });
    note(text);
    return { ok: true, action, text, entry };
  };
  const refused = (message) => ({ ok: false, text: message, message });

  function approach() {
    if (state.closed) return refused("That contact is over.");
    if (state.approached) return refused("You are already up at them.");
    state.approached = true;
    return logged("approach", "You walk up and stop a few steps back. They can see your hands.");
  }

  function question() {
    if (state.closed) return refused("That contact is over.");
    if (!state.approached) return refused("Approach them first.");
    if (state.questioned) return refused("You have already asked them what happened.");
    state.questioned = true;
    state.answered = rng() < 0.75;
    const text = state.answered
      ? "You ask what is going on. They give their name and tell it their own way."
      : "You ask what is going on. They look away and give a name, but not much else.";
    return logged("question", text, { answered: state.answered });
  }

  function warn() {
    if (state.closed) return refused("That contact is over.");
    if (!state.approached) return refused("Approach them first.");
    if (state.warned) return refused("You have already given a warning.");
    state.warned = true;
    return logged("warn", "You give a clear warning about what happens next. They hear you.");
  }

  function cite() {
    if (state.closed) return refused("That contact is over.");
    if (!state.approached) return refused("Approach them first.");
    if (!state.questioned) return refused("Question them and get their name before a citation.");
    if (state.cited) return refused("You have already written a citation.");
    state.cited = true;
    return logged("cite", "You write the citation, explain it and hand over the copy.");
  }

  function arrest() {
    if (state.closed) return refused("That contact is over.");
    if (!state.approached) return refused("Approach them first.");
    if (!state.questioned) return refused("Question them and get their name before an arrest.");
    if (state.arrested) return refused("They are already under arrest.");
    state.arrested = true;
    state.closed = true;
    return logged("arrest", "You tell them they are under arrest and why, then cuff them.");
  }

  function release() {
    if (state.closed) return refused("That contact is over.");
    if (!state.approached) return refused("Approach them first.");
    state.released = true;
    state.closed = true;
    return logged("release", "You finish the contact and release them. They walk away.");
  }

  return {
    get state() { return { ...state }; },
    log: () => entries.map((e) => ({ ...e })),
    status: () => ({ ...state, log: entries.length, last: entries[entries.length - 1]?.text ?? "" }),
    actions: { approach, question, warn, cite, arrest, release },
    reset() { Object.assign(state, { approached: false, questioned: false, answered: null, warned: false, cited: false, arrested: false, released: false, closed: false }); entries.length = 0; },
  };
}
