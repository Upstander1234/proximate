// radioMode.js: where the crew radio is, in an earpiece or out loud. Out loud means the patient,
// the family and nearby bystanders can hear the traffic, so their knowledge and reactions follow
// from it. The note text is what the call notes record. Pure, no DOM and no Babylon.
export const RADIO_MODES = Object.freeze(["earpiece", "speaker"]);
export const RADIO_LABELS = Object.freeze({ earpiece: "earpiece", speaker: "out loud" });
export const RADIO_MODE_NAMES = Object.freeze({ earpiece: "Earpiece", speaker: "Out loud" });
// How far a pocket speaker's traffic carries indoors before it is just noise. [G]
export const RADIO_SPEAKER_RANGE_M = 4.5;
export const RADIO_FLOOR_RISE_M = 1.6;

export function normalizeRadioMode(mode) {
  return RADIO_MODES.includes(mode) ? mode : "earpiece";
}

export function nextRadioMode(mode) {
  return normalizeRadioMode(mode) === "speaker" ? "earpiece" : "speaker";
}

export function radioModeLabel(mode) {
  return RADIO_MODE_NAMES[normalizeRadioMode(mode)];
}

/** The one line the call notes keep for the radio setting. */
export function radioNote(mode) {
  return normalizeRadioMode(mode) === "speaker" ? "Radio: out loud." : "Radio: in an earpiece.";
}

function near(speaker, point, range, maxRise) {
  if (!speaker || !point || point.present === false) return false;
  const sx = speaker.x ?? 0, sz = speaker.z ?? 0, sy = speaker.y ?? 0;
  const px = point.x ?? 0, pz = point.z ?? 0, py = point.y ?? 0;
  return Math.hypot(px - sx, pz - sz) <= range && Math.abs(py - sy) <= maxRise;
}

/**
 * Who can hear the radio now. With an earpiece nobody else can; out loud, each listener within
 * range on the same floor hears it. people: { patient, family, bystanders: [...] } world points.
 * Returns { patient: bool, family: bool, bystanders: number }.
 */
export function radioInRange(speaker, point, { range = RADIO_SPEAKER_RANGE_M, maxRise = RADIO_FLOOR_RISE_M } = {}) {
  return near(speaker, point, range, maxRise);
}

export function radioReach({ mode, speaker, people = {}, range = RADIO_SPEAKER_RANGE_M, maxRise = RADIO_FLOOR_RISE_M } = {}) {
  const out = { patient: false, family: false, bystanders: 0 };
  if (normalizeRadioMode(mode) !== "speaker" || !speaker) return out;
  out.patient = near(speaker, people.patient, range, maxRise);
  out.family = near(speaker, people.family, range, maxRise);
  const crowd = Array.isArray(people.bystanders) ? people.bystanders : [];
  out.bystanders = crowd.filter((p) => near(speaker, p, range, maxRise)).length;
  return out;
}
