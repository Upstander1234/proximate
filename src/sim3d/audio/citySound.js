// citySound.js: what a city sounds like from the sidewalk, on top of ambient.js's street and
// traffic beds: single sounds from further off (a car a block away, a horn, a dog, birds, crickets,
// talk outside shops, a truck backing up, a gust, now and then a siren). Which are heard, and how
// often, depends on the district and the hour. All synthesized in the same style as ambient.js (no
// recorded or third-party audio). Levels, tones, rates and mixes are set by ear [gameplay]; none is
// a measurement of a real street.

export const KINDS = ["car", "horn", "siren", "dog", "bird", "cricket", "voices", "truck", "clank", "wind"];
// How often each sound comes, relative to the others in the same district, by day.
const PLACES = {
  downtown:    { car: 6, horn: 2, siren: 0.3, voices: 3, truck: 0.6, wind: 1, bird: 0.5 },
  commercial:  { car: 5, horn: 1, siren: 0.2, voices: 3, truck: 0.5, wind: 1, bird: 1 },
  residential: { car: 2, siren: 0.15, voices: 0.5, wind: 1.5, bird: 5, dog: 1.5 },
  industrial:  { car: 3, horn: 0.5, siren: 0.15, truck: 2, wind: 2, clank: 3 },
  campus:      { car: 1, siren: 0.15, voices: 3, wind: 1.5, bird: 4 },
  medical:     { car: 3, siren: 0.8, voices: 1, wind: 1, bird: 2 },
  park:        { car: 0.7, siren: 0.15, voices: 0.7, wind: 2.5, bird: 7, dog: 1 },
};
// Map zones that sound like one of the above; anything unknown sounds residential.
const ALIAS = { tokyo: "commercial", nyWalkup: "downtown", la: "residential", suburb: "residential" };
// Mean seconds from one sound to the next, by day.
const GAP_S = { downtown: 2.5, commercial: 3, residential: 6, industrial: 4, campus: 4.5, medical: 4.5, park: 3.5 };

export const placeKind = (zone) => (PLACES[zone] ? zone : ALIAS[zone] ?? "residential");
/** "night" (21:00 to 05:30), "dawn" (to 08:00, when birds are busiest) or "day". */
export function dayPart(hour) {
  const h = ((hour % 24) + 24) % 24;
  return h >= 21 || h < 5.5 ? "night" : h < 8 ? "dawn" : "day";
}
/** Relative weights of the sounds for a zone at an hour. At night the birds give way to crickets,
 * and there is less talk, traffic and work. */
export function soundMix(zone, hour = 12) {
  const kind = placeKind(zone), mix = { ...PLACES[kind] }, part = dayPart(hour);
  if (part === "dawn" && mix.bird) mix.bird *= 2;
  if (part === "night") {
    if (mix.bird) mix.cricket = mix.bird * (kind === "downtown" || kind === "commercial" ? 0.5 : 1);
    delete mix.bird; delete mix.truck; delete mix.clank;
    for (const [k, f] of [["car", 0.5], ["horn", 0.3], ["voices", 0.3]]) if (mix[k]) mix[k] *= f;
  }
  return mix;
}
/** Seconds until the next sound: scattered round the district's mean, longer at night. */
export function nextGap(zone, hour = 12, rnd = Math.random) {
  return GAP_S[placeKind(zone)] * (dayPart(hour) === "night" ? 1.6 : 1) * (0.4 + rnd() * 1.2);
}
/** One kind from a mix, by weight. */
export function pickSound(mix, rnd = Math.random) {
  const list = Object.entries(mix);
  let left = rnd() * list.reduce((n, [, w]) => n + w, 0);
  for (const [kind, w] of list) if ((left -= w) < 0) return kind;
  return list.at(-1)?.[0] ?? null;
}

/**
 * createCitySound(ctx, destination, { noise, rnd }) -> { update, play, dispose }. ambient.js owns it,
 * so its volume and pause are ambient's. noise: a shared buffer of white noise.
 */
