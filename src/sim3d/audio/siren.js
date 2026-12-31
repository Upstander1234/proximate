// siren.js: a synthesized electronic siren (no recorded audio, no third-party
// sound). Modes follow a US electronic siren control head: wail, yelp, phaser
// (often labeled priority or piercer), hi-lo, the low-frequency rumbler, an air
// horn, and manual (the tone winds up while held and coasts down). The pitch
// contour runs in JS; call update(dt, doppler) once per frame.
//
// Tone figures are typical published ranges for 100 W electronic sirens, not
// one product's datasheet (no single anchor): sweep about 650-1500 Hz; a wail
// cycle about 4-6 s, yelp about 3-4 cycles per second, phaser about 10-12;
// hi-lo alternates about every 0.5 s. A rumbler is a second low-frequency
// speaker running the same contour about 4x lower (roughly 180-400 Hz).

export const SIREN_MODES = ["OFF", "WAIL", "YELP", "PHASER", "HILO", "MANUAL"];

const LO = 650, HI = 1500;
const CONTOUR = {
  // Wail: slow rise, slower fall (an asymmetric 5 s cycle).
  WAIL: (t) => { const p = (t % 5) / 5; return p < 0.45 ? LO + (HI - LO) * Math.sin((p / 0.45) * Math.PI / 2) : HI - (HI - LO) * ((p - 0.45) / 0.55); },
  YELP: (t) => { const p = (t * 3.3) % 1; return p < 0.5 ? LO + (HI - LO) * (p / 0.5) : HI - (HI - LO) * ((p - 0.5) / 0.5); },
  PHASER: (t) => { const p = (t * 11) % 1; return 900 + 600 * Math.abs(2 * p - 1); },
  HILO: (t) => ((t % 1) < 0.5 ? 960 : 720),
};

/**
 * createSiren(ctx, destination) -> controller. destination is an AudioNode
 * (a PannerNode for a world-placed siren, or ctx.destination in the cab).
 */
export function createSiren(ctx, destination = ctx.destination) {
  const out = ctx.createGain();
  out.gain.value = 0;
  // Horn speaker: a square-ish source through a band-pass and a soft clipper,
  // which gives the hard "electronic siren" edge.
  const osc = ctx.createOscillator(); osc.type = "square";
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(2.5 * x); }
  shaper.curve = curve;
  const band = ctx.createBiquadFilter(); band.type = "bandpass"; band.Q.value = 0.9;
  osc.connect(shaper); shaper.connect(band); band.connect(out);
  // Rumbler: sine plus its second harmonic, low-passed.
  const rum = ctx.createOscillator(); rum.type = "triangle";
  const rumGain = ctx.createGain(); rumGain.gain.value = 0;
  const rumLp = ctx.createBiquadFilter(); rumLp.type = "lowpass"; rumLp.frequency.value = 500;
  rum.connect(rumLp); rumLp.connect(rumGain); rumGain.connect(out);
  // Air horn: two detuned sawtooths (a minor-third chord, as truck horns use).
  const horns = [311, 370].map((f) => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; return o; });
  const hornGain = ctx.createGain(); hornGain.gain.value = 0;
  const hornLp = ctx.createBiquadFilter(); hornLp.type = "lowpass"; hornLp.frequency.value = 1800;
  for (const h of horns) h.connect(hornLp);
  hornLp.connect(hornGain); hornGain.connect(out);
  out.connect(destination);
  for (const o of [osc, rum, ...horns]) o.start();

  const s = { mode: "OFF", rumbler: false, horn: false, manualHeld: false, manualHz: LO, t: 0, volume: 0.35 };
  // Echo taps: delayed, low-passed copies of the same horn through the dry signal's
  // output. No plan (or no taps) leaves the dry siren alone with nothing doubled.
  let echoTaps = [], echoKey = "";
  function clearEcho() {
    for (const tap of echoTaps) {
      try { out.disconnect(tap.delay); } catch { /* already gone */ }
      tap.delay.disconnect(); tap.filter.disconnect(); tap.gain.disconnect();
    }
    echoTaps = [];
    echoKey = "";
  }
  function applyEcho(plan) {
    const list = plan?.taps ?? [];
    const key = list.map((t) => `${t.delay.toFixed(3)}:${t.gain.toFixed(3)}:${Math.round(t.cutoff)}`).join("|");
    if (key === echoKey) return;
    clearEcho();
    echoKey = key;
    for (const tap of list.slice(0, 2)) {
      const delay = ctx.createDelay(1.5); delay.delayTime.value = Math.max(0.01, tap.delay);
      const filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = tap.cutoff; filter.Q.value = 0.5;
      const gain = ctx.createGain(); gain.gain.value = Math.max(0, tap.gain);
      out.connect(delay); delay.connect(filter); filter.connect(gain); gain.connect(destination);
      echoTaps.push({ delay, filter, gain });
    }
  }

  function toneHz() {
    if (s.mode === "MANUAL") return s.manualHz;
    const f = CONTOUR[s.mode];
    return f ? f(s.t) : 0;
  }

  return {
    state: s,
    setMode(mode) { if (SIREN_MODES.includes(mode)) { s.mode = mode; s.t = 0; } },
    setRumbler(on) { s.rumbler = !!on; },
    setHorn(on) { s.horn = !!on; },
    setManualHeld(on) { s.manualHeld = !!on; },
    setVolume(v) { s.volume = v; },
    /** Echo plan from ../audio/sirenEcho.js; null or no taps is dry only. */
    setEcho(plan) { applyEcho(plan); },
    /** doppler: frequency factor for this listener (1 in the cab). */
    update(dt, doppler = 1) {
      s.t += dt;
      // Manual: wind-up about 2 s to the top, coast-down about 4 s (no anchor).
      s.manualHz += s.manualHeld ? (HI - s.manualHz) * Math.min(1, dt * 1.5) : (LO * 0.5 - s.manualHz) * Math.min(1, dt * 0.6);
      const hz = toneHz();
      const now = ctx.currentTime;
      const audible = hz > 120;
      osc.frequency.setTargetAtTime(Math.max(40, hz) * doppler, now, 0.008);
      band.frequency.setTargetAtTime(Math.max(200, hz) * 1.2 * doppler, now, 0.02);
      out.gain.setTargetAtTime(audible || s.horn ? s.volume : 0, now, 0.03);
      rum.frequency.setTargetAtTime(Math.max(30, hz / 4) * doppler, now, 0.01);
      rumGain.gain.setTargetAtTime(s.rumbler && audible ? 0.9 : 0, now, 0.05);
      for (const [i, h] of horns.entries()) h.frequency.setTargetAtTime([311, 370][i] * doppler, now, 0.01);
      hornGain.gain.setTargetAtTime(s.horn ? 0.6 : 0, now, 0.01);
    },
    dispose() { clearEcho(); for (const o of [osc, rum, ...horns]) o.stop(); out.disconnect(); },
  };
}

/** Pure contour, exported for tests: tone in Hz at time t for a mode. */
export function sirenToneHz(mode, t) { const f = CONTOUR[mode]; return f ? f(t) : 0; }
