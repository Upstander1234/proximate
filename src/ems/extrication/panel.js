// panel.js: the extrication workstation panel, drawn in the shared overlay look
// (sim3d/ui/look.js). It shows each device with its weight, where it is, its current
// state, and the actions the kit offers right now, in plain labels ("Apply head
// blocks", "Draw the vacuum", "Remove straps"). A refused action stays visible with
// its reason and changes nothing.
//
// Pure DOM, no Babylon, so src/scripts/verifyExtricationPanel.mjs can drive it under
// node with a small fake document, the same way verifyBagManifest drives bagPanel.
import { ensureLook, FONT, INK } from "../../sim3d/ui/look.js";
import { DEVICE_IDS, DEVICES } from "./devices.js";

const clock = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function createExtricationPanel({ kit, mount = document.body, signal, onClose = () => {} }) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.extricationPanel = "";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;width:min(560px,94vw);max-height:88vh;overflow:auto;box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);
  let open = false;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  function button(label, run, { disabled = false, id = "" } = {}) {
    const b = el("button", "px-btn", label);
    b.type = "button";
    if (id) b.dataset.extAction = id;
    if (disabled) b.disabled = true;
    b.onclick = () => {
      if (disabled) return;
      run();
      draw();
    };
    return b;
  }
  function draw() {
    panel.replaceChildren(el("div", "px-head", "Extrication equipment"));
    const note = el("div", null, "Carry a device to the patient, set it down, then apply it. Only one support device goes on a patient at a time.");
    note.style.cssText = `margin:8px 0 12px;color:${INK.dim}`;
    panel.append(note);

    const head = el("div", "px-label", "Devices");
    head.style.margin = "0 0 4px";
    panel.append(head);
    for (const id of DEVICE_IDS) {
      const d = DEVICES[id];
      const row = el("div");
      row.dataset.extDevice = id;
      row.style.cssText = `display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:5px 0;border-bottom:1px solid ${INK.rule}`;
      const left = el("span", null, `${d.name} (${d.kg} kg)`);
      const right = el("span", null, kit.status(id));
      right.style.cssText = `font:500 12.5px ${FONT.mono};color:${INK.dim};text-align:right`;
      row.append(left, right);
      panel.append(row);
    }

    const actHead = el("div", "px-label", "Patient actions");
    actHead.style.margin = "14px 0 4px";
    panel.append(actHead);
    const grid = el("div");
    grid.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";
    for (const a of kit.actions()) {
      const label = a.disabled ? `${a.label} (${a.reason})` : a.label;
      grid.append(button(label, a.run, { disabled: !!a.disabled, id: a.id }));
    }
    panel.append(grid);

    const carHead = el("div", "px-label", "Carry");
    carHead.style.margin = "14px 0 4px";
    panel.append(carHead);
    const carry = el("div");
    carry.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";
    for (const a of kit.carryActions()) {
      const label = a.disabled ? `${a.label} (${a.reason})` : a.label;
      carry.append(button(label, a.run, { disabled: !!a.disabled, id: a.id }));
    }
    panel.append(carry);

    if (kit.history.length) {
      const logHead = el("div", "px-label", "Used on this call");
      logHead.style.margin = "14px 0 4px";
      panel.append(logHead);
      for (const e of kit.history.slice(-6)) {
        const line = el("div", null, `${clock(e.t)}  ${e.text}`);
        line.style.cssText = `font:500 12.5px ${FONT.mono};color:${INK.dim};padding:2px 0`;
        panel.append(line);
      }
    }

    const done = el("button", "px-btn px-go", "Done");
    done.type = "button";
    done.dataset.extricationDone = "";
    done.style.cssText = "margin-top:14px;justify-content:center";
    done.onclick = close;
    panel.append(done);
  }
  function close() {
    if (!open) return;
    open = false; scrim.style.display = "none"; onClose();
  }
  addEventListener("keydown", (e) => {
    if (open && e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, { capture: true, signal });

  return {
    get open() { return open; },
    show() {
      open = true;
      draw();
      scrim.style.display = "flex";
      if (document.pointerLockElement) document.exitPointerLock();
    },
    close,
    refresh() { if (open) draw(); },
    dispose() { open = false; scrim.remove(); },
  };
}
