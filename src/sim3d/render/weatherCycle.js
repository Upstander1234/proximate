// weatherCycle.js: the weather through a shift, as plain rules (no Babylon, no DOM), so it
// checks in Node and so render/immersion.js can pass the current kind to weather.js and the
// road's grip to traffic and the ambulance.
//
// A spell of weather lasts a few minutes [G]. NEXT is a rough picture of what follows what
// in a coastal Pacific city, not a weather model. Snow is drawn only in the cool hours
// (night and early morning), because there is no temperature model here [G].
//
// The road settles. Wetness builds while rain or snow falls and dries off slowly after it
// stops; snow cover builds slower and melts slower still. Grip is the weather's own grip
// (weatherTable.js, [G]) reached only as the road settles, and never better than the wet or
// snowy road left behind. So rain starts on a dry road and ends on one that stays wet.
import { WEATHER, weatherOf } from "./weatherTable.js";

export const SPELL_S = [180, 420];  // [G] a spell lasts 3 to 7 minutes of sim time
export const RAIN_WET_S = 45;       // [G] rain wets the road over about 45 s
export const SNOW_SETTLE_S = 90;    // [G] snow builds up over about 90 s
export const DRY_S = 240;           // [G] a wet road dries over about 4 minutes
export const MELT_S = 600;          // [G] snow cover melts over about 10 minutes
export const HEAT_DRY_X = 2;        // [G] sunshine and heat dry a road about twice as fast
export const WET_LOSS = 1 - WEATHER.rain.grip;   // grip still lost on a wet road (0.3)
export const SNOW_LOSS = 1 - WEATHER.snow.grip;  // grip still lost under snow cover (0.5)

// What may follow each kind: [kind, weight] [G].
export const NEXT = {
  clear: [["clear", 0.60], ["rain", 0.28], ["fog", 0.12]],
  rain: [["clear", 0.60], ["rain", 0.20], ["fog", 0.20]],
  fog: [["clear", 0.70], ["rain", 0.15], ["fog", 0.15]],
  snow: [["snow", 0.35], ["clear", 0.45], ["fog", 0.20]],
  heat: [["heat", 0.45], ["clear", 0.45], ["rain", 0.10]],
};
export const NIGHT_SNOW = 0.08;     // [G] chance a clear night turns to snow

// Plain sentences for the scene feed. No em dashes.
export const CHANGE_NOTE = {
  clear: "The sky clears.",
  rain: "Rain starts to fall.",
  fog: "Fog rolls in.",
  snow: "Snow starts to fall.",
  heat: "The heat builds.",
};

const known = (k) => Object.prototype.hasOwnProperty.call(WEATHER, k);
const moveToward = (x, target, step) => (x < target ? Math.min(target, x + step) : Math.max(target, x - step));

/** Whether the hour is cool enough for snow in this model (no temperature model). */
export const snowAllowed = (hour) => hour < 7 || hour >= 19;

/** The kind that follows `kind` next, drawn from NEXT. */
export function nextKind(kind, { rng = Math.random, hour = 12 } = {}) {
  const opts = NEXT[kind] ?? NEXT.clear;
  let sum = 0;
  for (const [, w] of opts) sum += w;
  let r = rng() * sum, out = opts[opts.length - 1][0];
  for (const [k, w] of opts) if ((r -= w) <= 0) { out = k; break; }
  // Rain in a cool hour sometimes falls as snow; snow only starts that way.
  if (out === "rain" && snowAllowed(hour) && rng() < NIGHT_SNOW) out = "snow";
  return out;
}

/**
 * createWeatherCycle({ rng, start, hour }) -> {
 *   kind, update(dt), reset(kind), conditions(), gripNow(), driveNow(), wet, snowCover, until
 * }
 * update(dt) returns { changed, from, kind, note }.
 */
export function createWeatherCycle({ rng = Math.random, start = "clear", hour = 12 } = {}) {
  let kind = known(start) ? start : "clear";
  let clock = 0, until = 0, wet = 0, snowCover = 0;
  const spell = () => { until = clock + SPELL_S[0] + rng() * (SPELL_S[1] - SPELL_S[0]); };
  spell();

  function reset(next) {
    kind = known(next) ? next : "clear";
    clock = 0; wet = 0; snowCover = 0;
    spell();
    return kind;
  }

  function update(dt) {
    const from = kind;
    dt = Math.max(0, Number.isFinite(dt) ? dt : 0);
    clock += dt;
    const falling = kind === "rain" || kind === "snow";
    const wetRate = kind === "snow" ? 1 / SNOW_SETTLE_S : 1 / RAIN_WET_S;
    wet = moveToward(wet, falling ? 1 : 0, (falling ? wetRate : (kind === "heat" ? HEAT_DRY_X : 1) / DRY_S) * dt);
    snowCover = moveToward(snowCover, kind === "snow" ? 1 : 0, (kind === "snow" ? 1 / SNOW_SETTLE_S : 1 / MELT_S) * dt);
    if (clock >= until) {
      const next = nextKind(kind, { rng, hour });
      if (next !== kind) kind = next;
      spell();
    }
    const changed = kind !== from;
    return { changed, from, kind, note: changed ? CHANGE_NOTE[kind] : null };
  }

  /** Grip of the road right now: this weather's own grip as the road settles, plus what is left over. */
  function gripNow() {
    const table = weatherOf(kind).grip;
    const settled = kind === "rain" ? wet : kind === "snow" ? Math.max(wet, snowCover) : 1;
    const current = 1 - (1 - table) * settled;
    const lingering = 1 - Math.max(WET_LOSS * wet, SNOW_LOSS * snowCover);
    return Math.min(current, lingering);
  }
  const driveNow = () => weatherOf(kind).drive;
  const conditions = () => ({ kind, grip: gripNow(), drive: driveNow() });

  return {
    reset, update, gripNow, driveNow, conditions,
    get kind() { return kind; },
    get wet() { return wet; },
    get snowCover() { return snowCover; },
    get until() { return until; },
  };
}
