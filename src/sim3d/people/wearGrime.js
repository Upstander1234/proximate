// wearGrime.js: what a call leaves on the responder's gloves and clothes. Pure state, no Babylon
// and no physiology. Gloves take blood from a bleeding patient, clothes and boots take rain or a wet
// scene, dirt from the ground and creases from a carry; clear() takes it all back off at the station
// or after a shift.
export const GLOVE_BASE = "#6B54B4";
export const GLOVE_BLOOD = "#7E1F24";
export const DIRT = "#4A3A2A";
export const WET_WEATHER = Object.freeze(new Set(["rain", "snow", "flood", "lightning"]));
const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

function parseHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? "").trim());
  if (!m) return [0.5, 0.5, 0.5];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex(rgb) {
  const v = (x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0");
  return `#${v(rgb[0])}${v(rgb[1])}${v(rgb[2])}`;
}
/** Mix two #rrggbb colors; t = 0 is a, t = 1 is b. */
export function mixHex(a, b, t) {
  const k = clamp01(t), x = parseHex(a), y = parseHex(b);
  return toHex([x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]);
}
/** The glove color after blood: base nitrile if clean, dark red as blood grows. */
export function gloveHex(base = GLOVE_BASE, blood = 0) {
  return blood <= 0.01 ? base : mixHex(base, GLOVE_BLOOD, clamp01(blood) * 0.9);
}
/** The material look for clothes and boots at these levels: darker when wet, brown when dirty, dull when creased. */
export function wearLook(state = {}) {
  const wet = clamp01(state.wet), dirty = clamp01(state.dirty), creased = clamp01(state.creased);
  return {
    shade: 1 - 0.26 * wet - 0.2 * dirty - 0.07 * creased,
    dirt: dirty * 0.42,
    wet,
    creased,
    roughness: Math.max(0.18, 1 - 0.55 * wet + 0.22 * creased),
  };
}

/** Whether weather or a wet scene soaks the clothes. */
export function isWetWeather(kind) { return WET_WEATHER.has(kind); }

export function createWear() {
  const state = { gloveBlood: 0, wet: 0, dirty: 0, creased: 0 };

  /** Gloves touched a bleeding patient: blood shows at once and deepens with contact. */
  function touchBleeding(dt = 0) {
    // One touch shows blood at once; continued contact deepens it.
    state.gloveBlood = clamp01(Math.max(state.gloveBlood, 0.75, state.gloveBlood + Math.max(0, dt) * 2));
    return state.gloveBlood;
  }
  /**
   * One step of the call. rain/snow/wetScene soak clothes and boots, ground dirties them, carry
   * creases them. Nothing dries or cleans on its own: clear() does that at the station or new shift.
   */
  function step(dt = 0, { rain = false, snow = false, wetScene = false, ground = false, carry = false } = {}) {
    const d = Math.max(0, Math.min(1, Number(dt) || 0));
    if (rain || snow) state.wet = clamp01(state.wet + d / 7);
    if (wetScene) state.wet = clamp01(state.wet + d / 4);
    if (ground) state.dirty = clamp01(state.dirty + d / 2.5);
    if (carry) state.creased = clamp01(state.creased + d / 2.5);
    return state;
  }
  function clear() {
    state.gloveBlood = 0; state.wet = 0; state.dirty = 0; state.creased = 0;
    return state;
  }
  function snapshot() { return { ...state }; }
  function restore(saved) {
    if (!saved || typeof saved !== "object") return;
    for (const k of Object.keys(state)) state[k] = clamp01(saved[k]);
  }

  return { state, touchBleeding, step, clear, snapshot, restore };
}
