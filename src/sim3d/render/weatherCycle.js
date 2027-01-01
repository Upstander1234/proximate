// weatherCycle.js: the weather through a shift, as plain rules (no Babylon, no DOM), so it
// checks in Node and so render/immersion.js can pass the current kind to weather.js and the
// road's grip to traffic and the ambulance.
//
// A spell of weather lasts a few minutes [G]. NEXT is a rough picture of what follows what
// in a coastal Pacific city, not a weather model. Snow, ice and cold are drawn only in the cool
// hours (night and early morning), because there is no temperature model here [G].
//
// Each spell also has an intensity (src/weather/hazards.js) and a length from its hazard
// definition. The cycle exposes the full hazard state for the scene risk panel and the weather
// HUD, including the next kind expected when the spell ends.
//
// The road settles. Wetness builds while rain or snow falls and dries off slowly after it
// stops; snow cover builds slower and melts slower still; ice glazes over in about a minute
// and melts over the same slow MELT_S. Grip is the weather's own grip (weatherTable.js, [G])
// reached only as the road settles, and never better than the wet, snowy or icy road left
// behind. So rain starts on a dry road and ends on one that stays wet, and ice outlasts the
// spell that made it.
import { WEATHER, weatherOf } from "./weatherTable.js";
import { hazardDurationS, hazardIntensity, hazardState, randomWeatherKind, HAZARD_NOTE } from "../../weather/hazards.js";

export const SPELL_S = [180, 420];  // [G] a spell lasts 3 to 7 minutes of sim time
export const RAIN_WET_S = 45;       // [G] rain wets the road over about 45 s
export const SNOW_SETTLE_S = 90;    // [G] snow builds up over about 90 s
export const ICE_FREEZE_S = 60;     // [G] ice glazes the road over about a minute
export const DRY_S = 240;           // [G] a wet road dries over about 4 minutes
export const MELT_S = 600;          // [G] snow cover and ice melt over about 10 minutes
export const HEAT_DRY_X = 2;        // [G] sunshine and heat dry a road about twice as fast
export const WET_LOSS = 1 - WEATHER.rain.grip;   // grip still lost on a wet road (0.3)
export const SNOW_LOSS = 1 - WEATHER.snow.grip;  // grip still lost under snow cover (0.5)
export const ICE_LOSS = 1 - WEATHER.ice.grip;    // grip still lost on an icy road (0.75)

// What may follow each kind: [kind, weight] [G]. Existing clear/rain/fog/snow/ice/heat
// transitions keep their original order so seeded shifts keep their weather history.
export const NEXT = {
  clear: [["clear", 0.58], ["rain", 0.26], ["fog", 0.12], ["ice", 0.04]],
  rain: [["clear", 0.60], ["rain", 0.20], ["fog", 0.20], ["flood", 0.08], ["wind", 0.08], ["lightning", 0.06]],
  fog: [["clear", 0.70], ["rain", 0.15], ["fog", 0.15], ["dust", 0.06]],
  snow: [["snow", 0.32], ["clear", 0.42], ["fog", 0.16], ["ice", 0.10]],
  ice: [["clear", 0.60], ["ice", 0.20], ["snow", 0.20], ["cold", 0.08]],
  heat: [["heat", 0.45], ["clear", 0.45], ["rain", 0.10], ["dust", 0.06], ["wind", 0.05]],
  flood: [["rain", 0.40], ["clear", 0.30], ["flood", 0.20], ["wind", 0.10]],
  wind: [["clear", 0.45], ["wind", 0.25], ["rain", 0.15], ["dust", 0.10], ["lightning", 0.05]],
  cold: [["snow", 0.35], ["clear", 0.35], ["cold", 0.20], ["ice", 0.10]],
  lightning: [["rain", 0.40], ["clear", 0.35], ["wind", 0.15], ["lightning", 0.10]],
  dust: [["clear", 0.55], ["wind", 0.25], ["dust", 0.20]],
};
export const NIGHT_SNOW = 0.08;     // [G] chance a clear night turns to snow

// Plain sentences for the scene feed. No em dashes.
export const CHANGE_NOTE = { ...HAZARD_NOTE };

const known = (k) => Object.prototype.hasOwnProperty.call(WEATHER, k) && k !== "random";
const moveToward = (x, target, step) => (x < target ? Math.min(target, x + step) : Math.max(target, x - step));

/** Whether the hour is cool enough for snow in this model (no temperature model). */
export const snowAllowed = (hour) => hour < 7 || hour >= 19;
/** Whether the hour is cool enough for ice (the same cool hours; no temperature model). */
export const iceAllowed = (hour) => hour < 7 || hour >= 19;

