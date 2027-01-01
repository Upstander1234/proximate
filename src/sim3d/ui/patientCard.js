// patientCard.js: a small readable patient card over the call view. It shows who the patient is
// and, when the call is to someone the player knows, how they know them (call/knownPatient.js).
const STYLE_ID = "px-patient-card-style";
const CSS = `
.px-patient-card{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:18;width:min(360px,calc(100vw - 28px));box-sizing:border-box;
  padding:8px 11px;border:1px solid #4C5349;border-radius:3px;background:#0e100eeb;color:#E8E6DD;
  font:500 13px/1.4 'IBM Plex Mono',ui-monospace,Menlo,monospace;pointer-events:none;box-shadow:0 4px 18px #0007}
.px-patient-card[hidden]{display:none}
.px-patient-card h4{margin:0 0 3px;font:700 12px/1.1 'Barlow Condensed','Arial Narrow',sans-serif;letter-spacing:.08em;color:#FFD27A}
.px-patient-card .px-patient-name{font-weight:700}
.px-patient-card .px-patient-relation{margin-top:3px;color:#B7C8CF}
@media (max-width:760px){
  .px-patient-card{top:12px;width:calc(100vw - 24px);max-width:420px}
}
`;

function ensureStyle(doc) {
  if (!doc?.head || doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.append(style);
}

export function createPatientCard({ signal, doc = globalThis.document, parent = doc?.body } = {}) {
  if (!doc || !parent) return { update() {}, dispose() {} };
  ensureStyle(doc);
  const el = doc.createElement("div");
  el.className = "px-patient-card";
  el.dataset.patientCard = "";
  el.hidden = true;
  parent.append(el);
  let signature = "";
  function dispose() { el.remove(); }
  signal?.addEventListener("abort", dispose, { once: true });
  function update({ show = false, name = "", age = null, sex = "", relation = "" } = {}) {
    const who = String(name ?? "").trim();
    const details = [who, age != null && age !== "" ? String(age) : "", String(sex ?? "").trim()].filter(Boolean).join(", ");
    const rel = String(relation ?? "").trim();
    const sig = `${show ? 1 : 0}|${details}|${rel}`;
    if (sig === signature) return;
    signature = sig;
    if (!show || !who) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = "";
    el.replaceChildren?.();
    const head = doc.createElement("h4");
    head.textContent = "PATIENT";
    const row = doc.createElement("div");
    row.className = "px-patient-name";
    row.textContent = details;
    el.append(head, row);
    if (rel) {
      const line = doc.createElement("div");
      line.className = "px-patient-relation";
      line.textContent = rel;
      el.append(line);
    }
  }
  return { update, dispose };
}
