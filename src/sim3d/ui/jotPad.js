// jotPad.js: the player's own notes during a call, beside the running monitor log. A blank pad:
// nothing is written on it but the time at the start of a line, and what goes after it is the
// player's to choose. The monitor log lists only what the player could see or measure
// (call/monitorLog.js), newest at the bottom, and can be added to the notes or copied. The radio
// patch, the handover, the bay's questions and the chart show the notes beside them
// (call/transportUi.js).
import { ensureLook, FONT, INK } from "./look.js";

const BARE = /(^|\n)\d\d:\d\d ?$/; // a last line that holds only its time
const STYLE_ID = "px-jot-pad-style";
const CSS = `
.px-jot-wrap{position:fixed;right:12px;top:18%;z-index:20;display:none;width:min(620px,94vw);box-sizing:border-box;padding:9px 10px 10px}
.px-jot-cols{display:flex;gap:10px;align-items:stretch}
.px-jot-col{flex:1 1 0;min-width:0}
.px-jot-log-list{display:block;width:100%;box-sizing:border-box;margin-top:7px;padding:7px 8px;height:196px;max-height:30vh;overflow:auto;
  white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.45 ${FONT.mono};background:${INK.bg};color:${INK.text};border:1px solid ${INK.rule}}
.px-jot-log-row{padding:1px 0}
.px-jot-log-empty{color:${INK.dim}}
.px-jot-log-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.px-jot-log-actions .px-btn{width:auto;min-width:0;padding:6px 9px;font-size:15px}
.px-jot-log-actions .px-btn:disabled{opacity:.45;cursor:not-allowed}
@media (max-width:760px){
  .px-jot-wrap{top:12px;left:8px;right:8px;width:auto;max-height:calc(100vh - 24px);overflow:auto}
  .px-jot-cols{flex-direction:column}
  .px-jot-log-list{height:132px;max-height:24vh}
}
`;

function ensureStyle(doc) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.append(style);
}

/** The pad's text with a fresh timed line at the end, replacing an unused one. */
export function withNewLine(text, time) {
  const kept = text.replace(BARE, "").replace(/\n+$/, "");
  return `${kept}${kept ? "\n" : ""}${time} `;
}

/** What the player actually wrote: the lines with something after their time. */
export const written = (text) => text.split("\n").filter((l) => l.replace(/^\d\d:\d\d ?/, "").trim()).join("\n");

export function createJotPad({ canvas, time, mount = document.body, log = null }) {
  ensureLook();
  const doc = mount?.ownerDocument ?? globalThis.document;
  ensureStyle(doc);
  const wrap = document.createElement("div");
  wrap.dataset.jotPad = "1";
  wrap.className = "px-glass px-jot-wrap";
  const cols = document.createElement("div");
  cols.className = "px-jot-cols";
  const notesCol = document.createElement("div");
  notesCol.className = "px-jot-col";
  const label = Object.assign(document.createElement("div"), { className: "px-label", textContent: "Notes" });
  const area = Object.assign(document.createElement("textarea"), { rows: 10, className: "px-field", spellcheck: false });
  area.setAttribute("aria-label", "Your notes");
  area.style.cssText = `display:block;width:100%;box-sizing:border-box;margin-top:7px;font:14px/1.6 ${FONT.mono};resize:vertical`;
  const shut = Object.assign(document.createElement("button"), { type: "button", className: "px-btn", textContent: "Close" });
  shut.style.cssText = "width:auto;min-width:96px;justify-content:center;margin:8px 0 0 auto";
  notesCol.append(label, area, shut);
  const logCol = document.createElement("div");
  logCol.className = "px-jot-col";
  const logLabel = Object.assign(document.createElement("div"), { className: "px-label", textContent: "Monitor log" });
  const logList = document.createElement("div");
  logList.className = "px-jot-log-list";
  logList.dataset.monitorLog = "1";
  logList.setAttribute("role", "log");
  logList.setAttribute("aria-label", "Monitor log");
  const logActions = document.createElement("div");
  logActions.className = "px-jot-log-actions";
  const addBtn = Object.assign(document.createElement("button"), { type: "button", className: "px-btn", textContent: "Add to notes" });
  addBtn.dataset.monitorLogAdd = "1";
  const copyBtn = Object.assign(document.createElement("button"), { type: "button", className: "px-btn", textContent: "Copy" });
  copyBtn.dataset.monitorLogCopy = "1";
  logActions.append(addBtn, copyBtn);
  logCol.append(logLabel, logList, logActions);
  cols.append(notesCol, logCol);
  wrap.append(cols);
  mount.append(wrap);
  let open = false, lastLog = "";

  function logLines() {
    try { return (log?.() ?? []).filter(Boolean); } catch { return []; }
  }
  function renderLog() {
    if (!open) return;
    const lines = logLines();
    const sig = lines.join("\n");
    if (sig !== lastLog) {
      lastLog = sig;
      logList.textContent = "";
      if (!lines.length) {
        const empty = document.createElement("div");
        empty.className = "px-jot-log-empty";
        empty.textContent = "No monitor events yet.";
        logList.append(empty);
      } else {
        for (const line of lines) {
          const row = document.createElement("div");
          row.className = "px-jot-log-row";
          row.textContent = line;
          logList.append(row);
        }
      }
      addBtn.disabled = copyBtn.disabled = !lines.length;
    }
    logList.scrollTop = logList.scrollHeight;
  }
  function addToNotes() {
    const lines = logLines();
    if (!lines.length) return;
    const kept = area.value.replace(BARE, "").replace(/\n+$/, "");
    area.value = `${kept}${kept ? "\n" : ""}${lines.join("\n")}\n${time()} `;
    area.scrollTop = area.scrollHeight;
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  }
  function copyLog() {
    const lines = logLines();
    if (!lines.length) return;
    try { navigator.clipboard?.writeText(lines.join("\n")); } catch { /* clipboard blocked */ }
  }
  addBtn.addEventListener("click", addToNotes);
  copyBtn.addEventListener("click", copyLog);

  function close() {
    if (!open) return;
    open = false; wrap.style.display = "none"; area.blur(); canvas?.focus();
  }
  function show() {
    open = true;
    wrap.style.display = "block";
    area.value = withNewLine(area.value, time());
    renderLog();
    if (document.pointerLockElement) document.exitPointerLock();
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
    area.scrollTop = area.scrollHeight;
  }
  shut.addEventListener("click", close);
  // Keys typed here must not drive, walk, bag or pause. Releases are let through, so a key held
  // when the pad opened still lets go.
  area.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.code === "Escape") { e.preventDefault(); close(); return; }
    if ((e.code !== "Enter" && e.code !== "NumpadEnter") || e.shiftKey) return;
    e.preventDefault();
    area.setRangeText(`\n${time()} `, area.selectionStart, area.selectionEnd, "end");
    area.scrollTop = area.scrollHeight;
  });

  return {
    get open() { return open; },
    get notes() { return written(area.value); },
    show, close, update: renderLog,
    toggle() { if (open) close(); else show(); },
    dispose: () => wrap.remove(),
  };
}
