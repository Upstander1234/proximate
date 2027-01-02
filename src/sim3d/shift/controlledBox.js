// controlledBox.js: the ambulance's locked controlled medicine box (W182), as state and rules only.
// No Babylon, no DOM, no physiology, so src/scripts/verifyControlledMedications.mjs checks it.
//
// The medicine names are the ones the 3D call already offers by name: epinephrine, glucagon and
// naloxone. Nothing here adds drug data, doses, conditions or vitals. The box starts sealed; the
// shift-start count with the partner breaks the seal and records who counted; wasting a medicine
// needs a witness; a mismatch or a person's concern files a discrepancy report to the supervisor.

/** The controlled medicines in the box, in shelf order. Counts are units in the box, not doses. */
export const CONTROLLED_MEDS = Object.freeze([
  Object.freeze({ id: "epinephrine", name: "Epinephrine", expected: 2 }),
  Object.freeze({ id: "glucagon", name: "Glucagon", expected: 2 }),
  Object.freeze({ id: "naloxone", name: "Naloxone", expected: 2 }),
]);

/** Reasons a crew member can file a discrepancy report without a count mismatch. */
export const DISCREPANCY_REASONS = Object.freeze([
  "The count does not match the sheet",
  "The seal was broken before the shift",
  "A medicine is missing from the box",
  "A medicine in the box is damaged",
]);

/** The medicine each call event consumes, when the call already records it. */
export const EVENT_MED = Object.freeze({
  epiIM: "epinephrine", epiAuto: "epinephrine",
  glucagonIM: "glucagon",
  naloxone_in: "naloxone", naloxone_iv: "naloxone", naloxoneIN: "naloxone",
});

export const medById = (id) => CONTROLLED_MEDS.find((m) => m.id === id) ?? null;

const countOf = (value, fallback) => (Number.isInteger(value) && value >= 0 ? value : fallback);

/** A stored or half-filled box made whole. */
export function normalizeControlledBox(raw = null) {
  if (!raw || typeof raw !== "object") return createControlledBox();
  const counts = {}, expected = {};
  for (const m of CONTROLLED_MEDS) {
    expected[m.id] = countOf(raw.expected?.[m.id], m.expected);
    counts[m.id] = countOf(raw.counts?.[m.id], expected[m.id]);
  }
  return {
    sealed: raw.sealed !== false,
    open: raw.open === true || raw.sealed === false,
    counts, expected,
    countedBy: raw.countedBy && typeof raw.countedBy === "object"
      ? { player: String(raw.countedBy.player ?? "you"), partner: String(raw.countedBy.partner ?? "") } : null,
    countedAt: raw.countedAt ?? null,
    sealBrokenAt: raw.sealBrokenAt ?? null,
    wastes: Array.isArray(raw.wastes) ? raw.wastes.filter((w) => medById(w?.med)).map((w) => ({ ...w })) : [],
    administered: Array.isArray(raw.administered) ? raw.administered.filter((a) => medById(a?.med)).map((a) => ({ ...a })) : [],
    discrepancies: Array.isArray(raw.discrepancies) ? raw.discrepancies.map((d) => ({ ...d })) : [],
    history: Array.isArray(raw.history) ? raw.history.map((h) => ({ ...h })) : [],
  };
}

/** A fresh sealed box at the start of a shift. */
export function createControlledBox() {
  const counts = {}, expected = {};
  for (const m of CONTROLLED_MEDS) { expected[m.id] = m.expected; counts[m.id] = m.expected; }
  return { sealed: true, open: false, counts, expected, countedBy: null, countedAt: null,
    sealBrokenAt: null, wastes: [], administered: [], discrepancies: [], history: [] };
}

/** What the box should hold now: the opening sheet less what was recorded as given or wasted. */
export function expectedNow(box) {
  const b = normalizeControlledBox(box), out = { ...b.expected };
  for (const w of b.wastes) out[w.med] = Math.max(0, (out[w.med] ?? 0) - 1);
  for (const a of b.administered) out[a.med] = Math.max(0, (out[a.med] ?? 0) - 1);
  return out;
}

/** Where the counted box does not match the sheet, item by item. */
export function reconcile(box) {
  const b = normalizeControlledBox(box), want = expectedNow(b), out = [];
  for (const m of CONTROLLED_MEDS) {
    const actual = b.counts[m.id] ?? 0, expected = want[m.id] ?? 0;
    if (actual !== expected) out.push({ med: m.id, name: m.name, actual, expected, delta: actual - expected });
  }
  return out;
}

/** Break the seal on the box. A seal breaks only once. */
export function breakSeal(box, { by = "you", at = null } = {}) {
  const b = normalizeControlledBox(box);
  if (!b.sealed) return { ok: false, why: "The seal on the controlled box is already broken.", box: b };
  const next = { ...b, sealed: false, open: true, sealBrokenAt: at,
    history: [...b.history, { action: "seal", at, by }] };
  return { ok: true, box: next, text: "You break the seal on the controlled medicine box." };
}

/**
 * The shift-start count with the partner. Breaks the seal if it is still whole, records both who
 * counted, and reports any mismatch to the supervisor. `counts` is what the two counted; when it
 * is left out the box's own book count is taken as counted.
 */
