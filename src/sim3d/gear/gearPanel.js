// gearPanel.js: the car computer's call and unit board over the 3D call view. Opened on purpose
// from the car computer's own action, closed with Escape or Close. Pure DOM, no Babylon.
import { ensureLook, FONT, INK } from "../ui/look.js";

export function createGearBoardPanel({ mount = document.body, signal, onClose = () => {} } = {}) {
  ensureLook();
  const scrim = document.createElement("div");
  scrim.className = "px-scrim";
  scrim.dataset.gearBoard = "";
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
  const line = (text) => {
    const n = el("div", null, text);
    n.style.cssText = `font:500 12.5px ${FONT.mono};color:${INK.dim};padding:2px 0`;
    return n;
  };

  function draw(board) {
    panel.replaceChildren(el("div", "px-head", "Car computer"));
    const intro = el("div", null, "The call card and the unit board on the car computer.");
    intro.style.cssText = `margin:8px 0 10px;color:${INK.dim};font-size:12.5px`;
    panel.append(intro);
    const callHead = el("div", "px-label", "Call");
    callHead.style.cssText = "margin:10px 0 4px";
    panel.append(callHead);
    for (const l of board?.callLines ?? []) panel.append(line(l));
    const unitHead = el("div", "px-label", "Units");
    unitHead.style.cssText = "margin:14px 0 4px";
    panel.append(unitHead);
    for (const l of board?.unitLines ?? []) panel.append(line(l));
    const done = el("button", "px-btn px-go", "Close");
    done.type = "button";
    done.dataset.gearBoardClose = "";
    done.style.cssText = "margin-top:14px";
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
    show(board) {
      open = true; draw(board);
      scrim.style.display = "flex";
      if (document.pointerLockElement) document.exitPointerLock();
    },
    close,
    dispose() { open = false; scrim.remove(); },
  };
}
