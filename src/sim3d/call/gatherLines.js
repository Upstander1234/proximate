// gatherLines.js: the lines on the patient stay where they are until somebody gathers them. Oxygen
// tubing, an IV or IO line and the monitor leads are all attached to the patient and all of them
// can catch on the cot frame, a door or a wheel. Before a patient move the crew gathers them; if
// they do not, a line snags and the move slows or stops until somebody frees it. Pure state and
// rules, no Babylon, no DOM, no physiology: it only reads which lines the call says are on the
// patient, so src/scripts/verifyGatherLines.mjs checks it in Node.

export const LINE_KINDS = Object.freeze(["oxygen", "iv", "io", "monitor", "fluid"]);
const LINE_LABELS = {
  oxygen: "oxygen tubing", iv: "IV line", io: "IO line", monitor: "monitor lead", fluid: "IV fluid line",
};

/** [G] How much of normal cot pace is left while a snagged line is dragging. */
export const SNARE_SLOW = 0.4;
/** [A] Oxygen tubing catches and stops the cot until it is freed; the others slow it. */
export const SNARE_STOP = Object.freeze(["oxygen"]);

/**
 * The lines on the patient, from what the call already knows. Each input is a boolean or a count.
 *   oxygen: true when oxygen is on the face; iv, io: number of lines in place; monitor: number of
 *   leads attached; fluid: true when an IV fluid line is attached.
 * Returns [{ id, kind, label }] with a stable id per line kind (and per line number).
 */
export function linesOnPatient({ oxygen = false, iv = 0, io = 0, monitor = 0, fluid = false } = {}) {
  const out = [];
  if (oxygen) out.push({ id: "oxygen", kind: "oxygen", label: LINE_LABELS.oxygen });
  for (let i = 0; i < Math.max(0, Number(iv) || 0); i++) out.push({ id: `iv:${i}`, kind: "iv", label: LINE_LABELS.iv });
  for (let i = 0; i < Math.max(0, Number(io) || 0); i++) out.push({ id: `io:${i}`, kind: "io", label: LINE_LABELS.io });
  for (let i = 0; i < Math.max(0, Number(monitor) || 0); i++) out.push({ id: `monitor:${i}`, kind: "monitor", label: LINE_LABELS.monitor });
  if (fluid) out.push({ id: "fluid", kind: "fluid", label: LINE_LABELS.fluid });
  return out;
}

/** What snagging a line of this kind does to the move: 0 stops it, SNARE_SLOW slows it. */
export const moveFactorFor = (kind, snagged = false) => {
  if (!snagged) return 1;
  return SNARE_STOP.includes(kind) ? 0 : SNARE_SLOW;
};

/**
 * createGatherLines({ now, note, record })
 * sync(lines) says which lines are on the patient now. gather() gathers every one of them.
 * beginMove() checks whether anything present was never gathered: if so it returns the first
 * snagged line and the move must wait or drag until freeSnag() frees it. moveFactor() is what the
 * cot pace is multiplied by while a snag is in place.
 */
export function createGatherLines({ now = () => 0, note = () => {}, record = () => {} } = {}) {
  let present = [];
  const gathered = new Set();
  let snag = null;

  function sync(lines = []) {
    present = (lines ?? []).filter((l) => l?.id);
    return present.length;
  }

  /** The player gathers the lines in hand before moving the patient. */
  function gather(lines = null) {
    if (lines) sync(lines);
    if (!present.length) return { ok: false, text: "There are no lines on the patient to gather." };
    const fresh = present.filter((l) => !gathered.has(l.id));
    if (!fresh.length) return { ok: false, text: "The lines are already gathered." };
    for (const l of fresh) gathered.add(l.id);
    if (snag && gathered.has(snag.id)) snag = null;
    const names = [...new Set(fresh.map((l) => l.label))];
    const text = `You gather ${names.join(" and ")} and hold them clear.`;
    note(text);
    record("gatherLines", { action: "gather", items: fresh.map((l) => l.id), text, at: now() });
    return { ok: true, action: "gather", items: fresh.map((l) => l.id), text };
  }

  /** Before a move: clean when every line present was gathered, otherwise the first line snags. */
  function beginMove() {
    const loose = present.find((l) => !gathered.has(l.id));
    if (!loose) { snag = null; return { clean: true, snag: null }; }
    if (!snag || snag.id !== loose.id) {
      snag = { ...loose };
      const stop = SNARE_STOP.includes(loose.kind);
      const text = stop
        ? `The ${loose.label} catches and stops the move. Free it before going on.`
        : `The ${loose.label} snags and drags. The move slows until it is freed.`;
      note(text);
      record("gatherLines", { action: "snag", line: loose.id, kind: loose.kind, stop, text, at: now() });
    }
    return { clean: false, snag: { ...snag }, stop: SNARE_STOP.includes(snag.kind), factor: moveFactorFor(snag.kind, true) };
  }

  /** Free the snag: the caught line is gathered and the move can go on. */
  function freeSnag() {
    if (!snag) return { ok: false, text: "No line is snagged." };
    const was = { ...snag };
    gathered.add(was.id);
    snag = null;
    const text = `You free the ${was.label}.`;
    note(text);
    record("gatherLines", { action: "free", line: was.id, kind: was.kind, text, at: now() });
    return { ok: true, line: was.id, kind: was.kind, text };
  }

  /** The cot pace multiplier for right now: 1 clean, SNARE_SLOW dragging, 0 stopped. */
  function moveFactor() {
    if (!snag) return 1;
    return moveFactorFor(snag.kind, true);
  }

  return { sync, gather, beginMove, freeSnag, moveFactor,
    get present() { return present.map((l) => ({ ...l, gathered: gathered.has(l.id) })); },
    get snag() { return snag ? { ...snag } : null; },
    get gatheredIds() { return [...gathered]; } };
}
