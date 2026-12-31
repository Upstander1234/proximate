// timers.js: the desk's status timers and quiet-crew welfare check. Pure data and functions:
// no DOM, no React, no patient state. Each threshold is a named constant so it is easy to read
// and change. Sim time is in seconds.
export const STATUS_TIMER_LIMIT_S = Object.freeze({
  onscene: 15 * 60,      // on scene with a patient for 15 min or more
  transporting: 20 * 60, // transporting for 20 min or more
  atHospital: 20 * 60,   // at hospital for 20 min or more
  unavailable: 45 * 60,  // out of service for 45 min or more
});

export const WELFARE_STATUSES = Object.freeze(["dispatched", "enroute", "onscene", "patientContact", "transporting", "atHospital"]);
export const WELFARE_QUIET_S = 8 * 60;    // a crew on a call silent for 8 min
export const WELFARE_COOLDOWN_S = 5 * 60; // wait 5 min before offering again

/** A flag for a unit in a watched status past its limit: { status, limitS, ageS, overdueS, since }, or null. */
export function statusTimer(status, since, now = 0) {
  const limitS = STATUS_TIMER_LIMIT_S[status];
  if (!limitS || !Number.isFinite(since) || !Number.isFinite(now)) return null;
  const ageS = Math.max(0, now - since);
  if (ageS < limitS) return null;
  return { status, limitS, ageS, overdueS: ageS - limitS, since };
}

/** One flag per unit, status and start time, so a status episode is logged only once. */
export const timerKey = (unit, status, since) => `${unit}:${status}:${since}`;

/** The number of minutes shown in the flag line. */
export const timerMinutes = (limitS) => Math.round(limitS / 60);

/** The timeline line for a status timer flag. */
export function timerText(callsign, statusLabel, limitS) {
  return `Flag: ${callsign} has been ${String(statusLabel).toLowerCase()} for ${timerMinutes(limitS)} min`;
}

/**
 * A unit on a call whose crew has been quiet on the radio past the limit.
 * -> { quietS, due } or null. `due` is false during the cooldown after a welfare call.
 */
export function welfareDue({ status, incident, since, lastRadioAt, lastWelfareAt }, now = 0) {
  if (!incident || !WELFARE_STATUSES.includes(status)) return null;
  const baseline = Math.max(Number.isFinite(lastRadioAt) ? lastRadioAt : -Infinity, Number.isFinite(since) ? since : -Infinity);
  if (!Number.isFinite(baseline)) return null;
  const quietS = Math.max(0, now - baseline);
  if (quietS < WELFARE_QUIET_S) return null;
  const recent = Number.isFinite(lastWelfareAt) && now - lastWelfareAt < WELFARE_COOLDOWN_S;
  return { quietS, due: !recent };
}

/** The welfare radio call from dispatch to a quiet crew. */
export function welfareText(callsign) {
  return `${callsign}, dispatch checking on you. Give me your status.`;
}
