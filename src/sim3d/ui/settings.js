// settings.js: the 3D mode's saved preferences (volume, mouse sensitivity, text
// size, reduced motion) and the rows for the pause menu's settings page. Render
// distance is not here: pauseMenu.js keeps its own.

import { isTouchDevice } from "./touchControls.js";
import { speechRecognitionAvailable } from "../../hooks/useVoiceCommands.js";

export const SETTINGS_KEY = "proximate3d.settings";

// The settings page shows these headings, with the rows of each in SPEC order.
export const GROUPS = { game: "Game", graphics: "Graphics", audio: "Audio", controls: "Controls", access: "Accessibility" };

// touch: only offered on a phone or tablet. keys: only offered with a keyboard.
// speech: only offered where the browser has speech recognition.
export const SPEC = {
  // How a finished call is looked back over (call/review.js); the review screen can switch it too.
  callReview: { group: "game", label: "Call review", choices: ["debrief", "replay", "story", "compare"], def: "debrief" },
  // How fast the patient's body runs against the player's clock (the 2D game's call speed).
  // Walking and driving keep their own pace.
  callSpeed: { group: "game", label: "Call speed", min: 0.5, max: 4, step: 0.5, def: 1, unit: "x" },
  // render/weatherTable.js and src/weather/hazards.js: how it looks and sounds, and how much the road grips.
  // "random" picks a new kind by the shift hour at reset and when the weather turns.
  weather: { group: "game", label: "Weather", choices: ["clear", "rain", "fog", "snow", "heat", "ice", "flood", "wind", "cold", "lightning", "dust", "random"], def: "clear",
    labels: { random: "Random by shift" } },
  // render/weatherCycle.js: the weather moves on through a shift from the chosen weather.
  changingWeather: { group: "game", label: "Weather changes during a shift", toggle: true, def: true },
  // Lighting cost (render/photoreal.js QUALITY): shadows, ambient occlusion, antialiasing, bloom.
  graphicsQuality: { group: "graphics", label: "Graphics quality", choices: ["low", "medium", "high"], def: "medium" },
  // render/graphicContent.js: blood and wound detail in the 3D scene. Full is the game's existing look.
  graphicContent: { group: "graphics", label: "Graphic content", choices: ["full", "reduced"], def: "full", labels: { reduced: "Reduced" } },
  // render/photoreal.js: step the picture down when the frame rate stays low (render/qualityGovernor.js).
  autoLowerGraphics: { group: "graphics", label: "Lower graphics when the frame rate is low", toggle: true, def: true },
  fieldOfView: { group: "graphics", label: "Field of view", min: 50, max: 85, step: 5, def: 60, unit: "deg" },
  brightness: { group: "graphics", label: "Brightness", min: 0.6, max: 1.8, step: 0.1, def: 1 },
  // First person as a chest-worn camera films it (render/bodycam.js). Reduced motion also stills its shake.
  bodyCam: { group: "graphics", label: "Body camera look in first person", toggle: true, def: true },
  masterVolume: { group: "audio", label: "Volume", min: 0, max: 1, step: 0.05, def: 0.8 },
  sirenVolume: { group: "audio", label: "Siren volume", min: 0, max: 1, step: 0.05, def: 1 },
  ambientVolume: { group: "audio", label: "Engine and street volume", min: 0, max: 1, step: 0.05, def: 0.8 },
  monitorVolume: { group: "audio", label: "Monitor volume", min: 0, max: 1, step: 0.05, def: 0.8 },
  // Where the crew radio is: in an earpiece, or out loud so people nearby hear the traffic.
  radioMode: { group: "audio", label: "Radio", choices: ["earpiece", "speaker"], labels: { earpiece: "Earpiece", speaker: "Out loud" }, def: "earpiece" },
  // Off by default: the owner's notes have no score under a call (owner, 2026-12-21: music is a setting).
  backgroundMusic: { group: "audio", label: "Background music", toggle: true, def: false },
  musicVolume: { group: "audio", label: "Music volume", min: 0, max: 1, step: 0.05, def: 0.5 },
  // The 2D game's open microphone for spoken commands (call/voiceCommands.js). Off until asked for.
  handsFreeVoice: { group: "controls", label: "Hands-free voice commands (uses the browser's speech service)", toggle: true, def: false, speech: true },
  mouseSensitivity: { group: "controls", label: "Look sensitivity", min: 0.25, max: 3, step: 0.05, def: 1, unit: "x" },
  invertLook: { group: "controls", label: "Invert looking up and down", toggle: true, def: false },
  tapToHurry: { group: "controls", label: "Tap Shift to hurry, instead of holding it", toggle: true, def: false, keys: true },
  // Every held key: keep holding it, or press once to latch it on and press again to let go (ui/heldKeys.js).
  holdKeys: { group: "controls", label: "Held keys", choices: ["hold", "toggle"], labels: { toggle: "Press once to latch" }, def: "hold" },
  // Keys grouped on one side of the screen, for touch and trackpad (ui/touchControls.js).
  oneHanded: { group: "controls", label: "One-handed layout", choices: ["off", "left", "right"], labels: { left: "Left side", right: "Right side" }, def: "off" },
  leftHanded: { group: "controls", label: "Left-handed touch layout", toggle: true, def: false, touch: true },
  buttonSize: { group: "controls", label: "Touch button size", min: 0.8, max: 1.4, step: 0.1, def: 1, touch: true },
  // One card of control hints during a call (ui/tutorial.js). Opt-in: nothing coaches by default.
  firstCallTutorial: { group: "controls", label: "First-call tutorial", toggle: true, def: false, keys: true },
  // Opt-in reminders for the next set of vitals after medication or a repeat sugar. Off by default:
  // rechecks are the player's own call, and the review shows the gaps.
  recheckReminders: { group: "game", label: "Recheck reminders", toggle: true, def: false },
  // People on a call remember how this player treated them last time (people/memory.js).
  peopleRemember: { group: "game", label: "People remember you", toggle: true, def: true },
  captions: { group: "access", label: "Captions", toggle: true, def: true },
  textSize: { group: "access", label: "Text size", min: 0.8, max: 1.6, step: 0.1, def: 1 },
  highContrast: { group: "access", label: "High contrast", toggle: true, def: false },
  reducedMotion: { group: "access", label: "Reduced motion", toggle: true, def: false },
  bodyCamShake: { group: "access", label: "Body camera shake", min: 0, max: 1, step: 0.1, def: 1 },
};

