// refusalPrompt.js: the patient's own words when they refuse one treatment (W239), with one button
// to confirm their choice. Plain DOM in the shared overlay look.
import { ensureLook, FONT, INK } from "./look.js";

export function createTreatmentRefusalPrompt({ mount = document.body, signal = null } = {}) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.refusalPrompt = "";
  scrim.style.cssText = "display:none;z-index:30";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;min-width:min(360px,92vw);max-width:min(520px,92vw);box-sizing:border-box";
  const head = document.createElement("div");
  head.className = "px-head";
  head.textContent = "Patient refusal";
  const quote = document.createElement("div");
  quote.dataset.refusalText = "";
  quote.style.cssText = `margin:8px 0 10px;font:600 17px/1.45 ${FONT.body};color:${INK.text}`;
  const info = document.createElement("div");
  info.dataset.refusalInfo = "";
  info.style.cssText = `margin:0 0 14px;font:14px/1.45 ${FONT.body};color:${INK.dim}`;
  const row = document.createElement("div");
  row.style.cssText = "display:flex;flex-direction:column;gap:8px";
  const confirm = document.createElement("button");
  confirm.type = "button"; confirm.className = "px-btn px-go"; confirm.dataset.refusalAction = "confirm";
  confirm.textContent = "Confirm the refusal";
  const back = document.createElement("button");
  back.type = "button"; back.className = "px-btn"; back.dataset.refusalAction = "cancel";
  back.textContent = "Back";
  row.append(confirm, back);
  panel.append(head, quote, info, row);
  scrim.append(panel);
  mount.append(scrim);

  let current = null;
  function close() { scrim.style.display = "none"; current = null; }
  function ask({ line, label = "that treatment", onConfirm } = {}) {
    current = { onConfirm };
    quote.textContent = `PATIENT: "${line}"`;
    info.textContent = `The patient refuses ${label}. Confirm their choice for the record.`;
    scrim.style.display = "flex";
    if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock();
  }
  confirm.onclick = () => { const c = current; close(); c?.onConfirm?.(); };
  back.onclick = close;
  signal?.addEventListener?.("abort", () => scrim.remove(), { once: true });

  return {
    ask, close,
    get open() { return scrim.style.display === "flex"; },
    refs: { scrim, quote, info, confirm, back },
    dispose() { scrim.remove(); },
  };
}
