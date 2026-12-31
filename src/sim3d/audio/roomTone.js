// roomTone.js: the sound of being inside, synthesized in the same style as ambient.js (no recorded
// or third-party audio). None of the levels or tones is a measurement of a real room: they are set
// by ear [gameplay]. What it is made of:
//   - a wide, very quiet noise bed, the air in a closed room,
//   - a fridge compressor: a low hum with its own harmonics, which cycles on and off the way a real
//     one does, so a quiet flat is not silent and the kitchen is the loudest place in it,
//   - the street, heavily low-passed, because glass and a wall take the top off traffic long before
//     they take off the rumble. A closed window is modeled as a 300 Hz corner [gameplay].
//
// It also carries what comes through the walls from the next room or apartment (./wallSounds.js):
// a television, a neighbor's voice or water in a pipe, when the listener stands near a shared wall,
// a locked door or the kitchen and bathroom plumbing.
//
// createRoomTone(ctx, destination) -> { update, setInside, setVolume, setPaused, dispose }
import { createWallSounds, wallSpot } from "./wallSounds.js";

// A domestic fridge compressor runs at mains-driven speed, so its hum sits on the line frequency's
// own harmonics: 60 Hz in North America, loudest at the second harmonic. [E] mains frequency.
const COMPRESSOR_HZ = 120;
// Duty cycle of a domestic fridge: roughly a third of the time, in runs of some minutes. [E] typical
// compressor duty cycle quoted by appliance manufacturers; the exact run length here is by ear.
const DUTY = 0.35, RUN_S = 240;

export function createRoomTone(ctx, destination = ctx.destination) {
  const master = ctx.createGain(); master.gain.value = 1; master.connect(destination);
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, hz, to, q) => {
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz;
    if (q !== undefined) f.Q.value = q;
    f.connect(to); return f;
  };

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const loop = (to) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(); return s; };

  // The air in the room: a narrow band of noise, almost below hearing.
  const airGain = gain(0, master);
  const air = loop(filter("bandpass", 320, airGain, 0.5));

  // Traffic coming through a shut window: the same noise, with everything above 300 Hz taken off.
  const streetGain = gain(0, master);
  const streetLp = filter("lowpass", 300, streetGain, 0.7);
  const street = loop(streetLp);

  // The compressor: a hum at 120 Hz with a little of the next two harmonics, and a faint rattle.
  const fridgeGain = gain(0, master);
  const oscs = [];
  for (const [mult, level] of [[1, 1], [2, 0.35], [3, 0.14]]) {
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = COMPRESSOR_HZ * mult;
    o.connect(gain(level, fridgeGain)); o.start();
    oscs.push(o);
  }
  const rattle = loop(filter("bandpass", 1800, gain(0.05, fridgeGain), 6));

  // The next room and the neighbor's flat, through the wall: quiet and low-passed.
  const walls = createWallSounds(ctx, master, { noise });

  let inside = 0, vol = 1, paused = false, runLeft = 0, offLeft = 0, running = false;
  // Start somewhere random in the cycle, so the compressor is not always off when a call begins.
  offLeft = Math.random() * RUN_S * (1 / DUTY - 1);

  const ramp = (g, to) => { g.gain.setTargetAtTime(paused ? 0 : to * vol, ctx.currentTime, 0.12); };

  return {
    /** 0 outside, 1 inside with the door shut. Anything between is a door standing open. */
    setInside(frac) { inside = Math.max(0, Math.min(1, frac)); },
    setVolume(v) { vol = Math.max(0, Math.min(1, v)); },
    setPaused(p) { paused = !!p; },
    /**
     * `kitchen` is how close the listener is to the fridge, 0..1. `local` (the listener's point in
     * the building's own frame), `plan` (the walk-up plan) and `floor` let wallSounds read the
     * existing walls and doors for muffled sounds from the next room.
     */
    update(dt, { kitchen = 0, windowOpen = 0, local = null, plan = null, floor = 0 } = {}) {
      if (running) { runLeft -= dt; if (runLeft <= 0) { running = false; offLeft = RUN_S * (1 / DUTY - 1); } }
      else { offLeft -= dt; if (offLeft <= 0) { running = true; runLeft = RUN_S; } }
      ramp(airGain, 0.012 * inside);
      ramp(streetGain, 0.05 * inside * (1 - 0.5 * windowOpen));
      streetLp.frequency.setTargetAtTime(300 + 1400 * windowOpen, ctx.currentTime, 0.2);
      ramp(fridgeGain, running ? 0.02 * inside * (0.25 + 0.75 * kitchen) : 0);
      const spot = local && plan ? wallSpot(plan, local, floor) : null;
      walls.update(dt, spot, paused ? 0 : vol * inside);
    },
    dispose() {
      for (const s of [air, street, rattle]) { try { s.stop(); } catch { /* already stopped */ } s.disconnect(); }
      for (const o of oscs) { try { o.stop(); } catch { /* already stopped */ } o.disconnect(); }
      walls.dispose();
      master.disconnect();
    },
  };
}
