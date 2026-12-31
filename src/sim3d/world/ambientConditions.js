// ambientConditions.js: the weather and road conditions in the world right now, in one place
// that game/immersion.js writes each frame and traffic/traffic.js reads when it steps. Pure data,
// no Babylon, no DOM. Without anything set it is a dry clear day, so every other caller (tests,
// the slice map, the story city) sees the same traffic it always did.
import { weatherOf } from "../render/weatherTable.js";

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const CLEAR = { kind: "clear", grip: weatherOf("clear").grip, drive: weatherOf("clear").drive, intensity: 0.4, visibilityM: 1400, windMps: 3 };
let current = { ...CLEAR };

/** Set what the world is like now: { kind, grip, drive }. Missing or bad values fall back to the kind's table. */
export function setAmbientConditions(c) {
  const kind = typeof c?.kind === "string" ? c.kind : "clear";
  const table = weatherOf(kind);
  const grip = Number.isFinite(c?.grip) ? clamp(c.grip, 0.2, 1.2) : table.grip;
  const drive = Number.isFinite(c?.drive) ? clamp(c.drive, 0.3, 1.2) : table.drive;
  const fx = c?.effects ?? {};
  const intensity = Number.isFinite(c?.intensity) ? clamp(c.intensity, 0, 1) : 0.5;
  const visibilityM = Number.isFinite(c?.visibilityM) ? clamp(c.visibilityM, 20, 5000) : Number.isFinite(fx.visibilityM) ? fx.visibilityM : 1400;
  const windMps = Number.isFinite(c?.windMps) ? clamp(c.windMps, 0, 60) : Number.isFinite(fx.windMps) ? clamp(fx.windMps, 0, 60) : 3;
  current = Object.freeze({ kind, grip, drive, intensity, visibilityM, windMps });
  return current;
}

/** What traffic reads each step: { kind, grip, drive } (frozen). */
export function ambientConditions() {
  return current;
}

/** Back to a dry clear day (tests, and a world with no weather running). */
export function clearAmbientConditions() {
  current = { ...CLEAR };
  return current;
}
