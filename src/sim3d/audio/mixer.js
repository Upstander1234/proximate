// mixer.js: one Web Audio graph for everything the 3D game plays, so the parts can be
// balanced against each other and heard in the space the listener is in.
//
//   bus (voice, patient, equipment, foley, ambience, vehicle, siren, radio)
//     -> dry ---------------------------------------------> master -> compressor -> out
//     -> send -> room (two convolvers, crossfaded) -> wet -> master
//
// Sources that happen in the room (voices, the patient, equipment, footsteps and doors)
// send to the room; the street bed, the engine, the siren and the radio speaker do not
// (their own spaces are baked into their sound, and the radio is heard close to the ear).
// While someone speaks, the beds under them dip a little so the words stay clear.
// No Babylon here: plain Web Audio, testable with a stub context.
import { ROOMS, impulseResponse } from "./rooms.js";

export const BUSES = ["voice", "patient", "equipment", "foley", "ambience", "vehicle", "siren", "radio", "music", "worldMusic"];
// How much of each bus goes to the room [G]: set by ear, 1 = fully in the space.
// "music" is the background score (not in any room); "worldMusic" is a car radio or a shop's speakers, in the room.
const SEND = { voice: 1, patient: 1, equipment: 0.8, foley: 0.9, ambience: 0.15, vehicle: 0, siren: 0, radio: 0, music: 0, worldMusic: 0.9 };
// What dips under speech, and how far [G]. A siren does not dip in life; it is left alone.
const DUCK = { ambience: 0.6, vehicle: 0.75, music: 0.5, worldMusic: 0.7 };
const DUCK_ATTACK_S = 0.08, DUCK_RELEASE_S = 0.6, ROOM_FADE_S = 0.35;

export function createMixer(ctx, { destination = ctx.destination } = {}) {
  const now = () => ctx.currentTime;
  const comp = ctx.createDynamicsCompressor();
  // Peak control only: a gentle knee well above normal levels [G].
  comp.threshold.value = -10; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
  comp.connect(destination);
  const master = ctx.createGain(); master.connect(comp);

  // The room: two convolvers so a change of room crossfades instead of clicking.
  const sendIn = ctx.createGain();
  const slots = [0, 1].map(() => {
    const conv = ctx.createConvolver(), wet = ctx.createGain();
    wet.gain.value = 0; sendIn.connect(conv); conv.connect(wet); wet.connect(master);
    return { conv, wet, kind: null };
  });
  let live = 0, roomKind = null;
  const irCache = new Map();
  function buffer(kind) {
    if (!irCache.has(kind)) {
      const ir = impulseResponse(kind, ctx.sampleRate);
      const b = ctx.createBuffer(2, ir.left.length, ctx.sampleRate);
      b.getChannelData(0).set(ir.left); b.getChannelData(1).set(ir.right);
      irCache.set(kind, b);
    }
    return irCache.get(kind);
  }
  /** Put the listener in a room kind (rooms.js ROOMS). Same kind again does nothing. */
  function setRoom(kind) {
    if (!ROOMS[kind] || kind === roomKind) return;
    roomKind = kind;
    const next = 1 - live, a = slots[live], b = slots[next];
    if (b.kind !== kind) { b.conv.buffer = buffer(kind); b.kind = kind; }
    a.wet.gain.setTargetAtTime(0, now(), ROOM_FADE_S / 3);
    b.wet.gain.setTargetAtTime(ROOMS[kind].wet, now(), ROOM_FADE_S / 3);
    live = next;
  }

  const buses = {};
  for (const name of BUSES) {
    const g = ctx.createGain(), duck = ctx.createGain();
    g.connect(duck); duck.connect(master);
    if (SEND[name] > 0) { const s = ctx.createGain(); s.gain.value = SEND[name]; duck.connect(s); s.connect(sendIn); }
    buses[name] = { g, duck };
  }

  let talking = 0, volume = 1, paused = false;
  const applyMaster = () => master.gain.setTargetAtTime(paused ? 0 : volume, now(), 0.03);
  function applyDuck() {
    for (const [name, depth] of Object.entries(DUCK)) {
      buses[name].duck.gain.setTargetAtTime(talking > 0 ? depth : 1, now(), (talking > 0 ? DUCK_ATTACK_S : DUCK_RELEASE_S) / 3);
    }
  }

  return {
    ctx,
    /** The input node of a bus, to connect a source to. */
    bus: (name) => buses[name]?.g ?? buses.foley.g,
    /** A bus's own level, 0..1 (the settings' volumes land here). */
    setLevel(name, v) { if (buses[name]) buses[name].g.gain.setTargetAtTime(Math.max(0, v), now(), 0.03); },
    setRoom,
    get room() { return roomKind; },
    /** Whether anyone is speaking now. */
    get talking() { return talking > 0; },
    /** Someone started (true) or stopped (false) speaking; the beds dip while anyone is. */
    speaking(on) { talking = Math.max(0, talking + (on ? 1 : -1)); applyDuck(); },
    setVolume(v) { volume = Math.max(0, Math.min(1, v)); applyMaster(); },
    setPaused(v) { paused = !!v; applyMaster(); },
    dispose() { try { comp.disconnect(); master.disconnect(); } catch { /* already gone */ } },
  };
}
