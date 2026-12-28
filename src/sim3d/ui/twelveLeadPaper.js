// twelveLeadPaper.js: the printed 12-lead held up in front of the player, over the 3D call. The
// paper itself is the 2D game's (components/TwelveLeadPrint.jsx), so both games read the same
// tracing and the same self-check. Escape or Discard puts it down; the game's keys wait meanwhile.
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import TwelveLeadPrint from "../../components/TwelveLeadPrint.jsx";

export function createTwelveLeadPaper({ signal, onClose = null }) {
  let el = null, root = null;
  const open = () => !!el;
  function close() {
    if (!el) return;
    const [r, box] = [root, el];
    el = root = null;
    // Not while React is still handling the click that asked for this.
    setTimeout(() => { r.unmount(); box.remove(); }, 0);
    onClose?.();
  }
  function show(snap) {
    close();
    el = document.createElement("div");
    el.dataset.twelveLeadPaper = "";
    el.style.cssText = "position:fixed;inset:0;z-index:50;overflow:auto;background:rgba(8,10,12,.72);padding:12px;box-sizing:border-box;font-family:system-ui,sans-serif;";
    const sheet = document.createElement("div");
    sheet.style.cssText = "max-width:1100px;margin:0 auto;";
    el.appendChild(sheet);
    document.body.appendChild(el);
    root = createRoot(sheet);
    root.render(createElement(TwelveLeadPrint, { snap, onClose: close }));
    if (document.pointerLockElement) document.exitPointerLock();
  }
  const inPaper = (e) => !!el && e.target instanceof Node && el.contains(e.target);
  addEventListener("keydown", (e) => {
    if (!el) return;
    e.stopImmediatePropagation();
    if (e.code === "Escape") { e.preventDefault(); if (!e.repeat) close(); }
  }, { capture: true, signal });
  for (const type of ["mousedown", "mouseup", "click", "contextmenu"]) {
    addEventListener(type, (e) => { if (el && !inPaper(e)) e.stopImmediatePropagation(); }, { capture: true, signal });
  }
  return { show, close, get open() { return open(); }, dispose() { close(); } };
}
