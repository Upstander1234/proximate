// referencePanel.js: the read-only protocol and drug cards panel for the 3D call view. The player
// opens it on purpose from their own ring, reads the stored text, and closes it with one key
// (Escape) or one tap (Close). Pure DOM, no Babylon, so a Node check can drive it with a fake
// document if needed.
import { ensureLook, FONT, INK } from "../ui/look.js";
import { protocolCards, drugCards, findCards } from "./cards.js";

export function createReferencePanel({ protocols = {}, drugs = {}, protocolOrder = null, mount = document.body, signal, onClose = () => {} } = {}) {
  ensureLook();
  const all = [...protocolCards(protocols, protocolOrder), ...drugCards(drugs)];
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.referencePanel = "";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "padding:20px 22px;width:min(720px,94vw);max-height:88vh;overflow:auto;box-sizing:border-box";
  scrim.append(panel);
  mount.append(scrim);
  let open = false, selected = all[0]?.id ?? null, query = "";

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const row = (label, value) => {
    const r = el("div");
    r.style.cssText = `display:flex;gap:10px;padding:4px 0;border-bottom:1px solid #ffffff14`;
    const l = el("div", null, label);
    l.style.cssText = `flex:0 0 132px;font:600 12px ${FONT.mono};color:${INK.dim}`;
    const v = el("div", null, value);
    v.style.cssText = `flex:1;font-size:13px;color:${INK.text}`;
    r.append(l, v);
    return r;
  };

  function draw() {
    panel.replaceChildren(el("div", "px-head", "Protocol and drug cards"));
    const intro = el("div", null, "Read-only reference built from the protocol and drug files. It does not open by itself and nothing in a call needs it.");
    intro.style.cssText = `margin:8px 0 12px;color:${INK.dim};font-size:12.5px`;
    panel.append(intro);

    const search = el("input", "px-field");
    search.type = "search";
    search.placeholder = "Search name, route or text";
    search.value = query;
    search.dataset.referenceSearch = "";
    search.style.cssText = "width:100%;box-sizing:border-box;margin-bottom:10px";
    search.oninput = () => { query = search.value; drawList(); };
    panel.append(search);

    const list = el("div");
    list.dataset.referenceList = "";
    list.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 12px";
    const body = el("div");
    body.dataset.referenceCard = "";
    body.style.cssText = "margin:8px 0";
    panel.append(list, body);

    const drawCard = () => {
      body.replaceChildren();
      const card = all.find((c) => c.id === selected && c.kind === (all.find((x) => x.id === selected)?.kind));
      if (!card) { body.append(el("div", null, "No card selected.")); return; }
      const head = el("div", null, card.name);
      head.style.cssText = `font:600 15px ${FONT.body};padding-bottom:6px`;
      body.append(head, row("Type", card.kind === "protocol" ? "Protocol" : "Drug"),
        row("Route", card.route), row("Dose", card.dose),
        row("Indications", card.indications), row("Contraindications", card.contraindications));
      if (card.kind === "protocol") {
        for (const s of card.steps) {
          body.append(row(`Step ${s.id}`, `${s.task} (${s.from}): ${s.note}`));
        }
      }
    };
    const drawList = () => {
      const shown = findCards(all, query);
      list.replaceChildren();
      if (!shown.length) list.append(el("div", null, "No cards match."));
      for (const c of shown) {
        const b = el("button", "px-btn", `${c.kind === "protocol" ? "Protocol" : "Drug"}: ${c.name}`);
        b.type = "button";
        b.dataset.referenceCardId = c.id;
        if (c.id === selected) b.dataset.on = "1";
        b.onclick = () => { selected = c.id; drawList(); drawCard(); };
        list.append(b);
      }
      if (!shown.some((c) => c.id === selected)) selected = shown[0]?.id ?? null;
      drawCard();
    };
    drawList();

    const done = el("button", "px-btn px-go", "Close");
    done.type = "button";
    done.dataset.referenceClose = "";
    done.style.cssText = "margin-top:12px";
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
    get cards() { return all.map((c) => ({ ...c })); },
    show(id = null) {
      if (id) selected = id;
      open = true; query = "";
      draw();
      scrim.style.display = "flex";
      if (document.pointerLockElement) document.exitPointerLock();
    },
    close,
    toggle() { if (open) close(); else this.show(); },
    dispose() { open = false; scrim.remove(); },
  };
}
