// wallSounds.js: muffled sound from the next room or apartment, heard through a wall: a television,
// a neighbor's voice, water in a pipe. All synthesized in the same style as ambient.js and
// roomTone.js (no recorded audio). Levels, tones and rates are set by ear [gameplay]; none is a
// measurement of a real flat.
//
// The pure helpers read the existing interior room data (world/walkUpPlan.js: walls, doors and
// room rectangles) so the sounds come up near a shared wall, a locked neighbor's door or the
// kitchen and bathroom pipes. createWallSounds() plays them through one low-pass filter and a
// stereo panner, quiet and far off to one side, like citySound.js does for the street.

export const WALL_SOUND_KINDS = ["television", "neighbor", "pipe"];
/** How close to a wall or door a listener must stand to hear through it. [G] */
export const WALL_REACH_M = 1.4;

const inRect = (r, x, z) => !!r && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** Distance from (x, z) to a wall or door segment in the plan's own shape. */
function distToWall(w, x, z) {
  if (w.axis === "z") {
    const cz = Math.max(Math.min(w.a, w.b), Math.min(Math.max(w.a, w.b), z));
    return Math.hypot(x - w.fixed, z - cz);
  }
  const cx = Math.max(Math.min(w.a, w.b), Math.min(Math.max(w.a, w.b), x));
  return Math.hypot(x - cx, z - w.fixed);
}

function wallKind(plan, wall, local) {
  const r = plan.rects ?? {};
  if (inRect(r.bathroom, local.x, local.z) || inRect(r.kitchen, local.x, local.z)) return "pipe";
  // The party wall between the flat and the neighbor's flat (the +z side of the unit).
  if (wall.axis === "x" && r.unit && Math.abs(wall.fixed - r.unit.z1) < 0.05
    && wall.a >= r.unit.x0 - 0.01 && wall.b <= r.unit.x1 + 0.01) return "television";
  return "neighbor";
}

function doorKind(door) {
  if (door.room === "bathroom" || door.room === "kitchen") return "pipe";
  if (door.locked || door.id === "apt2b") return "television";
  return "neighbor";
}

/**
 * How close a listener at local (x, z) on `floor` is to the nearest wall or door, and which kind of
 * sound that place would let through. Returns { near: 0..1, kind, dist }. near 1 is right against
 * it; 0 is farther than WALL_REACH_M or no plan.
 */
export function wallSpot(plan, local, floor = plan?.unitFloor ?? 0) {
  if (!plan || !local) return { near: 0, kind: null, dist: Infinity };
  const walls = plan.walls?.[floor] ?? [];
  const doors = (plan.doors ?? []).filter((d) => d.floor === floor);
  let best = Infinity, kind = "neighbor";
  for (const w of walls) {
    const d = distToWall(w, local.x, local.z);
    if (d < best) { best = d; kind = wallKind(plan, w, local); }
  }
  for (const d0 of doors) {
    if (d0.kind === "street") continue;
    const d = distToWall({ axis: d0.axis, fixed: d0.fixed, a: d0.at - d0.w / 2, b: d0.at + d0.w / 2 }, local.x, local.z);
    if (d < best) { best = d; kind = doorKind(d0); }
  }
  const near = Math.max(0, Math.min(1, 1 - best / WALL_REACH_M));
  return { near, kind: near > 0 ? kind : null, dist: best };
}

/** Seconds to the next sound near a wall: quicker close up, rare a step away. */
export function wallSoundGap(near, rnd = Math.random) {
  const n = Math.max(0.1, Math.min(1, near));
  return (14 + rnd() * 22) / n;
}

/** Which sound comes through this spot: pipes at the kitchen and bath, the television at the party wall. */
export function pickWallSound(place, rnd = Math.random) {
  const weights = place === "pipe" ? { pipe: 4, neighbor: 1, television: 1 }
    : place === "television" ? { television: 3, neighbor: 2, pipe: 1 }
    : { neighbor: 3, television: 2, pipe: 1 };
  const list = Object.entries(weights);
  let left = rnd() * list.reduce((n, [, w]) => n + w, 0);
  for (const [kind, w] of list) if ((left -= w) < 0) return kind;
  return list.at(-1)[0];
}

/**
 * createWallSounds(ctx, destination, { noise, rnd }) -> { update, play, dispose }.
 * noise: a shared buffer of white noise (roomTone.js passes its own). Every sound goes through one
 * low-pass filter so it reads as coming through the wall, and is panned off to one side.
 */
