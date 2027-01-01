// chartDraftEditor.js: finish an unfinished chart from the between-call screen or from the next
// call's report panel. It reuses the chart's own field list and audit (reportFields.js,
// careReport.js), saves every change to the same draft, and drops the draft when the chart is filed.
import { ensureLook, FONT, INK } from "../ui/look.js";
import { createFormFields } from "../ui/formFields.js";
import { reviewCareReport, reviewLines } from "./careReport.js";
import { reviewFields, withFields, cadLines } from "./reportFields.js";
import { saveDraft, dropDraft, draftNotice } from "./unfinishedChart.js";

export function openChartDraftEditor({ draft, storage = null, mount = document.body, onClose = null } = {}) {
  if (!draft) return null;
  ensureLook();
  const current = {
    ...draft,
    fields: { contact: "", crew: "", signature: "", received: false, ...(draft.fields ?? {}) },
    narrative: String(draft.narrative ?? ""),
    savedAt: Number(draft.savedAt) || Date.now(),
  };
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.chartDraftEditor = "";
  scrim.style.cssText = "z-index:30;padding:16px;box-sizing:border-box";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = `box-sizing:border-box;width:min(640px,94vw);max-height:94vh;overflow:auto;padding:16px 20px 18px;font:14px ${FONT.body};color:${INK.text}`;
  scrim.append(panel);
  mount.append(scrim);
  if (document.pointerLockElement) document.exitPointerLock();

  const title = document.createElement("div");
  title.className = "px-head";
  title.style.cssText = "font-size:22px;margin-bottom:6px";
  title.textContent = "Unfinished chart";
  const notice = document.createElement("div");
  notice.dataset.chartDraftNotice = "";
  notice.style.cssText = `margin:0 0 10px;font:13px/1.45 ${FONT.body};color:${INK.dim}`;
  notice.textContent = draftNotice([current]);
  const body = document.createElement("pre");
  body.style.cssText = `display:none;margin:0 0 12px;font:14px/1.6 ${FONT.body};color:${INK.text};white-space:pre-wrap;max-height:60vh;overflow:auto;background:${INK.bg};border:1px solid ${INK.rule};padding:10px 12px`;
  const formHost = document.createElement("div");
  const entry = document.createElement("textarea");
  entry.dataset.chartDraftEntry = "";
  entry.rows = 7;
  entry.setAttribute("aria-label", "Your report");
  entry.className = "px-field";
  entry.style.cssText = `width:100%;box-sizing:border-box;margin:0 0 10px;padding:10px 12px;font:15px/1.55 ${FONT.body};resize:vertical`;
  entry.value = current.narrative;
  entry.addEventListener("keydown", (e) => e.stopPropagation());
  const row = document.createElement("div");
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end";
  const act = document.createElement("button");
  act.type = "button";
  act.className = "px-btn px-go";
  act.dataset.chartDraftAction = "";
  act.style.cssText = "width:auto;min-width:140px";
  act.textContent = "File it";
  const shut = document.createElement("button");
  shut.type = "button";
  shut.className = "px-btn px-quiet";
  shut.dataset.chartDraftClose = "";
  shut.style.cssText = "width:auto;min-width:100px";
  shut.textContent = "Close";
  row.append(act, shut);

  const form = createFormFields([
    { type: "heading", label: "From dispatch" },
    { type: "note", id: "cad", label: cadLines(current.cad, current.startHour).join("\n") },
    { id: "contact", type: "text", label: "Patient contact time", value: current.fields.contact },
    { id: "crew", type: "text", label: "Crew on this call", value: current.fields.crew },
    { id: "signature", type: "text", label: "Your signature", value: current.fields.signature },
    ...(current.transported ? [
      { type: "note", id: "received", label: current.fields.received ? "Received by: signed, the hospital emergency department" : "Received by: not signed" },
      { id: "receive", type: "button", label: "Get the receiving signature", onPress: () => {
        current.fields.received = true;
        form.note("received", "Received by: signed, the hospital emergency department");
        sync();
      } },
    ] : []),
    { type: "heading", label: "Narrative" },
  ]);
  form.node.style.maxHeight = "none";
  formHost.append(form.node);
  panel.append(title, notice, body, formHost, entry, row);

  let closed = false;
  const sync = () => {
    if (closed) return;
    current.narrative = entry.value;
    Object.assign(current.fields, form.values());
    current.savedAt = Date.now();
    saveDraft(storage, current);
  };
  const close = (result = null) => {
    if (closed) return;
    closed = true;
    scrim.remove();
    onClose?.(result);
  };
  const file = () => {
    sync();
    const read = reviewCareReport(current.narrative, current.record ?? {});
    const faults = reviewFields(current.fields, {
      contact: current.truth?.contact ?? null,
      partner: current.truth?.partner ?? null,
      transported: !!current.transported,
      startHour: current.startHour ?? 12,
    });
    const review = withFields(read, faults);
    dropDraft(storage, current.id);
    const signed = `Patient contact ${String(current.fields.contact ?? "").trim() || "not written"}. `
      + `Crew: ${String(current.fields.crew ?? "").trim() || "not listed"}. `
      + `Signed: ${String(current.fields.signature ?? "").trim() || "no"}.`;
    title.textContent = "Chart review";
    notice.textContent = draftNotice([current]).replace("is still open", "is filed") || "The open chart is filed.";
    formHost.style.display = "none";
    entry.style.display = "none";
    body.style.display = "block";
    body.textContent = `${cadLines(current.cad, current.startHour).join("\n")}\n${signed}\n\n${current.narrative}\n\n${reviewLines(review).join("\n")}`;
    shut.style.display = "none";
    act.textContent = "Close";
    act.onclick = () => close(review);
  };
  act.onclick = file;
  shut.onclick = () => { sync(); close(null); };
  entry.addEventListener("input", sync);
  form.node.addEventListener("input", sync);
  form.node.addEventListener("change", sync);
  saveDraft(storage, current);
  return { close, get draft() { return current; } };
}
