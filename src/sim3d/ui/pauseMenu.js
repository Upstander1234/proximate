// pauseMenu.js: Escape pauses the call and offers settings or leaving.
import { settingsRows } from "./settings.js";
import { aiRows } from "./aiSettings.js";

const KEY = "proximate3d.renderDistance";
export const RENDER_DISTANCES = [150, 300, 600, 1200]; // m
const DEFAULT_M = 600;

const load = () => {
  try { const v = Number(localStorage.getItem(KEY)); return RENDER_DISTANCES.includes(v) ? v : DEFAULT_M; } catch { return DEFAULT_M; }
};

export function createPauseMenu({ settings, ai, signal, onLeave, onPause, onDistance }) {
  let distance = load(), open = false;
  const el = document.createElement("div");
  el.dataset.pauseMenu = "1";
  el.style.cssText = "position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:#0009;z-index:100;font:15px system-ui,sans-serif;color:#dfe9ec";
  const panel = document.createElement("div");
  panel.style.cssText = "display:flex;flex-direction:column;gap:10px;min-width:360px;max-height:90vh;overflow:auto;padding:22px;border-radius:8px;background:#13202a;border:1px solid #3b5562";
  el.appendChild(panel);
  document.body.appendChild(el);

  const button = (text, run, on = false) => {
    const b = document.createElement("button");
    b.textContent = text;
    b.style.cssText = `padding:8px 14px;border-radius:4px;border:1px solid #3b5562;cursor:pointer;font:inherit;color:#dfe9ec;background:${on ? "#2f6f8f" : "#1c2f3b"}`;
    b.onclick = run;
    return b;
  };
  const title = (text) => Object.assign(document.createElement("div"), { textContent: text });
  function show(page) {
    panel.replaceChildren(...(page === "settings"
      ? [title("Render distance"), ...RENDER_DISTANCES.map((m) => button(`${m} m`, () => {
        distance = m;
        try { localStorage.setItem(KEY, String(m)); } catch { /* private window */ }
        onDistance?.(m);
        show("settings");
      }, m === distance)), ...(settings ? settingsRows(settings) : []), ...(ai ? aiRows(ai, () => show("settings")) : []), button("Back", () => show("main"))]
      : [title("Paused"), button("Resume", () => set(false)), button("Settings", () => show("settings")), button("Leave", () => onLeave?.())]));
  }
  function set(v) {
    if (open === v) return;
    open = v;
    el.style.display = v ? "flex" : "none";
    if (v) { show("main"); document.exitPointerLock?.(); }
    onPause?.(v);
  }
  addEventListener("keydown", (e) => { if (e.code === "Escape" && !e.repeat && !e.defaultPrevented) set(!open); }, { signal });
  return { get open() { return open; }, get distance() { return distance; }, set, dispose: () => el.remove() };
}
