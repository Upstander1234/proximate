// micTone.js: how you say it counts. On the microphone and in talk with the patient and family,
// the player picks calm or shout. Shouting gets an immediate reaction and a tense manner; calm is
// gentler. Whichever is picked stays on that person for the rest of the conversation. Pure: no
// DOM, no Babylon, and no physiology or vitals. No em dashes in the text.

export const TONES = {
  calm: { id: "calm", label: "Calm", manner: { rate: 0.94 }, mannerName: "calm" },
  shout: { id: "shout", label: "Shout", manner: { rate: 1.08 }, mannerName: "tense" },
};

export const TONE_CHOICES = Object.values(TONES).map(({ id, label }) => ({ id, label }));

// The patient or family's own words straight back. Calm gets no extra line, only the manner.
export const REACTIONS = {
  patient: { calm: null, shout: "Don't shout at me." },
  bystander: { calm: null, shout: "Please don't yell at me." },
};

export function toneFor(id) {
  return TONES[id] ?? TONES.calm;
}

export function toneLabel(id) {
  return toneFor(id).label;
}

/** The player's line as shown in the scene feed. */
export function saidAs(tone, text) {
  return `${tone === "shout" ? "YOU (shouting)" : "YOU"}: "${text}"`;
}

/**
 * The conversation's tone. `hear` records how a line to the patient or family was said, returns
 * their immediate reaction, and keeps the manner for every later line to that person.
 */
export function createToneState() {
  let chosen = "calm";
  const manners = { patient: null, bystander: null };
  const keyOf = (who) => (who === "bystander" ? "bystander" : "patient");
  return {
    get tone() { return chosen; },
    choose(id) {
      if (!TONES[id]) return false;
      chosen = id;
      return true;
    },
    hear(who, id = chosen) {
      const key = keyOf(who);
      const t = toneFor(id);
      manners[key] = { ...t.manner };
      return {
        tone: t.id,
        manner: { ...t.manner },
        mannerName: t.mannerName,
        reaction: REACTIONS[key]?.[t.id] ?? null,
      };
    },
    manner(who) {
      return { ...(manners[keyOf(who)] ?? {}) };
    },
    reset() {
      chosen = "calm";
      manners.patient = null;
      manners.bystander = null;
    },
  };
}
