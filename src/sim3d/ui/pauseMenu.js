// pauseMenu.js: Escape pauses the call and offers settings or leaving.
import { settingsRows } from "./settings.js";
import { aiRows } from "./aiSettings.js";
import { ensureLook } from "./look.js";
import { isTouchDevice } from "./touchControls.js";
import { firstPad } from "./gamepad.js";
import { toggleFullScreen } from "../player/keyGuard.js";
import { KEY_LIST } from "./keyList.js";

const KEY = "proximate3d.renderDistance";
export const RENDER_DISTANCES = [150, 300, 600, 1200]; // m
const DEFAULT_M = 600;
const FAR_PROPS_M = 600; // from this setting up, a computer also draws street things further out

const load = () => {
  const def = isTouchDevice() ? 300 : DEFAULT_M; // phones and tablets draw less of the city
  try { const v = Number(localStorage.getItem(KEY)); return RENDER_DISTANCES.includes(v) ? v : def; } catch { return def; }
};

export function createPauseMenu({ settings, ai, signal, onLeave, onAbandon = null, onPause, onDistance, showKeys = false, report = null,
  leaveNote = "This call will not be finished.", abandonNote = "The call will be closed as abandoned. Dispatch is told, the call scores as unfinished, and your reputation takes the hit.", abandonLabel = "Abandon call" }) {
  let distance = load(), open = false;
  ensureLook();
  const el = document.createElement("div");
  el.dataset.pauseMenu = "1";
  el.className = "px-scrim";
  const panel = document.createElement("div");
  panel.className = "px-panel";
  panel.style.cssText = "display:flex;flex-direction:column;gap:8px;width:min(420px,90vw);max-height:88vh;overflow:auto;padding:20px 22px 22px";
  el.appendChild(panel);
  document.body.appendChild(el);

  const button = (text, run, { on = false, key = "", go = false } = {}) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "px-btn" + (go ? " px-go" : "");
    if (on) b.dataset.on = "1";
    b.append(text);
    if (key) b.append(Object.assign(document.createElement("kbd"), { textContent: key }));
    b.onclick = run;
    return b;
  };
  const head = (text) => Object.assign(document.createElement("div"), { className: "px-head", textContent: text });
  const label = (text) => Object.assign(document.createElement("div"), { className: "px-label", textContent: text, style: "margin-top:10px" });
  // Leave only switches screens inside the app, so the browser's own "leave the page?" prompt
  // never fires for it: the menu asks here. Stay sits where Leave was, so a double tap stays.
  const leavePage = () => [head("Leave?"), label(leaveNote), button("Yes, leave", () => onLeave?.()),
    button("Stay", () => show("main"), { go: true })];
  // Abandoning a call in progress has its own explicit action and confirmation, separate from
  // leaving the whole shift from the pause menu.
  const abandonPage = () => [head("Abandon this call?"), label(abandonNote),
    button("Yes, abandon call", () => onAbandon?.()),
    button("Stay", () => show("main"), { go: true })];
  // What a connected controller's buttons do (./gamepadMap.js).
  const padRows = () => (firstPad() ? [label("Controller"),
    ...["Left stick: walk or steer. Right stick: look, or move your hands.",
      "A use or choose. B back or put down. Y yourself. X door.",
      "RT throttle or grip. LT brake and reverse. LB talk. RB radio.",
      "Press the right stick for the view. Start pauses."]
      .map((t) => Object.assign(document.createElement("div"), { className: "px-note", textContent: t }))] : []);
  // The keys (keyList.js). Only offered with a keyboard.
  const keyRow = ([key, does]) => {
    const row = Object.assign(document.createElement("div"), { className: "px-row" });
    row.style.justifyContent = "flex-start";
    const kbd = Object.assign(document.createElement("kbd"), { textContent: key, className: "px-num" });
    kbd.style.cssText = "text-align:left;min-width:7.5em;flex:none";
    row.append(kbd, Object.assign(document.createElement("span"), { textContent: does }));
    return row;
  };
  const keysPage = () => [head("Keys"), ...KEY_LIST.flatMap((g) => [label(g.title), ...g.rows.map(keyRow)]), ...padRows(),
    button("Back", () => show("main"))];
  // The bug report as text (./bugReport.js): copied, and shown so the player sees what it holds
  // (and can copy it by hand where the browser refuses the clipboard).
  let bug = "", copied = false;
  async function copyReport() {
    bug = report();
    try { await navigator.clipboard.writeText(bug); copied = true; } catch { copied = false; }
    if (open) show("report");
  }
  function reportPage() {
    const box = Object.assign(document.createElement("textarea"), { value: bug, readOnly: true, rows: 10, className: "px-field" });
    box.style.cssText = "width:100%;box-sizing:border-box;font-size:11px;resize:vertical";
    box.onfocus = () => box.select();
    return [head("Bug report"),
      Object.assign(document.createElement("div"), { className: "px-note", textContent: copied ? "Copied. Paste it into a message and add what went wrong." : "Select all of this text, copy it and paste it into a message." }),
      box, button("Back", () => show("main"))];
  }
  function show(page) {
    const size = settings?.get().textSize ?? 1; // applied per page, so a slider does not move under the finger
    panel.style.zoom = String(size);
    panel.style.maxHeight = `${88 / size}vh`;
    panel.style.width = `min(420px,${90 / size}vw)`;
    panel.replaceChildren(...(page === "leave" ? leavePage() : page === "abandon" ? abandonPage() : page === "report" ? reportPage() : page === "keys" ? keysPage() : page === "settings"
      ? [head("Settings"), label("Render distance"), distanceRow(), ...(settings ? [...settingsRows(settings), button("Reset to defaults", () => { settings.reset(); show("settings"); })] : []),
        ...(showKeys && !isTouchDevice() ? [] : padRows()),
        ...(ai ? aiRows(ai, () => show("settings")) : []), button("Back", () => show("main"), { key: "Esc" })]
      : [head("Paused"), button("Resume", () => set(false), { go: true, key: "Esc" }), button("Settings", () => show("settings")),
        ...(showKeys && !isTouchDevice() ? [button("Keys", () => show("keys"))] : []),
        // Full screen also lets the game keep the close-tab shortcuts (Chrome and Edge).
        ...(document.fullscreenEnabled ? [button(document.fullscreenElement ? "Leave full screen" : "Full screen", () => toggleFullScreen())] : []),
        ...(report ? [button("Copy bug report", copyReport)] : []),
        ...(onAbandon ? [button(abandonLabel, () => show("abandon"))] : []),
        button("Leave", () => show("leave"))]));
  }
  // The four distances sit side by side, like a selector switch.
  function distanceRow() {
    const row = document.createElement("div");
    row.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:6px";
    for (const m of RENDER_DISTANCES) {
      const b = button(`${m} m`, () => {
        distance = m;
        try { localStorage.setItem(KEY, String(m)); } catch { /* private window */ }
        onDistance?.(m);
        show("settings");
      }, { on: m === distance });
      b.style.justifyContent = "center";
      row.append(b);
    }
    return row;
  }
  function set(v) {
    if (open === v) return;
    open = v;
    el.style.display = v ? "flex" : "none";
    if (v) { show("main"); document.exitPointerLock?.(); }
    onPause?.(v);
  }
  document.addEventListener?.("fullscreenchange", () => { if (open) show("main"); }, { signal });
  addEventListener("keydown", (e) => { if (e.code === "Escape" && !e.repeat && !e.defaultPrevented) set(!open); }, { signal });
  return { get open() { return open; }, get distance() { return distance; },
    get farProps() { return !isTouchDevice() && distance >= FAR_PROPS_M; }, set, dispose: () => el.remove() };
}
