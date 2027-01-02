// callNotesPanel.js: the readable MDT call card over the cab view. The cab's screen mesh
// carries the same address, caller lines and unit status (call/sliceCall.js); this DOM card
// keeps them readable and pressable at phone width (432 px) without changing the 3D screen texture.
import { UNIT_STATUSES, STATUS_LABELS, canTransition, refusal } from "./unitStatus.js";

const STYLE_ID = "px-call-notes-style";
const CSS = `
.px-call-notes{position:fixed;top:12px;right:14px;z-index:19;width:min(320px,calc(100vw - 28px));box-sizing:border-box;
  padding:9px 11px;border:1px solid #4C5349;border-radius:3px;background:#0e100eeb;color:#E8E6DD;
  font:500 13px/1.4 'IBM Plex Mono',ui-monospace,Menlo,monospace;pointer-events:none;box-shadow:0 4px 18px #0007}
.px-call-notes[hidden]{display:none}
.px-call-notes h4{margin:0 0 5px;font:700 16px/1.15 'Barlow Condensed','Arial Narrow',sans-serif;color:#FFD27A}
.px-call-notes .px-call-note{padding-left:10px;position:relative;overflow-wrap:anywhere}
.px-call-notes .px-call-note::before{content:"-";position:absolute;left:0;color:#9CC3CF}
.px-call-notes .px-call-destination{margin-top:8px;padding-top:7px;border-top:1px solid #3C4A44}
.px-call-notes .px-call-dest-head{font:700 12px/1.2 'IBM Plex Mono',ui-monospace,Menlo,monospace;letter-spacing:.04em;color:#FFD27A;margin:0 0 3px;text-transform:uppercase}
.px-call-notes .px-call-status{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px;pointer-events:auto}
.px-call-notes .px-call-status button{font:600 10px/1 'IBM Plex Mono',ui-monospace,Menlo,monospace;letter-spacing:.02em;
  padding:5px 6px;border:1px solid #3C6672;border-radius:2px;background:#12303A;color:#CFE8F0;cursor:pointer}
.px-call-notes .px-call-status button[data-on="1"]{background:#FFD27A;border-color:#FFE3A3;color:#0B1418}
.px-call-notes .px-call-status button:disabled{opacity:.42;cursor:not-allowed}
@media (max-width:760px){
  .px-call-notes{top:150px;left:12px;right:auto;width:calc(100vw - 24px);max-width:420px;font-size:13px}
  .px-call-notes h4{font-size:17px}
}
`;

function ensureStyle(doc) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.append(style);
}

export function createCallNotesPanel({ signal, doc = globalThis.document, parent = doc?.body } = {}) {
  if (!doc || !parent) return { update() {}, dispose() {} };
  ensureStyle(doc);
  const el = doc.createElement("div");
  el.className = "px-call-notes";
  el.dataset.callNotes = "";
  el.hidden = true;
  parent.append(el);
  let signature = "", onStatus = null;
  const statusRow = doc.createElement("div");
  statusRow.className = "px-call-status";
  statusRow.dataset.callStatusRow = "";
  const buttons = {};
  for (const id of UNIT_STATUSES) {
    const b = doc.createElement("button");
    b.type = "button";
    b.dataset.callStatus = id;
    b.textContent = STATUS_LABELS[id];
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); b.blur(); onStatus?.(id); });
    buttons[id] = b;
    statusRow.append(b);
  }
  function dispose() { el.remove(); }
  signal?.addEventListener("abort", dispose, { once: true });
  function update({ show = false, address = "", lines = [], status = null, onStatus: handler = null, destination = null } = {}) {
    onStatus = handler;
    const list = (lines ?? []).filter(Boolean);
    const current = status?.current ?? null;
    const destLines = (destination?.lines ?? []).filter(Boolean);
    const destOn = !!destination?.active;
    const visible = !!show || destOn;
    const sig = `${visible ? 1 : 0}|${address}|${list.join("|")}|${current ?? ""}|${status?.label ?? ""}|${destOn ? destination?.title ?? "" : ""}|${destOn ? destLines.join("|") : ""}`;
    if (sig === signature) return;
    signature = sig;
    if (!visible) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = "";
    const head = doc.createElement("h4");
    head.textContent = String(address ?? "").toUpperCase();
    el.append(head);
    if (destOn) {
      const sec = doc.createElement("div");
      sec.className = "px-call-destination";
      sec.dataset.callDestination = "";
      const dh = doc.createElement("div");
      dh.className = "px-call-dest-head";
      dh.textContent = destination?.title || "Destination";
      sec.append(dh);
      for (const line of destLines) {
        const row = doc.createElement("div");
        row.className = "px-call-note";
        row.textContent = line;
        sec.append(row);
      }
      el.append(sec);
    }
    if (status) {
      const label = doc.createElement("div");
      label.className = "px-call-note";
      label.dataset.callStatusLabel = "";
      label.textContent = `Unit status: ${status.label}`;
      el.append(label);
    }
    for (const line of list) {
      const row = doc.createElement("div");
      row.className = "px-call-note";
      row.textContent = line;
      el.append(row);
    }
    if (status) {
      for (const id of UNIT_STATUSES) {
        const b = buttons[id];
        const allowed = current ? canTransition(current, id) : false;
        b.disabled = !allowed;
        b.dataset.on = current === id ? "1" : "0";
        b.setAttribute("aria-pressed", String(current === id));
        b.title = allowed ? `Send ${STATUS_LABELS[id].toLowerCase()} status` : (current ? refusal(current, id) : "No unit status yet.");
      }
      el.append(statusRow);
    }
  }
  return { update, dispose };
}