/** The kind that follows `kind` next, drawn from NEXT. */
export function nextKind(kind, { rng = Math.random, hour = 12 } = {}) {
  const opts = NEXT[kind] ?? NEXT.clear;
  let sum = 0;
  for (const [, w] of opts) sum += w;
  let r = rng() * sum, out = opts[opts.length - 1][0];
  for (const [k, w] of opts) if ((r -= w) <= 0) { out = k; break; }
  // Rain in a cool hour sometimes falls as snow; snow only starts that way.
  if (out === "rain" && snowAllowed(hour) && rng() < NIGHT_SNOW) out = "snow";
  // Ice and cold need a cold hour: drawn in the day, they are a clear spell instead.
  if ((out === "ice" || out === "cold") && !iceAllowed(hour)) out = "clear";
  return out;
}

/**
 * createWeatherCycle({ rng, start, hour }) -> {
 *   kind, update(dt), reset(kind), conditions(), gripNow(), driveNow(), wet, snowCover, iceCover,
 *   until, intensity, remainingS, next, state()
 * }
 * update(dt) returns { changed, from, kind, note, intensity }.
 */
export function createWeatherCycle({ rng = Math.random, start = "clear", hour = 12 } = {}) {
  let clock = 0, until = 0, wet = 0, snowCover = 0, iceCover = 0;
  let kind = "clear", intensity = 0.5, next = "clear", spellLen = 300;
  const pickKind = (wanted) => (wanted === "random" ? randomWeatherKind({ rng, hour }) : known(wanted) ? wanted : "clear");
  const spell = (wanted = null) => {
    if (wanted != null) kind = pickKind(wanted);
    intensity = hazardIntensity(kind, rng);
    spellLen = hazardDurationS(kind, rng);
    until = clock + spellLen;
    next = nextKind(kind, { rng, hour });
  };
  spell(start);

  function reset(nextWanted) {
    clock = 0; wet = 0; snowCover = 0; iceCover = 0;
    spell(nextWanted);
    return kind;
  }

  function update(dt) {
    const from = kind;
    dt = Math.max(0, Number.isFinite(dt) ? dt : 0);
    clock += dt;
    const falling = kind === "rain" || kind === "snow" || kind === "flood" || kind === "lightning";
    const wetRate = kind === "snow" ? 1 / SNOW_SETTLE_S : 1 / RAIN_WET_S;
    wet = moveToward(wet, falling ? 1 : 0, (falling ? wetRate : (kind === "heat" ? HEAT_DRY_X : 1) / DRY_S) * dt);
    snowCover = moveToward(snowCover, kind === "snow" ? 1 : 0, (kind === "snow" ? 1 / SNOW_SETTLE_S : 1 / MELT_S) * dt);
    iceCover = moveToward(iceCover, kind === "ice" || kind === "cold" ? 1 : 0, (kind === "ice" || kind === "cold" ? 1 / ICE_FREEZE_S : (kind === "heat" ? HEAT_DRY_X : 1) / MELT_S) * dt);
    if (clock >= until) {
      const drawn = next;
      if (drawn !== kind) kind = drawn;
      spell();
    }
    const changed = kind !== from;
    return { changed, from, kind, note: changed ? CHANGE_NOTE[kind] : null, intensity };
  }

  /** Grip of the road right now: this weather's own grip as the road settles, plus what is left over. */
  function gripNow() {
    const table = weatherOf(kind).grip;
    if (kind === "flood") return table;
    const settled = kind === "rain" ? wet : kind === "snow" ? Math.max(wet, snowCover) : kind === "ice" ? iceCover : 1;
    const current = 1 - (1 - table) * settled;
    const lingering = 1 - Math.max(WET_LOSS * wet, SNOW_LOSS * snowCover, ICE_LOSS * iceCover);
    return Math.min(current, lingering);
  }
  const driveNow = () => weatherOf(kind).drive;
  const remainingS = () => Math.max(0, until - clock);
  const state = () => hazardState(kind, { intensity, remainingS: remainingS(), durationS: spellLen });
  const conditions = () => {
    const h = state();
    return { kind, grip: gripNow(), drive: driveNow(), wet, snowCover, iceCover, intensity: h.intensity, visibilityM: h.effects.visibilityM,
      windMps: h.effects.windMps, floodDepthM: h.effects.floodDepthM };
  };

  return {
    reset, update, gripNow, driveNow, conditions, state,
    get kind() { return kind; },
    get wet() { return wet; },
    get snowCover() { return snowCover; },
    get iceCover() { return iceCover; },
    get until() { return until; },
    get intensity() { return intensity; },
    get remainingS() { return remainingS(); },
    get next() { return next; },
  };
}
