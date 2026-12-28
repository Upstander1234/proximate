// strokeCheck.js: the face, arm and speech check, done on the patient in three steps.
//
// What the patient can and cannot do comes from the same fields, at the same thresholds, as the
// 2D game's stroke screen (actions.js, "strokeScreen"): strokeWeakness, strokeSide, strokeAphasia
// and dystonia. This file only reads them. Pure: no Babylon and no DOM, so node can check it.
// The body shows it through pres.show and pres.stroke (../people/pose.js, ../people/patientLook.js).

const WEAK_AT = 0.15, DROOP_AT = 0.4, DROP_AT = 0.5, DYSTONIA_AT = 0.3;

/** The focal signs this patient has. `side` is their own left or right. */
export function strokeSigns(pat = {}) {
  const w = pat.strokeWeakness || 0;
  const locked = (pat.dystonia || 0) > DYSTONIA_AT;
  const weak = !locked && w >= WEAK_AT;
  return {
    side: pat.strokeSide === "left" ? "left" : "right",
    locked,
    droop: !locked && w >= DROOP_AT,
    // How far the weak arm comes down: 0 holds, 1 all the way.
    drift: !weak ? 0 : w >= DROP_AT ? 1 : 0.45,
    aphasia: !locked && !!pat.strokeAphasia,
  };
}

/** Whether they can do what you ask at all. */
export const canFollow = (v) => !["unconscious", "coma"].includes(v?._cons ?? v?.cons);

// The sentence the Cincinnati screen has them repeat.
export const SENTENCE = "You can't teach an old dog new tricks.";
const SLURRED = "Yuh... cahn teesh... ol' dah... noo...";

export const STEPS = [
  { id: "fast_smile", label: "Ask them to smile", show: "smile" },
  { id: "fast_arms", label: "Have them hold both arms out", show: "arms" },
  { id: "fast_speech", label: "Have them repeat a sentence", show: null },
];

/**
 * The check bound to one patient runtime. `takes` and `note`/`record` are the exam's own
 * (./exam.js); `speak(line)` puts words in the patient's mouth.
 */
export function createStrokeCheck({ runtime, note, record, speak = note, takes = null }) {
  const seen = new Map(); // step id -> positive?
  const subj = () => runtime.scenario?.Subj ?? "They";
  const plural = () => !!runtime.scenario?.pr?.plural;
  const does = (one, many) => (plural() ? many : one);

  function file(id, text, find) {
    seen.set(id, !!find);
    // Positive signs are filed as each is seen; a clean result only once all three have been.
    const clean = !find && seen.size === STEPS.length && ![...seen.values()].some(Boolean);
    const line = find ?? (clean ? "FAST: negative. No facial droop, arm drift, or speech deficit." : null);
    record("finding", { what: "strokeScreen", text, ...(line ? { find: line } : {}) });
  }

  /** As the request is made: the body starts doing it, or the words come out. */
  function begin(step) {
    if (!canFollow(runtime.vitals)) return;
    const s = strokeSigns(runtime.patient);
    if (step.show) runtime.pres.show = { kind: step.show, t: 0, ...s };
    else speak(`PATIENT: "${s.locked ? "Nn... can't..." : s.aphasia ? SLURRED : SENTENCE}"`);
  }

  /** When the act is over: what was seen, in words. */
  function end(step) {
    const s = strokeSigns(runtime.patient);
    if (!canFollow(runtime.vitals)) {
      const text = `${subj()} ${does("does", "do")} not follow that.`;
      note(text);
      record("finding", { what: "strokeScreen", text });
      return { step: step.id, text };
    }
    let text, find;
    if (step.id === "fast_smile") {
      if (s.locked) text = "The jaw is forced open and the neck is twisted. No smile comes.";
      else if (s.droop) { text = `The ${s.side} corner of the mouth stays flat.`; find = `FAST: ${s.side} facial droop.`; }
      else text = "Both sides of the mouth move the same.";
    } else if (step.id === "fast_arms") {
      if (s.drift >= 1) { text = `The ${s.side} arm drops all the way.`; find = `FAST: ${s.side} arm drift.`; }
      else if (s.drift) { text = `The ${s.side} arm sinks lower than the other.`; find = `FAST: ${s.side} arm drift.`; }
      else text = "Both arms hold steady.";
    } else if (s.locked) text = "The words are forced out through a clenched throat.";
    else if (s.aphasia) { text = "The words come out slurred and wrong."; find = "FAST: speech slurred or words missing."; }
    else text = "The sentence comes back clearly.";
    note(text);
    file(step.id, text, find);
    return { step: step.id, text, find };
  }

  function steps() {
    return STEPS.map((step) => ({
      id: step.id,
      label: () => `${step.label}${seen.has(step.id) ? " (done)" : ""}`,
      run: () => {
        const how = takes ? takes(step.id, () => end(step)) : "now";
        if (how === "refused") return null;
        begin(step);
        return how === "now" ? end(step) : null;
      },
    }));
  }

  /** Every frame: what the face shows at rest. */
  function update() {
    if (runtime.pres) runtime.pres.stroke = strokeSigns(runtime.patient);
  }

  return { steps, update };
}
