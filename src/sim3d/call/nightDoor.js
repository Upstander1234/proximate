// nightDoor.js: late-night door and greeting behaviour only. Someone woken at the door answers
// more slowly, speaks more slowly, and says they were asleep. No patient state is read or written.
export const NIGHT_START_HOUR = 22;
export const NIGHT_END_HOUR = 6;
export const DOOR_DELAY_BASE_S = 5;
export const DOOR_DELAY_EXTRA_S = 4;
export const NIGHT_SPEECH_RATE = 0.82;

/** Late night is 22:00 through 05:59 local call time. */
export function isLateNightHour(hour) {
  const h = ((Number(hour) % 24) + 24) % 24;
  return h >= NIGHT_START_HOUR || h < NIGHT_END_HOUR;
}

/**
 * Seconds before somebody asleep answers the door. Zero in the daytime.
 * traits (optional): { trust, familiar, riskTolerance } from people/npcLives.js. A trusted or
 * familiar responder gets an answer sooner; somebody who does not trust the crew takes longer.
 */
export function doorAnswerDelayS(hour, rand = Math.random, traits = null) {
  if (!isLateNightHour(hour)) return 0;
  const r = typeof rand === "function" ? Number(rand()) : Number(rand);
  const f = Number.isFinite(r) ? Math.max(0, Math.min(0.999, r)) : 0.5;
  let seconds = DOOR_DELAY_BASE_S + f * DOOR_DELAY_EXTRA_S;
  if (traits) {
    const trust = typeof traits.trust === "number" ? traits.trust : traits.trust?.ems ?? null;
    let factor = 1;
    if (trust != null) factor *= 1.4 - 0.8 * Math.max(0, Math.min(1, trust));
    if (traits.familiar) factor *= 0.7;
    seconds *= Math.max(0.35, factor);
  }
  return seconds;
}

export const NIGHT_GREETINGS = Object.freeze([
  "Hold on... sorry, I was asleep. What's going on?",
  "Huh? ... Give me a second. I was sleeping. What happened?",
  "Who is it? ... Oh, sorry, I just woke up. What's wrong?",
]);

/** The first sleepy line at the door, or null in the daytime. */
export function nightDoorGreeting(hour, seed = 0) {
  if (!isLateNightHour(hour)) return null;
  const i = Math.abs(Math.trunc(Number(seed) || 0)) % NIGHT_GREETINGS.length;
  return NIGHT_GREETINGS[i];
}

/** Speech manner for the person at the door late at night: slower and drowsy. */
export function nightTalkManner(hour) {
  return isLateNightHour(hour) ? { drowsy: true, slow: true } : {};
}
