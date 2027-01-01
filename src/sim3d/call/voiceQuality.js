// voiceQuality.js: how a spoken line sounds from what the call already knows about the person.
// Working hard to breathe, altered, hoarse or weak changes the voice quality only. The words stay
// the words, and nothing here writes patient state or infers a new condition. Pure.
//
// Thresholds reuse existing call rules:
//   breathless  the dialogue fact sheet's own cut: rr >= 28 or spo2 < 90 while awake
//   slurred     the engine's existing confused consciousness state
//   hoarse      visible airway fluid at the same 0.4 the airway look uses (patientSigns.js)
//   faint       the engine's existing drowsy consciousness state
//   weak        a systolic pressure below 90, the same low-pressure line partnerTalk.js uses
export const BREATHLESS_RR = 28;
export const BREATHLESS_SPO2 = 90;
// More severe working to breathe: shorter two-word phrases, then three as they improve.
export const BREATHLESS_SEVERE_RR = 36;
export const BREATHLESS_SEVERE_SPO2 = 85;
export const WEAK_SBP = 90;
export const AIRWAY_FLUID = 0.4;

export const VOICE_QUALITIES = Object.freeze(["breathless", "slurred", "hoarse", "faint", "weak"]);

/** True flags for the voice qualities the call state supports right now. Reads only. */
export function voiceQualities({ vitals = {}, signs = {}, patient = {} } = {}) {
  const cons = vitals._cons ?? signs.cons ?? "awake";
  const out = {};
  const rr = Number(vitals.rr ?? signs.rr ?? 0);
  const spo2 = vitals.spo2;
  if (rr >= BREATHLESS_RR || (spo2 != null && spo2 < BREATHLESS_SPO2) || signs.rate === "fast" || signs.breathing === "deep") {
    out.breathless = true;
  }
  if (cons === "confused" || signs.cons === "confused" || signs.altered === true) out.slurred = true;
  if (signs.noise === "gurgle" || (patient.airwayFluid ?? 0) >= AIRWAY_FLUID || signs.hoarse === true) out.hoarse = true;
  if (cons === "drowsy" || signs.cons === "drowsy") out.faint = true;
  const sbp = vitals.sbp ?? vitals.sys;
  if ((sbp != null && sbp < WEAK_SBP) || signs.weak === true) out.weak = true;
  return out;
}

/** Words allowed in one breathless phrase from the same existing readings. Zero means no cap. */
export function breathPhraseWords(input = {}) {
  if (!voiceQualities(input).breathless) return 0;
  const { vitals = {}, signs = {} } = input;
  const rr = Number(vitals.rr ?? signs.rr ?? 0);
  const spo2 = vitals.spo2 ?? signs.spo2;
  return rr >= BREATHLESS_SEVERE_RR || (spo2 != null && spo2 < BREATHLESS_SEVERE_SPO2) ? 2 : 3;
}

/** Speaker manner for the voice qualities: booleans, rate, volume and names for checks. */
export function voiceMannerFor(input = {}) {
  const q = voiceQualities(input);
  const manner = { ...q, qualities: Object.keys(q), phraseWords: breathPhraseWords(input) };
  if (q.slurred) { manner.slow = true; manner.rate = 0.76; }
  else if (q.faint) { manner.slow = true; manner.rate = 0.82; }
  else if (q.weak) { manner.rate = 0.88; manner.volume = 0.72; }
  else if (q.breathless) { manner.rate = 0.94; }
  else if (q.hoarse) { manner.rate = 0.86; manner.volume = 0.85; }
  return manner;
}

/** Why the voice sounds this way, for a call note or a check. No diagnosis, no numbers. */
export function voiceQualityNote(input = {}) {
  const q = voiceQualities(input);
  const names = VOICE_QUALITIES.filter((id) => q[id]);
  return names.length ? `Voice: ${names.join(", ")}.` : "";
}
