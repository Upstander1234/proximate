// dynamicEvents.js: mid-call moments, written as data and carried on the scenario's own event
// list (`S.events`, each { at, fire }). The 2D tick (call/sceneEvents.js fireScenarioEvents) and
// the 3D patient runtime (sim3d/call/patientRuntime.js) both already fire that list, once each,
// a set time after the crew reaches the patient, and show what `fire` returns. So anything here
// plays in both games with no new hook.
//
// Two kinds of moment, both built only from text the scenario already carries:
//   1. Dispatch updates. Scenario data has an `update` list written by its author (for example
//      od: "Caller says his breathing keeps getting slower."; testicularTorsion: "He asks to
//      speak to you without his mother in the room."). The 2D call already shows these; until
//      now the 3D call never delivered them. Each line is sent as a note at a set time from
//      arrival, spaced apart, so news from dispatch arrives while the crew is working.
//   2. Scene beats. A small authored table below, each line grounded in the scenario's own
//      `bystanders` text in data/scenarios.js. A beat is one more thing that happens in the
//      room: it adds no clinical fact, changes no patient state, and returns nothing when its
//      `unless` guard says the moment has passed.
//
// Nothing here writes protected patient state or invents a medical claim. Pure: no DOM, no
// engine, so node can check it.

export const DISPATCH_UPDATE_PREFIX = "Dispatch update: ";
/** Seconds after arrival of the first dispatch update. */
export const DEFAULT_UPDATE_AT = 70;
/** Seconds between one dispatch update line and the next. */
export const UPDATE_GAP_S = 35;

/** The timed notes for a scenario's own `update` lines, the first at `startAt` seconds from arrival. */
export function updateEvents(lines, startAt = DEFAULT_UPDATE_AT) {
  return (Array.isArray(lines) ? lines : [])
    .filter((line) => typeof line === "string" && line.trim())
    .map((line, i) => ({
      id: `dispatch-update-${i + 1}`,
      at: startAt + i * UPDATE_GAP_S,
      fire: () => ({ kind: "beat", text: `${DISPATCH_UPDATE_PREFIX}${line.trim()}` }),
    }));
}

// Scene beats, by scenario key. Each is grounded in that scenario's `bystanders` text; nothing
// is stated that the scenario does not already say.
export const SCENE_BEATS = {
  // bystanders: "Half the restaurant is standing. A man says he is a dentist and he keeps trying
  // to reach into her mouth."
  fbao: [
    { id: "fbao-dentist", at: 30,
      text: "The man who said he is a dentist is still reaching toward her mouth. A server steps in and pulls him back." },
  ],
  // bystanders: "Diners are crowded around, one still trying back blows. A plate of food sits
  // half-eaten."
  choking40: [
    { id: "choking40-diners", at: 35,
      text: "A diner is still trying back blows while the others crowd close around her." },
  ],
};

/** The beats a scenario has written, as { id, at, fire } events. A beat whose `unless` holds is spent silent. */
export function beatEvents(scenKey) {
  return (SCENE_BEATS[scenKey] ?? []).map((b) => ({
    id: b.id,
    at: b.at,
    fire: (s) => (b.unless?.(s) ? null : { kind: b.kind ?? "beat", text: b.text }),
  }));
}

/** Every dynamic event for a call: the scenario's dispatch updates, then its scene beats. */
export function dynamicEvents(scenKey, S, { updateAt = DEFAULT_UPDATE_AT } = {}) {
  return [...updateEvents(S?.update, updateAt), ...beatEvents(scenKey)];
}
