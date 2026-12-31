// story.js: what people said at the scene, and what changed when they said it again (W237).
//
// A caller, a bystander or a patient's family member gives an account once. Later, when they are
// there to ask, they can tell it again. A second telling is never a different case: it is the same
// person, with the same things they could know, told in a small, believable way that differs.
// The differences are only: two events swapped in order, one detail added that they already knew,
// one number said differently from a range they gave, or one detail left out. Nothing can be added
// that the person does not plausibly know, and a number can only change to another value that
// person could say.
//
// Every telling is recorded with its time and who told it. A comparison marks what is the same,
// what is new, what changed, what was dropped and whether two events swapped order. The summary is
// plain words a responder can read on scene. Nothing here reads or changes the patient: a changed
// story is recorded as a plain note, and how much to trust it is left to the responder's own check.
//
// Pure: no Babylon, no DOM, no physiology. src/scripts/verifyTestimony.mjs checks the rules.

export const CHANGE_KINDS = ["same", "new", "changed", "dropped", "order"];
export const VARIATIONS = ["swap", "add", "number", "drop"];

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const trimText = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/** A clock reading as a responder reads it: 0:42, 12:05. */
export function clockText(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function cleanDetail(d) {
  if (typeof d === "string") return { key: d, text: d };
  const key = trimText(d?.key);
  return { key, text: trimText(d?.text ?? d?.value ?? key) };
}

/** Who somebody is and what they could plausibly know. */
function normKnows(knows) {
  const out = {};
  const add = (key, entry) => {
    const k = trimText(key);
    if (!k) return;
    if (typeof entry === "string") {
      const t = trimText(entry);
      out[k] = { text: t, values: [t] };
      return;
    }
    const values = (Array.isArray(entry?.values) ? entry.values : entry?.values != null ? [entry.values] : [])
      .map(trimText).filter(Boolean);
    const text = trimText(entry?.text) || values[0] || k;
    out[k] = { text, values: values.length ? values : [text] };
  };
  if (Array.isArray(knows)) {
    for (const item of knows) {
      if (typeof item === "string") add(item, item);
      else if (item && typeof item === "object") add(item.key, item);
    }
  } else if (knows && typeof knows === "object") {
    for (const [key, entry] of Object.entries(knows)) add(key, entry);
  }
  return out;
}

/**
 * Compare two tellings. Each can be a telling ({ details }) or a details list.
 * Returns:
 *   same      details whose text is the same in both
 *   new       details in the second telling only
 *   changed   details in both with a different text ({ key, from, to })
 *   dropped   details in the first telling only
 *   order     pairs of shared details whose relative order is different
 *   changedAny true when any of new, changed, dropped or order is not empty
 */
export function compareTellings(first, second) {
  const a = ((first?.details ?? first) ?? []).map(cleanDetail);
  const b = ((second?.details ?? second) ?? []).map(cleanDetail);
  const aMap = new Map(a.map((d) => [d.key, d]));
  const bMap = new Map(b.map((d) => [d.key, d]));
  const same = [], added = [], changed = [], dropped = [];
  for (const d of a) {
    const other = bMap.get(d.key);
    if (!other) dropped.push({ key: d.key, text: d.text });
    else if (other.text === d.text) same.push({ key: d.key, text: d.text });
    else changed.push({ key: d.key, from: d.text, to: other.text });
  }
  for (const d of b) if (!aMap.has(d.key)) added.push({ key: d.key, text: d.text });
  const sharedA = a.filter((d) => bMap.has(d.key)).map((d) => d.key);
  const sharedB = b.filter((d) => aMap.has(d.key)).map((d) => d.key);
  const order = [];
  const pos = (key) => sharedB.indexOf(key);
  for (let i = 0; i < sharedA.length; i++) {
    for (let j = i + 1; j < sharedA.length; j++) {
      const ka = sharedA[i], kb = sharedA[j];
      if (pos(ka) > pos(kb)) {
        order.push({ keys: [ka, kb], a: aMap.get(ka).text, b: aMap.get(kb).text });
      }
    }
  }
  return {
    same, new: added, changed, dropped, order,
    changedAny: added.length > 0 || changed.length > 0 || dropped.length > 0 || order.length > 0,
  };
}

/** The differences as plain rows, one label each. */
export function summaryLines(c = {}) {
  const out = [];
  const quote = (list) => list.map((d) => `"${d.text}"`).join("; ");
  if (c.same?.length) out.push(`Same: ${quote(c.same)}`);
  if (c.new?.length) out.push(`New: ${quote(c.new)}`);
  if (c.changed?.length) out.push(`Changed: ${c.changed.map((d) => `"${d.from}" to "${d.to}"`).join("; ")}`);
  if (c.dropped?.length) out.push(`Left out: ${quote(c.dropped)}`);
  if (c.order?.length) out.push(`Order: ${c.order.map((p) => `"${p.a}" and "${p.b}" are swapped`).join("; ")}`);
  return out;
}

/** Plain-language summary a responder can read on scene. */
export function summaryText(c = {}, { personLabel = "them", at = null, ordinal = 2 } = {}) {
  const nth = ordinal === 2 ? "Second" : ordinal === 3 ? "Third" : `${ordinal}th`;
  const when = at == null ? "" : ` at ${clockText(at)}`;
  const head = `${nth} telling by ${personLabel}${when}.`;
  const rows = summaryLines(c);
  return rows.length ? `${head} ${rows.join(" ")}` : `${head} Nothing changed.`;
}

/** The plain recorded note about trusting a story that changed. It never touches the patient. */
export function trustNote(c = {}) {
  if (!c.changedAny) return "The second telling matched the first.";
  return "The story changed since the first telling. Record what changed and check the patient's condition for yourself.";
}

function allowedTexts(entry) {
  return entry?.values?.length ? entry.values : [entry?.text ?? ""];
}

function checkDetails(person, details) {
  const raw = Array.isArray(details) ? details : details == null ? [] : [details];
  if (!raw.length) return { ok: false, why: `There is nothing in the account from ${person.label}.` };
  const list = [];
  const seen = new Set();
  for (const item of raw) {
    const key = trimText(typeof item === "string" ? item : item?.key);
    if (!key) return { ok: false, why: "A detail has no name." };
    if (seen.has(key)) return { ok: false, why: `The same detail appears twice for ${person.label}.` };
    seen.add(key);
    const entry = person.knows[key];
    if (!entry) return { ok: false, why: `That is not something ${person.label} could know.` };
    const text = trimText(typeof item === "string" ? entry.text : item?.text ?? item?.value ?? entry.text);
    if (!text || !allowedTexts(entry).includes(text)) {
      return { ok: false, why: `That is not something ${person.label} could know.` };
    }
    list.push({ key, text });
  }
  return { ok: true, details: list };
}

/**
 * Build a second telling from the first, using only what the person could plausibly know.
 * variation: "auto" (pick with rng) or one of VARIATIONS.
 * Returns { ok, variation, details } or { ok: false, why }.
 */
export function retellDetails(person, previous, { variation = "auto", rng = Math.random } = {}) {
  const prev = ((previous?.details ?? previous) ?? []).map(cleanDetail);
  if (!prev.length) return { ok: false, why: `${cap(person.label)} has not told their story yet.` };
  const keys = new Set(prev.map((d) => d.key));
  const extras = Object.keys(person.knows).filter((k) => !keys.has(k));
  const numbers = prev.filter((d) => allowedTexts(person.knows[d.key]).length > 1);
  const available = [];
  if (prev.length >= 2) available.push("swap");
  if (extras.length) available.push("add");
  if (numbers.length) available.push("number");
  if (prev.length > 1) available.push("drop");
  let mode = variation;
  if (mode !== "auto" && !available.includes(mode)) {
    return { ok: false, why: `There is nothing ${person.label} can change in that way.` };
  }
  if (mode === "auto") {
    if (!available.length) return { ok: false, why: `${cap(person.label)} has nothing more to change.` };
    const pick = Math.min(available.length - 1, Math.max(0, Math.floor(rng() * available.length)));
    mode = available[pick];
  }
  const next = prev.map((d) => ({ ...d }));
  const pickIndex = (n) => Math.min(n - 1, Math.max(0, Math.floor(rng() * n)));
  if (mode === "swap") {
    const i = pickIndex(next.length - 1);
    [next[i], next[i + 1]] = [next[i + 1], next[i]];
  } else if (mode === "add") {
    const key = extras[pickIndex(extras.length)];
    next.push({ key, text: person.knows[key].text });
  } else if (mode === "number") {
    const d = numbers[pickIndex(numbers.length)];
    const options = allowedTexts(person.knows[d.key]).filter((v) => v !== d.text);
    const text = options[pickIndex(options.length)];
    const i = next.findIndex((x) => x.key === d.key);
    next[i] = { key: d.key, text };
  } else if (mode === "drop") {
    next.splice(pickIndex(next.length), 1);
  }
  return { ok: true, variation: mode, details: next };
}

/**
 * The account of a caller on the phone, built from the dispatch lines the call already has.
 * Nothing clinical is invented: the dispatch lines stay as the scenario wrote them, and the only
 * extra details are the caller saying who they are and how long ago they called. The retelling
 * can swap two lines, add that they gave their name, change 5 minutes to 10, or leave a line out.
 */
export function callerStory({ label = "caller", role = "family", dispatch = [] } = {}) {
  const who = /^the\s/i.test(label) ? label : `the ${label}`;
  const lines = (Array.isArray(dispatch) ? dispatch : [dispatch])
    .map(trimText).filter(Boolean);
  const knows = {};
  const first = [];
  lines.forEach((line, i) => {
    const key = `dispatch_${i}`;
    knows[key] = { text: line, values: [line] };
    first.push(key);
  });
  knows.caller = { text: `I'm ${who}, and I called 911.`, values: [`I'm ${who}, and I called 911.`] };
  knows.call_time = {
    text: "I called 911 about 5 minutes ago.",
    values: ["I called 911 about 5 minutes ago.", "I called 911 about 10 minutes ago."],
  };
  first.push("call_time");
  return { person: { id: "caller", label: who, role, knows }, first };
}

/**
 * One call's testimony ledger. Options:
 *   record(kind, extra)  the call's record (sceneUi.record), called on every real telling
 *   note(text)           a line for the call log / feed
 *   now()                the call's clock, seconds
 *   rng()                pick a retelling variation when the player does not choose one
 */
export function createTestimony({ record = () => {}, note = () => {}, now = () => 0, rng = Math.random } = {}) {
  const state = { persons: {}, tellings: [], comparisons: [] };
  let tellingNo = 0, comparisonNo = 0;

  const person = (id) => state.persons[id] ?? null;
  const persons = () => Object.values(state.persons);
  const tellingsFor = (id) => state.tellings.filter((t) => t.personId === id);
  const lastTelling = (id) => tellingsFor(id).at(-1) ?? null;
  const comparisonFor = (tellingId) => state.comparisons.find((c) => c.to === tellingId) ?? null;
  const refuse = (why) => { note(why); return { ok: false, why }; };

  function addPerson({ id, label, role = "bystander", knows = {} } = {}) {
    const pid = trimText(id);
    const what = trimText(label) || pid;
    if (!pid) throw new Error("testimony.addPerson needs an id");
    state.persons[pid] = {
      id: pid, label: what, role: trimText(role) || "bystander", knows: normKnows(knows),
      askedStep: null, askedAt: null, askedCount: 0, firstAt: null,
    };
    return state.persons[pid];
  }

  /** Record the first telling. `step` names the part of the call it was given in. */
  function tell(personId, { at = now(), step = "dispatch", details } = {}) {
    const p = person(personId);
    if (!p) return refuse("No one by that name is here.");
    if (tellingsFor(personId).length) return refuse(`${cap(p.label)} has already told their story. Ask them to tell it again.`);
    const checked = checkDetails(p, details);
    if (!checked.ok) return refuse(checked.why);
    const telling = {
      id: `telling_${++tellingNo}`, personId, personLabel: p.label, at: Number(at) || 0, step, details: checked.details,
    };
    state.tellings.push(telling);
    p.firstAt = telling.at;
    record("testimony", { action: "first", person: personId, who: p.label, at: telling.at, step });
    return { ok: true, telling };
  }

  /** Whether the person can be asked again right now. Plain reason when they cannot. */
  function canAskAgain(personId, { step = "scene", present = true } = {}) {
    const p = person(personId);
    if (!p) return { ok: false, why: "No one by that name is here." };
    if (!present) return { ok: false, why: `${cap(p.label)} is not here.` };
    if (p.askedStep === step) return { ok: false, why: `You already asked ${p.label} for their story in this step.` };
    if (!lastTelling(personId)) return { ok: false, why: `${cap(p.label)} has not told their story yet.` };
    return { ok: true, why: "" };
  }

  /**
   * Ask a person who is there for their story again. Refuses with a plain message when they are
   * not there, were already asked in this step, or have no first telling. Otherwise records the
   * telling, compares it with their last one and files the plain note on the call.
   */
  function askAgain(personId, { at = now(), step = "scene", present = true, details = null, variation = "auto" } = {}) {
    const can = canAskAgain(personId, { step, present });
    if (!can.ok) return refuse(can.why);
    const p = person(personId);
    const prev = lastTelling(personId);
    let nextDetails, used;
    if (details) {
      const checked = checkDetails(p, details);
      if (!checked.ok) return refuse(checked.why);
      nextDetails = checked.details; used = "given";
    } else {
      const r = retellDetails(p, prev, { variation, rng });
      if (!r.ok) return refuse(r.why);
      nextDetails = r.details; used = r.variation;
    }
    const telling = {
      id: `telling_${++tellingNo}`, personId, personLabel: p.label,
      at: Number(at) || 0, step, details: nextDetails, retell: used,
    };
    state.tellings.push(telling);
    p.askedStep = step; p.askedAt = telling.at; p.askedCount += 1;
    const comparison = compareTellings(prev, telling);
    const summary = summaryText(comparison, { personLabel: p.label, at: telling.at, ordinal: p.askedCount + 1 });
    const noteText = trustNote(comparison);
    const filed = {
      id: `comparison_${++comparisonNo}`, personId, at: telling.at, step,
      from: prev.id, to: telling.id, summary, trustNote: noteText, ...comparison,
    };
    state.comparisons.push(filed);
    record("testimony", {
      action: "retell", person: personId, who: p.label, at: telling.at, step, variation: used,
      same: comparison.same.map((d) => d.key), new: comparison.new.map((d) => d.key),
      changed: comparison.changed, dropped: comparison.dropped.map((d) => d.key),
      order: comparison.order, changedAny: comparison.changedAny, summary, note: noteText,
    });
    note(summary);
    if (comparison.changedAny) note(noteText);
    return { ok: true, telling, comparison: filed, summary, trustNote: noteText, variation: used };
  }

  /** The call review and after-call summary read this. Plain data only. */
  function report() {
    return {
      tellings: state.tellings.length,
      changed: state.comparisons.filter((c) => c.changedAny).length,
      summaries: state.comparisons.map((c) => c.summary),
      notes: state.comparisons.map((c) => c.trustNote),
    };
  }

  return {
    state, addPerson, person, persons, tellingsFor, lastTelling, comparisonFor,
    tell, canAskAgain, askAgain, report,
  };
}
