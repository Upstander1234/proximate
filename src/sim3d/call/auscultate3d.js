// auscultate3d.js: the stethoscope on the chest in the 3D call, heard.
//
// The sound is the 2D stethoscope minigame's own: chestSpec() (../../physio/auscultation.js)
// for a point on the chest, played by AuscultationPlayer at the patient's own heart and
// breathing rate. This file only says where on the chest each 3D listening spot is, puts the
// heart spots into words, and decides how long the bell stays on.
import { chestSpec, heartSound } from "../../physio/auscultation.js";
import { AuscultationPlayer } from "../../audio/auscultationPlayer.js";

// Chest coordinates are ChestBody.jsx's (viewBox 300 x 360), the same the 2D exam is placed on.
// From the front the patient's right is on the low-x side; from the back it is on the high-x side.
export const FIELD_POINTS = {
  RUA: ["front", 100, 92], LUA: ["front", 200, 92],
  RMA: ["front", 90, 142], LMA: ["front", 212, 145],
  RLA: ["front", 82, 188], LLA: ["front", 226, 180],
  RLP: ["back", 194, 210], LLP: ["back", 106, 210],
};

/** The four places a provider listens to the heart, on the same chest. */
export const HEART_SPOTS = [
  { id: "RUSB", label: "Right of the sternum, upper", x: 134, y: 100 },
  { id: "LUSB", label: "Left of the sternum, upper", x: 166, y: 100 },
  { id: "LLSB", label: "Left of the sternum, lower", x: 160, y: 152 },
  { id: "A", label: "Apex", x: 200, y: 186 },
];

/** What is audible at a listening id ("lung_RUA" or "heart_A"): the player's layers. */
export function earSpec(pat, v, id, s) {
  const [kind, at] = id.split("_");
  const spot = kind === "heart" ? HEART_SPOTS.find((h) => h.id === at) : null;
  const [view, x, y] = spot ? ["front", spot.x, spot.y] : FIELD_POINTS[at] ?? [];
  if (!view) return [];
  const layers = chestSpec(pat, v, view, x, y, s).layers;
  return spot ? layers.map((l) => (l.kind === "lung" ? { ...l, gain: l.gain * BREATH_UNDER_HEART } : l)) : layers;
}
// The breath is turned down on the heart spots: a provider listens past it for the heart, and at
// full level it covers the sounds being listened for. [G]
export const BREATH_UNDER_HEART = 0.25;

const HEART_WORDS = {
  normal: "no murmur", systolic: "a murmur between the first and second sounds",
  diastolic: "a murmur after the second sound", gallop: "an extra heart sound",
  irregular: "irregular", muffled: "muffled and distant", block: "no murmur",
};

/** A heart spot in a provider's words, from the same reading the sound is built from. */
export function heartWords(pat, v) {
  const h = heartSound(pat, v);
  if (h.finding === "silent") return { finding: "silent", words: "no heart sounds" };
  const rate = h.rateClass === "fast" ? "fast" : h.rateClass === "slow" ? "slow" : "normal rate";
  const rhythm = h.pattern.kind === "regular" ? "regular" : "irregular";
  const extra = h.finding === "irregular" ? "" : `, ${HEART_WORDS[h.finding] ?? h.finding}`;
  return { finding: h.finding, words: `${rate}, ${rhythm}${extra}` };
}

// How long the bell stays on: two breaths, so a sound that only comes on one side of the breath
// is heard twice, and never so short or so long that it is useless. [G]
export const MIN_LISTEN_S = 8, MAX_LISTEN_S = 15;
export const listenSeconds = (rr) => Math.max(MIN_LISTEN_S, Math.min(MAX_LISTEN_S, rr > 0 ? 120 / rr + 2 : MIN_LISTEN_S));
// Walking this far from where you listened lifts the stethoscope, m. [G]
const LIFT_M = 1.2;

/**
 * The player's ears. `where` is the player's floor position [x, z] or null; `volume` 0..1.
 * update() is called every frame; time is wall time, since that is what audio runs on.
 */
export function createEars({ runtime, note = () => {}, volume = () => 1, where = () => null, muffle = () => 1,
  now = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000,
  make = () => new AuscultationPlayer(), signal } = {}) {
  let player = null, on = null, left = 0, last = 0, from = null, paused = false, failed = false;

  function stop() {
    if (!on) return;
    on = null; left = 0;
    player?.stop()?.catch?.(() => {});
  }
  function listen(id) {
    const v = runtime.vitals;
    const gain = volume(), quiet = Math.max(0, Math.min(1, Number(muffle()) || 1));
    const layers = earSpec(runtime.patient, v, id, runtime.state).map((l) => ({
      ...l, gain: l.gain * gain * quiet,
      ...(quiet < 1 ? { lowpass: Math.min(l.lowpass ?? 20000, 700) } : {}),
    }));
    const canPlay = player || typeof window === "undefined" || window.AudioContext || window.webkitAudioContext;
    if (!canPlay) return [];
    player ??= make();
    on = id; left = listenSeconds(v.rr); last = now(); from = where();
    player.setMix(layers)?.catch?.(() => {
      if (!failed) { failed = true; note("The stethoscope sounds did not load."); }
    });
    return layers;
  }
  function update() {
    if (!on) return;
    const t = now(), dt = Math.max(0, Math.min(0.5, t - last));
    last = t;
    if (paused) return;
    left -= dt;
    const at = where();
    if (left <= 0 || (from && at && Math.hypot(at[0] - from[0], at[1] - from[1]) > LIFT_M)) stop();
  }
  function pause(v) {
    paused = !!v; last = now();
    const ctx = player?.ctx;
    if (ctx) (v ? ctx.suspend?.() : ctx.resume?.())?.catch?.(() => {});
  }
  function dispose() { on = null; player?.close(); player = null; }
  signal?.addEventListener?.("abort", dispose);
  return { listen, update, stop, pause, dispose, get on() { return on; } };
}