export function createWallSounds(ctx, destination = ctx.destination, { noise, rnd = Math.random } = {}) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(destination);
  const muffle = ctx.createBiquadFilter(); muffle.type = "lowpass"; muffle.frequency.value = 620; muffle.Q.value = 0.7;
  muffle.connect(out);
  const buf = noise ?? (() => {
    const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  })();
  const between = (lo, hi) => lo + rnd() * (hi - lo);
  const filter = (type, hz, to, q) => {
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz;
    if (q !== undefined) f.Q.value = q;
    f.connect(to); return f;
  };
  const swell = (to, at, level, attack, seconds) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(level, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    g.connect(to); return g;
  };
  const tone = (type, hz, to, at, seconds) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(hz, at);
    o.connect(to); o.start(at); o.stop(at + seconds); return o;
  };
  const hiss = (to, at, seconds) => {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    s.connect(to); s.start(at, rnd() * 0.5); s.stop(at + seconds); return s;
  };

  // Each plays from time `at` into `to`, and returns its length in seconds.
  const SOUNDS = {
    // A television next door: a low, changing murmur with a little rhythm, words not made out.
    television(to, at) {
      const s = between(2.4, 4.2), g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at); g.connect(to);
      const f = filter("bandpass", between(170, 260), g, 2.5);
      const o = tone("sawtooth", between(90, 130), f, at, s);
      const hissF = filter("lowpass", 380, swell(to, at, between(0.018, 0.03), 0.15, s));
      hiss(hissF, at, s);
      for (let t = 0; t + 0.2 < s; t += between(0.18, 0.42)) {
        g.gain.linearRampToValueAtTime(rnd() < 0.25 ? 0.0001 : between(0.035, 0.07), at + t + 0.09);
        f.frequency.linearRampToValueAtTime(between(140, 420), at + t + 0.12);
        o.frequency.linearRampToValueAtTime(between(85, 145), at + t + 0.16);
      }
      g.gain.linearRampToValueAtTime(0.0001, at + s);
      return s;
    },
    // A neighbor talking, heard through the wall: two low voices, muffled and wordless.
    neighbor(to, at) {
      const s = between(2, 3.6);
      for (let v = 0; v < 2; v++) {
        const start = v * between(0.3, 0.8), hz = v ? between(115, 150) : between(80, 105);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at + start); g.connect(to);
        const f = filter("lowpass", between(360, 480), g, 1);
        const o = tone("sawtooth", hz, f, at + start, Math.max(0.2, s - start));
        for (let t = start; t + 0.25 < s; t += between(0.2, 0.4)) {
          g.gain.linearRampToValueAtTime(rnd() < 0.25 ? 0.0001 : between(0.03, 0.06), at + t + 0.08);
          o.frequency.linearRampToValueAtTime(hz * between(0.85, 1.15), at + t + 0.12);
          f.frequency.linearRampToValueAtTime(between(300, 560), at + t + 0.14);
        }
        g.gain.linearRampToValueAtTime(0.0001, at + s);
      }
      return s;
    },
    // Water in a pipe: a low rush and a glide, with one knock as it starts.
    pipe(to, at) {
      const s = between(1.6, 2.8), hz = between(70, 105);
      const g = swell(to, at, between(0.045, 0.075), 0.18, s);
      const o = tone("sine", hz, g, at, s);
      o.frequency.linearRampToValueAtTime(hz * between(1.35, 1.7), at + s * 0.45);
      o.frequency.linearRampToValueAtTime(hz * 0.9, at + s);
      hiss(filter("bandpass", between(240, 360), swell(to, at, 0.02, 0.2, s), 2), at, s);
      const knock = swell(to, at + 0.04, 0.05, 0.005, 0.16);
      tone("sine", between(120, 160), knock, at + 0.04, 0.16);
      return s;
    },
  };

  /** Play one sound now, off to one side. Returns its length in seconds. */
  function play(kind) {
    if (!SOUNDS[kind]) return 0;
    let to = muffle;
    if (ctx.createStereoPanner) {
      to = ctx.createStereoPanner(); to.pan.value = between(-0.6, 0.6); to.connect(muffle);
    }
    return SOUNDS[kind](to, ctx.currentTime + 0.02);
  }

  let next = null;
  /**
   * Each frame. spot is wallSpot(...): { near: 0..1, kind }; level is the room tone's own volume
   * and inside amount (0 outside or paused). Returns the kind it played, or null.
   */
  function update(dt, spot, level = 1) {
    const now = ctx.currentTime;
    const near = Math.max(0, Math.min(1, spot?.near ?? 0));
    out.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * near * 0.85, now, 0.35);
    if (near < 0.12) { next = null; return null; }
    if (next === null) { next = now + wallSoundGap(near, rnd); return null; }
    if (now < next) return null;
    const kind = pickWallSound(spot?.kind ?? "neighbor", rnd);
    next = now + wallSoundGap(near, rnd);
    play(kind);
    return kind;
  }

  return { update, play, dispose() { muffle.disconnect(); out.disconnect(); } };
}
