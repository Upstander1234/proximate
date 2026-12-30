// cleanView.js: one key takes everything off the screen but the 3D views, for clean screenshots
// and clips, and puts it back. The pause menu stays usable.

export const CLEAN_KEY = "KeyZ";
const ATTR = "data-clean-view";
// visibility, not display: nothing moves or resizes, and a child can still be shown. Babylon marks
// every canvas it draws into with data-engine; the minimap and other flat canvases have none.
const CSS = `
html[${ATTR}] body * { visibility: hidden !important; }
html[${ATTR}] canvas[data-engine], html[${ATTR}] [data-pause-menu], html[${ATTR}] [data-pause-menu] * { visibility: visible !important; }
`;

/** Bind the key until `signal` aborts, which also brings the overlay back. */
export function bindCleanView({ signal, win = globalThis, doc = globalThis.document }) {
  const style = doc.createElement("style");
  style.textContent = CSS;
  doc.head.append(style);
  const root = doc.documentElement;
  const show = () => root.removeAttribute(ATTR);
  win.addEventListener("keydown", (e) => {
    if (e.code !== CLEAN_KEY || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (root.hasAttribute(ATTR)) show();
    else root.setAttribute(ATTR, "");
  }, { signal });
  signal.addEventListener("abort", () => { show(); style.remove(); });
}
