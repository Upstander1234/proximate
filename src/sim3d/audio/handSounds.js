// handSounds.js: the sounds your own hands make on a patient, synthesized (no recordings).
// Plays into the mixer's equipment bus once the sound stage exists (game/immersion.js),
// otherwise straight to the speakers. Does nothing where there is no audio (Node checks).
// Every level, pitch and length here is set by ear [G].

// A sound is a list of parts: noise through a band ("n") or a tone that may slide ("t").
// [kind, start s, length s, level, Hz, end Hz]
export const HAND_SOUNDS = {
  thump: [["t", 0, 0.09, 0.35, 95, 45], ["n", 0, 0.06, 0.25, 300]],
  recoil: [["n", 0, 0.07, 0.05, 700]],
  strap: [["n", 0, 0.05, 0.12, 1600], ["n", 0.04, 0.06, 0.1, 2300]],
  click: [["n", 0, 0.012, 0.3, 3200]],
  ratchet: [["n", 0, 0.012, 0.22, 2500], ["t", 0, 0.02, 0.05, 900, 500]],
  clip: [["n", 0, 0.015, 0.4, 2800], ["t", 0.05, 0.05, 0.15, 500, 250], ["n", 0.05, 0.02, 0.3, 1800]],
  knock: [["t", 0, 0.07, 0.18, 260, 140], ["n", 0, 0.03, 0.15, 1200]],
  snip: [["n", 0, 0.015, 0.3, 5200], ["n", 0.02, 0.09, 0.14, 1400], ["n", 0.1, 0.015, 0.2, 4200]],
  wipe: [["n", 0, 0.14, 0.08, 3600]],
  squish: [["n", 0, 0.12, 0.22, 500], ["n", 0.03, 0.08, 0.1, 900]],
  press: [["n", 0, 0.1, 0.12, 400]],
  // The cab driver monitor's warning (call/roughRide.js), not a hand sound, played the same way.
  growl: [["t", 0, 0.4, 0.16, 95, 80], ["t", 0, 0.4, 0.07, 143, 120]],
  stick: [["n", 0, 0.05, 0.18, 900], ["n", 0.05, 0.03, 0.08, 2000]],
  peel: [["n", 0, 0.18, 0.14, 2800]],
  vent: [["n", 0, 0.08, 0.12, 1100], ["n", 0.14, 0.08, 0.1, 1100], ["n", 0.28, 0.08, 0.07, 1100]],
  suck: [["n", 0, 0.35, 0.16, 700]],
  lancet: [["n", 0, 0.01, 0.45, 4200], ["n", 0.035, 0.012, 0.25, 3000]],
  beep: [["t", 0, 0.12, 0.08, 2000, 2000]],
  pills: [["n", 0, 0.012, 0.16, 3800], ["n", 0.03, 0.01, 0.09, 4600]],
  capoff: [["n", 0, 0.015, 0.3, 2400], ["n", 0.03, 0.05, 0.08, 1500]],
  spray: [["n", 0, 0.16, 0.22, 5200], ["n", 0, 0.02, 0.2, 2200]],
  crunch: [["n", 0, 0.05, 0.2, 2100], ["n", 0.22, 0.05, 0.17, 1800], ["n", 0.47, 0.05, 0.14, 2000], ["n", 0.75, 0.04, 0.1, 1700]],
  // Gear sounds (W342): each is its own synthesized part set, no recordings.
  cotWheel: [["n", 0, 0.16, 0.08, 190], ["n", 0.05, 0.08, 0.05, 95], ["n", 0.21, 0.15, 0.07, 175], ["n", 0.26, 0.07, 0.04, 90]],
  cotLatch: [["n", 0, 0.018, 0.24, 2400], ["t", 0.008, 0.07, 0.14, 430, 210], ["n", 0.055, 0.03, 0.18, 950]],
  zipper: [["n", 0, 0.18, 0.12, 3100], ["n", 0.035, 0.045, 0.08, 5200], ["n", 0.085, 0.045, 0.08, 4700], ["n", 0.135, 0.04, 0.07, 4300]],
  tear: [["n", 0, 0.04, 0.15, 4300], ["n", 0.03, 0.13, 0.22, 2500], ["n", 0.1, 0.07, 0.12, 3400]],
  printer: [["t", 0, 0.06, 0.05, 220, 220], ["n", 0, 0.04, 0.12, 1800], ["t", 0.12, 0.05, 0.05, 200, 200], ["n", 0.12, 0.04, 0.1, 1600], ["t", 0.24, 0.06, 0.04, 180, 180], ["n", 0.24, 0.04, 0.08, 1500]],
  compartment: [["n", 0, 0.03, 0.25, 1400], ["t", 0, 0.13, 0.18, 230, 115], ["n", 0.025, 0.2, 0.08, 480]],
};
// The same sound is not started again sooner than this, so a steady pull is not a buzz.
const GAP_S = { growl: 0.45, strap: 0.14, ratchet: 0.07, snip: 0.16, wipe: 0.18, cotWheel: 0.3, cotLatch: 0.08, zipper: 0.2, tear: 0.18, printer: 0.5, compartment: 0.12, default: 0.05 };

let stage = null, own = null, noise = null;
const last = new Map();

/** The sound stage to play into ({ ctx, node }), or nothing to drop it. */
export function setHandStage(ctx, node) { stage = ctx && node ? { ctx, node } : null; noise = null; last.clear(); }

function output() {
  if (stage) return stage;
  const Ctx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!Ctx) return null;
  own ??= new Ctx();
  return { ctx: own, node: own.destination };
}

/** Play one of HAND_SOUNDS, `level` times its own loudness. */
export function playHand(name, level = 1) {
  try {
    const parts = HAND_SOUNDS[name];
    const out = parts && level > 0 ? output() : null;
    if (!out) return;
    const { ctx, node } = out, now = ctx.currentTime;
    if (now - (last.get(name) ?? -Infinity) < (GAP_S[name] ?? GAP_S.default)) return;
    last.set(name, now);
    if (!noise || noise.sampleRate !== ctx.sampleRate) {
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    for (const [kind, start, length, loud, hz, endHz] of parts) {
      const g = ctx.createGain(), t = now + start;
      g.gain.setValueAtTime(loud * level, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      g.connect(node);
      if (kind === "t") {
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(hz, t);
        o.frequency.exponentialRampToValueAtTime(endHz, t + length);
        o.connect(g); o.start(t); o.stop(t + length);
      } else {
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
        src.buffer = noise; f.type = "bandpass"; f.frequency.value = hz;
        src.connect(f); f.connect(g); src.start(t, Math.random() * 0.5, length);
      }
    }
  } catch { /* no audio device */ }
}
