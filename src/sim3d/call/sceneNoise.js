// sceneNoise.js: a loud television, radio or music playing on a 3D call. Pure state and rules,
// no Babylon, no DOM, no physiology. While it plays, quiet findings are muffled through the
// existing exam and stethoscope path; the player turns it off with one short action. A family
// member may turn it back up unless they were told to leave it off.

export const NOISE_MUFFLE_GAIN = 0.22;
export const NOISE_BACK_UP_S = 6;

export const NOISE_SOURCES = Object.freeze({
  tv: { id: "tv", label: "the television", thing: "television", caption: "A loud television is playing in the room.", off: "Turn off the television", backUp: "turns the television back up" },
  radio: { id: "radio", label: "the radio", thing: "radio", caption: "A loud radio is playing in the room.", off: "Turn off the radio", backUp: "turns the radio back up" },
  music: { id: "music", label: "the music", thing: "music", caption: "Loud music is playing in the room.", off: "Turn off the music", backUp: "turns the music back up" },
});

/** The noise the existing call and scene data support, or null. */
export function noiseFor({ key = "", scenario = {}, staging = {}, placeId = null, placeName = "", hasTv = false, hasRadio = false, hasMusic = false, seed = 7 } = {}) {
  const S = scenario.S ?? scenario;
  const text = [
    key, S.id, S.title, S.condition,
    ...(Array.isArray(S.dispatch) ? S.dispatch : []),
    ...(Array.isArray(S.update) ? S.update : []),
    S.impression, S.bystanders, staging.complaint, placeId, placeName,
  ].filter(Boolean).join(" ");
  let source = null;
  if (/\b(?:television|tv)\b/i.test(text)) source = "tv";
  else if (/\bradio\b/i.test(text)) source = "radio";
  else if (/\bmusic\b|\bstereo\b|\bspeakers?\b|\bband\b/i.test(text)) source = "music";
  if (!source) {
    const list = [];
    if (hasTv) list.push("tv");
    if (hasRadio) list.push("radio");
    if (hasMusic) list.push("music");
    const within = ((Math.trunc(Number(seed) || 0) % 3) + 3) % 3;
    if (list.length && within !== 0) source = list[within % list.length];
  }
  if (!source) return null;
  const family = !!(staging.bystander?.label && /\b(?:family|wife|husband|partner|son|daughter|mother|father|roommate|friend|carer|care worker|home health aide)\b/i.test(staging.bystander.label));
  return { ...NOISE_SOURCES[source], family };
}

/**
 * createSceneNoise({ spec, family, now, note, record })
 * `muffled()` is read by the exam and the stethoscope. `quietExam()` records whether the noise
 * was off before the first quiet finding.
 */
export function createSceneNoise({ spec = null, family = null, now = () => 0, note = () => {}, record = () => {} } = {}) {
  const fam = family == null ? !!spec?.family : !!family;
  const state = {
    present: !!spec, source: spec?.id ?? null, on: !!spec,
    toldOff: false, turnedBackUp: false, offAt: null,
    quietExamAt: null, offBeforeQuiet: null, backUpAt: null,
  };
  const src = spec ? NOISE_SOURCES[spec.id] ?? NOISE_SOURCES[spec.source] ?? null : null;
  const label = src?.label ?? "the noise";
  const refuse = (text) => { note(text); return { ok: false, text }; };

  function turnOff() {
    if (!state.present) return refuse("There is nothing playing.");
    if (!state.on) return refuse(`The ${src?.thing ?? "noise"} is already off.`);
    state.on = false; state.offAt = now();
    const text = `You turn off ${label}.`;
    note(text);
    record("sceneNoise", { action: "off", source: state.source, text });
    state.backUpAt = fam && !state.toldOff ? now() + NOISE_BACK_UP_S : null;
    return { ok: true, action: "off", text };
  }

  function tellLeaveOff() {
    if (!state.present) return refuse("There is nothing playing.");
    if (!fam) return refuse("There is nobody here who would turn it back up.");
    if (state.toldOff) return refuse("You already told them to leave it off.");
    state.toldOff = true; state.backUpAt = null;
    const text = `You tell them to leave ${label} off.`;
    note(text);
    record("sceneNoise", { action: "toldOff", source: state.source, text });
    return { ok: true, action: "toldOff", text };
  }

  /** Time passing: a family member turns the noise back up after the player turned it off, if not told. */
  function update(t = now()) {
    if (!state.present || state.on || state.backUpAt == null || state.toldOff || t < state.backUpAt) return null;
    state.on = true; state.turnedBackUp = true; state.backUpAt = null;
    const text = `A family member ${src?.backUp ?? "turns it back up"}.`;
    note(text);
    record("sceneNoise", { action: "backUp", source: state.source, text });
    return { action: "backUp", text };
  }

  /** Called before a quiet exam finding. Records whether the noise was off before it. */
  function quietExam() {
    if (!state.present) return true;
    if (state.quietExamAt == null) {
      state.quietExamAt = now(); state.offBeforeQuiet = !state.on;
      const text = state.offBeforeQuiet
        ? `You listened for quiet findings with ${label} off.`
        : `You tried to listen for quiet findings over ${label}.`;
      record("sceneNoise", { action: "quietExam", source: state.source, off: state.offBeforeQuiet, text });
    }
    return !state.on;
  }

  function review() {
    return {
      present: state.present, source: state.source, on: state.on,
      toldOff: state.toldOff, turnedBackUp: state.turnedBackUp,
      quietExam: state.quietExamAt != null, offBeforeQuiet: state.offBeforeQuiet,
    };
  }

  return {
    state, label, source: src,
    turnOff, tellLeaveOff, update, quietExam, review,
    muffled: () => state.present && state.on,
    get on() { return state.on; },
    get present() { return state.present; },
    get family() { return fam; },
  };
}
