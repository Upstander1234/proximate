// formFields.js: a paper form as DOM fields, built from plain data so another screen (or another
// platform's UI) can read the same field list. Typing in it never drives the truck or walks the
// player. No rules live here.
import { ensureLook, FONT, INK } from "./look.js";

/**
 * fields: [{ id, type: "text"|"area"|"check"|"button"|"heading"|"note", label, value, onPress }]
 * Returns { node, values(), set(id, value), note(id, text) }.
 */
export function createFormFields(fields = []) {
  ensureLook();
  const node = document.createElement("div");
  node.dataset.form = "";
  node.style.cssText = `display:flex;flex-direction:column;gap:8px;margin:0 0 12px;max-height:62vh;overflow:auto;font:14px ${FONT.body};color:${INK.text}`;
  const inputs = new Map(), notes = new Map();
  const mute = (el) => { for (const t of ["keydown", "keyup"]) el.addEventListener(t, (e) => e.stopPropagation()); };
  for (const f of fields) {
    if (f.type === "heading" || f.type === "note") {
      const el = document.createElement("div");
      el.textContent = f.label ?? "";
      el.style.cssText = f.type === "heading" ? `margin-top:6px;border-bottom:1px solid ${INK.rule};font-weight:600` : `color:${INK.dim};white-space:pre-wrap`;
      if (f.id) { el.dataset.formNote = f.id; notes.set(f.id, el); }
      node.append(el);
      continue;
    }
    if (f.type === "button") {
      const b = document.createElement("button");
      b.type = "button"; b.className = "px-btn"; b.textContent = f.label; b.dataset.formButton = f.id;
      b.style.cssText = "width:auto;align-self:flex-start";
      b.onclick = () => f.onPress?.();
      mute(b);
      node.append(b);
      continue;
    }
    const row = document.createElement("label");
    const check = f.type === "check";
    row.style.cssText = check ? "display:flex;gap:8px;align-items:center;cursor:pointer" : "display:flex;flex-direction:column;gap:3px";
    const el = document.createElement(f.type === "area" ? "textarea" : "input");
    el.dataset.formField = f.id;
    if (check) { el.type = "checkbox"; el.checked = !!f.value; }
    else {
      el.value = f.value ?? ""; el.className = "px-field";
      el.style.cssText = `width:100%;box-sizing:border-box;padding:6px 10px;font:15px ${FONT.body}`;
      if (f.type === "area") { el.rows = 4; el.style.resize = "vertical"; }
      else el.type = "text";
    }
    mute(el);
    inputs.set(f.id, el);
    const text = document.createElement("span");
    text.textContent = f.label ?? "";
    if (check) row.append(el, text); else row.append(text, el);
    node.append(row);
  }
  return {
    node,
    values: () => Object.fromEntries([...inputs].map(([id, el]) => [id, el.type === "checkbox" ? el.checked : el.value])),
    set(id, value) { const el = inputs.get(id); if (!el) return; if (el.type === "checkbox") el.checked = !!value; else el.value = value; },
    note(id, text) { const el = notes.get(id); if (el) el.textContent = text; },
  };
}
