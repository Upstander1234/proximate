// driver.js: one civilian driver as a person whose state sets the parameters of
// a single driving model. No canned behaviors: alcohol, sleep loss, phone use,
// age and temperament change the Intelligent Driver Model's parameters, the
// perception delay, attention lapses, lane wander, compliance and how the siren
// is noticed. Pure functions; every random draw takes an injected rng.
//
// Coefficients cite their source. "No anchor" marks the ones that have none.

/** Blood alcohol is in g/dL (0.08 is the US per se limit). */

// Intelligent Driver Model, Treiber, Hennecke and Helbing (2000), Phys Rev E 62.
// Their city parameter set: T 1.5 s, s0 2 m, a 1.0 m/s2, b 1.5 m/s2, delta 4.
export const IDM_BASE = { T: 1.5, s0: 2.0, a: 1.0, b: 1.5, delta: 4 };

// Brake perception-reaction time of an alert driver to an expected event is about
// 0.7 s, an unexpected one about 1.25 s, a surprise about 1.5 s (Green 2000,
// Transportation Human Factors 2:195). 1.0 s is the mid value for ordinary traffic.
export const BASE_REACTION_S = 1.0;

// Standard deviation of lateral position on a highway drive, sober: about 0.18 to
// 0.20 m in the on-road test Verster and Roth use. Alcohol at 0.05 raises it about
// 2.4 cm (Verster and Roth 2011, the standard SDLP reference), so about 0.48 m per
// g/dL if linear. Higher doses are worse than linear; that is not modeled.
export const BASE_SDLP_M = 0.19;
export const SDLP_PER_BAC = 0.48;

// Alcohol and brake reaction time: impairment is measurable from 0.05 and grows
// with dose (Moskowitz and Fiorentino 2000, NHTSA DOT HS 809 028). The review gives
// no single slope; 2 s per g/dL (+0.16 s at 0.08) is a rough reading. No firm anchor.
export const REACTION_PER_BAC = 2.0;

// Sleep loss: 17 h awake impairs like 0.05 BAC and 24 h like 0.10 (Dawson and Reid
// 1997, Nature 388:235; Williamson and Feyer 2000, Occup Environ Med 57:649). A line
// through both points crosses zero at 10 h awake.
export const FATIGUE_ZERO_H = 10;
export const FATIGUE_BAC_PER_H = 0.05 / 7;

// Handheld phone conversation slows brake reaction about 0.25 s (Caird et al. 2008
// meta-analysis, Accid Anal Prev 40:1282). Texting makes eyes-off-road glances;
// glances over 2 s about double crash risk (Klauer et al. 2006, DOT HS 810 594).
export const PHONE_REACTION_S = 0.25;
export const PHONE_GLANCE_S = [1.0, 2.5];

// Crash relative risk by BAC, Blomberg et al. 2005 (Grand Rapids reanalysis),
// adjusted values. Used only to scale how often errors happen, interpolated in log.
const RR_TABLE = [[0, 1], [0.04, 1.18], [0.06, 1.38], [0.08, 2.69], [0.10, 4.79], [0.12, 10.3], [0.15, 22.1], [0.20, 81.8]];
export function crashRelativeRisk(bac) {
  if (!(bac > 0)) return 1;
  const t = RR_TABLE;
  if (bac >= t[t.length - 1][0]) return t[t.length - 1][1];
  for (let i = 1; i < t.length; i++) {
    if (bac <= t[i][0]) {
      const [x0, y0] = t[i - 1], [x1, y1] = t[i];
      const f = (bac - x0) / (x1 - x0);
      return Math.exp(Math.log(y0) + f * (Math.log(y1) - Math.log(y0)));
    }
  }
  return 1;
}