const clean = (key, v) => {
  const s = SPEC[key];
  if (s.toggle) return typeof v === "boolean" ? v : null;
  if (s.choices) return s.choices.includes(v) ? v : null;
  return typeof v === "number" && Number.isFinite(v) ? Math.max(s.min, Math.min(s.max, v)) : null;
};
const systemReducedMotion = () => {
  try { return !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
};
const systemMoreContrast = () => {
  try { return !!globalThis.matchMedia?.("(prefers-contrast: more)").matches; } catch { return false; }
};
const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** The store. Only what the player changed is saved, so system defaults still apply to the rest. */
export function createSettings({ storage = browserStorage(), prefersReducedMotion = systemReducedMotion() } = {}) {
  const defaults = Object.fromEntries(Object.entries(SPEC).map(([k, s]) => [k, s.def]));
  defaults.reducedMotion = prefersReducedMotion;
  defaults.highContrast = systemMoreContrast();
  if (isTouchDevice()) defaults.graphicsQuality = "low"; // phone and tablet GPUs; the player can raise it
  let saved = {};
  try {
    const raw = JSON.parse(storage?.getItem(SETTINGS_KEY) ?? "{}");
    for (const k of Object.keys(SPEC)) { const v = clean(k, raw?.[k]); if (v !== null) saved[k] = v; }
  } catch { /* unreadable or blocked storage: defaults */ }
  const subs = new Set();
  const values = () => ({ ...defaults, ...saved });
  const commit = () => {
    try { storage?.setItem(SETTINGS_KEY, JSON.stringify(saved)); } catch { /* private window or full */ }
    for (const fn of subs) fn(values());
  };
  return {
    get: values,
    set(key, value) {
      if (!SPEC[key]) return false;
      const v = clean(key, value);
      if (v === null) return false;
      saved[key] = v; commit();
      return true;
    },
    reset() { saved = {}; commit(); },
    /** Calls fn now and on every change; returns the unsubscribe. */
    subscribe(fn) { subs.add(fn); fn(values()); return () => subs.delete(fn); },
  };
}

// What the settings mean to the parts that use them.
export const sirenGain = (v) => v.masterVolume * v.sirenVolume;
export const ambientGain = (v) => v.masterVolume * v.ambientVolume;
export const monitorGain = (v) => v.masterVolume * v.monitorVolume;
/** Chase camera follow factor per frame: 1 snaps, so the view never swings behind the truck. */
export const chaseLerp = (v) => (v.reducedMotion ? 1 : 0.08);
/** Scale a text panel. Not for elements positioned by pixel coordinates (the interaction ring). */
// --px-zoom lets a stylesheet place a scaled box in screen pixels, since zoom scales offsets too.
export function scaleText(el, v) { if (el) { el.style.zoom = String(v.textSize); el.style.setProperty?.("--px-zoom", String(v.textSize)); } }

/** A camera's vertical field of view in radians: its own base, widened or narrowed by the setting. */
export const fovOf = (base, v) => base + ((v.fieldOfView - SPEC.fieldOfView.def) * Math.PI) / 180;
/** The settings the panels and touch buttons read from the page itself (ui/look.js, ui/touchControls.js). */
export function applyPageSettings(v, doc = globalThis.document) {
  const root = doc?.documentElement;
  if (!root?.classList) return;
  root.classList.toggle("px-contrast", !!v.highContrast);
  root.classList.toggle("px-lefty", !!v.leftHanded);
  root.classList.toggle("px-onehand-left", v.oneHanded === "left");
  root.classList.toggle("px-onehand-right", v.oneHanded === "right");
  root.style.setProperty("--px-button", String(v.buttonSize));
}
/** Picture settings. cameras: [camera, base field of view] pairs. */
export function applyViewSettings(v, scene, cameras) {
  for (const [camera, base] of cameras) if (camera) camera.fov = fovOf(base, v);
  if (scene.imageProcessingConfiguration) scene.imageProcessingConfiguration.exposure = v.brightness;
  applyPageSettings(v);
}

const format = (key, v) => {
  const { unit } = SPEC[key];
  return unit === "x" ? `${v.toFixed(2)}x` : unit === "deg" ? `${v} deg` : `${Math.round(v * 100)}%`;
};

/** DOM rows for a settings page: a heading per group and one labeled control per setting. Returns an array of elements. */
export function settingsRows(store, doc = document, touch = isTouchDevice()) {
  const v = store.get();
  const out = [];
  for (const [group, title] of Object.entries(GROUPS)) {
    const head = doc.createElement("div");
    head.className = "px-label";
    head.textContent = title;
    out.push(head);
    for (const [key, s] of Object.entries(SPEC)) {
      if (s.group !== group || (s.touch && !touch) || (s.keys && touch) || (s.speech && !speechRecognitionAvailable())) continue;
      out.push(settingRow(store, key, s, v, doc));
    }
  }
  return out;
}

function settingRow(store, key, s, v, doc) {
  const row = doc.createElement("label");
  row.className = "px-row";
  const name = doc.createElement("span");
  name.textContent = s.label;
  const input = doc.createElement("input");
  input.dataset.setting = key;
  if (s.choices) {
    const sel = doc.createElement("select");
    sel.dataset.setting = key;
    for (const c of s.choices) {
      const o = doc.createElement("option");
      o.value = c; o.textContent = s.labels?.[c] ?? (c[0].toUpperCase() + c.slice(1)); o.selected = c === v[key];
      sel.append(o);
    }
    sel.value = v[key];
    sel.className = "px-field";
    sel.onchange = () => store.set(key, sel.value);
    row.append(name, sel);
    return row;
  }
  if (s.toggle) {
    input.type = "checkbox";
    input.checked = v[key];
    input.onchange = () => store.set(key, input.checked);
    row.append(name, input);
  } else {
    input.type = "range";
    input.min = String(s.min); input.max = String(s.max); input.step = String(s.step);
    input.value = String(v[key]);
    const out = doc.createElement("span");
    out.textContent = format(key, v[key]);
    out.className = "px-num";
    input.oninput = () => { store.set(key, Number(input.value)); out.textContent = format(key, store.get()[key]); };
    row.append(name, input, out);
  }
  return row;
}
