// keyGuard.js: keeps the keyboard inside the game. A page can cancel most browser shortcuts
// but not the ones that close or switch a tab or window, so it also asks before the page is
// left, and in full screen (Chrome and Edge only, Keyboard Lock) it takes those keys as well.

// The interaction ring's keys. Plain keys, not Command/Windows or Ctrl: with one of those
// held, every walking key is a browser shortcut (W closes the tab).
export const RING_KEY = "KeyQ";
export const SELF_RING_KEY = "Tab";

const TYPING = "input, textarea, select, [contenteditable=''], [contenteditable='true']";
export const isTyping = (t) => !!t?.matches?.(TYPING);
/** The key was pressed on the game itself, not on a button or field that needs it. */
const onGame = (t) => !t?.tagName || t.tagName === "BODY" || t.tagName === "HTML" || t.tagName === "CANVAS";

// Keys that scroll the page or open a browser's quick find when the page has the focus.
const PAGE_KEYS = new Set(["Space", "Slash", "Quote", "Backspace", "ArrowUp", "ArrowDown",
  "ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End"]);
const ZOOM_KEYS = new Set(["Equal", "Minus", "Digit0", "NumpadAdd", "NumpadSubtract", "Numpad0"]);
// What full screen takes from the browser. Tab is left out so Alt+Tab always gets the player
// away; Escape is in, so a tap pauses and holding it leaves full screen.
const LOCKED_CODES = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => `Key${c}`)
  .concat([..."0123456789"].map((d) => `Digit${d}`), "Escape");

/** Ctrl/Command shortcuts the browser keeps: zoom, developer tools and a forced reload. */
function browserKeeps(e) {
  if (ZOOM_KEYS.has(e.code)) return true;
  if ((e.altKey || e.shiftKey) && (e.code === "KeyI" || e.code === "KeyJ" || e.code === "KeyC")) return true;
  return e.shiftKey && e.code === "KeyR";
}

/** fn() when key releases may have been lost: the window lost focus, or Command came up
 * (a Mac sends no release for a key let go while Command is down). */
export function onKeysLost(fn, { signal, win = globalThis } = {}) {
  win.addEventListener("blur", fn, { signal });
  win.addEventListener("keyup", (e) => { if (e.key === "Meta" || e.key === "OS") fn(); }, { signal });
}

const lockKeys = (nav) => nav?.keyboard?.lock?.(LOCKED_CODES)?.catch?.(() => {});

/** Into full screen with the keys locked, or out of it. */
export async function toggleFullScreen(doc = globalThis.document, nav = globalThis.navigator) {
  try {
    if (doc.fullscreenElement) { nav?.keyboard?.unlock?.(); await doc.exitFullscreen(); return; }
    await doc.documentElement.requestFullscreen();
    await lockKeys(nav);
  } catch { /* the browser said no; the game carries on in its window */ }
}

/**
 * Install before the game's own key listeners. Ctrl and Command combinations never reach
 * the game, Alt combinations reach it (free look) but not the browser's menus. `release()`
 * stops asking before the page is left, for a way out the player chose.
 */
export function installKeyGuard({ signal, win = globalThis, doc = globalThis.document, nav = globalThis.navigator } = {}) {
  win.addEventListener("keydown", (e) => {
    if (isTyping(e.target)) return;
    if (e.ctrlKey || e.metaKey) {
      if (!browserKeeps(e)) e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (e.altKey) { if (e.code !== "Tab" && e.code !== "F4") e.preventDefault(); return; }
    if (PAGE_KEYS.has(e.code) && onGame(e.target)) e.preventDefault();
  }, { signal, capture: true });
  const ask = (e) => { e.preventDefault(); e.returnValue = ""; };
  win.addEventListener("beforeunload", ask, { signal });
  if (doc?.fullscreenElement) lockKeys(nav); // the next call of a shift, still in full screen
  signal?.addEventListener("abort", () => nav?.keyboard?.unlock?.());
  return { release: () => win.removeEventListener("beforeunload", ask) };
}

/**
 * Hold RING_KEY for the ring on what you look at, SELF_RING_KEY for your own; letting go
 * does the entry the mouse is on. `menu` is ui/interact.js, `open(self)` opens it, and
 * `blocked()` says when another screen has the player.
 */
export function bindRingKeys({ signal, menu, open, blocked = () => false, win = globalThis }) {
  let heldBy = null;
  win.addEventListener("keydown", (e) => {
    const self = e.code === SELF_RING_KEY;
    if (!self && e.code !== RING_KEY) return;
    // Q still opens while Alt is held for free look; Alt+Tab is the system's.
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || (self && (e.altKey || !onGame(e.target))) || blocked()) return;
    e.preventDefault(); // Tab would walk the focus out of the page
    if (e.repeat) return;
    // A pinned ring is taken in hand: a tap puts it away, hold and slide takes an entry.
    if (menu.isOpen) {
      if (menu.isHeld) { menu.close(); return; }
      heldBy = e.code;
      menu.grab();
      return;
    }
    heldBy = e.code;
    open(self);
  }, { signal });
  win.addEventListener("keyup", (e) => {
    if (e.code !== heldBy) return;
    heldBy = null;
    menu.release();
  }, { signal });
  // A lost release must not leave the ring waiting, and must not do anything either.
  onKeysLost(() => { heldBy = null; if (menu.isHeld) menu.close(); }, { signal, win });
}
