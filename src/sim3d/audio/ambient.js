// ambient.js: synthesized engine, street, footstep and door sound (no recorded
// or third-party audio), in the same style as siren.js. Call update() once per
// frame. None of the levels or tones is a measurement of a real vehicle or
// street: they are set by ear [gameplay].
import { stepRecipe } from "./footing.js";
import { createCitySound } from "./citySound.js";

// Step length of an adult: about 0.75 m at a comfortable walk and longer when
// hurrying (approximation from gait studies; 1.4 m/s at about 110 steps/min).
export const STRIDE_WALK_M = 0.75, STRIDE_HURRY_M = 0.95;
const JUMP_M = 2; // a larger move in one frame is a teleport (getting in or out), not walking

/** Engine speed for a road speed in m/s: idle, then a rise in each of four gears [gameplay]. */
export function engineRpm(speedMps, throttle = 0) {
  const v = Math.abs(speedMps), shifts = [0, 6, 12, 20, 40];
  let g = 0;
  while (g < 3 && v >= shifts[g + 1]) g++;
  const p = Math.min(1, (v - shifts[g]) / (shifts[g + 1] - shifts[g]));
  const rolling = v < 0.5 ? 700 : (g ? 1400 : 700) + p * (g ? 1200 : 1900);
  return rolling + 500 * Math.max(0, Math.min(1, throttle));
}
/** Firing frequency of a four-stroke V8: four firings per revolution. */
export const firingHz = (rpm) => (rpm / 60) * 4;

/** How loud nearby traffic is, 0..1. cars are in map coordinates {x, y, v}; world z is map y. */
export function trafficLevel(cars, at) {
  if (!cars || !at) return 0;
  let sum = 0;
  for (const c of cars) {
    const d = Math.hypot(c.x - at.x, c.y - at.z);
    if (d < 60) sum += (0.3 + Math.min(1, (c.v ?? 0) / 12)) * Math.min(1, 6 / Math.max(6, d));
  }
  return Math.min(1, sum);
}

const doorKind = (name) => (name.startsWith("door_") ? "building" : name.startsWith("rear") ? "rear" : "cab");

/**
 * createAmbient(ctx, destination, { foley }) -> { update, door, step, setVolume, setPaused, dispose }.
 * foley: where footsteps and doors go (the mixer's foley bus, which is heard in the room);
 * the engine and the street bed go to destination. Without it everything goes to destination.
 * engine: false for a player with no vehicle at hand (the life mode on foot).
 */
