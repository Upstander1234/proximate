// rigCleaning.js: the short cleaning and restocking step between calls (W288).
// Pure text and checks, fed the rig's real used and missing stock from the call and readiness code.

const cap = (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const unique = (list) => [...new Set(list.filter(Boolean))];
const list = (items) => items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** Build the cleaning and restocking steps from used supply ids and readiness items. */
export function cleaningPlan({ items = [], used = [] } = {}) {
  const byId = new Map(items.map((it) => [it.id, it]));
  const usedIds = unique(used);
  const usedNames = usedIds.map((id) => byId.get(id)?.name ?? String(id).replace(/_/g, " "));
  const missing = items.filter((it) => it.carried && (Number(it.bags) || 0) <= 0);
  const missingNames = missing.map((it) => it.name);
  let replaceLabel;
  if (usedNames.length && missingNames.length) replaceLabel = `Replace what the call used: ${list(usedNames)}. Restock: ${list(missingNames)}.`;
  else if (usedNames.length) replaceLabel = `Replace what the call used: ${list(usedNames)}.`;
  else if (missingNames.length) replaceLabel = `Restock what is missing: ${list(missingNames)}.`;
  else replaceLabel = "Check the supplies are stocked.";
  const tasks = [
    { id: "cot", label: "Wipe the cot" },
    { id: "cab", label: "Wipe the cab" },
    { id: "used", label: usedNames.length ? `Bag the used items: ${list(usedNames)}.` : "Bag the used items." },
    { id: "replace", label: replaceLabel },
  ];
  return { tasks, used: usedNames, missing: missingNames };
}

/** True when every cleaning task is done, or the rig was handed over dirty with a note. */
export function cleaningCleared({ done = [], handedDirty = false, note = "" } = {}) {
  if (handedDirty && String(note ?? "").trim()) return true;
  return ["cot", "cab", "used", "replace"].every((id) => done.includes?.(id) || (done instanceof Set && done.has(id)));
}

/** A plain between-call status line for the cleaning step. */
export function cleaningStatusLine({ done = [], handedDirty = false, note = "" } = {}) {
  if (handedDirty && String(note ?? "").trim()) return `Rig handed over dirty: ${String(note).trim()}`;
  if (cleaningCleared({ done })) return "The rig is cleaned and restocked.";
  return "Clean and restock the rig before the next call, or hand it over dirty with a note.";
}

export const _text = { cap, list };
