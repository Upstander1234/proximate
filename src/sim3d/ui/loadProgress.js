// loadProgress.js: what the loading screens show, as plain functions so they can be checked
// in Node (src/scripts/verifyLoadProgress.mjs). A lazy chunk or a 3D scene cannot say how
// long it will take, so the bar moves with time toward a ceiling, and only the loaded screen
// replaces it. The bar never claims to be finished before the work is done.

export const BAR_CEILING = 0.95;    // the bar stops here until the loaded screen takes over
export const DEFAULT_EXPECTED_MS = 4000;
export const SLOW_AFTER_MS = 15000; // after this the screen says the first load is the long one

/** Bar fraction 0..BAR_CEILING for elapsedMs. expectedMs is the time to about 60% of the bar. */
export function loadFraction(elapsedMs, expectedMs = DEFAULT_EXPECTED_MS) {
  const t = Number(elapsedMs), scale = Number(expectedMs);
  if (!Number.isFinite(t) || t <= 0) return 0;
  const tau = Number.isFinite(scale) && scale > 0 ? scale : DEFAULT_EXPECTED_MS;
  return BAR_CEILING * (1 - Math.exp(-t / tau));
}

/** The bar's whole percent, never more than 99 until the loaded screen arrives. */
export function loadPercent(elapsedMs, expectedMs = DEFAULT_EXPECTED_MS) {
  return Math.max(0, Math.min(99, Math.round(loadFraction(elapsedMs, expectedMs) * 100)));
}

/**
 * The loading screen's reading at a moment in time: the label unchanged, the bar fraction,
 * its whole percent, whole seconds waited, and a one-line note once the wait has been long.
 */
export function loadStatus(label, elapsedMs, expectedMs = DEFAULT_EXPECTED_MS) {
  const t = Number.isFinite(Number(elapsedMs)) ? Math.max(0, Number(elapsedMs)) : 0;
  return {
    label: String(label ?? ""),
    fraction: loadFraction(t, expectedMs),
    percent: loadPercent(t, expectedMs),
    seconds: Math.floor(t / 1000),
    slow: t >= SLOW_AFTER_MS,
    note: t >= SLOW_AFTER_MS ? "Still loading. The first load takes the longest; later ones come from this browser's cache." : "",
  };
}

/** The labels the app's loading screens use, in one place. */
export const LOAD_LABELS = {
  menu: "Loading the menu",
  app2d: "Loading the 2D call controls",
  study: "Loading the study platform",
  dispatch: "Loading the Dispatch Center",
  meded: "Loading Medical Education Mode",
  shift: "Loading the 3D shift",
  coop: "Loading Co-op mode",
  story: "Loading Story Mode",
  character: "Preparing your character",
  scene: "Building the call: the city",
  scope: "Loading the scope of practice",
  scopeEditor: "Loading the scope editor",
  storyPick: "Loading Story Mode saves",
  career: "Loading your career and roster",
};
