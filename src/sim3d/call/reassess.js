// reassess.js: a repeat check set beside the one before it.
//
// The assessment actions could already be taken again at any time; the second result arrived as
// just another finding, with nothing to say whether it was better, worse or the same as the last
// time. That is the one thing a reassessment is for: the crew check the same patient again after
// an intervention or on the way in, and the change itself is the finding. This file keeps the last
// result of each check the menu can repeat, compares a repeat against it, and turns the result
// into the records the call already keeps: the finding (with what it was before) and its own
// reassessment line for the feed and the call review.
//
// Pure: no Babylon, no DOM, no engine. ../call/exam.js and ../call/sceneUi.js hand it findings
// they already worked out; nothing here decides what a patient's findings are.

/** The single-act checks, keyed by the `what` the scene UI records them under (or by `key`). */
export const CHECK_LABELS = Object.freeze({
  rouse: "responsiveness",
  loc: "AVPU",
  pupils: "pupils",
  skin: "skin",
  cyan: "lips",
  appearance: "breathing and color",
  pulse: "carotid pulse",
});

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/**
 * The ledger key and the words a finding is checked under, or null for one not reassessable.
 * Breath and heart fields carry their own `key` ("lung:RLP", "heart:A") and `label`, because
 * those records keep `what` as "breath sounds" / "heart" for the handoff and the chart.
 */
export function checkFor(extra = {}) {
  const label = extra.label ?? CHECK_LABELS[extra.key] ?? CHECK_LABELS[extra.what];
  if (extra.key) return { key: extra.key, label: label ?? extra.what ?? extra.key };
  if (label) return { key: extra.what, label };
  return null;
}

/** What the player reads on a repeat: the same words, or what changed from what to what. */
export function repeatLine(label, prior, text) {
  return prior === text ? `Rechecked ${label}. No change.`
    : `Rechecked ${label}. Before: ${prior} Now: ${text}`;
}

/**
 * The last result of each check. `note(key, text, at, label)` files one result:
 *   first time  -> null (nothing to compare with)
 *   repeat      -> { key, label, prior, priorAt, at, since, changed, line } and the new result stands
 */
export function createReassessment() {
  const last = new Map();
  return {
    note(key, text, at, label = CHECK_LABELS[key] ?? key) {
      const now = clean(text), prev = last.get(key);
      last.set(key, { text: now, at, label });
      if (!prev) return null;
      const since = Math.max(0, at - prev.at);
      return { key, label, prior: prev.text, priorAt: prev.at, at, since, changed: prev.text !== now,
        line: repeatLine(label, prev.text, now) };
    },
    keys() { return [...last.keys()]; },
    label(key) { return last.get(key)?.label ?? key; },
    get(key) { const p = last.get(key); return p ? { ...p } : null; },
    size() { return last.size; },
  };
}

/**
 * The records one finding turns into. Always the finding itself; on a repeat, a second record
 * (kind "reassess") beside it carrying the line the feed shows and the call review reads.
 */
export function fileFinding(ledger, extra, at) {
  const finding = { kind: "finding", ...extra };
  const check = checkFor(extra);
  if (!check || !clean(extra.text)) return [finding];
  const r = ledger.note(check.key, extra.text, at, check.label);
  if (!r) return [finding];
  return [
    { ...finding, reassess: { changed: r.changed, prior: r.prior, priorAt: r.priorAt, since: r.since } },
    { kind: "reassess", what: r.key, label: r.label, changed: r.changed, prior: r.prior, after: extra.text, text: r.line },
  ];
}

/**
 * The checks done so far that can be run again, each a menu leaf: `lookup(key)` answers the node
 * to re-run for that key ({ id, run }) or null when it cannot be run now (the patient's posture
 * no longer offers it, or the action is gone). Two keys that run the same act (skin and lips) make
 * one leaf, under the first label.
 */
export function recheckList(ledger, lookup) {
  const out = [], seen = new Set();
  for (const key of ledger.keys()) {
    const hit = lookup(key);
    if (!hit || seen.has(hit.id)) continue;
    seen.add(hit.id);
    const label = `Recheck ${ledger.label(key)}`;
    out.push({ id: `recheck_${hit.id}`, label: () => label, run: hit.run });
  }
  return out;
}
