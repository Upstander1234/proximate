// format.js: clock and duration words for the MCI screens and reports. Pure, no DOM.

/** Wall clock for a sim time t (seconds from the shift's start hour). "14:03" or "14:03:07". */
export function clockAt(startHour = 0, t = 0, seconds = true) {
  const s = Math.floor(startHour * 3600 + (t ?? 0)) % 86400;
  const two = (n) => String(n).padStart(2, "0");
  return `${two(Math.floor(s / 3600))}:${two(Math.floor(s / 60) % 60)}${seconds ? `:${two(s % 60)}` : ""}`;
}

/** A length of time as somebody would say it: "40 seconds", "3 minutes 10 seconds". */
export function durationText(sec) {
  const s = Math.max(0, Math.round(sec ?? 0));
  const m = Math.floor(s / 60), r = s % 60;
  const unit = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (!m) return unit(r, "second");
  return r ? `${unit(m, "minute")} ${unit(r, "second")}` : unit(m, "minute");
}
