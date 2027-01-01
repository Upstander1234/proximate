// sceneAccess.js: how the crew gets into the call building. Pure rules, no Babylon and no DOM,
// so src/scripts/verifyAccessCode.mjs checks it in Node.
//
// A call building may have a buzzer or gate code that only counts once the caller has given it.
// The caller's line is added to the call notes; a code the caller never gave is refused. One
// building also has a small elevator where the cot cannot lie flat, so the patient has to sit up
// or come down the stairs in the stair chair.

export const SIT_UP_DEG = 45;

/** The written access details for the 3D calls that have them. */
export const CALL_ACCESS = Object.freeze({
  od: {
    entry: { kind: "buzzer", code: "204" },
    elevator: null,
    flat: null,
  },
  panicAttackHyperventilation: {
    entry: { kind: "gate", code: "4417" },
    elevator: { small: true, floor: 1 },
    flat: { kind: "lockbox", code: "3184", locked: true },
  },
});

/** A copy of the access plan for this scenario, or an empty plan when it has none. */
export function accessPlan(scenarioKey) {
  const p = CALL_ACCESS[scenarioKey];
  return {
    key: scenarioKey ?? null,
    entry: p?.entry ? { ...p.entry } : null,
    elevator: p?.elevator ? { ...p.elevator } : null,
    flat: p?.flat ? { ...p.flat } : null,
  };
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const kindWord = (kind) => (kind === "buzzer" ? "buzzer" : kind === "gate" ? "gate" : "lockbox");

/**
 * The caller's access state for one call. The code is not known until the caller gives it.
 * `kind`: "entry" (building buzzer or gate) or "flat" (the apartment's lockbox).
 */
export function createAccessState({ plan = null, now = () => 0 } = {}) {
  const told = new Set();
  const history = [];
  const specFor = (kind) => (kind === "flat" ? plan?.flat : plan?.entry);
  const codeFor = (kind) => specFor(kind)?.code ?? null;
  const known = (kind) => (codeFor(kind) ? told.has(kind) : false);

  /** The caller gives the code for one door. The line is what goes on the call notes. */
  function callerGives(kind = "entry") {
    const spec = specFor(kind);
    if (!spec?.code) return { ok: false, why: "There is no code to give." };
    if (told.has(kind)) return { ok: false, why: "The caller already gave you that code.", code: spec.code, line: lineFor(kind) };
    told.add(kind);
    const line = lineFor(kind);
    history.push({ at: now(), kind, codeKind: spec.kind, code: spec.code, line });
    return { ok: true, kind, codeKind: spec.kind, code: spec.code, line };
  }

  function lineFor(kind = "entry") {
    const spec = specFor(kind);
    if (!spec?.code) return "";
    return `The ${kindWord(spec.kind)} code is ${spec.code}.`;
  }

  /** All the codes this caller gives on the way to the call, as call-note lines. */
  function callerLines() {
    const lines = [];
    for (const kind of ["entry", "flat"]) {
      if (!codeFor(kind)) continue;
      const g = told.has(kind)
        ? { ok: true, line: lineFor(kind) }
        : callerGives(kind);
      if (g.ok) lines.push(g.line);
    }
    return lines;
  }

  /** The code the crew actually have, or null when the caller never gave it. */
  function knownCode(kind = "entry") {
    return known(kind) ? codeFor(kind) : null;
  }

  /** True only when the caller gave this code and the crew wrote it down. */
  function codeInNotes(kind, notes = []) {
    if (!known(kind)) return false;
    const code = codeFor(kind);
    return (notes ?? []).some((line) => String(line).includes(code));
  }

  /**
   * The elevator rule for a patient on the cot. A small elevator will not take the cot flat:
   * sit the patient up (the cot's backrest) or carry them down in the stair chair.
   */
  function elevatorRule({ onCot = false, backrestDeg = 0, floor = null } = {}) {
    const e = plan?.elevator;
    if (!e?.small) return { required: false, canFlat: true, needsSitUp: false, why: "" };
    if (floor === 0 && !onCot) return { required: false, canFlat: true, needsSitUp: false, why: "" };
    if ((Number(backrestDeg) || 0) >= SIT_UP_DEG) return { required: true, canFlat: true, needsSitUp: false, why: "" };
    return {
      required: true, canFlat: false, needsSitUp: true,
      why: "The elevator is too small for the cot laid flat. Sit the patient up or carry them down the stairs.",
    };
  }

  return {
    plan, history,
    kindOf: (kind = "entry") => specFor(kind)?.kind ?? null,
    codeFor, known, knownCode, codeInNotes,
    callerGives, callerLines, lineFor,
    elevatorRule,
    get toldEntry() { return known("entry"); },
    get toldFlat() { return known("flat"); },
  };
}

/** A short line for the review or handoff when a code was given. */
export function accessReviewLine(g) {
  if (!g?.ok) return "";
  return `${cap(kindWord(g.codeKind ?? g.kind))} code ${g.code} given by the caller and written on the call notes.`;
}
