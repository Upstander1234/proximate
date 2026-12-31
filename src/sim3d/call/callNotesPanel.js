// callNotesPanel.js: the readable MDT call card over the cab view. The cab's screen mesh
// carries the same address and caller lines (call/sliceCall.js); this DOM card keeps them
// readable at phone width (432 px) without changing the 3D screen texture.
const STYLE_ID = "px-call-notes-style";
const CSS = `
.px-call-notes{position:fixed;top:12px;right:14px;z-index:19;width:min(320px,calc(100vw - 28px));box-sizing:border-box;
  padding:9px 11px;border:1px solid #4C5349;border-radius:3px;background:#0e100eeb;color:#E8E6DD;
  font:500 13px/1.4 'IBM Plex Mono',ui-monospace,Menlo,monospace;pointer-events:none;box-shadow:0 4px 18px #0007}
.px-call-notes[hidden]{display:none}
.px-call-notes h4{margin:0 0 5px;font:700 16px/1.15 'Barlow Condensed','Arial Narrow',sans-serif;color:#FFD27A}
.px-call-notes .px-call-note{padding-left:10px;position:relative;overflow-wrap:anywhere}
.px-call-notes .px-call-note::before{content:"-";position:absolute;left:0;color:#9CC3CF}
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
  let signature = "";
  function dispose() { el.remove(); }
  signal?.addEventListener("abort", dispose, { once: true });
  function update({ show = false, address = "", lines = [] } = {}) {
    const list = (lines ?? []).filter(Boolean);
    const sig = `${show ? 1 : 0}|${address}|${list.join("|")}`;
    if (sig === signature) return;
    signature = sig;
    if (!show) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = "";
    const head = doc.createElement("h4");
    head.textContent = String(address ?? "").toUpperCase();
    el.append(head);
    for (const line of list) {
      const row = doc.createElement("div");
      row.className = "px-call-note";
      row.textContent = line;
      el.append(row);
    }
  }
  return { update, dispose };
}
