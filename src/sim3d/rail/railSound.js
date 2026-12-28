// railSound.js: crossing bells, train horns and the roll of a train, synthesized as the other city
// sound is (../audio/citySound.js; no recorded or third-party audio). Levels and tones are set by ear
// [gameplay] except where a figure is given.
const BELL_HZ = 200 / 60;                 // strikes a second [A: AREMA, 100 to 325 a minute]
const CHIME = [311, 370, 415, 494, 622];  // Hz [A: a five-chime horn, B major sixth]
// Long, long, short, long, ending as the train reaches the road. [A: 49 CFR 222.21] seconds before arrival, and length.
export const HORN = [[17, 3.2], [12.5, 3.2], [8.2, 1.1], [5.8, 5.6]];
export const HORN_START_S = 18;
/** Loudness at d m of something heard at full level within `ref` m: 6 dB less for each doubling. */
export const fall = (d, ref) => ref / Math.max(ref, d);

/** createRailSound(ctx, destination) -> { update, setVolume, snap, dispose } */
export function createRailSound(ctx, destination) {
  const master = ctx.createGain(); master.gain.value = 1;
  const muffle = ctx.createBiquadFilter(); muffle.type = "lowpass"; muffle.frequency.value = 12000;
  muffle.connect(master); master.connect(destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, hz, q, to) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
  // The roll: a low rumble, and the higher rush of wheels on rail; under it the diesel.
  const rumble = gain(0, muffle), rush = gain(0, muffle), diesel = gain(0, muffle);
  const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
  src.connect(filter("lowpass", 130, 0.7, rumble)); src.connect(filter("bandpass", 1100, 0.6, rush)); src.start();
  const idle = ctx.createOscillator(); idle.type = "sawtooth"; idle.frequency.value = 38; idle.connect(filter("lowpass", 160, 0.8, diesel)); idle.start();

  function strike(at, level) {
    for (const [hz, l, s] of [[1050, 1, 0.5], [2310, 0.5, 0.3], [3900, 0.25, 0.14]]) {
      const g = ctx.createGain(); g.gain.setValueAtTime(level * l, at); g.gain.exponentialRampToValueAtTime(0.0001, at + s); g.connect(muffle);
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = hz; o.connect(g); o.start(at); o.stop(at + s);
    }
  }
  function blast(at, seconds, level) {
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(level, at + 0.12); g.gain.setValueAtTime(level, at + seconds - 0.15); g.gain.linearRampToValueAtTime(0.0001, at + seconds);
    const lp = filter("lowpass", 2200, 0.5, g); g.connect(muffle);
    for (const hz of CHIME) { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(hz * 0.97, at); o.frequency.linearRampToValueAtTime(hz, at + 0.15); o.connect(lp); o.start(at); o.stop(at + seconds); }
  }

  let nextStrike = 0, open = 1;
  const blown = new Set();
  /**
   * Each frame. bells: [{ d }] sounding crossings and how far off; car: the nearest rail car or null;
   * horns: [{ key, eta, d }] trains coming to a road (key: train and crossing); shelter 0..1; inCab.
   */
  function update({ bells = [], car = null, horns = [], shelter = 0, inCab = false } = {}) {
    const now = ctx.currentTime, o = (inCab ? 0.45 : 1) * (1 - 0.8 * shelter);
    if (Math.abs(o - open) > 0.01) { open = o; muffle.frequency.setTargetAtTime(500 + 11500 * o * o, now, 0.2); }
    // The nearest bell is the one heard; a second would only blur it.
    const d = bells.reduce((m, b) => Math.min(m, b.d), Infinity);
    if (d < 220) {
      if (nextStrike < now) nextStrike = now + 0.02;
      while (nextStrike < now + 0.12) { strike(nextStrike, 0.1 * open * fall(d, 10)); nextStrike += 1 / BELL_HZ; }
    }
    const near = car ? fall(car.d, 9) * open : 0, v = car ? Math.min(1, car.v / 22) : 0;
    rumble.gain.setTargetAtTime(near * (car?.v > 0.2 ? 0.2 + 0.9 * v : 0), now, 0.15);
    rush.gain.setTargetAtTime(near * 0.14 * v * v, now, 0.15);
    diesel.gain.setTargetAtTime(car?.engine ? near * 0.12 : 0, now, 0.4);
    for (const h of horns) {
      if (blown.has(h.key)) continue;
      blown.add(h.key);
      for (const [before, s] of HORN) if (h.eta - before > -0.5) blast(now + Math.max(0, h.eta - before), s, 0.05 * open * fall(h.d, 45));
      if (blown.size > 200) blown.delete(blown.values().next().value);
    }
  }
  return {
    update,
    /** A gate arm breaking. */
    snap() { const at = ctx.currentTime, g = gain(0, muffle); g.gain.setValueAtTime(0.5 * open, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16); const s = ctx.createBufferSource(); s.buffer = noise; s.connect(filter("bandpass", 1500, 1, g)); s.start(at); s.stop(at + 0.2); },
    setVolume(v) { master.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
    dispose() { src.stop(); idle.stop(); muffle.disconnect(); master.disconnect(); },
  };
}
