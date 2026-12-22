// bvmQuality.js: how good the player's bagging is, from the breaths they actually delivered.
// One rule for the 2D BvmMinigame and the 3D scene, so the same squeezes ventilate the same patient
// the same way in both. The numbers feed pat.bvmVolQ / pat.bvmRateQ (engine: physio/pk.js, which
// scales the assisted ventilation by them and lets them lapse 12 s after the last update).
//
//   volume: a squeeze held to 0.4 or more of the bag lifts the chest (VOL_LO); gentler than that
//     scales delivery down, floored at 0.2. Beyond VOL_HI the stomach fills (the minigame's message).
//     The 0.4-0.7 band is the game's own "visible chest rise" window, a gameplay abstraction of
//     "just enough volume to see the chest rise" (AHA: about 6-8 mL/kg, over 1 s).
//   rate: breaths per minute over the last four breaths, capped by how long it has been since the
//     last one, against the 10/min target (AHA 2020: one breath every 6 s, adult with a pulse).
export const VOL_LO = 0.4, VOL_HI = 0.7;
export const TARGET_RATE = 10;

/**
 * breaths: [{ t (ms), v (0..1) }], oldest first. Returns null until there is a breath to judge.
 * floor: the least volume factor a squeeze counts for. The 2D minigame keeps its 0.2; the 3D
 * mask passes 0, because there v is the volume that got past the cushion, and a mask held off
 * the face delivers nothing.
 */
export function bvmQuality(breaths, nowMs, { floor = 0.2 } = {}) {
  if (!breaths.length) return null;
  const recent = breaths.slice(-4);
  const sinceLast = (nowMs - recent[recent.length - 1].t) / 1000;
  let bpm = 0;
  if (recent.length >= 2) bpm = 60 / ((recent[recent.length - 1].t - recent[0].t) / 1000 / (recent.length - 1));
  // No squeeze for longer than two intervals: ventilation is stopping.
  const cap = sinceLast > 0 ? 60 / sinceLast : bpm;
  const eff = recent.length >= 2 ? Math.min(bpm, Math.max(cap, 0)) : Math.min(TARGET_RATE, cap);
  const avgV = recent.reduce((a, c) => a + c.v, 0) / recent.length;
  return {
    eff,
    volQ: avgV >= VOL_LO ? 1 : Math.max(floor, avgV / VOL_LO),
    rateQ: Math.max(0, Math.min(2, eff / TARGET_RATE)),
  };
}
