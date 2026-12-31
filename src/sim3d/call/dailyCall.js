// dailyCall.js: the daily call (W046). One call picked from the date, the same for everyone on
// that UTC date, with the same seed for its scene variation. Offline and pure: no server, no
// account, no DOM, no protected physiology. Also builds the key times and the share text.
import { encodeCase } from "../../scenarios/variation.js";
import { rateCall } from "../shift/shiftScore.js";

// Hand-staged calls that a shift can draw and that play end to end. Kept here as a fixed list so
// the daily pick and its check do not depend on the heavy 3D scenario loader.
export const DAILY_POOL = [
  "od", "respArrest", "panicAttackHyperventilation", "benignFaint", "chronicBackPain",
  "testicularTorsion", "hyperkalemiaMissedDialysis", "hypothyroidSluggish",
  "copdExacerbationCall", "symptomaticBradycardia", "pleuralEffusionCall",
  "deepVeinThrombosis", "bowelObstruction", "firstDegreeAVBlock", "covidPneumonia",
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The UTC calendar date as YYYY-MM-DD. The daily call uses the same date for everyone. */
export function todayKey(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  return (Number.isNaN(d.getTime()) ? new Date() : d).toISOString().slice(0, 10);
}

function hash32(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** The call for one date: { date, scen, seed, code }. Same date always gives the same answer. */
export function dailyCall(dateOrNow = new Date(), { pool = DAILY_POOL } = {}) {
  const date = typeof dateOrNow === "string" && DATE_RE.test(dateOrNow) ? dateOrNow : todayKey(dateOrNow);
  const keys = pool?.length ? pool : DAILY_POOL;
  const h = hash32(`daily-call:${date}`);
  const scen = keys[h % keys.length];
  const seed = h % 32768;
  return { date, scen, seed, code: encodeCase(scen, seed) };
}

/** Time as m:ss, or "not recorded" when the moment did not happen. */
export function dailyTimeText(sec) {
  if (sec == null || !Number.isFinite(sec)) return "not recorded";
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The three daily key times from a call result:
 *   time to first contact: dispatch (or call start) to the first hands-on action or finding
 *   time on scene: arrival to leaving the scene (departure or disposition)
 *   time to the hospital: leaving the scene to arrival at the hospital
 * Each row is { id, name, seconds } with seconds null when the moment did not happen.
 */
export function dailyKeyTimes(result = {}) {
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const dispatchedAt = num(result.dispatchedAt);
  const contactAt = num(result.firstContactAt);
  const arrivedAt = num(result.arrivedAt);
  const leftAt = num(result.leftAt);
  const hospitalAt = num(result.hospitalAt);
  const span = (a, b) => (a == null || b == null ? null : Math.max(0, b - a));
  return [
    { id: "contact", name: "Time to first contact", seconds: span(dispatchedAt ?? 0, contactAt) },
    { id: "scene", name: "Time on scene", seconds: span(arrivedAt, leftAt) },
    { id: "hospital", name: "Time to the hospital", seconds: span(leftAt, hospitalAt) },
  ];
}

/** The daily result in one pure summary: rating, key times and the text a player copies to a friend. */
export function dailySummary(result = {}, { date = "", title = "" } = {}) {
  const rating = rateCall(result);
  const keyTimes = dailyKeyTimes(result);
  const head = `Proximate daily call${date ? ` ${date}` : ""}${title || result.title ? `: ${title || result.title}` : ""}`;
  const lines = [head, `Grade ${rating.grade} (${rating.overall} of 100)`];
  for (const row of keyTimes) lines.push(`${row.name}: ${dailyTimeText(row.seconds)}`);
  return { rating, keyTimes, text: lines.join("\n") };
}
