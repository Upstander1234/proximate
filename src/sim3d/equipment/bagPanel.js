// bagPanel.js: look inside one of the crew's bags. Opened from the bag on the interaction ring
// (game/call3d.js), and drawn in the shared overlay look (ui/look.js). It only reports: what the
// bag holds, and while limited supplies are on, how many are left in it and how many spares are on
// the truck. The counts are ./bagManifest.js's, the same stockFor() the patient menu is gated on,
// so what the panel says and what can be used agree.
import { ensureLook, FONT, INK } from "../ui/look.js";
import { bagManifest } from "./bagManifest.js";
import { playHand } from "../audio/handSounds.js";

/** The status line for one supply row, and whether it is worth a warning color. */
export function supplyStatus(s) {
  if (!s.allowed) return { text: "Not carried at your certification", out: false };
  if (!s.counted) return { text: "Stocked", out: false };
  const spare = s.spare ? `truck has ${s.spare}` : "none on the truck";
  if (s.out) return { text: `None left, ${spare}`, out: true };
  return { text: `${s.inBag} in the bag, ${spare}`, out: false };
}

export function createBagPanel({ setup, signal, mount = document.body, onClose = () => {} }) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.bagPanel = "";         // the automated checks find it by this
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;width:min(480px,92vw);max-height:88vh;overflow:auto;box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);
  let open = false, kind = null;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function row(name, status, out = false) {
    const r = el("div");
    r.style.cssText = `display:flex;justify-content:space-between;align-items:baseline;gap:14px;padding:5px 0;border-bottom:1px solid ${INK.rule}`;
    r.append(el("span", null, name));
    const s = el("span", null, status);
    s.style.cssText = `font:500 12.5px ${FONT.mono};color:${out ? INK.amber : INK.dim};text-align:right`;
    r.append(s);
    return r;
  }
  function draw() {
    const m = bagManifest(kind, setup.get());
    panel.replaceChildren(el("div", "px-head", m.name));
    const carry = m.carry === "back" ? "Carried on your back" : m.carry === "hand" ? "Carried in one hand" : "";
    if (carry) panel.append(el("div", "px-label", carry));
    const gear = el("div", null, `Gear: ${m.gear.join(", ")}.`);
    gear.style.cssText = `margin:8px 0 12px;color:${INK.dim}`;
    panel.append(gear);
    // The ambulance's extrication equipment (ems/extrication/devices.js) rides beside the bags.
    const equip = el("div", null, `Equipment on the truck: ${m.equipment.map((e) => `${e.name} (${e.kg} kg)`).join(", ")}.`);
    equip.dataset.bagEquipment = "";
    equip.style.cssText = `margin:0 0 8px;color:${INK.dim}`;
    panel.append(equip);
    // The IV fluid bags, tubing and pressure bag (ems/fluids/devices.js) ride with the bags.
    const fluids = el("div", null, `IV fluids on the truck: ${m.fluids.map((f) => `${f.name} (${f.kg} kg)`).join(", ")}.`);
    fluids.dataset.bagFluids = "";
    fluids.style.cssText = `margin:0 0 12px;color:${INK.dim}`;
    panel.append(fluids);
    const head = el("div", "px-label", "Supplies");
    head.style.margin = "0 0 2px";
    panel.append(head);
    if (!m.limited) {
      const note = el("div", null, "Limited supplies are off. Nothing in the bags runs out.");
      note.style.cssText = `margin-bottom:6px;color:${INK.dim}`;
      panel.append(note);
    }
    for (const s of m.supplies) {
      const st = supplyStatus(s);
      panel.append(row(s.name, st.text, st.out));
    }
    if (!m.supplies.length) {
      const none = el("div", null, "Nothing in this bag runs out.");
      none.style.cssText = `padding:5px 0;color:${INK.dim}`;
      panel.append(none);
    }
    const done = el("button", "px-btn px-go", "Done");
    done.type = "button";
    done.dataset.bagDone = "";
    done.style.cssText = "margin-top:12px;justify-content:center";
    done.onclick = close;
    panel.append(done);
  }
  function close() {
    if (!open) return;
    open = false; scrim.style.display = "none"; playHand("zipper", 0.8); onClose();
  }
  // Escape closes this and not the game: taken before the pause menu sees it.
  addEventListener("keydown", (e) => { if (open && e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); } },
    { capture: true, signal });

  return {
    get open() { return open; },
    /** Which bag is being looked into while the panel is open, or null. */
    get kind() { return open ? kind : null; },
    show(k) {
      kind = k;
      open = true;
      playHand("zipper");
      draw();
      scrim.style.display = "flex";
      if (document.pointerLockElement) document.exitPointerLock();
    },
    close,
    /** Redraw for checks and for a change of stock while it is open. */
    refresh() { if (open) draw(); },
    dispose() { open = false; scrim.remove(); },
  };
}