export function createCitySound(ctx, destination, { noise, rnd = Math.random } = {}) {
  // Everything passes one gain and one low-pass, which are how walls and a cab shut the city out.
  const muffle = ctx.createBiquadFilter(); muffle.type = "lowpass"; muffle.frequency.value = 12000;
  const out = ctx.createGain(); out.gain.value = 1; muffle.connect(out); out.connect(destination);
  const between = (lo, hi) => lo + rnd() * (hi - lo);

  /** A gain that rises to level and falls away again; ends at at + seconds. */
  function swell(to, at, level, attack, seconds) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(level, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    g.connect(to); return g;
  }
  const filter = (type, hz, to, q) => {
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz;
    if (q !== undefined) f.Q.value = q;
    f.connect(to); return f;
  };
  function tone(type, hz, to, at, seconds) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(hz, at);
    o.connect(to); o.start(at); o.stop(at + seconds); return o;
  }
  function hiss(to, at, seconds) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    s.connect(to); s.start(at, rnd() * 0.5); s.stop(at + seconds); return s;
  }

  // Each plays from time `at` into `to`, and returns its length in seconds.
  const SOUNDS = {
    car(to, at) {
      const s = between(3, 6), f = filter("bandpass", 400, swell(to, at, between(0.09, 0.17), s * 0.5, s), 0.8);
      f.frequency.setValueAtTime(between(350, 450), at);
      f.frequency.linearRampToValueAtTime(between(700, 950), at + s * 0.5);
      f.frequency.linearRampToValueAtTime(between(300, 400), at + s);
      hiss(f, at, s);
      return s;
    },
    horn(to, at) {
      const long = between(0.2, 0.6), twice = rnd() < 0.4, hz = between(360, 440);
      const s = twice ? long + 0.45 : long;
      for (const [start, len] of twice ? [[0, 0.18], [0.27, long + 0.18]] : [[0, long]]) {
        const lp = filter("lowpass", 1400, swell(to, at + start, 0.03, 0.02, len));
        for (const mult of [1, 1.26]) tone("sawtooth", hz * mult, lp, at + start, len);
      }
      return s;
    },
    siren(to, at) {
      const s = between(6, 10), g = swell(to, at, 0.024, s * 0.5, s);
      const o = tone("triangle", 650, filter("lowpass", 1500, g), at, s);
      for (let t = 0; t + 2 <= s; t += 4) {
        o.frequency.linearRampToValueAtTime(1250, at + t + 2);
        o.frequency.linearRampToValueAtTime(650, at + Math.min(s, t + 4));
      }
      return s;
    },
    dog(to, at) {
      const barks = 1 + Math.floor(rnd() * 3), hz = between(280, 520);
      for (let i = 0; i < barks; i++) {
        const t = at + i * 0.32, f = filter("bandpass", hz * 2.2, swell(to, t, 0.11, 0.015, 0.16), 2);
        const o = tone("sawtooth", hz, f, t, 0.16);
        o.frequency.linearRampToValueAtTime(hz * 1.3, t + 0.04);
        o.frequency.exponentialRampToValueAtTime(hz * 0.6, t + 0.16);
      }
      return barks * 0.32;
    },
    bird(to, at) {
      const notes = 2 + Math.floor(rnd() * 5), hz = between(2400, 4200), gap = between(0.11, 0.2);
      const bend = between(0.7, 1.45);
      for (let i = 0; i < notes; i++) {
        const t = at + i * gap, o = tone("sine", hz * between(0.95, 1.05), swell(to, t, 0.038, 0.015, 0.09), t, 0.09);
        o.frequency.exponentialRampToValueAtTime(hz * bend, t + 0.09);
      }
      return notes * gap;
    },
    cricket(to, at) {
      const chirps = 4 + Math.floor(rnd() * 8), hz = between(4200, 4800);
      for (let i = 0; i < chirps; i++) {
        for (let p = 0; p < 3; p++) {
          const t = at + i * 0.5 + p * 0.035;
          tone("sine", hz, swell(to, t, 0.022, 0.005, 0.025), t, 0.025);
        }
      }
      return chirps * 0.5;
    },
    // Talk heard from too far off to make out: a voice-band buzz that changes vowel by the syllable.
    voices(to, at) {
      const s = between(2.5, 5);
      for (let v = 0; v < 2; v++) {
        const start = v * between(0.3, 0.9), hz = v ? between(180, 240) : between(100, 140);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at + start); g.connect(to);
        const f = filter("bandpass", 600, g, 3), o = tone("sawtooth", hz, f, at + start, s - start);
        for (let t = start; t + 0.2 < s; t += between(0.16, 0.34)) {
          g.gain.linearRampToValueAtTime(rnd() < 0.2 ? 0.0001 : between(0.03, 0.065), at + t + 0.07);
          f.frequency.linearRampToValueAtTime(between(350, 950), at + t + 0.07);
          o.frequency.linearRampToValueAtTime(hz * between(0.85, 1.2), at + t + 0.1);
        }
        g.gain.linearRampToValueAtTime(0.0001, at + s);
      }
      return s;
    },
    truck(to, at) {
      const beeps = 3 + Math.floor(rnd() * 5);
      for (let i = 0; i < beeps; i++) tone("square", 1100, filter("lowpass", 2000, swell(to, at + i, 0.018, 0.02, 0.45)), at + i, 0.45);
      return beeps;
    },
    clank(to, at) {
      const hits = 1 + Math.floor(rnd() * 3), hz = between(500, 900);
      for (let i = 0; i < hits; i++) {
        const t = at + i * between(0.25, 0.5);
        for (const [mult, level] of [[1, 0.028], [2.76, 0.016], [5.4, 0.009]]) tone("sine", hz * mult, swell(to, t, level, 0.004, 0.5), t, 0.5);
      }
      return hits * 0.5 + 0.5;
    },
    wind(to, at) {
      const s = between(3, 7), f = filter("bandpass", 250, swell(to, at, between(0.07, 0.12), s * 0.45, s), 0.7);
      f.frequency.linearRampToValueAtTime(between(400, 700), at + s * 0.5);
      f.frequency.linearRampToValueAtTime(220, at + s);
      hiss(f, at, s);
      return s;
    },
  };

  /** Play one sound now, off to one side. Returns its length in seconds. */
  function play(kind) {
    if (!SOUNDS[kind]) return 0;
    let to = muffle;
    if (ctx.createStereoPanner) {
      to = ctx.createStereoPanner(); to.pan.value = between(-0.8, 0.8); to.connect(muffle);
    }
    const seconds = SOUNDS[kind](to, ctx.currentTime + 0.02);
    return seconds;
  }

  let next = null, open = 1;
  /**
   * Each frame. zone: a map zone or "park", or a function returning one (asked only when a sound is
   * due); hour: local clock hours; shelter: 0 in the open to 1 inside a building; inCab: in a vehicle.
   */
  function update({ zone, hour = 12, shelter = 0, inCab = false } = {}) {
    const now = ctx.currentTime;
    const inside = Math.max(0, Math.min(1, shelter));
    const o = (inCab ? 0.3 : 1) * (1 - 0.85 * inside);
    if (Math.abs(o - open) > 0.01) {
      open = o;
      out.gain.setTargetAtTime(o, now, 0.2);
      muffle.frequency.setTargetAtTime(400 + 11600 * o * o, now, 0.2);
    }
    if (next === null) { next = now + between(0.5, 2.5); return null; }
    if (now < next) return null;
    const at = typeof zone === "function" ? zone() : zone;
    const kind = pickSound(soundMix(at, hour), rnd);
    next = now + nextGap(at, hour, rnd);
    play(kind);
    return kind;
  }

  return { update, play, dispose() { muffle.disconnect(); out.disconnect(); } };
}
