export function createSimClock({ step = 0.1, maxCatchUp = 1.0 } = {}) {
  let acc = 0;
  let simTime = 0;
  let paused = false;
  let droppedSeconds = 0;

  return {
    advance(realSeconds) {
      if (paused) return 0;
      if (!Number.isFinite(realSeconds) || realSeconds < 0) realSeconds = 0;
      const capped = Math.min(realSeconds, maxCatchUp);
      if (realSeconds > maxCatchUp) droppedSeconds += realSeconds - maxCatchUp;
      acc += capped;
      const n = Math.floor((acc + 1e-9) / step);
      acc -= n * step;
      simTime += n * step;
      return n;
    },
    get simTime() { return Math.round(simTime * 1e6) / 1e6; },
    /** Jump to a saved time (resuming a saved 3D call); fractional accumulator is cleared. */
    setTime(t) { simTime = Number.isFinite(t) && t >= 0 ? t : 0; acc = 0; },
    get alpha() { return acc / step; },
    pause() { paused = true; },
    resume() { paused = false; },
    get paused() { return paused; },
    get droppedSeconds() { return droppedSeconds; },
  };
}
export default createSimClock;
