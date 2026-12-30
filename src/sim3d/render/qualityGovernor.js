// qualityGovernor.js: the rule that lowers the 3D picture quality when the frame rate stays
// low ("Graphics that lower themselves when the frame rate drops"). Pure logic: no Babylon
// and no DOM, so the rule can be checked in Node (src/scripts/verifyQualityGovernor.mjs).
//
// The player's graphics setting is the ceiling. The governor only steps down one level at a
// time, never raises the quality, and starts over when the player picks a quality in the
// settings. A drop needs the average frame rate to stay under the limit for several whole
// windows in a row, so one loading hitch or shader compile does not change the picture. Long
// gaps (a hidden tab, a pause, a scene rebuild) are ignored instead of counted as slow frames.

export const QUALITY_ORDER = ["low", "medium", "high"];

// [G] gameplay values: matched to the 60 fps target, and calm enough that one slow window
// never changes the picture.
export const DEFAULTS = {
  fpsLow: 28,        // below about half the 60 fps target
  windowMs: 3000,    // one frame-rate sample: 3 seconds
  windowsToDrop: 2,  // two slow windows in a row (6 s) before stepping down
  cooldownMs: 8000,  // wait after a drop before the next one
  maxFrameMs: 250,   // a longer frame is a pause, a tab switch or a rebuild, not a slow frame
};

export const isQuality = (level) => QUALITY_ORDER.includes(level);

/** The next level down, or null at the lowest. */
export function lowerQuality(level) {
  const i = QUALITY_ORDER.indexOf(level);
  return i > 0 ? QUALITY_ORDER[i - 1] : null;
}

export function createQualityGovernor({ start = "medium", ...options } = {}) {
  const cfg = { ...DEFAULTS, ...options };
  let requested = isQuality(start) ? start : "medium";
  let current = requested;
  let frames = 0, elapsed = 0, lowWindows = 0, cooldown = 0, lastFps = null, drops = 0;

  return {
    get current() { return current; },
    get requested() { return requested; },
    /** The average frame rate of the last whole window, or null before the first one. */
    get fps() { return lastFps; },
    get drops() { return drops; },
    /** The player picked a quality in the settings. Start over from it. */
    request(level) {
      if (!isQuality(level)) return current;
      requested = level; current = level; lastFps = null;
      frames = 0; elapsed = 0; lowWindows = 0; cooldown = 0;
      return current;
    },
    /**
     * One drawn frame, dtMs milliseconds after the last one. Returns the lower level when the
     * governor steps down on this frame, else null.
     */
    sample(dtMs) {
      if (!Number.isFinite(dtMs) || dtMs <= 0 || dtMs > cfg.maxFrameMs) return null;
      elapsed += dtMs; frames++;
      if (cooldown > 0) cooldown = Math.max(0, cooldown - dtMs);
      if (elapsed < cfg.windowMs) return null;
      lastFps = (frames * 1000) / elapsed;
      frames = 0; elapsed = 0;
      if (lastFps < cfg.fpsLow) lowWindows++; else lowWindows = 0;
      if (lowWindows < cfg.windowsToDrop || cooldown > 0) return null;
      const next = lowerQuality(current);
      lowWindows = 0;
      if (!next) return null;
      current = next; cooldown = cfg.cooldownMs; drops++;
      return current;
    },
  };
}
