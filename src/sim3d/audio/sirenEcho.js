// sirenEcho.js: the rule for how a siren echoes between buildings. Pure, no audio nodes,
// so it can be tuned and checked in Node (src/scripts/verifySirenEcho.mjs). siren.js turns
// the returned taps into delayed, low-passed copies of the same synthesized siren.
//
// sirenEchoPlan(position, buildings) takes the siren position { x, z } and nearby building
// heights. A building entry can be a world building record ({ pos: { x, y }, height,
// footprint }), a simple { x, z, height }, { distance, height }, or just a height number.
// No building near, or no building tall enough, gives no taps: the dry siren is not doubled.

export const SIREN_ECHO = {
  minHeightM: 8,          // shorter buildings do not make an echo
  tallHeightM: 30,        // at or above this a building is fully tall for echo
  maxDistanceM: 42,       // farther than this, a building does not count
  minScore: 0.12,         // below this there is no audible echo
  secondTapScore: 0.78,   // at or above this a second, later echo joins
  baseDelayS: 0.11,       // shortest echo (short, low building)
  extraDelayS: 0.23,      // added for tall close buildings
  secondDelayFactor: 1.75, // second echo later than the first
  baseGain: 0.06,         // quietest echo, relative to the dry siren
  extraGain: 0.22,        // added for tall close buildings
  maxGain: 0.34,
  secondGainFactor: 0.62, // second echo quieter than the first
  baseCutoffHz: 1700,     // low-pass on the first echo
  minCutoffHz: 520,       // darker for tall close buildings
  secondCutoffFactor: 0.72,
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function buildingInfo(b, at) {
  if (typeof b === "number") return { height: b, distance: 0 };
  if (!b || typeof b !== "object") return null;
  const height = Number(b.height ?? b.h ?? 0);
  let distance;
  if (b.distance != null && Number.isFinite(Number(b.distance))) distance = Number(b.distance);
  else {
    const x = Number(b.x ?? b.pos?.x);
    const z = Number(b.z ?? b.pos?.y ?? b.pos?.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
    const half = b.footprint ? Math.hypot(Number(b.footprint.w) || 0, Number(b.footprint.d) || 0) * 0.35 : 0;
    distance = Math.max(0, Math.hypot(x - at.x, z - at.z) - half);
  }
  return { height, distance };
}

/**
 * The echo plan for a siren at position { x, z } with nearby buildings. Returns
 * { score, taps: [{ delay, gain, cutoff }], wet } where wet is the total echo gain.
 */
export function sirenEchoPlan(at = { x: 0, z: 0 }, buildings = [], tune = SIREN_ECHO) {
  const position = { x: Number(at?.x) || 0, z: Number(at?.z) || 0 };
  let score = 0;
  for (const raw of Array.isArray(buildings) ? buildings : []) {
    const info = buildingInfo(raw, position);
    if (!info) continue;
    if (!(info.height > tune.minHeightM) || !(info.distance < tune.maxDistanceM)) continue;
    const h = clamp01((info.height - tune.minHeightM) / (tune.tallHeightM - tune.minHeightM));
    const d = clamp01(1 - info.distance / tune.maxDistanceM);
    const s = h * (0.35 + 0.65 * d);
    if (s > score) score = s;
  }
  if (score < tune.minScore) return { score, taps: [], wet: 0 };
  const delay = tune.baseDelayS + score * tune.extraDelayS;
  const gain = Math.min(tune.maxGain, tune.baseGain + score * tune.extraGain);
  const cutoff = tune.baseCutoffHz - score * (tune.baseCutoffHz - tune.minCutoffHz);
  const taps = [{ delay, gain, cutoff }];
  if (score >= tune.secondTapScore) {
    taps.push({
      delay: delay * tune.secondDelayFactor,
      gain: gain * tune.secondGainFactor,
      cutoff: cutoff * tune.secondCutoffFactor,
    });
  }
  const wet = taps.reduce((sum, tap) => sum + tap.gain, 0);
  return { score, taps, wet };
}
