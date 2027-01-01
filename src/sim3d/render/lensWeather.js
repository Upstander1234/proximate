// lensWeather.js: rain drops, fog and windshield wipers as pure state (no engine).
// Drops sit on the body camera lens, then run down; the lens fogs in cold or when a
// nearby patient breathes out, and clears once the air warms or the breath stops.
// Wipers sweep only while driving in rain, and rest straight back down otherwise.
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (x) => x * x * (3 - 2 * x);

export const RAIN_KINDS = new Set(["rain", "flood", "lightning"]);
export const COLD_FOG = { cold: 0.85, snow: 0.65, ice: 0.5, fog: 0.25 };
export const DROP_COUNT = 14;
export const MAX_FOG = 0.95;
export const WIPER_REST = -1.05, WIPER_ARC = 2.1;

function rngFrom(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function createLensWeather({ seed = 7 } = {}) {
  const rnd = rngFrom(seed);
  const drops = Array.from({ length: DROP_COUNT }, () => ({
    x: rnd(), y: rnd(), size: 0.55 + rnd() * 0.9, speed: 0.08 + rnd() * 0.16, hold: rnd() * 3.5,
  }));
  const s = { kind: "clear", cold: 0, rain: 0, wet: 0, fog: 0, breath: 0, fogTarget: 0, clock: 0, drops };

  function setWeather(kind) {
    s.kind = kind ?? "clear";
    s.cold = COLD_FOG[s.kind] ?? 0;
    s.rain = RAIN_KINDS.has(s.kind) ? 1 : 0;
    return s;
  }
  /** Nearby exhaled breath, 0..1 (only when the patient is close and breathing out). */
  function setBreath(v) { s.breath = clamp(v); return s; }

  function update(dt, { mode = "foot", vehicleMps = 0 } = {}) {
    dt = Math.max(0, Math.min(0.1, dt));
    s.clock += dt;
    const exposed = mode === "foot";
    const wetTarget = s.rain && exposed ? 1 : 0;
    s.wet += (wetTarget - s.wet) * (1 - Math.exp(-(wetTarget > s.wet ? 0.9 : 0.35) * dt));
    // Rain on the lens while on foot; a dry inside window dries the lens over time.
    const wanted = clamp(s.cold * 0.75 + s.breath * 0.95, 0, MAX_FOG);
    s.fogTarget = wanted;
    const rate = wanted > s.fog ? 0.85 : 0.5;
    s.fog += (wanted - s.fog) * (1 - Math.exp(-rate * dt));
    s.breath *= Math.exp(-1.8 * dt);
    if (s.wet > 0.001) {
      for (const d of drops) {
        if (d.hold > 0) d.hold = Math.max(0, d.hold - dt);          // sitting on the lens
        else {
          d.y -= d.speed * dt * (0.35 + 0.65 * s.wet) * (1 + Math.min(1, Math.abs(vehicleMps) / 12) * 0.4);
          if (d.y < -0.05) {                                         // ran off the bottom: a fresh drop
            d.y = 1.05; d.x = rnd(); d.size = 0.55 + rnd() * 0.9;
            d.speed = 0.08 + rnd() * 0.16; d.hold = 0.8 + rnd() * 3.0;
          }
        }
      }
    }
    return s;
  }

  return { state: s, setWeather, setBreath, update, isRaining: () => s.kind === "rain" || s.rain > 0,
    get wet() { return s.wet; }, get fog() { return s.fog; }, get drops() { return s.drops; } };
}

export const sharedLensWeather = createLensWeather();

/** Wipers: sweep a full arc while driving in rain, rest at the bottom otherwise. */
export function createWipers() {
  const s = { angle: WIPER_REST, phase: 0, active: false };
  function update(dt, { rain = false, driving = false, speed = 0 } = {}) {
    dt = Math.max(0, Math.min(0.1, dt));
    const active = !!rain && !!driving && Math.abs(speed) > 0.2;
    s.active = active;
    if (active) {
      s.phase = (s.phase + dt * (1.1 + Math.min(1, Math.abs(speed) / 14) * 0.7)) % 1;
      const u = s.phase < 0.5 ? smooth(s.phase * 2) : smooth((1 - s.phase) * 2);
      s.angle = WIPER_REST + WIPER_ARC * u;
    } else {
      s.angle += (WIPER_REST - s.angle) * (1 - Math.exp(-8 * dt));
    }
    return s;
  }
  return { state: s, update, get angle() { return s.angle; }, get active() { return s.active; } };
}
