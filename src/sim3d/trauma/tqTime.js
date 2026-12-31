// tqTime.js: the time written on a tourniquet and how long it has been on. Pure text and
// clock arithmetic; no patient state and no Babylon.
import { clockHM } from "../call/callClock.js";

/** The mark written on a tourniquet placed at simS seconds into a call starting at startHour. */
export function markTourniquet(simS, startHour = 12) {
  const at = Math.max(0, Number(simS) || 0);
  return { at, clock: clockHM(startHour, at) };
}

/** Sim seconds a marked tourniquet has been on. */
export function tourniquetElapsedS(mark, nowS) {
  return Math.max(0, (Number(nowS) || 0) - (Number(mark?.at) || 0));
}

/** Plain English duration for a report or a check. */
export function elapsedText(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const m = Math.floor(total / 60), s = total % 60;
  const mins = `${m} ${m === 1 ? "minute" : "minutes"}`;
  const secs = `${s} ${s === 1 ? "second" : "seconds"}`;
  return m ? `${mins} ${secs}` : secs;
}

export function tourniquetMarkNote(siteName, clock) {
  return `You take the marker from your pocket and write ${clock} on the tourniquet on the ${siteName}.`;
}

export function tourniquetCheckNote(siteName, mark, nowS) {
  const secs = tourniquetElapsedS(mark, nowS);
  return `The tourniquet on the ${siteName} was marked at ${mark.clock} and has been on for ${elapsedText(secs)}.`;
}
