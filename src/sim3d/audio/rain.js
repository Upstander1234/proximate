// rain.js: the sound of rain, made from filtered noise: a hiss over a low patter. No recording.
export function createRain(ctx, out) {
  const seconds = 3, buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() < 0.004 ? 2.5 : 0.5); // drops in the hiss
  const source = ctx.createBufferSource();
  source.buffer = buffer; source.loop = true;
  const high = ctx.createBiquadFilter(); high.type = "highpass"; high.frequency.value = 500;
  const low = ctx.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 7000;
  const gain = ctx.createGain(); gain.gain.value = 0;
  source.connect(high); high.connect(low); low.connect(gain); gain.connect(out);
  source.start();
  return {
    /** level 0-1; muffle: heard through walls or the truck's body. */
    set(level, muffle = false) {
      gain.gain.setTargetAtTime(level * 0.22, ctx.currentTime, 0.3);
      low.frequency.setTargetAtTime(muffle ? 1200 : 7000, ctx.currentTime, 0.3);
    },
    dispose() { try { source.stop(); gain.disconnect(); } catch { /* already gone */ } },
  };
}