// Prevalence. NHTSA 2013-14 National Roadside Survey: weekend nighttime drivers
// 8.3% with any alcohol and 1.5% at or over 0.08; weekday daytime 1.1% with any.
// The shape of the positive tail (half under 0.05) is no anchor.
// Handheld phone use at a given moment about 3% (NHTSA NOPUS 2021); the share of
// drivers who use one at some point during a trip is no anchor (0.15 here).
export const PREVALENCE = {
  alcoholAny: { night: 0.083, day: 0.011 },
  alcoholOver08: { night: 0.015, day: 0.002 },
  phoneOnTrip: 0.15,
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function gauss(rng) {
  const u = Math.max(1e-12, rng()), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
const isNight = (hour) => hour >= 21 || hour < 5;

/**
 * Draw one driver. ctx: { hour (0-24 local clock), purpose ("commute"|"errand"|
 * "leisure"|"late") }. Returns plain data; params come from driverParams().
 */
export function drawDriver(rng, ctx = {}) {
  const hour = ctx.hour ?? 12;
  const night = isNight(hour);
  let bac = 0;
  const pAny = night ? PREVALENCE.alcoholAny.night : PREVALENCE.alcoholAny.day;
  const pOver = night ? PREVALENCE.alcoholOver08.night : PREVALENCE.alcoholOver08.day;
  const r = rng();
  if (r < pOver) bac = 0.08 + 0.12 * rng() * rng();
  else if (r < pAny) bac = 0.005 + 0.075 * rng();
  // Wake time about 07:00 with spread; 10% shift workers woke about 12 h off.
  // No anchor for the spread or the shift share.
  const shift = rng() < 0.1;
  const wake = (shift ? 19 : 7) + 1.5 * gauss(rng);
  const hoursAwake = ((hour - wake) % 24 + 24) % 24;
  const phone = rng() < PREVALENCE.phoneOnTrip;
  const age = Math.round(clamp(45 + 17 * gauss(rng), 16, 90));
  const aggression = clamp(gauss(rng), -2.5, 2.5);
  const musicLoud = rng() < 0.2; // no anchor
  const urgency = ctx.purpose === "late" ? 1 : ctx.purpose === "commute" ? 0.3 : 0;
  return { bac: +bac.toFixed(3), hoursAwake: +hoursAwake.toFixed(2), phone, age, aggression: +aggression.toFixed(3), musicLoud, urgency };
}

/** Sleep loss expressed as an equivalent BAC (Dawson and Reid). */
export function fatigueBacEquivalent(hoursAwake) {
  return Math.max(0, hoursAwake - FATIGUE_ZERO_H) * FATIGUE_BAC_PER_H;
}

/**
 * Turn a driver's state into model parameters. roadSpeedMps is the posted limit.
 *
 * weather (optional): { drive, grip } from the weather table or the settled road
 * (render/weatherTable.js, render/weatherCycle.js). drive scales the speed the driver
 * chooses; grip scales comfortable braking and acceleration, because a stop takes longer as
 * grip falls. Both are gameplay values [G]. Without weather the driver is on a dry road.
 */
export function driverParams(d, roadSpeedMps, weather = null) {
  const drive = clamp(weather?.drive ?? 1, 0.4, 1.2);
  const grip = clamp(weather?.grip ?? 1, 0.3, 1.2);
  const fat = fatigueBacEquivalent(d.hoursAwake);
  const impair = d.bac + fat; // combined BAC-equivalent; additivity is no anchor
  const ageRt = d.age > 60 ? 0.01 * (d.age - 60) : 0; // older drivers slower: no anchor for slope
  const reaction = BASE_REACTION_S + REACTION_PER_BAC * impair + (d.phone ? PHONE_REACTION_S : 0) + ageRt;
  // Desired speed: temperament and urgency push above the limit, about 8% per
  // sd of aggression (no anchor). Alcohol's effect on chosen speed is mixed in
  // the literature, so it is not applied.
  const speedFactor = clamp(1 + 0.08 * d.aggression + 0.08 * d.urgency, 0.8, 1.35);
  const T = clamp(IDM_BASE.T * (1 - 0.15 * d.aggression - 0.15 * d.urgency), 0.6, 2.5); // no anchor
  // Low grip: braking distance grows as 1/grip, so comfortable braking and acceleration shrink
  // with it and the IDM keeps a longer gap. Dry road: grip 1, unchanged.
  const a = clamp(IDM_BASE.a * (1 + 0.2 * d.aggression) * (0.55 + 0.45 * grip), 0.4, 2.0);
  const b = clamp(IDM_BASE.b * (1 + 0.15 * d.aggression) * grip, 0.5, 3.0);
  const sdlp = BASE_SDLP_M + SDLP_PER_BAC * impair;
  // Lapses: windows of no perception. Phone glances every 8-20 s while in use
  // (no anchor for the interval); fatigue microsleeps scale with sleep loss and
  // alcohol scales everything by its crash relative risk. Base rate no anchor.
  const rr = crashRelativeRisk(impair);
  const lapsePerMin = 0.05 * rr + (d.phone ? 4.5 : 0) + 0.4 * Math.max(0, d.hoursAwake - 18);
  // Signal compliance: probability of stopping for a stale yellow / rolling a stop
  // sign. Rises with aggression and impairment; no anchor.
  const runYellow = clamp(0.1 + 0.08 * d.aggression + 0.1 * d.urgency + 1.5 * impair, 0, 0.9);
  const rollStop = clamp(0.25 + 0.12 * d.aggression + 2 * impair, 0, 0.95);
  // Siren noticing: integration gain on loudness. Loud music and a phone cut it.
  const sirenGain = clamp((d.musicLoud ? 0.4 : 1) * (d.phone ? 0.6 : 1) / (1 + 8 * impair), 0.05, 1);
  return {
    v0: roadSpeedMps * speedFactor * drive, T, s0: IDM_BASE.s0, a, b, delta: IDM_BASE.delta,
    reaction, sdlp, lapsePerMin, runYellow, rollStop, sirenGain, impair, grip,
  };
}

/**
 * IDM acceleration. v own speed, gap bumper gap to leader (Infinity if none),
 * dv = v - vLeader (positive when closing).
 */
export function idmAccel(p, v, gap, dv) {
  const free = 1 - Math.pow(Math.max(0, v) / Math.max(0.1, p.v0), p.delta);
  if (!Number.isFinite(gap)) return p.a * free;
  const sStar = p.s0 + Math.max(0, v * p.T + (v * dv) / (2 * Math.sqrt(p.a * p.b)));
  return p.a * (free - Math.pow(sStar / Math.max(0.1, gap), 2));
}

/**
 * Siren reaction drawn once, when the driver first notices. Base weights
 * (user direction 2026-12-14; no anchor): pull right 70%, freeze 15%, never
 * hear 15%. Impairment and distraction shift weight to freezing and not hearing.
 */
export const SIREN_BASE_WEIGHTS = { pullRight: 0.70, freeze: 0.15, oblivious: 0.15 };
export function sirenWeights(d, base = SIREN_BASE_WEIGHTS) {
  const i = (d.bac + fatigueBacEquivalent(d.hoursAwake)) / 0.08 + (d.phone ? 0.5 : 0) + (d.musicLoud ? 0.5 : 0);
  const w = { pullRight: base.pullRight, freeze: base.freeze * (1 + i), oblivious: base.oblivious * (1 + 1.5 * i) };
  const s = w.pullRight + w.freeze + w.oblivious;
  return { pullRight: w.pullRight / s, freeze: w.freeze / s, oblivious: w.oblivious / s };
}
export function drawSirenReaction(rng, d, base) {
  const w = sirenWeights(d, base);
  const r = rng();
  return r < w.pullRight ? "pullRight" : r < w.pullRight + w.freeze ? "freeze" : "oblivious";
}

/**
 * Noticing integrates loudness over time (idea from the deleted DrivingScene.jsx).
 * level is a 0..1 loudness at the driver; returns the updated accumulator.
 * Noticed when it passes NOTICE_THRESHOLD. An oblivious driver never notices.
 */
export const NOTICE_THRESHOLD = 1.0;
export function accumulateNotice(acc, level, params, dt) {
  return acc + level * params.sirenGain * dt;
}

/**
 * Doppler factor heard by a listener: f'/f = (c + vL) / (c - vS), where vL is the
 * listener's speed toward the source and vS the source's speed toward the
 * listener (both along the line joining them). Positions and velocities in m and
 * m/s, any consistent frame. c 343 m/s (dry air, 20 C).
 */
export const SOUND_SPEED = 343;
export function dopplerFactor(srcPos, srcVel, lisPos, lisVel, c = SOUND_SPEED) {
  const dx = lisPos[0] - srcPos[0], dy = lisPos[1] - srcPos[1], dz = lisPos[2] - srcPos[2];
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-6) return 1;
  const ux = dx / d, uy = dy / d, uz = dz / d; // source -> listener
  const vS = srcVel[0] * ux + srcVel[1] * uy + srcVel[2] * uz;
  const vL = -(lisVel[0] * ux + lisVel[1] * uy + lisVel[2] * uz);
  return (c + vL) / Math.max(1, c - vS);
}
