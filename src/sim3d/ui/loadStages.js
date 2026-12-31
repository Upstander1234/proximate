// loadStages.js: the stages of a 3D call load, in order, as plain functions so they can be
// checked in Node (src/scripts/verifyCallLoadStages.mjs). The loading bar moves as each stage
// ends and names the stage it is on. Within the city stage the world's chunk queue reports
// how many chunks are done, so the bar also moves while the city builds.

export const CALL_LOAD_STAGES = ["city", "models", "props", "lights", "first draw"];

export const CALL_LOAD_LABELS = {
  city: "Building the call: the city",
  models: "Building the call: the models",
  props: "Building the call: the props",
  lights: "Building the call: the lights",
  "first draw": "Building the call: first draw",
};

const clamp01 = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : 0);

/** The bar's reading for stage (by name) with its own share finished, 0 to 1. */
export function callLoadStatus(stage, share = 0) {
  const index = CALL_LOAD_STAGES.indexOf(stage);
  const at = index < 0 ? 0 : index;
  const key = CALL_LOAD_STAGES[at];
  const part = clamp01(share);
  const fraction = (at + part) / CALL_LOAD_STAGES.length;
  return {
    stage: key,
    label: CALL_LOAD_LABELS[key],
    index: at,
    total: CALL_LOAD_STAGES.length,
    fraction,
    percent: Math.max(0, Math.min(99, Math.round(fraction * 100))),
  };
}

/**
 * A small progress reporter for call3d. onChange receives the same reading as
 * callLoadStatus. begin() names a stage, part() moves inside it, finish() closes it.
 */
export function createCallLoadProgress(onChange) {
  let stage = CALL_LOAD_STAGES[0], share = 0;
  const emit = () => { onChange?.(callLoadStatus(stage, share)); };
  return {
    begin(name) {
      if (!CALL_LOAD_STAGES.includes(name)) return;
      stage = name;
      share = 0;
      emit();
    },
    part(value) {
      share = clamp01(value);
      emit();
    },
    finish(name) {
      if (name && CALL_LOAD_STAGES.includes(name)) stage = name;
      share = 1;
      emit();
    },
    get stage() { return stage; },
    get share() { return share; },
  };
}