export function createAmbient(ctx, destination = ctx.destination, { foley = null, engine: hasEngine = true } = {}) {
  const master = ctx.createGain(); master.gain.value = 1; master.connect(destination);
  const near = foley ? ctx.createGain() : master; // footsteps and doors, at the same volume as the rest
  if (foley) near.connect(foley);
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, hz, to) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.connect(to); return f; };

  // One second of white noise shared by the street bed, footsteps and doors.
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const engineGain = gain(0, master), engineLp = filter("lowpass", 250, engineGain);
  const engine = [["sawtooth", 1], ["triangle", 0.5]].map(([type, mult]) => {
    const o = ctx.createOscillator(); o.type = type; o.connect(engineLp); o.start();
    return { o, mult };
  });
  const bedGain = gain(0, master), trafficGain = gain(0, master);
  const loop = ctx.createBufferSource(); loop.buffer = noise; loop.loop = true;
  loop.connect(filter("lowpass", 350, bedGain));
  loop.connect(filter("bandpass", 700, trafficGain));
  loop.start();

  const city = createCitySound(ctx, master, { noise });

  let volume = 1, paused = false, last = null, walked = 0;
  const doorState = new Map();
  const applyMaster = () => {
    master.gain.setTargetAtTime(paused ? 0 : volume, ctx.currentTime, 0.03);
    if (near !== master) near.gain.setTargetAtTime(paused ? 0 : volume, ctx.currentTime, 0.03);
  };

  /** A short filtered noise burst with a fast decay. */
  function burst(type, hz, level, seconds, delay = 0) {
    const at = ctx.currentTime + delay;
    const src = ctx.createBufferSource(); src.buffer = noise;
    const g = gain(0, near);
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    src.connect(filter(type, hz, g));
    src.start(at, Math.random() * 0.5);
    src.stop(at + seconds);
  }
  /** One footstep on a surface (footing.js), with a little variation step to step. */
  function step(surface = "hard", hurry = false) {
    if (paused) return;
    const vary = 0.85 + Math.random() * 0.3;
    for (const b of stepRecipe(surface, { hurry })) burst(b.type, b.hz * vary, b.level, b.seconds, b.delay);
  }
  function door(kind = "cab", open = true) {
    if (paused) return;
    const body = kind === "building" ? 260 : 180;
    if (open) { burst("highpass", 2500, 0.15, 0.03); burst("lowpass", body, 0.25, 0.18, 0.05); } // latch, then the swing
    else { burst("lowpass", body, 0.6, 0.2); burst("highpass", 2000, 0.2, 0.04, 0.02); }         // slam, then the latch
    if (kind === "rear") burst("lowpass", body, 0.4, 0.18, 0.14);                               // the second leaf
  }

  /**
   * s: { speed (m/s), throttle, inCab, onFoot, at: {x, z}, surface (footing.js kind), cars, doors: {name: open},
 *      indoors (0 outside to 1 inside a shut building; optional),
   *      zone (the district, or a function returning it), hour, shelter (0..1): citySound.js; no zone, no city sounds }
   * `at` is the listener. A door sounds when its entry changes; a name seen for
   * the first time is silent, so streamed street doors make no noise on arrival.
   */
  function update(s) {
    const now = ctx.currentTime;
    const rpm = engineRpm(s.speed ?? 0, s.throttle ?? 0), hz = firingHz(rpm);
    for (const { o, mult } of engine) o.frequency.setTargetAtTime(hz * mult, now, 0.08);
    engineLp.frequency.setTargetAtTime(150 + rpm * 0.15, now, 0.08);
    engineGain.gain.setTargetAtTime(hasEngine ? (s.inCab ? 0.1 : 0.06) * (1 + (s.throttle ?? 0) * 0.6) : 0, now, 0.1);
    // Inside a building (indoors 1, set by the caller where it also runs roomTone.js) the walls take
    // the street bed and traffic; roomTone.js plays what comes through the glass instead, so the street
    // is not heard twice at once, once at full outdoor level.
    const outside = (s.inCab ? 0.35 : 1) * (1 - Math.max(0, Math.min(1, s.indoors ?? 0)));
    bedGain.gain.setTargetAtTime(0.07 * outside + (s.inCab ? Math.min(0.06, Math.abs(s.speed ?? 0) * 0.003) : 0), now, 0.2);
    trafficGain.gain.setTargetAtTime(0.18 * outside * trafficLevel(s.cars, s.at), now, 0.2);

    if (!paused && s.zone) city.update({ zone: s.zone, hour: s.hour, shelter: Math.max(s.indoors ?? 0, s.shelter ?? 0), inCab: s.inCab });

    if (s.onFoot && s.at) {
      if (last) {
        const d = Math.hypot(s.at.x - last.x, s.at.z - last.z);
        const dt = now - last.t;
        if (d < JUMP_M) {
          walked += d;
          const hurry = dt > 0 && d / dt > 2, stride = hurry ? STRIDE_HURRY_M : STRIDE_WALK_M;
          if (walked >= stride) { walked %= stride; step(s.surface, hurry); }
        }
      }
      last = { x: s.at.x, z: s.at.z, t: now };
    } else { last = null; walked = 0; }

    for (const [name, open] of Object.entries(s.doors ?? {})) {
      const was = doorState.get(name);
      doorState.set(name, !!open);
      if (was !== undefined && was !== !!open) door(doorKind(name), !!open);
    }
  }

  return {
    update, door, step,
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); applyMaster(); },
    setPaused(v) { paused = !!v; applyMaster(); },
    dispose() { for (const { o } of engine) o.stop(); loop.stop(); city.dispose(); master.disconnect(); if (near !== master) near.disconnect(); },
  };
}
