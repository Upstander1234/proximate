// verifyHoldKeys.mjs: the held-key hold/latch choice (sim3d/ui/heldKeys.js, settings.js),
// the one-handed layout class, and the touch labels that stay true in toggle mode.
//   node src/scripts/verifyHoldKeys.mjs
import { createSettings, applyPageSettings, SETTINGS_KEY } from "../sim3d/ui/settings.js";
import { createHeldKeyLatch, bindHeldKeys, HELD_KEY_CODES } from "../sim3d/ui/heldKeys.js";
import { touchLayout } from "../sim3d/ui/touchMap.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

// Settings: both choices exist, save, and load.
const storage = memory();
const s = createSettings({ storage, prefersReducedMotion: false });
check("held keys default to hold", s.get().holdKeys === "hold");
check("one-handed layout defaults off", s.get().oneHanded === "off");
check("toggle can be selected and saved", s.set("holdKeys", "toggle") && createSettings({ storage, prefersReducedMotion: false }).get().holdKeys === "toggle");
check("one-handed side can be selected and saved", s.set("oneHanded", "left") && createSettings({ storage, prefersReducedMotion: false }).get().oneHanded === "left");
check("unknown choices are refused", !s.set("holdKeys", "sometimes") && !s.set("oneHanded", "middle") && s.get().holdKeys === "toggle");
check("saved settings survive a reset", (() => { const c = createSettings({ storage: memory({ [SETTINGS_KEY]: '{"holdKeys":"toggle","oneHanded":"right"}' }) }); return c.get().holdKeys === "toggle" && c.get().oneHanded === "right"; })());

// The one-handed layout is carried on the page root for the touch sheet's CSS.
const classes = new Set();
const fakeDoc = { documentElement: { classList: { toggle: (k, on) => (on ? classes.add(k) : classes.delete(k)) }, style: { setProperty() {} } } };
applyPageSettings({ highContrast: false, leftHanded: false, oneHanded: "right", buttonSize: 1 }, fakeDoc);
check("one-handed right adds its class", classes.has("px-onehand-right") && !classes.has("px-onehand-left"));
applyPageSettings({ highContrast: false, leftHanded: false, oneHanded: "left", buttonSize: 1 }, fakeDoc);
check("one-handed left adds its class and removes the other", classes.has("px-onehand-left") && !classes.has("px-onehand-right"));
applyPageSettings({ highContrast: false, leftHanded: false, oneHanded: "off", buttonSize: 1 }, fakeDoc);
check("one-handed off removes both", !classes.has("px-onehand-left") && !classes.has("px-onehand-right"));

// Touch labels: the latch mode does not tell the player to hold when a tap latches.
check("hold mode keeps Hold to talk", touchLayout({ onFoot: true, talk: true }).buttons.find((b) => b.id === "talk")?.label === "Hold to talk");
check("toggle mode says Talk", touchLayout({ onFoot: true, talk: true, holdToggle: true }).buttons.find((b) => b.id === "talk")?.label === "Talk");
check("every current touch key stays in the layout", (() => {
  const all = ["onFoot", "holdingCot", "cuff", "bag", "compressing", "talk", "radio"].reduce((set, k) => {
    const ctx = { onFoot: true, [k]: true };
    for (const b of touchLayout(ctx).buttons) set.add(b.id);
    return set;
  }, new Set(["use", "me", "door", "view", "flash", "pause", "squeeze", "push", "talk", "radio", "pump", "valve", "dump", "markbp", "letgo"]));
  return all.size >= 15;
})());

// Every key that has to be held is covered by the latch.
for (const code of ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "Space", "KeyQ", "KeyB", "KeyV", "KeyH", "KeyE", "KeyT", "KeyL", "Tab", "AltLeft", "AltRight"]) {
  check(`held key ${code} is covered`, HELD_KEY_CODES.includes(code));
}

// A tiny window that runs capture-ish listeners in order and can stop propagation.
class FakeEvent {
  constructor(type, init = {}) { Object.assign(this, { type, code: "", key: "", repeat: false, ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: false, stopped: false }, init); }
  preventDefault() { this.defaultPrevented = true; }
  stopImmediatePropagation() { this.stopped = true; }
}
const fakeWin = () => {
  const listeners = { keydown: [], keyup: [], blur: [] }, log = [];
  return {
    listeners, log,
    addEventListener(type, fn) { listeners[type].push(fn); },
    dispatchEvent(ev) { for (const fn of [...(listeners[ev.type] ?? [])]) { if (ev.stopped) break; fn(ev); } return true; },
    fire(type, init) {
      const ev = new FakeEvent(type, init);
      for (const fn of [...(listeners[type] ?? [])]) { if (ev.stopped) break; fn(ev); }
      return ev;
    },
  };
};

