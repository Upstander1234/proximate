// Builds an Anki .apkg (a zip holding a SQLite "collection.anki2" in Anki's
// schema 11 plus a "media" index) from the question pool, entirely in the
// browser. With `progress`, each card also carries the player's own
// scheduling state from srs.js, so the deck picks up where they left off.
//
// Deck tree: Proximate NREMT::<level>::<domain>. Note guids are derived from
// the question id, so re-importing a newer export updates existing notes
// instead of duplicating them (Anki matches on guid).
//
// What does NOT carry over: per-review history (this app stores only the
// current card state, not every past answer), so Anki's revlog is empty and
// its review-history graphs start from the import.

import initSqlJs from "sql.js/dist/sql-wasm.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";
import { zipSync, strToU8 } from "fflate";
import { ecgPoints } from "../ecg.js";

const DAY_S = 86400;
const MODEL_ID = 1718500000001; // fixed so repeat imports reuse one note type
const ROOT_DECK = "Proximate NREMT";
const LETTERS = "ABCDEFGHIJ";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function sha1Hex(text) {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Anki guid: 10 chars of base91 in Anki itself; any stable unique string works.
async function guidFor(id) {
  return (await sha1Hex("proximate:" + id)).slice(0, 10);
}

function deckIdFor(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 1_000_000_000_000 + h; // stays a safe integer, never collides with 1 (Default)
}

// Deterministic shuffle keyed on the question id, so the ordering card shows
// the same scrambled steps on every export (and never the answer order).
function scrambled(n, key) {
  let h = 2166136261;
  for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  if (idx.every((v, i) => v === i) && n > 1) idx.push(idx.shift());
  return idx;
}

// Same trace the in-app EcgStrip draws (src/ecg.js), as inline SVG, which Anki renders without media files.
function ecgSvg(rhythm) {
  const W = 380, H = 70;
  let grid = "";
  for (let p = 0; p <= W; p += 5) grid += `<line x1="${p}" y1="0" x2="${p}" y2="${H}" stroke-width="${p % 25 ? 0.3 : 0.7}"/>`;
  for (let p = 0; p <= H; p += 5) grid += `<line x1="0" y1="${p}" x2="${W}" y2="${p}" stroke-width="${p % 25 ? 0.3 : 0.7}"/>`;
  const pts = ecgPoints(rhythm, W, H).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return `<svg class="ecg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Lead II ECG rhythm strip">` +
    `<rect width="${W}" height="${H}" fill="#0b0f12"/><g stroke="#14532d" opacity="0.8">${grid}</g>` +
    `<polyline points="${pts}" fill="none" stroke="#4ade80" stroke-width="1.3" stroke-linejoin="round"/></svg>` +
    `<div class="cap">Lead II rhythm strip (schematic). Use the heart rate given in the question.</div>`;
}

const list = (items) => `<ol class="choices">${items.map((t, i) => `<li><b>${LETTERS[i]}.</b> ${esc(t)}</li>`).join("")}</ol>`;
const table = (rows) => `<table class="key">${rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td><b>${esc(b)}</b></td></tr>`).join("")}</table>`;

// Front/back HTML for every item type the bank uses. Returns null for a shape it does not know.
function noteFields(q) {
  const type = q.itemType || "multiple_choice";
  const prompt = q.question || (type === "drag_drop" ? "Sort each item into the correct category." : "");
  let body, answer;
  if (type === "multiple_response" && Array.isArray(q.choices) && Array.isArray(q.correctIndices)) {
    body = list(q.choices) + (/select all/i.test(prompt) ? "" : `<div class="hint">Select all that apply.</div>`);
    answer = `<ol class="choices">${q.correctIndices.map((i) => `<li><b>${LETTERS[i]}.</b> ${esc(q.choices[i])}</li>`).join("")}</ol>`;
  } else if (type === "build_list" && Array.isArray(q.steps) && Array.isArray(q.correctOrder)) {
    const shown = scrambled(q.steps.length, String(q.id));
    body = list(shown.map((i) => q.steps[i])) + `<div class="hint">Put these in order.</div>`;
    answer = `<ol class="order">${q.correctOrder.map((i) => `<li>${LETTERS[shown.indexOf(i)]}. ${esc(q.steps[i])}</li>`).join("")}</ol>`;
  } else if (type === "drag_drop" && Array.isArray(q.categories) && Array.isArray(q.items)) {
    const label = Object.fromEntries(q.categories.map((c) => [c.id, c.label]));
    body = `<div class="hint">Categories: ${q.categories.map((c) => esc(c.label)).join(" / ")}</div>` + list(q.items.map((it) => it.label));
    answer = table(q.items.map((it) => [it.label, label[it.correctCategory] ?? it.correctCategory]));
  } else if (type === "options_table" && Array.isArray(q.rows) && (Array.isArray(q.options) || q.rows.every((r) => Array.isArray(r.options)))) {
    // Options are either shared by the whole table (q.options) or given per row (row.options).
    const opts = (r) => r.options || q.options;
    const shared = q.options || opts(q.rows[0]);
    body = `<div class="hint">For each row, choose: ${shared.map((o) => esc(o)).join(" / ")}</div>` + list(q.rows.map((r) => r.finding));
    answer = table(q.rows.map((r) => [r.finding, opts(r)[r.correctOptionIndex]]));
  } else if (Array.isArray(q.choices) && Number.isInteger(q.answerIndex)) {
    body = list(q.choices);
    answer = `<b>${LETTERS[q.answerIndex]}. ${esc(q.choices[q.answerIndex])}</b>`;
  } else {
    return null;
  }
  const graphic = q.graphic?.kind === "ecg" ? ecgSvg(q.graphic.rhythm) : "";
  const front = `<div class="q">${esc(prompt)}</div>${graphic}${body}`;
  const back = `<div class="ans">${answer}</div>` + (q.explanation ? `<div class="exp">${esc(q.explanation)}</div>` : "");
  return { front, back, sortText: prompt || String(q.id) };
}

const SCHEMA = `
CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null,
  ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null,
  models text not null, decks text not null, dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null,
  usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null,
  flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null,
  mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null,
  ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null,
  odue integer not null, odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null,
  ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn);
