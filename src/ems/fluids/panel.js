// panel.js: the IV fluid line workstation panel, drawn in the shared overlay look
// (sim3d/ui/look.js). It shows the fluid bags, tubing and pressure bag with their weight and
// where they are, the live state of the line, and the actions the kit offers right now in
// plain labels ("Squeeze and release the drip chamber", "Clear the bubbles", "Open the roller
// clamp"). The drip is set from a count of drops the player watched in 15 seconds. A refused
// action stays visible with its reason and changes nothing.
//
// Pure DOM, no Babylon, so src/scripts/verifyFluidsPanel.mjs can drive it under node with a
// small fake document, the same way verifyExtricationPanel drives the extrication panel.
import { ensureLook, FONT, INK } from "../../sim3d/ui/look.js";
import { truckFluids } from "./devices.js";

const clock = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function createFluidPanel({ kit, mount = document.body, signal, onClose = () => {} }) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.fluidPanel = "";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;width:min(600px,94vw);max-height:88vh;overflow:auto;box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);
  let open = false;
  let dropsCount = 0;
  const SECONDS = 15;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  function button(label, run, { disabled = false, id = "", data = "fluidAction" } = {}) {
    const b = el("button", "px-btn", label);
    b.type = "button";
    if (id) b.dataset[data] = id;
    if (disabled) b.disabled = true;
    b.onclick = () => {
      if (disabled) return;
      run();
      draw();
    };
    return b;
  }
  function line(text) {
    const n = el("div", null, text);
    n.style.cssText = `font:500 12.5px ${FONT.mono};color:${INK.dim};padding:2px 0`;
    return n;
  }
  function draw() {
    panel.replaceChildren(el("div", "px-head", "IV fluid line"));
    const note = el("div", null, "Spike a bag, squeeze and release the drip chamber, prime the line and clear the bubbles, hang the bag, attach the line, then set the drip from the drops you count.");
    note.style.cssText = `margin:8px 0 12px;color:${INK.dim}`;
    panel.append(note);

    const stockHead = el("div", "px-label", "Fluid bags and tubing on the truck");
    stockHead.style.margin = "0 0 4px";
    panel.append(stockHead);
    for (const f of truckFluids()) {
      const row = el("div");
      row.dataset.fluidItem = f.id;
      row.style.cssText = `display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:5px 0;border-bottom:1px solid ${INK.rule}`;
      const left = el("span", null, `${f.name} (${f.kg} kg)`);
      const right = el("span", null, kit.itemStatus(f.id));
      right.style.cssText = `font:500 12.5px ${FONT.mono};color:${INK.dim};text-align:right`;
      row.append(left, right);
      panel.append(row);
    }

    const stateHead = el("div", "px-label", "Line state");
    stateHead.style.margin = "14px 0 4px";
    panel.append(stateHead);
    for (const part of ["bag", "line", "pressure"]) {
      const row = line(kit.status(part));
      row.dataset.fluidState = part;
      panel.append(row);
    }

    const actHead = el("div", "px-label", "Actions");
    actHead.style.margin = "14px 0 4px";
    panel.append(actHead);
    const grid = el("div");
    grid.style.cssText = "display:flex;flex-wrap:wrap;gap:6px";
    for (const a of kit.actions()) {
      const label = a.disabled ? `${a.label} (${a.reason})` : a.label;
      grid.append(button(label, a.run, { disabled: !!a.disabled, id: a.id }));
    }
    panel.append(grid);

    const dripHead = el("div", "px-label", "Drip");
    dripHead.style.margin = "14px 0 4px";
    panel.append(dripHead);
    const dripRow = el("div");
    dripRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px";
    dripRow.append(button("-", () => { dropsCount = Math.max(0, dropsCount - 1); }, { id: "drops_less", data: "fluidDrip" }));
    const seen = el("span", null, `Drops counted in ${SECONDS} seconds: ${dropsCount}`);
    seen.dataset.fluidDrops = "";
    seen.style.cssText = `min-width:210px;text-align:center;font:600 13px ${FONT.mono}`;
    dripRow.append(seen);
    dripRow.append(button("+", () => { dropsCount += 1; }, { id: "drops_more", data: "fluidDrip" }));
    const ready = kit.canSetDrip();
    const setLabel = ready.ok ? "Set the drip" : `Set the drip (${ready.why})`;
    dripRow.append(button(setLabel, () => { kit.countDrops({ drops: dropsCount, seconds: SECONDS }); }, { disabled: !ready.ok, id: "drip_set", data: "fluidDrip" }));
    panel.append(dripRow);

    if (kit.history.length) {
      const logHead = el("div", "px-label", "Used on this call");
      logHead.style.margin = "14px 0 4px";
      panel.append(logHead);
      for (const e of kit.history.slice(-6)) panel.append(line(`${clock(e.t)}  ${e.text}`));
    }

    const done = el("button", "px-btn px-go", "Done");
    done.type = "button";
    done.dataset.fluidsDone = "";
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
