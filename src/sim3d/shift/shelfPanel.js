// shelfPanel.js: the station's supply shelves, where the bags are stocked for the shift. The 2D
// loadout screen's limited items in the 3D overlay look (ui/look.js): off, the bags never run out;
// on, each supply has a count in the bags and a spare on the truck. The rules are ./shiftSetup.js.
import { ensureLook, FONT, INK } from "../ui/look.js";
import { SHELF_ITEMS, itemName, capacity, loadoutFor, stockFor, packItem } from "./shiftSetup.js";
import { SUPPLY_ITEMS, LINEN_LABELS, supplyName, supplyLines } from "./rigSupply.js";
import { truckEquipment } from "../../ems/extrication/devices.js";
import { truckFluids } from "../../ems/fluids/devices.js";

export function createShelfPanel({ setup, signal, mount = document.body, onClose = () => {}, paper = null, supply = null }) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.shelfPanel = "";         // the automated checks find it by this
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;width:min(520px,92vw);max-height:88vh;overflow:auto;box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);
  let open = false;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function button(label, run, { quiet = false, disabled = false, id } = {}) {
    const b = el("button", `px-btn${quiet ? " px-quiet" : ""}`, label);
    b.type = "button"; b.disabled = disabled; b.dataset.shelf = id;
    b.style.cssText = "width:auto;justify-content:center;min-width:40px";
    b.onclick = () => { run(); draw(); };
    return b;
  }
  function stepper(pool, id, now) {
    const box = el("div");
    box.style.cssText = "display:flex;align-items:center;gap:6px;justify-content:center";
    const set = (n) => setup.set(packItem(setup.get(), pool, id, n));
    const n = el("span", null, String(now));
    n.style.cssText = `min-width:22px;text-align:center;font:600 16px ${FONT.mono}`;
    box.append(button("-", () => set(now - 1), { disabled: now <= 0, id: `${pool}-${id}-less` }), n,
      button("+", () => set(now + 1), { disabled: now >= capacity(setup.get(), id), id: `${pool}-${id}-more` }));
    return box;
  }
  function draw() {
    const s = setup.get(), full = loadoutFor(s), left = stockFor(s);
    panel.replaceChildren(el("div", "px-head", "Supply shelves"));
    panel.append(button(s.limited ? "Limited supplies: on" : "Limited supplies: off", () => setup.set({ limited: !s.limited }), { id: "limited" }));
    const note = el("div", null, s.limited ? "What you use comes out of your bags. The truck's spares refill them."
      : "Your bags never run out.");
    note.style.cssText = `margin:8px 0 12px;color:${INK.dim}`;
    panel.append(note);
    if (s.limited) {
      const grid = el("div");
      grid.style.cssText = "display:grid;grid-template-columns:1fr auto auto;gap:6px 14px;align-items:center;margin-bottom:12px";
      const head = (t) => { const h = el("div", "px-label", t); h.style.textAlign = "center"; return h; };
      grid.append(el("div"), head("In your bags"), head("Spare on the truck"));
      // Above the certification there is nothing on the shelf to take.
      for (const id of SHELF_ITEMS.filter((k) => capacity(s, k) > 0)) {
        grid.append(el("div", null, itemName(id)), stepper("bags", id, full.bags[id]), stepper("truck", id, full.truck[id]));
      }
      panel.append(grid);
      const short = SHELF_ITEMS.some((id) => left.bags[id] < full.bags[id] || left.truck[id] < full.truck[id]);
      panel.append(button(short ? "Restock from the shelves" : "Fully stocked", () => setup.set({ stock: undefined }), { disabled: !short, id: "restock" }));
    }
    const done = button("Done", () => {}, { id: "done" });
    // W327: the stretcher linen and the truck's stock count, with the station cupboard actions.
    if (supply) {
      const sp = supply.get();
      const spHead = el("div", "px-label", "Cot linen and truck stock");
      spHead.style.margin = "12px 0 2px";
      panel.append(spHead);
      const linenLine = el("div", null, LINEN_LABELS[sp.linen] ?? LINEN_LABELS.clean);
      linenLine.dataset.shelfLinen = sp.linen;
      linenLine.style.cssText = `margin-bottom:6px;color:${INK.dim}`;
      panel.append(linenLine);
      const linenRow = el("div");
      linenRow.style.cssText = "display:flex;gap:6px;margin-bottom:8px";
      const strip = button("Strip the linen", () => supply.strip(), { disabled: sp.linen !== "used", id: "strip-linen" });
      strip.dataset.supplyAction = "strip";
      const replace = button("Put fresh linen on the cot", () => supply.replace(), { disabled: sp.linen !== "stripped", id: "replace-linen" });
      replace.dataset.supplyAction = "replace";
      linenRow.append(strip, replace);
      panel.append(linenRow);
      for (const item of SUPPLY_ITEMS) {
        const n = sp.stock?.[item.id] ?? 0;
        const row = el("div");
        row.dataset.supplyRow = item.id;
        row.style.cssText = `display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;color:${INK.dim}`;
        const label = el("span", null, `${item.name}: ${n} of ${item.capacity}`);
        const b = button(n >= item.capacity ? `${item.name} full` : `Restock ${supplyName(item.id).toLowerCase()}`,
          () => supply.restock(item.id), { disabled: n >= item.capacity, id: `restock-${item.id}` });
        b.dataset.supplyAction = `restock-${item.id}`;
        row.append(label, b);
        panel.append(row);
      }
      const anyLow = SUPPLY_ITEMS.some((it) => (sp.stock?.[it.id] ?? 0) < it.capacity);
      const all = button(anyLow ? "Restock the truck from the cupboard" : "Truck stock is full",
        () => supply.restockAll(), { disabled: !anyLow, id: "restock-all" });
      all.dataset.supplyAction = "restock-all";
      all.dataset.supplyLines = supplyLines(sp).join(" | ");
      panel.append(all);
    }
    // The ambulance's extrication equipment (ems/extrication/devices.js) is stocked on the truck.
    const eqHead = el("div", "px-label", "Extrication equipment on the truck");
    eqHead.style.margin = "12px 0 2px";
    panel.append(eqHead);
    const eqLine = el("div", null, truckEquipment().map((e) => `${e.name} (${e.kg} kg)`).join(", ") + ".");
    eqLine.dataset.shelfEquipment = "";
    eqLine.style.cssText = `margin-bottom:10px;color:${INK.dim}`;
    panel.append(eqLine);
    // The IV fluid bags, tubing and pressure bag (ems/fluids/devices.js) are stocked on the truck.
    const flHead = el("div", "px-label", "IV fluids on the truck");
    flHead.style.margin = "12px 0 2px";
    panel.append(flHead);
    const flLine = el("div", null, truckFluids().map((f) => `${f.name} (${f.kg} kg)`).join(", ") + ".");
    flLine.dataset.shelfFluids = "";
    flLine.style.cssText = `margin-bottom:10px;color:${INK.dim}`;
    panel.append(flLine);
    if (paper) {
      const ps = paper.status();
      const pHead = el("div", "px-label", "Monitor printer paper");
      pHead.style.margin = "12px 0 2px";
      panel.append(pHead);
      const pLine = el("div", null, ps.text);
      pLine.dataset.shelfPaper = "";
      pLine.style.cssText = `margin-bottom:6px;color:${INK.dim}`;
      panel.append(pLine);
      panel.append(button(ps.sheets >= ps.capacity ? "Printer paper full" : "Restock printer paper",
        () => paper.restockFull(), { disabled: ps.sheets >= ps.capacity, id: "restock-paper" }));
    }
    done.classList.add("px-go");
    done.onclick = close;
    done.style.cssText = "margin-top:8px;justify-content:center";
    panel.append(done);
  }
  function close() {
    if (!open) return;
    open = false; scrim.style.display = "none"; onClose();
  }
  // Escape closes this and not the game: taken before the pause menu sees it.
  addEventListener("keydown", (e) => { if (open && e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); } },
    { capture: true, signal });

  return {
    get open() { return open; },
    show() { open = true; draw(); scrim.style.display = "flex"; if (document.pointerLockElement) document.exitPointerLock(); },
    close,
    dispose() { open = false; scrim.remove(); },
  };
}
