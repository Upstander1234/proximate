// overlayHost.js: the 2D game's own screens shown over a 3D view. The screens run in a frame of
// this same app (`?embed=...`, RootApp.jsx), so they keep their own layout on a phone or a computer
// and their keys never reach the 3D game. A button (and the K key) opens and closes it; the frame
// keeps running while it is closed. Any 3D mode can use it: give it the address to show.
//
//   const host = createOverlayHost({ url, label, onMessage, onClose });
//   host.open(); host.close(); host.frame.contentWindow; host.dispose();

/** The address of an embedded 2D screen of this app. */
export function embedUrl(params) {
  return `${location.pathname}?${new URLSearchParams(params)}`;
}

export function createOverlayHost({ url, label = "Controls", onMessage = null, onClose = null, parent = document.body }) {
  const ac = new AbortController();
  const panel = document.createElement("div");
  panel.dataset.overlayPanel = "1";
  panel.style.cssText = "position:fixed;top:0;right:0;bottom:0;width:min(560px,100vw);z-index:60;display:flex;flex-direction:column;background:#0E100E;border-left:1px solid #2d3a40;visibility:hidden";
  const bar = document.createElement("div");
  bar.style.cssText = "display:flex;justify-content:flex-end;padding:6px";
  const button = (text) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = text;
    b.style.cssText = "min-height:40px;padding:8px 14px;font:600 14px system-ui,sans-serif;color:#E8E6DD;background:#1c2a33;border:1px solid #3b5562;border-radius:8px;cursor:pointer";
    return b;
  };
  const shut = button("Back to the scene");
  const frame = document.createElement("iframe");
  frame.title = label;
  frame.src = url;
  frame.style.cssText = "flex:1;width:100%;border:0";
  bar.append(shut);
  panel.append(bar, frame);
  const toggle = button(`${label} (K)`);
  toggle.dataset.overlayToggle = "1";
  // Top right, under the weather box and the bodycam stamp, clear of the top left scene controls.
  toggle.style.cssText += ";position:fixed;right:12px;left:auto;transform:none;top:calc(108px + env(safe-area-inset-top, 0px));z-index:59;white-space:nowrap";
  parent.append(toggle, panel);

  let open = false;
  const set = (v) => {
    if (open === v) return;
    open = v;
    panel.style.visibility = v ? "visible" : "hidden";
    if (v) { document.exitPointerLock?.(); frame.focus(); }
    else { frame.blur(); window.focus(); onClose?.(); }
  };
  toggle.addEventListener("click", () => set(true), { signal: ac.signal });
  shut.addEventListener("click", () => set(false), { signal: ac.signal });
  const onKey = (e) => {
    if (e.code !== "KeyK" || e.repeat || e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    e.preventDefault(); set(!open);
  };
  addEventListener("keydown", onKey, { signal: ac.signal });
  // The same key closes it from inside the frame.
  frame.addEventListener("load", () => frame.contentWindow?.addEventListener("keydown", onKey), { signal: ac.signal });
  addEventListener("message", (e) => {
    if (e.origin === location.origin && e.source === frame.contentWindow) onMessage?.(e.data);
  }, { signal: ac.signal });

  return {
    frame,
    open: () => set(true),
    close: () => set(false),
    get isOpen() { return open; },
    dispose() { ac.abort(); toggle.remove(); panel.remove(); },
  };
}
