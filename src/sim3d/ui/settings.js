// settings.js: the 3D mode's saved preferences (volume, mouse sensitivity, text
// size, reduced motion) and the rows for the pause menu's settings page. Render
// distance is not here: pauseMenu.js keeps its own.

import { isTouchDevice } from "./touchControls.js";

export const SETTINGS_KEY = "proximate3d.settings";

export const SPEC = {
  masterVolume: { label: "Volume", min: 0, max: 1, step: 0.05, def: 0.8 },
  sirenVolume: { label: "Siren volume", min: 0, max: 1, step: 0.05, def: 1 },
  ambientVolume: { label: "Engine and street volume", min: 0, max: 1, step: 0.05, def: 0.8 },
  monitorVolume: { label: "Monitor volume", min: 0, max: 1, step: 0.05, def: 0.8 },
  // Off by default: the owner's notes have no score under a call (owner, 2026-12-21: music is a setting).
  backgroundMusic: { label: "Background music", toggle: true, def: false },
  musicVolume: { label: "Music volume", min: 0, max: 1, step: 0.05, def: 0.5 },
  captions: { label: "Captions", toggle: true, def: true },
  mouseSensitivity: { label: "Mouse sensitivity", min: 0.25, max: 3, step: 0.05, def: 1 },
  textSize: { label: "Text size", min: 0.8, max: 1.6, step: 0.1, def: 1 },
  reducedMotion: { label: "Reduced motion", toggle: true, def: false },
  // Lighting cost (render/photoreal.js QUALITY): shadows, ambient occlusion, antialiasing, bloom.
  graphicsQuality: { label: "Graphics quality", choices: ["low", "medium", "high"], def: "medium" },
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
const browserStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

/** The store. Only what the player changed is saved, so system defaults still apply to the rest. */
export function createSettings({ storage = browserStorage(), prefersReducedMotion = systemReducedMotion() } = {}) {
  const defaults = Object.fromEntries(Object.entries(SPEC).map(([k, s]) => [k, s.def]));
  defaults.reducedMotion = prefersReducedMotion;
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

const format = (key, v) => (key === "mouseSensitivity" ? `${v.toFixed(2)}x` : `${Math.round(v * 100)}%`);

/** DOM rows for a settings page: one labeled control per setting. Returns an array of elements. */
export function settingsRows(store, doc = document) {
  const v = store.get();
  return Object.entries(SPEC).map(([key, s]) => {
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
        o.value = c; o.textContent = c[0].toUpperCase() + c.slice(1); o.selected = c === v[key];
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
  });
}
