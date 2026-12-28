// radio.js: what makes the radio sound like a radio. A narrow band with a little clipping, a bed of
// static while somebody is keyed up, the squelch tail when they let go, other units' traffic, and two
// people keying over each other. All of it is synthesized here: no recordings, no downloads.
//
//   input -> highpass -> presence peak -> soft clip -> lowpass -> trim -> out (the mixer's radio bus)
//
// The other units' voices are formant murmur, not words: traffic for somebody else, heard half-heard.
// No Babylon here: plain Web Audio, testable with a stub context. Levels and timings are [G], set by ear.

export const BAND = { lo: 350, hi: 3000 };
// Seconds between other units' transmissions, and before the first one.
export const CHATTER_GAP_S = [20, 55], CHATTER_FIRST_S = [8, 18];
const STATIC = 0.035, CLICK = 0.12, TAIL = 0.14, TAIL_S = 0.14, VOICE = 0.7;
// First three formants of a few vowels, Hz (adult averages).
const VOWELS = [[730, 1090, 2440], [530, 1840, 2480], [390, 1990, 2550], [570, 840, 2410], [440, 1020, 2240], [490, 1350, 1690]];

export function createRadio(ctx, out, { rng = Math.random } = {}) {
  const between = (a, b) => a + rng() * (b - a);
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, hz, q = 0.707, db = 0) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.gain.value = db; return f; };

  const input = gain(1);
  const hp = filter("highpass", BAND.lo), peak = filter("peaking", 1600, 1, 4), lp = filter("lowpass", BAND.hi);
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1024), drive = 2.5;
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(drive * ((2 * i) / (curve.length - 1) - 1)) / Math.tanh(drive);
  shaper.curve = curve;
  const trim = gain(0.6, out);
  input.connect(hp); hp.connect(peak); peak.connect(shaper); shaper.connect(lp); lp.connect(trim);

  // Two seconds of hiss with the odd crackle, looped for every burst and bed.
  const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (rng() * 2 - 1) * (rng() < 0.0008 ? 1 : 0.45);

  function hiss(to, at, level, seconds = null) {
    const src = ctx.createBufferSource(), g = gain(0, to);
    src.buffer = noise; src.loop = true; src.connect(g);
    g.gain.setValueAtTime(level, at);
    src.start(at, rng());
    if (seconds != null) { g.gain.setValueAtTime(level, at + seconds * 0.7); g.gain.linearRampToValueAtTime(0, at + seconds); src.stop(at + seconds); }
    return src;
  }
  /** The click of a key going down, and the rush of noise as it comes up again. */
  const click = (to, at) => hiss(to, at, CLICK, 0.03);
  const tail = (to, at) => hiss(to, at, TAIL, TAIL_S);
  /** A whole transmission of a known length: key, hiss, squelch tail. */
  function carrier(to, at, seconds) {
    click(to, at);
    if (seconds > 0.05) hiss(to, at, STATIC, seconds);
    tail(to, at + seconds);
  }

  /** Somebody else talking: a buzz through moving formants, chopped into syllables and words. */
  function talker(to, at, seconds, level) {
    const f0 = between(95, 205);
    const osc = ctx.createOscillator(), env = gain(0, to);
    osc.type = "sawtooth"; osc.frequency.setValueAtTime(f0, at);
    const formants = [1, 0.7, 0.35].map((amount) => {
      const f = filter("bandpass", 500, 6), g = gain(amount * VOICE, env);
      osc.connect(f); f.connect(g);
      return f;
    });
    env.gain.setValueAtTime(0, at);
    let t = at;
    while (t < at + seconds) {
      const len = between(0.09, 0.22), vowel = VOWELS[Math.floor(rng() * VOWELS.length) % VOWELS.length];
      formants.forEach((f, i) => f.frequency.setTargetAtTime(vowel[i], t, 0.025));
      osc.frequency.setTargetAtTime(f0 * between(0.85, 1.2), t, 0.05);
      env.gain.setTargetAtTime(level * between(0.6, 1), t, 0.015);
      env.gain.setTargetAtTime(level * 0.08, t + len * 0.7, 0.02);
      if (rng() < 0.3) hiss(to, t, level * 0.12, 0.035); // a consonant
      t += len;
      if (rng() < 0.18) { env.gain.setTargetAtTime(0, t, 0.02); t += between(0.12, 0.35); } // between words
    }
    env.gain.setTargetAtTime(0, at + seconds, 0.02);
    osc.start(at); osc.stop(at + seconds + 0.15);
  }
  /** Two keys down at once: a second voice over the first, and the whistle of the two carriers beating. */
  function double(to, at, seconds) {
    talker(to, at, seconds, 0.6);
    const osc = ctx.createOscillator(), g = gain(0, to);
    osc.frequency.setValueAtTime(between(900, 1500), at);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.03, at + 0.04);
    g.gain.setValueAtTime(0.03, at + seconds - 0.05);
    g.gain.linearRampToValueAtTime(0, at + seconds);
    osc.connect(g); osc.start(at); osc.stop(at + seconds + 0.05);
  }

  let other = null, wait = between(...CHATTER_FIRST_S);
  /** Another unit's traffic, now. Returns how long it lasts, in seconds. */
  function chatter(level = 1) {
    const at = ctx.currentTime + 0.02, first = between(1.2, 3.2);
    const to = (other = gain(level, input));
    let length = first;
    talker(to, at + 0.08, first - 0.12, 1);
    if (rng() < 0.35) {
      const from = first * between(0.4, 0.7), second = between(1, 1.8);
      double(to, at + from, second);
      length = Math.max(first, from + second);
    }
    carrier(to, at, length);
    return length + TAIL_S;
  }
  /** Cut other units off (the player is on the air, or the mic is open). */
  function hush() { other?.gain.setTargetAtTime(0, ctx.currentTime, 0.02); other = null; }

  return {
    /** Connect a source here to hear it over the radio. */
    input,
    chatter, hush,
    /** A bare key and squelch tail: the player letting go of the button. */
    chirp() { carrier(input, ctx.currentTime, 0.06); },
    /** Hold the channel open for a sound of known length (dispatch tones). */
    hold(seconds) { carrier(input, ctx.currentTime, seconds); },
    /**
     * One transmission of unknown length, for a voice line: start() keys up, end() lets go.
     * stepOn is the chance that another unit keys over the top of it.
     */
    transmission({ stepOn = 0.4 } = {}) {
      let bed = null;
      return {
        node: input,
        start() {
          if (bed) return;
          const at = ctx.currentTime;
          click(input, at);
          bed = hiss(input, at, STATIC);
          if (rng() < stepOn) {
            const g = gain(0.35, input); // well under the line being listened to
            double(g, at + between(0.6, 1.8), between(0.7, 1.3));
          }
        },
        end() {
          if (!bed) return;
          bed.stop(); bed = null;
          tail(input, ctx.currentTime);
        },
      };
    },
    /**
     * Each frame, while other units should be on the air. quiet: hold them off (the player is on the
     * radio or the mic, or somebody is speaking). near: the radio is close by, in the truck.
     */
    update(dt, { quiet = false, near = true, level = 1 } = {}) {
      if (quiet) { if (other) hush(); wait = Math.max(wait, 5); return; }
      wait -= dt;
      if (wait > 0) return;
      wait = between(...CHATTER_GAP_S);
      if (level > 0) chatter(level * (near ? 0.55 : 0.28));
    },
  };
}
