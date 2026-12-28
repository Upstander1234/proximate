// callClock.js: the time of day on a call. The dispatch screen, the crew's watch and the paperwork
// all read it, so a time written on a form can be checked against what the player could see.

const DAY_MIN = 24 * 60;

/** Minutes past midnight at `simS` seconds into a call that began at `startHour`. */
export const clockMinutes = (startHour, simS = 0) => Math.floor((startHour * 3600 + Math.max(0, simS)) / 60) % DAY_MIN;

/** "14:07" */
export function clockHM(startHour, simS = 0) {
  const m = clockMinutes(startHour, simS);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Minutes past midnight for "14:07", "1407" or "9:05"; null for anything else. */
export function parseHM(text) {
  const m = String(text ?? "").trim().match(/^([01]?\d|2[0-3])\s*[:h.]?\s*([0-5]\d)$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** How far apart two times of day are, in minutes, either side of midnight. */
export function minutesApart(a, b) {
  const d = Math.abs(a - b) % DAY_MIN;
  return Math.min(d, DAY_MIN - d);
}
