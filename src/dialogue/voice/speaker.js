// speaker.js: lines in, sound out. A line recorded ahead of time plays at once; anything else is
// generated in a worker (and kept), sentence by sentence, the next one rendering while one plays.
import { chunks, lineKey } from "./lines.js";

const BASE = import.meta.env?.BASE_URL ?? "./";
const GAP_S = 0.35; // [G] the catch of breath between phrases
const CACHE = "proximate-voice-v1";

/**
 * output(): optional, { ctx, node } to play into (the 3D mixer's voice bus), or null for the
 * speaker's own context and the speakers. onPlay(part, who) fires as each phrase starts;
 * onSpeak(true|false) as a phrase starts and ends (the mixer dips the beds under it).
 */
export function createSpeaker({ config, base = `${BASE}voice/`, onPlay, onSpeak, output = () => null } = {}) {
  let ctx = null, worker = null, seq = 0, turn = 0, playing = null, chain = Promise.resolve();
  const waiting = new Map(), memory = new Map();
  const bank = fetch(`${base}manifest.json`).then((r) => (r.ok ? r.json() : { lines: [] })).then((m) => new Set(m.lines)).catch(() => new Set());
  const stats = { bank: 0, generated: 0, cached: 0, played: 0, failed: 0, lastError: null };
  const audio = () => output()?.ctx ?? (ctx ??= new AudioContext());
  const out = () => output()?.node ?? audio().destination;

  function generate(text, profile) {
    if (!worker) {
      worker = new Worker(new URL("./ttsWorker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => {
        const w = waiting.get(data.id); waiting.delete(data.id);
        if (data.error) w?.reject(new Error(data.error)); else w?.resolve(data.wav);
      };
      worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new Error(e.message || "voice worker failed")); waiting.clear(); worker = null; };
    }
    return new Promise((resolve, reject) => {
      const id = ++seq;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, text, voice: profile.voice, speed: profile.speed, gpu: config.get().voiceGpu });
    });
  }

  /** The encoded audio for one sentence, from the nearest place that has it. */
  function bytes(text, profile) {
    const key = lineKey(profile, text);
    if (!memory.has(key)) {
      memory.set(key, (async () => {
        if ((await bank).has(key)) { const r = await fetch(`${base}${key}.mp3`); if (r.ok) { stats.bank++; return r.arrayBuffer(); } }
        const store = await globalThis.caches?.open(CACHE).catch(() => null);
        const hit = await store?.match(`/voice-cache/${key}`);
        if (hit) { stats.cached++; return hit.arrayBuffer(); }
        const wav = await generate(text, profile);
        stats.generated++;
        store?.put(`/voice-cache/${key}`, new Response(wav.slice(0), { headers: { "content-type": "audio/wav" } })).catch(() => {});
        return wav;
      })().catch((e) => { memory.delete(key); throw e; }));
    }
    return memory.get(key);
  }

  function play(buffer, { gain, rate, node = null, manner = {} }) {
    return new Promise((done) => {
      const src = audio().createBufferSource(), vol = audio().createGain();
      src.buffer = buffer;
      src.playbackRate.value = rate ?? manner.rate ?? (manner.slurred ? 0.76 : manner.faint ? 0.82 : manner.weak ? 0.88 : manner.slow ? 0.82 : manner.drowsy ? 0.9 : 1);
      // Faint or weak speech carries less air; hoarse speech loses the high edges.
      const air = manner.faint ? 0.5 : manner.weak ? 0.72 : manner.hoarse ? 0.85 : (manner.volume ?? 1);
      vol.gain.value = Math.max(0, Math.min(1, gain * air));
      src.connect(vol);
      let tail = vol;
      if (manner.hoarse || manner.slurred || manner.faint) {
        const tone = audio().createBiquadFilter();
        tone.type = "lowpass";
        tone.frequency.value = manner.hoarse ? 1600 : manner.faint ? 2200 : 2600; // [G] a rough, weak or muffled voice
        tone.Q.value = 0.7;
        vol.connect(tone);
        tail = tone;
      }
      tail.connect(node ?? out());
      onSpeak?.(true);
      src.onended = () => { if (playing === src) playing = null; onSpeak?.(false); done(); };
      playing = src; stats.played++;
      src.start();
    });
  }

  function stop() { turn++; try { playing?.stop(); } catch { /* already ended */ } playing = null; chain = Promise.resolve(); }

  return {
    stats,
    /**
     * Queue a line. `gain` carries distance; `manner` how the person is able to talk. `through`,
     * for a line that arrives by radio: returns { node, start(), end() } or null (audio/radio.js).
     */
    say(text, profile, { gain = 1, manner = {}, who = null, through = null } = {}) {
      const c = config.get();
      if (!c.voice || !text) return chain;
      const mine = turn;
      const parts = chunks(text, manner);
      const ready = parts.map((p) => bytes(p, profile).then((b) => audio().decodeAudioData(b.slice(0))).catch((e) => { stats.failed++; stats.lastError = e.message; return null; }));
      chain = chain.then(async () => {
        let air = null;
        try {
          for (let i = 0; i < ready.length; i++) {
            const buf = await ready[i];
            if (turn !== mine) return;
            if (!buf) continue;
            onPlay?.(parts[i], who);
            if (!air) { air = through?.() ?? null; air?.start(); }
            await play(buf, { gain: gain * config.get().voiceVolume,
              rate: manner.rate ?? (manner.slow ? 0.82 : manner.drowsy ? 0.9 : 1),
              node: air?.node, manner });
            const gap = manner.breathless ? GAP_S : (manner.slurred || manner.faint || manner.weak) ? 0.22 : 0;
            if (gap && i < ready.length - 1) await new Promise((r) => setTimeout(r, gap * 1000));
          }
        } finally { air?.end(); }
      });
      return chain;
    },
    /** Render ahead of being asked. Failures are quiet: the line is generated again when said. */
    prefetch(text, profile, manner = {}) {
      if (!config.get().voice) return;
      for (const p of chunks(text, manner)) bytes(p, profile).catch(() => {});
    },
    stop,
    suspend: () => ctx?.suspend(),
    resume: () => ctx?.resume(),
    dispose() { stop(); worker?.terminate(); worker = null; ctx?.close(); ctx = null; },
  };
}
