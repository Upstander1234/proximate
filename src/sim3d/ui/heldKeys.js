// heldKeys.js: turn every held key into either hold or press-once-to-latch, from one setting.
// The game's own listeners stay unchanged: in toggle mode a second press sends the keyup that
// letting go would have sent, and the physical keyup is swallowed. Touch buttons send the same
// key events, so they latch the same way. No DOM or engine here, so node checks it directly.
export const HELD_KEY_CODES = Object.freeze([
  "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "Space",
  "KeyQ", "KeyE", "KeyT", "KeyB", "KeyV", "KeyH", "KeyL", "Tab", "AltLeft", "AltRight",
]);
const HELD = new Set(HELD_KEY_CODES);
const TYPING = "input, textarea, select, [contenteditable=''], [contenteditable='true']";
const keyOf = (code) => (code === "Space" ? " " : code.startsWith("Key") ? code.slice(3).toLowerCase()
  : code.startsWith("Shift") ? "Shift" : code.startsWith("Alt") ? "Alt" : code);

/**
 * Bind the latch to a window's capture phase, before the game's own key listeners.
 * isToggle() is the setting; isEnabled() is false while a menu or field has the keys.
 */
export function createHeldKeyLatch({ isToggle = () => false, isEnabled = () => true, win = globalThis, signal = null } = {}) {
  const latched = new Set();   // keys whose release the player has not asked for yet
  const pending = new Set();   // a second press already sent the keyup; swallow the real one
  const opts = signal ? { capture: true, signal } : { capture: true };
  const release = (code, key = keyOf(code)) => {
    if (typeof win.dispatchEvent !== "function") return;
    const Ctor = win.KeyboardEvent ?? globalThis.KeyboardEvent;
    const ev = Ctor ? new Ctor("keyup", { code, key, bubbles: true, cancelable: true })
      : { type: "keyup", code, key, bubbles: true, cancelable: true };
    try { ev.__pxHeldSynthetic = true; } catch { /* readonly event: the flag is optional */ }
    win.dispatchEvent(ev);
  };
  const onDown = (e) => {
    if (!isEnabled() || !isToggle() || e.repeat || !HELD.has(e.code)) return;
    if (e.ctrlKey || e.metaKey || (e.altKey && !e.code.startsWith("Alt"))) return;
    if (e.target?.closest?.(TYPING)) return;
    if (!latched.has(e.code)) { latched.add(e.code); return; }
    // Second press: the action lets go now, and the real keyup that follows is not a second one.
    e.preventDefault?.();
    e.stopImmediatePropagation?.();
    latched.delete(e.code);
    pending.add(e.code);
    release(e.code, e.key || keyOf(e.code));
  };
  const onUp = (e) => {
    if (e.__pxHeldSynthetic || !isToggle() || !HELD.has(e.code)) return;
    if (latched.has(e.code) || pending.has(e.code)) {
      e.preventDefault?.();
      e.stopImmediatePropagation?.();
      if (pending.delete(e.code)) return;
    }
  };
  const releaseAll = () => {
    for (const code of [...latched]) release(code);
    latched.clear();
    pending.clear();
  };
  win.addEventListener("keydown", onDown, opts);
  win.addEventListener("keyup", onUp, opts);
  const lost = () => releaseAll();
  win.addEventListener("blur", lost, signal ? { signal } : undefined);
  return { releaseAll, get latched() { return [...latched]; } };
}

/** The call's binding: the setting is the switch, and turning toggle mode off lets everything go. */
export function bindHeldKeys({ settings, enabled = () => true, win = globalThis, signal = null } = {}) {
  const latch = createHeldKeyLatch({ isToggle: () => settings.get().holdKeys === "toggle", isEnabled: enabled, win, signal });
  if (settings?.subscribe) settings.subscribe((v) => { if (v.holdKeys !== "toggle") latch.releaseAll(); });
  return latch;
}