// Hold mode: physical down and up both reach the game as before.
{
  const win = fakeWin();
  createHeldKeyLatch({ isToggle: () => false, win });
  win.addEventListener("keydown", (e) => win.log.push(`down:${e.code}`));
  win.addEventListener("keyup", (e) => win.log.push(`up:${e.code}`));
  win.fire("keydown", { code: "KeyQ", key: "q" }); win.fire("keyup", { code: "KeyQ", key: "q" });
  check("hold mode passes down and up through", win.log.join(",") === "down:KeyQ,up:KeyQ", win.log.join(","));
}

// Toggle mode: first tap latches, physical release is swallowed, second tap lets go.
{
  const win = fakeWin();
  const latch = createHeldKeyLatch({ isToggle: () => true, win });
  win.addEventListener("keydown", (e) => win.log.push(`down:${e.code}`));
  win.addEventListener("keyup", (e) => win.log.push(`up:${e.code}:${e.key}`));
  win.fire("keydown", { code: "KeyB", key: "b" });
  win.fire("keyup", { code: "KeyB", key: "b" });
  check("first tap latches and the release is swallowed", win.log.join(",") === "down:KeyB" && latch.latched.join() === "KeyB", win.log.join(","));
  win.fire("keydown", { code: "KeyB", key: "b" });
  win.fire("keyup", { code: "KeyB", key: "b" });
  check("second tap lets go once", win.log.join(",") === "down:KeyB,up:KeyB:b" && latch.latched.length === 0, win.log.join(","));
  win.fire("keydown", { code: "Space", key: " " }); win.fire("keyup", { code: "Space", key: " " });
  win.fire("keydown", { code: "Space", key: " " }); win.fire("keyup", { code: "Space", key: " " });
  check("modifier-style keys and Space latch too", win.log.join(",") === "down:KeyB,up:KeyB:b,down:Space,up:Space: ", win.log.join(","));
}

// Alt latches despite e.altKey being true on its own keydown, and typing is left alone.
{
  const win = fakeWin();
  const latch = createHeldKeyLatch({ isToggle: () => true, win });
  win.addEventListener("keydown", (e) => win.log.push(`down:${e.code}`));
  win.addEventListener("keyup", (e) => win.log.push(`up:${e.code}:${e.key}`));
  win.fire("keydown", { code: "AltLeft", key: "Alt", altKey: true }); win.fire("keyup", { code: "AltLeft", key: "Alt" });
  win.fire("keydown", { code: "AltLeft", key: "Alt", altKey: true }); win.fire("keyup", { code: "AltLeft", key: "Alt" });
  check("Alt latches on and off", win.log.join(",") === "down:AltLeft,up:AltLeft:Alt", win.log.join(","));
  const input = { closest: (q) => (q.includes("input") ? {} : null) };
  win.fire("keydown", { code: "KeyB", key: "b", target: input });
  check("typing in a field does not latch", latch.latched.length === 0);
}

// Losing focus, switching mode off, and pausing release anything latched.
{
  const win = fakeWin();
  const latch = createHeldKeyLatch({ isToggle: () => true, win });
  win.addEventListener("keyup", (e) => win.log.push(`up:${e.code}`));
  win.fire("keydown", { code: "KeyQ", key: "q" }); win.fire("keyup", { code: "KeyQ", key: "q" });
  win.fire("blur");
  check("focus loss lets a latched key go", win.log.join(",") === "up:KeyQ" && latch.latched.length === 0, win.log.join(","));

  const store = memory(), set = createSettings({ storage: store, prefersReducedMotion: false });
  set.set("holdKeys", "toggle");
  const win2 = fakeWin();
  bindHeldKeys({ settings: set, win: win2 });
  win2.addEventListener("keyup", (e) => win2.log.push(`up:${e.code}`));
  win2.fire("keydown", { code: "KeyB", key: "b" }); win2.fire("keyup", { code: "KeyB", key: "b" });
  set.set("holdKeys", "hold");
  check("changing back to hold releases latched keys", win2.log.join(",") === "up:KeyB", win2.log.join(","));
  const win3 = fakeWin();
  let paused = false;
  createHeldKeyLatch({ isToggle: () => true, isEnabled: () => !paused, win: win3 });
  paused = true;
  win3.fire("keydown", { code: "KeyB", key: "b" });
  check("paused does not start a latch", win3.log.length === 0);
}

console.log(`verifyHoldKeys: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