export function countWithPartner(box, { partner = "", counts = null, at = null, player = "you" } = {}) {
  let b = normalizeControlledBox(box);
  const name = String(partner ?? "").trim();
  if (!name) return { ok: false, why: "You need your partner to count the controlled box.", box: b };
  const opened = b.sealed ? breakSeal(b, { by: player, at }) : { ok: true, box: b };
  b = opened.box;
  const nextCounts = { ...b.counts };
  if (counts && typeof counts === "object") {
    for (const m of CONTROLLED_MEDS) if (m.id in counts) nextCounts[m.id] = countOf(counts[m.id], nextCounts[m.id]);
  }
  let next = { ...b, counts: nextCounts, countedBy: { player, partner: name }, countedAt: at,
    history: [...b.history, { action: "count", at, by: player, witness: name }] };
  const mismatch = reconcile(next);
  const parts = CONTROLLED_MEDS.map((m) => `${m.name} ${nextCounts[m.id]}`).join(", ");
  let text = `You and ${name} count the controlled box: ${parts}.`;
  let report = null;
  if (mismatch.length) {
    const why = mismatch.map((r) => `${r.name} shows ${r.actual}, expected ${r.expected}`).join("; ");
    const filed = fileDiscrepancy(next, { text: `The count does not match the sheet: ${why}.`, by: player, at });
    next = filed.box; report = filed.report;
    text += " The count does not match the sheet. A discrepancy report goes to your supervisor.";
  }
  return { ok: true, box: next, text, report, mismatch };
}

/** A medicine given from the box while it is open. The seal must be broken first. */
export function dispense(box, medId, { at = null, by = "you" } = {}) {
  const b = normalizeControlledBox(box), med = medById(medId);
  if (!med) return { ok: false, why: "That medicine is not in the controlled box.", box: b };
  if (b.sealed) return { ok: false, why: "The controlled box is still sealed. Break the seal first.", box: b };
  if ((b.counts[medId] ?? 0) <= 0) return { ok: false, why: `There is no ${med.name.toLowerCase()} left in the controlled box.`, box: b };
  const next = { ...b, counts: { ...b.counts, [medId]: b.counts[medId] - 1 },
    administered: [...b.administered, { med: medId, at, by }],
    history: [...b.history, { action: "dispense", med: medId, at, by }] };
  return { ok: true, box: next, text: `You take one ${med.name} from the controlled box.` };
}

/**
 * Witnessed waste. A medicine can only be wasted with the box open and a named witness standing
 * by; the count comes down and the waste is logged with both names.
 */
export function waste(box, medId, { witness = "", at = null, by = "you", reason = "" } = {}) {
  const b = normalizeControlledBox(box), med = medById(medId);
  if (!med) return { ok: false, why: "That medicine is not in the controlled box.", box: b };
  if (b.sealed) return { ok: false, why: "The controlled box is still sealed. Break the seal first.", box: b };
  const seen = String(witness ?? "").trim();
  if (!seen) return { ok: false, why: "Wasting a controlled medicine needs a witness.", box: b };
  if ((b.counts[medId] ?? 0) <= 0) return { ok: false, why: `There is no ${med.name.toLowerCase()} left in the controlled box.`, box: b };
  const entry = { med: medId, name: med.name, witness: seen, by, at, reason: String(reason ?? "") };
  const next = { ...b, counts: { ...b.counts, [medId]: b.counts[medId] - 1 },
    wastes: [...b.wastes, entry], history: [...b.history, { action: "waste", med: medId, at, by, witness: seen }] };
  const why = entry.reason ? ` (${entry.reason})` : "";
  return { ok: true, box: next, waste: entry,
    text: `You waste one ${med.name} in front of ${seen} and record it${why}.` };
}

/** File a discrepancy report to the supervisor. */
export function fileDiscrepancy(box, { text = "", by = "you", at = null } = {}) {
  const b = normalizeControlledBox(box), said = String(text ?? "").trim();
  if (!said) return { ok: false, why: "Write what the discrepancy is.", box: b };
  const mismatch = reconcile(b);
  const report = { id: `cd-${b.discrepancies.length + 1}`, to: "supervisor", from: by, at, text: said,
    counts: { ...b.counts }, mismatch, sealed: b.sealed };
  report.lines = [`To your supervisor`, said,
    ...(mismatch.length ? mismatch.map((r) => `${r.name}: ${r.actual} in the box, ${r.expected} expected`) : [])];
  report.reportText = report.lines.join("\n");
  const next = { ...b, discrepancies: [...b.discrepancies, report],
    history: [...b.history, { action: "discrepancy", id: report.id, at, by, text: said }] };
  return { ok: true, box: next, report, text: `Discrepancy report filed to your supervisor: ${said}` };
}

/** Check the box against the sheet and file a report automatically when they differ. */
export function checkDiscrepancy(box, { at = null, by = "you" } = {}) {
  const b = normalizeControlledBox(box), mismatch = reconcile(b);
  if (!mismatch.length) return { ok: false, why: "The count matches the sheet.", box: b };
  const why = mismatch.map((r) => `${r.name} shows ${r.actual}, expected ${r.expected}`).join("; ");
  return fileDiscrepancy(b, { text: `The count does not match the sheet: ${why}.`, by, at });
}

/** Plain lines for the ring, the crew review and the supervisor's copy of a discrepancy. */
export function controlledLines(box) {
  const b = normalizeControlledBox(box);
  const who = b.countedBy ? `${b.countedBy.player} and ${b.countedBy.partner}` : "nobody yet";
  const out = [
    b.sealed ? "Controlled medicine box: sealed" : "Controlled medicine box: open, seal broken",
    `Counted by: ${who}`,
    `In the box: ${CONTROLLED_MEDS.map((m) => `${m.name} ${b.counts[m.id]}`).join(", ")}`,
  ];
  for (const w of b.wastes) out.push(`Wasted ${w.name} with ${w.witness} as witness${w.at != null ? ` at ${Math.round(w.at)} s` : ""}.`);
  for (const d of b.discrepancies) out.push(`Discrepancy report to your supervisor: ${d.text}`);
  return out;
}
