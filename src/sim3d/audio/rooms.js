// rooms.js: the kinds of space a listener can be in, how each one rings, and how to tell
// which one the listener is in from a few distances. No Babylon and no Web Audio: plain
// numbers, so the checks run in Node.
//
// Impulse responses are synthesized (decaying noise with a darkening tail and a few
// early reflections), not recorded: no third-party audio, and nothing to download.
//
// Reverberation times are [A]: typical ranges for each kind of space from room-acoustics
// references (a furnished living room about 0.4-0.6 s, a small tiled bathroom about
// 0.7-1.2 s, a concrete stairwell 1.5 s and up, a lobby or apparatus bay 1.2-2 s, an
// ambulance box and a car cab well under 0.3 s), one value picked inside each range.
// Wet levels, damping and pre-delays are [G], set by ear.

export const ROOMS = {
  open:      { rt60: 0.25, predelay: 0.030, damp: 5000, wet: 0.05, early: [0.045, 0.09] },   // a field, a wide lot
  street:    { rt60: 0.6,  predelay: 0.020, damp: 4500, wet: 0.10, early: [0.03, 0.055, 0.08] }, // facades both sides
  room:      { rt60: 0.5,  predelay: 0.006, damp: 4000, wet: 0.22, early: [0.007, 0.011, 0.016] },
  bathroom:  { rt60: 0.9,  predelay: 0.004, damp: 7000, wet: 0.32, early: [0.004, 0.007, 0.009, 0.012] },
  corridor:  { rt60: 0.8,  predelay: 0.005, damp: 5000, wet: 0.26, early: [0.005, 0.02, 0.035] },
  stairwell: { rt60: 1.8,  predelay: 0.008, damp: 5500, wet: 0.34, early: [0.008, 0.016, 0.03] },
  hall:      { rt60: 1.5,  predelay: 0.015, damp: 4500, wet: 0.30, early: [0.015, 0.03, 0.05] },
  box:       { rt60: 0.22, predelay: 0.003, damp: 6000, wet: 0.20, early: [0.003, 0.006] },   // ambulance patient compartment
  cab:       { rt60: 0.12, predelay: 0.002, damp: 3500, wet: 0.12, early: [0.002, 0.004] },
};

/** A small seeded generator, so an impulse response is the same every time. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Stereo impulse response for a room kind: { left, right } Float32Arrays at sampleRate.
 * Amplitude falls 60 dB over rt60; the tail darkens as it decays (high frequencies are
 * absorbed first); total energy is normalized to 1 so wet levels compare across rooms.
 */
export function impulseResponse(kind, sampleRate = 48000) {
  const r = ROOMS[kind];
  if (!r) throw new Error(`unknown room kind: ${kind}`);
  const n = Math.ceil((r.predelay + r.rt60 * 1.1) * sampleRate);
  const out = [new Float32Array(n), new Float32Array(n)];
  out.forEach((ch, c) => {
    const rnd = seeded(0x9E37 + c * 7919 + Object.keys(ROOMS).indexOf(kind) * 104729);
    const pre = Math.round(r.predelay * sampleRate);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sampleRate;
      const env = Math.exp((-6.9078 * t) / r.rt60); // ln(1000): 60 dB in amplitude over rt60
      const cutoff = r.damp * (1 - 0.6 * Math.min(1, t / r.rt60));
      const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate); // one-pole low-pass
      lp += a * ((rnd() * 2 - 1) - lp);
      ch[i] = lp * env;
    }
    // Early reflections: single taps, alternating a little between the ears.
    r.early.forEach((d, k) => {
      const i = Math.round((d + (c ? 0.0007 : 0) * (k % 2 ? 1 : -1)) * sampleRate);
      if (i > 0 && i < n) ch[i] += (k % 2 === c ? 0.5 : 0.35) * Math.exp((-6.9078 * d) / r.rt60);
    });
  });
  let energy = 0;
  for (const ch of out) for (let i = 0; i < n; i++) energy += ch[i] * ch[i];
  const k = 1 / Math.sqrt(energy || 1);
  for (const ch of out) for (let i = 0; i < n; i++) ch[i] *= k;
  return { left: out[0], right: out[1] };
}

/**
 * Which room kind a listener is in, from a probe of the space around them.
 * probe: { vehicle: "cab"|"box"|null, up: metres to a ceiling (Infinity under open sky),
 *   spans: 8 horizontal distances to the nearest surface, every 45 degrees in order
 *   (Infinity where nothing is within reach), floor: footing.js surface kind, stairs: bool }
 */
export function classifyRoom({ vehicle = null, up = Infinity, spans = [], floor = "hard", stairs = false } = {}) {
  if (vehicle === "cab" || vehicle === "box") return vehicle;
  const reach = spans.map((d) => (Number.isFinite(d) ? d : Infinity));
  if (!Number.isFinite(up)) {
    // Under the sky: facades close round the listener make a street; otherwise open ground.
    const walls = reach.filter((d) => d < 15).length;
    return walls >= 3 ? "street" : "open";
  }
  if (stairs) return "stairwell";
  const capped = reach.map((d) => Math.min(d, 30));
  const widths = [0, 1, 2, 3].map((i) => (capped[i] ?? 30) + (capped[i + 4] ?? 30));
  const narrow = Math.min(...widths), long = Math.max(...widths);
  const mean = capped.length ? capped.reduce((a, b) => a + b, 0) / capped.length : 30;
  if (mean > 8 || up > 5) return "hall";
  if (narrow < 3 && long > 8) return "corridor";
  if (floor === "tile" && mean < 2.2) return "bathroom";
  return "room";
}
