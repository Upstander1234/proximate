// Turns Proximate's question bank into Spaced Lab flashcards.
//
// Called on every load of the Flashcards tab (through the bridge's afterLoad
// hook) with the player's Spaced Lab state. It:
//   - adds a card for every bank question the player does not have yet, in
//     decks "EMS::<n> <Level>::<Domain>";
//   - rewrites a card whose question changed in the bank, keeping its review
//     history (cards are matched by `srcId`, the bank question id, wherever
//     the player has filed them);
//   - suspends cards whose question was removed from the bank.
// Returns true when it changed anything, so the caller saves.

import { QUESTIONS } from "./questions.js";
import { ecgPoints } from "../ecg.js";
import { fnv } from "./spacedLabCloud.js";

const LEVEL_ORDER = { EMR: 1, EMT: 2, AEMT: 3, Paramedic: 4 };
const L = "ABCDEF";

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);

// Small seeded PRNG so a question's choices land in the same order on every
// device (and the answer is not always where the bank author put it).
function rng(seed) {
  let a = parseInt(fnv(seed), 36) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffledOrder(id, items) {
  const r = rng(id);
  const idx = items.map((_, i) => i);
  const pinned = idx.filter((i) => /\b(all|none|both) of the (above|these)\b/i.test(String(items[i])));
  const free = idx.filter((i) => !pinned.includes(i));
  for (let i = free.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [free[i], free[j]] = [free[j], free[i]];
  }
  return [...free, ...pinned];
}

function ecgSvg(rhythm) {
  const W = 380;
  const H = 70;
  const pts = ecgPoints(rhythm, W, H)
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  let grid = "";
  for (let p = 0; p <= W; p += 5) grid += `<line x1="${p}" y1="0" x2="${p}" y2="${H}" stroke-width="${p % 25 ? 0.3 : 0.7}"/>`;
  for (let p = 0; p <= H; p += 5) grid += `<line x1="0" y1="${p}" x2="${W}" y2="${p}" stroke-width="${p % 25 ? 0.3 : 0.7}"/>`;
  return (
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Lead II ECG rhythm strip" preserveAspectRatio="none" ` +
    `style="width:100%;height:150px;background:#020617;border-radius:6px;margin:6px 0">` +
    `<g stroke="#14532d" opacity="0.55">${grid}</g>` +
    `<polyline points="${pts}" fill="none" stroke="#4ade80" stroke-width="1.2" stroke-linejoin="round"/></svg>`
  );
}

const caption = (q) => `<div class="caption">EMS · ${esc(q.level)} · ${esc(q.domain || "General")}</div>`;
const stem = (q) =>
  (q.graphic?.kind === "ecg" && q.graphic.rhythm ? ecgSvg(q.graphic.rhythm) : "") +
  `<div class="title" style="text-align:left">${esc(q.question)}</div>`;
const note = (s) => (s ? `<div class="note" style="text-align:left">${esc(s)}</div>` : "");
const list = (items) => `<ul style="text-align:left">${items.map((x) => `<li>${x}</li>`).join("")}</ul>`;

// Explanations sometimes say "choice B"; after shuffling the letter is wrong,
// so name the choice instead.
function fixLetters(text, choices) {
  return String(text || "").replace(/\b(choice|option|answer)\s+([A-F])\b/g, (m, w, letter) => {
    const c = choices["ABCDEF".indexOf(letter)];
    return c == null ? m : `"${c}"`;
  });
}

// Returns the card fields for one bank question, or null if it cannot be a card.
export function cardFromQuestion(q) {
  const tags = ["ems", String(q.level).toLowerCase(), String(q.domain || "general").toLowerCase().replace(/\W+/g, "-")];
  const base = { tags, srcId: q.id, qtext: q.question };
  if (Array.isArray(q.choices) && Number.isInteger(q.answerIndex)) {
    const order = shuffledOrder(q.id, q.choices);
    const a = order.indexOf(q.answerIndex);
    const opts = order
      .map((i, k) => `<div class="mcq-opt" data-i="${k}"><span class="mcq-l">${L[k]})</span><span>${esc(q.choices[i])}</span></div>`)
      .join("");
    return {
      ...base,
      mcq: { a },
      ans: q.choices[q.answerIndex],
      front: `${caption(q)}${stem(q)}<div class="mcq-opts" style="grid-template-columns:1fr">${opts}</div>`,
      back: `<div class="title">Answer: ${L[a]}) ${esc(q.choices[q.answerIndex])}</div>${note(fixLetters(q.explanation, q.choices))}`,
    };
  }
  if (Array.isArray(q.choices) && Array.isArray(q.correctIndices)) {
    const order = shuffledOrder(q.id, q.choices);
    const right = q.correctIndices.map((i) => q.choices[i]);
    return {
      ...base,
      ans: right.join("; "),
      front: `${caption(q)}${stem(q)}${list(order.map((i) => esc(q.choices[i])))}`,
      back: `<div class="title">Correct:</div>${list(right.map(esc))}${note(fixLetters(q.explanation, q.choices))}`,
    };
  }
  if (q.itemType === "build_list" && Array.isArray(q.steps)) {
    const right = (q.correctOrder || q.steps.map((_, i) => i)).map((i) => q.steps[i]);
    return {
      ...base,
      ans: right.join(" > "),
      front: `${caption(q)}${stem(q)}${list(shuffledOrder(q.id, q.steps).map((i) => esc(q.steps[i])))}`,
      back: `<div class="title">In order:</div><ol style="text-align:left">${right.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>${note(q.explanation)}`,
    };
  }
  if (q.itemType === "drag_drop" && Array.isArray(q.items) && Array.isArray(q.categories)) {
    const cat = Object.fromEntries(q.categories.map((c) => [c.id, c.label]));
    return {
      ...base,
      ans: "",
      front: `${caption(q)}${stem(q)}<div class="note" style="text-align:left">Categories: ${q.categories.map((c) => esc(c.label)).join(" / ")}</div>${list(q.items.map((it) => esc(it.label)))}`,
      back: list(q.items.map((it) => `${esc(it.label)} <b>${esc(cat[it.correctCategory] ?? it.correctCategory)}</b>`)) + note(q.explanation),
    };
  }
  if (q.itemType === "options_table" && Array.isArray(q.rows) && Array.isArray(q.options)) {
    return {
      ...base,
      ans: "",
      front: `${caption(q)}${stem(q)}<div class="note" style="text-align:left">Options: ${q.options.map(esc).join(" / ")}</div>${list(q.rows.map((r) => esc(r.finding)))}`,
      back: list(q.rows.map((r) => `${esc(r.finding)} <b>${esc(q.options[r.correctOptionIndex])}</b>`)) + note(q.explanation),
    };
  }
  return null;
}

const newSrs = () => ({ state: 0, due: 0, stab: 0, diff: 0, reps: 0, lapses: 0, last: 0, step: 0, ivl: 0 });

function deckId(state, name) {
  const ex = Object.values(state.decks).find((d) => d.name === name);
  if (ex) return ex.id;
  const parts = name.split("::");
  if (parts.length > 1) deckId(state, parts.slice(0, -1).join("::"));
  const d = { id: uid(), name, desc: "", created: Date.now(), examDate: "" };
  state.decks[d.id] = d;
  return d.id;
}

export function applyPresets(state, questions = QUESTIONS) {
  state.decks ||= {};
  state.cards ||= {};
  const bySrc = new Map();
  for (const c of Object.values(state.cards)) if (c.srcId && /^(emr|emt|aemt|paramedic|medical|other|crowd)/.test(c.srcId)) bySrc.set(c.srcId, c);
  // A player who imported the desktop deck already has these questions filed
  // somewhere (e.g. "Everything::EMS::2 EMT::Airway"); new ones go beside them.
  const qById = new Map(questions.map((q) => [q?.id, q]));
  const home = new Map();
  for (const c of bySrc.values()) {
    const q = qById.get(c.srcId);
    const name = state.decks[c.deckId]?.name || "";
    if (q && name.endsWith(`::${q.domain || "General"}`)) home.set(`${q.level}|${q.domain}`, c.deckId);
  }
  let changed = false;
  const live = new Set();
  let n = 0;
  for (const q of questions) {
    if (!q?.id || !q.question) continue;
    const hash = fnv(JSON.stringify(q));
    live.add(q.id);
    const old = bySrc.get(q.id);
    if (old && old.srcHash === hash && !old.tags?.includes("removed")) continue;
    if (old && !old.srcHash && old.qtext === q.question && (old.ans == null || !q.choices || old.ans === q.choices[q.answerIndex])) {
      // Imported from the desktop app with the same text: adopt it as is.
      old.srcHash = hash;
      changed = true;
      continue;
    }
    const fields = cardFromQuestion(q);
    if (!fields) continue;
    if (old) {
      const keep = { id: old.id, deckId: old.deckId, srs: old.srs, created: old.created, starred: old.starred, flag: old.flag, buried: old.buried, noteId: old.noteId, styleId: old.styleId };
      if (old.tags?.includes("removed")) keep.suspended = false;
      else keep.suspended = old.suspended;
      for (const k of Object.keys(old)) delete old[k];
      Object.assign(old, { kind: "basic", ...fields, ...keep, srcHash: hash });
      if (!old.mcq) delete old.mcq;
    } else {
      const lvl = LEVEL_ORDER[q.level] ? `${LEVEL_ORDER[q.level]} ${q.level}` : q.level || "Other";
      const c = {
        id: uid(),
        deckId: home.get(`${q.level}|${q.domain}`) || deckId(state, `EMS::${lvl}::${q.domain || "General"}`),
        kind: "basic",
        starred: false,
        flag: 0,
        suspended: false,
        buried: 0,
        created: Date.now() + n++,
        srs: newSrs(),
        noteId: null,
        ...fields,
        srcHash: hash,
      };
      state.cards[c.id] = c;
    }
    changed = true;
  }
  for (const [id, c] of bySrc) {
    if (live.has(id) || c.tags?.includes("removed")) continue;
    c.suspended = true;
    c.tags = [...(c.tags || []), "removed"];
    changed = true;
  }
  return changed;
}
