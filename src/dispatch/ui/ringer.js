// ringer.js: the phone on the desk. A two tone electronic ring while a line is unanswered.
export function createRinger() {
  let ctx = null, next = 0;
  return {
    /** Call a few times a second with whether a line is ringing and how loud (0 to 1). */
    tick(ringing, volume = 1) {
      if (!ringing || volume <= 0 || typeof AudioContext === "undefined") return;
      ctx ??= new AudioContext();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      if (ctx.currentTime < next) return;
      const t = ctx.currentTime;
      next = t + 3;
      for (let i = 0; i < 16; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(), at = t + i * 0.05 + (i >= 8 ? 0.25 : 0);
        o.type = "square"; o.frequency.value = i % 2 ? 1100 : 900;
        g.gain.setValueAtTime(0.04 * volume, at); g.gain.setValueAtTime(0, at + 0.045);
        o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 0.05);
      }
    },
    dispose() { ctx?.close().catch(() => {}); ctx = null; },
  };
}
