// patientAnswerPrompt.js: the patient's own question when they are scared, and four short answers.
// Plain DOM in the shared overlay look. The choice is the player's; this only shows it and passes
// the picked id back.
import { ensureLook, FONT, INK } from "./look.js";

export function createPatientAnswerPrompt({ mount = document.body, signal = null } = {}) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.patientPrompt = "";
  scrim.style.cssText = "display:none;z-index:30";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;min-width:min(360px,92vw);max-width:min(500px,92vw);box-sizing:border-box";
  const head = document.createElement("div");
  head.className = "px-head";
  head.textContent = "A frightened patient";
  const quote = document.createElement("div");
  quote.dataset.patientPromptText = "";
  quote.style.cssText = `margin:8px 0 14px;font:600 17px/1.45 ${FONT.body};color:${INK.text}`;
  const row = document.createElement("div");
  row.style.cssText = "display:flex;flex-direction:column;gap:8px";
  const buttons = new Map();
  panel.append(head, quote, row);
  scrim.append(panel);
  mount.append(scrim);

  let current = null;
  function close() {
    if (scrim.style.display === "none") return;
    scrim.style.display = "none"; current = null;
    if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock();
  }
  function ask({ line, choices = [], onAnswer } = {}) {
    current = { onAnswer };
    quote.textContent = `PATIENT: "${line}"`;
    row.textContent = "";
    buttons.clear();
    for (const c of choices) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "px-btn" + (c.id === "reassure" ? " px-go" : "");
      b.dataset.patientAnswer = c.id;
      b.textContent = c.label;
      b.onclick = () => {
        const cb = current?.onAnswer;
        close();
        cb?.(c.id);
      };
      buttons.set(c.id, b);
      row.append(b);
    }
    scrim.style.display = "flex";
    if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock();
  }
  const onKey = (e) => { if (scrim.style.display === "flex" && e.code === "Escape") { e.preventDefault(); close(); } };
  if (typeof addEventListener === "function") addEventListener("keydown", onKey, { capture: true, signal });
  signal?.addEventListener?.("abort", () => scrim.remove(), { once: true });

  return {
    ask, close,
    get open() { return scrim.style.display === "flex"; },
    refs: { scrim, quote, row, buttons },
    dispose() { scrim.remove(); if (typeof removeEventListener === "function") removeEventListener("keydown", onKey, { capture: true }); },
  };
}