CREATE INDEX ix_cards_usn on cards (usn);
CREATE INDEX ix_revlog_usn on revlog (usn);
CREATE INDEX ix_cards_nid on cards (nid);
CREATE INDEX ix_cards_sched on cards (did, queue, due);
CREATE INDEX ix_revlog_cid on revlog (cid);
CREATE INDEX ix_notes_csum on notes (csum);`;

function deckJson(id, name, mod) {
  return { id, name, mod, usn: -1, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0],
    collapsed: false, browserCollapsed: false, desc: "", dyn: 0, conf: 1, extendNew: 0, extendRev: 0 };
}

const DCONF = { 1: { id: 1, name: "Default", mod: 0, usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, dyn: false,
  new: { bury: false, delays: [10, 1440], initialFactor: 2500, ints: [3, 4, 0], order: 1, perDay: 20 },
  lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0.5 },
  rev: { bury: false, ease4: 1.3, ivlFct: 1, maxIvl: 36500, perDay: 200, hardFactor: 1.2 } } };

const CSS = `.card{font-family:"IBM Plex Sans",Arial,sans-serif;font-size:18px;text-align:left;color:#1b1f23;background:#fff;}
.choices{padding-left:1.2em;list-style:none}.choices li{margin:4px 0}.hint{margin:6px 0;color:#555;font-size:15px}.order{padding-left:1.4em}
.key{border-collapse:collapse;margin-top:6px}.key td{border-top:1px solid #ddd;padding:4px 8px;vertical-align:top}
.ecg{width:100%;height:140px;display:block;margin:8px 0 2px;border-radius:4px}.cap{font-size:12px;color:#666}.ans{margin-top:8px}.exp{margin-top:8px;color:#444}`;

// Maps one srs.js card state onto Anki's (type, queue, due, ivl, factor, reps, lapses, left).
function scheduleFor(st, crt, nowS, newPos) {
  const seen = st && (st.seen || st.answered || st.due);
  if (!seen) return { type: 0, queue: 0, due: newPos, ivl: 0, factor: 0, reps: 0, lapses: 0, left: 0 };
  const factor = Math.round((st.easeFactor || 2.5) * 1000);
  const reps = st.seen || st.answered || 0;
  const lapses = st.lapses || 0;
  const dueS = st.due ? Math.round(st.due / 1000) : nowS;
  if (st.phase === "review") {
    return { type: 2, queue: 2, due: Math.max(0, Math.floor((dueS - crt) / DAY_S)),
      ivl: Math.max(1, Math.round(st.interval || 1)), factor, reps, lapses, left: 0 };
  }
  // Learning ("new" after a first rating) or relearning: Anki's intraday learn queue, due in epoch seconds.
  const stepsLeft = st.phase === "relearning" ? 1 : Math.max(1, 2 - (st.step || 0));
  return { type: st.phase === "relearning" ? 3 : 1, queue: 1, due: dueS,
    ivl: st.phase === "relearning" ? Math.max(1, Math.round(st.priorInterval || 1)) : 0,
    factor, reps, lapses, left: stepsLeft * 1000 + stepsLeft };
}

export async function buildApkg(questions, progress = null) {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const db = new SQL.Database();
  db.run(SCHEMA);

  const nowMs = Date.now();
  const nowS = Math.floor(nowMs / 1000);
  // Collection day zero: midnight of the earliest review due date, so no card gets a negative due day.
  let earliest = nowS;
  if (progress) for (const st of Object.values(progress)) if (st?.phase === "review" && st.due) earliest = Math.min(earliest, Math.floor(st.due / 1000));
  const crt = earliest - (earliest % DAY_S);

  const decks = { 1: deckJson(1, "Default", nowS) };
  const rootId = deckIdFor(ROOT_DECK);
  decks[rootId] = deckJson(rootId, ROOT_DECK, nowS);

  const insNote = db.prepare("INSERT INTO notes VALUES (?,?,?,?,?,?,?,?,?,?,?)");
  const insCard = db.prepare("INSERT INTO cards VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  let nextId = nowMs * 10; // unique millisecond-style ids for notes and cards
  let newPos = 1;
  const skipped = [];
  for (const q of questions) {
    const fields = q && noteFields(q);
    if (!fields) { skipped.push(q?.id); continue; }
    const levelDeck = `${ROOT_DECK}::${q.level || "Other"}`;
    const deckName = `${levelDeck}::${q.domain || "General"}`;
    for (const name of [levelDeck, deckName]) {
      const id = deckIdFor(name);
      if (!decks[id]) decks[id] = deckJson(id, name, nowS);
    }
    const did = deckIdFor(deckName);
    const { front, back, sortText } = fields;
    const csum = parseInt((await sha1Hex(sortText)).slice(0, 8), 16);
    const tags = ` ${[q.level, q.domain, q.source === "crowdsourced" ? "crowdsourced" : null]
      .filter(Boolean).map((t) => String(t).replace(/\s+/g, "_")).join(" ")} `;
    const nid = nextId++;
    insNote.run([nid, await guidFor(q.id), MODEL_ID, nowS, -1, tags, front + "\x1f" + back, sortText, csum, 0, ""]);
    const s = scheduleFor(progress ? progress[q.id] : null, crt, nowS, newPos);
    if (s.type === 0) newPos++;
    insCard.run([nextId++, nid, did, 0, nowS, -1, s.type, s.queue, s.due, s.ivl, s.factor, s.reps, s.lapses, s.left, 0, 0, 0, ""]);
  }
  insNote.free();
  insCard.free();

  const models = { [MODEL_ID]: {
    id: MODEL_ID, name: "Proximate MCQ", type: 0, mod: nowS, usn: -1, sortf: 0, did: rootId, tags: [], vers: [],
    css: CSS, latexPre: "", latexPost: "", req: [[0, "all", [0]]],
    flds: ["Front", "Back"].map((name, ord) => ({ name, ord, sticky: false, rtl: false, font: "Arial", size: 20, media: [] })),
    tmpls: [{ name: "Card 1", ord: 0, qfmt: "{{Front}}", afmt: "{{FrontSide}}<hr id=answer>{{Back}}", did: null, bqfmt: "", bafmt: "" }],
  } };
  const conf = { nextPos: newPos, estTimes: true, activeDecks: [1], sortType: "noteFld", timeLim: 0, sortBackwards: false,
    addToCur: true, curDeck: rootId, newBury: true, newSpread: 0, dueCounts: true, curModel: String(MODEL_ID), collapseTime: 1200 };
  db.run("INSERT INTO col VALUES (1,?,?,?,11,0,0,0,?,?,?,?,?)",
    [crt, nowMs, nowMs, JSON.stringify(conf), JSON.stringify(models), JSON.stringify(decks), JSON.stringify(DCONF), "{}"]);

  const sqlite = db.export();
  db.close();
  const zip = zipSync({ "collection.anki2": sqlite, media: strToU8("{}") });
  if (skipped.length) console.warn(`Anki export skipped ${skipped.length} questions with an unknown shape`, skipped);
  return new Blob([zip], { type: "application/octet-stream" });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
