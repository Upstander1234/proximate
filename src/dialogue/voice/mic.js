// mic.js: hold to talk. Records while the key is down and returns what was said as text.
const RATE = 16000, MIN_S = 0.3, MAX_S = 20;
// The model cuts off the last word of a tightly clipped sentence, so silence is put around it.
const LEAD = RATE / 4, TAIL = RATE * 1.25;

export function createMic() {
  let stream = null, recorder = null, parts = [], worker = null, seq = 0, starting = null;
  const waiting = new Map();

  function send(samples) {
    if (!worker) {
      worker = new Worker(new URL("./sttWorker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => {
        const w = waiting.get(data.id); waiting.delete(data.id);
        if (data.error) w?.reject(new Error(data.error)); else w?.resolve(data.text);
      };
      worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new Error(e.message || "speech worker failed")); waiting.clear(); worker = null; };
    }
    return new Promise((resolve, reject) => {
      const id = ++seq;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, samples }, samples ? [samples.buffer] : []);
    });
  }

  return {
    get recording() { return !!starting; },
    start() {
      if (starting) return starting;
      // The model loads while the player is still speaking.
      send(null).catch(() => {});
      starting = (async () => {
        stream ??= await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
        parts = [];
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => parts.push(e.data);
        recorder.start();
      })();
      starting.catch(() => { starting = null; });
      return starting;
    },
    /** @returns {Promise<string>} "" for a tap too short to hold a word */
    async stop() {
      if (!starting) return "";
      try { await starting; } finally { starting = null; }
      const done = new Promise((r) => { recorder.onstop = r; });
      recorder.stop();
      await done;
      // The microphone light goes off between questions.
      stream.getTracks().forEach((t) => t.stop()); stream = null;
      const ctx = new AudioContext({ sampleRate: RATE });
      try {
        const audio = await ctx.decodeAudioData(await new Blob(parts).arrayBuffer());
        if (audio.duration < MIN_S) return "";
        const said = audio.getChannelData(0).subarray(0, MAX_S * RATE);
        const padded = new Float32Array(LEAD + said.length + TAIL);
        padded.set(said, LEAD);
        return await send(padded);
      } finally { ctx.close(); }
    },
    dispose() { stream?.getTracks().forEach((t) => t.stop()); stream = null; worker?.terminate(); worker = null; },
  };
}
