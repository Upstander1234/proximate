// gamepad.js: a game controller on desktop. In a call the buttons send the keys and mouse events
// the game already listens for (./gamepadMap.js says which), the sticks walk, look, steer and
// move the hands, and the d-pad works whatever menu or form is up. startPadMenus() does the
// menus alone, for the screens between calls.
import { ensureLook, INK } from "./look.js";
import { sendKey, sendMouse } from "./inputEvents.js";
import { PAD, PEDAL_DEAD, STEER_DEAD, TRIGGER_ON, padLayout, padStick } from "./gamepadMap.js";

// Full-stick speeds in mouse pixels a second: about 160 degrees of turn at look sensitivity 1,
// and a hand's reach in a close-up in about a second. [G]
const LOOK_PPS = 1100, HANDS_PPS = 450;
const REPEAT_FIRST = 0.4, REPEAT_NEXT = 0.14; // s, a held direction in a menu
const NAV_PUSH = 0.6;
const BUTTONS = 16;

/** The controller in use: one the browser knows the layout of, else the first connected. */
export function firstPad(nav = globalThis.navigator) {
  const pads = Array.from(nav?.getGamepads?.() ?? []).filter((p) => p?.connected);
  return pads.find((p) => p.mapping === "standard") ?? pads[0] ?? null;
}

const isDown = (b) => !!b && (b.pressed || b.value > TRIGGER_ON);
const pressedNow = (pad) => Array.from({ length: BUTTONS }, (_, i) => isDown(pad?.buttons[i]));

// --- menus and forms: a focus that the d-pad moves --------------------------------------------

const FOCUS_CLASS = "px-padfocus";
let styled = null;
function ensureFocusLook(doc) {
  ensureLook(doc);
  if (styled?.isConnected) return;
  styled = doc.createElement("style");
  styled.textContent = `.${FOCUS_CLASS}{outline:3px solid ${INK.vis}!important;outline-offset:2px}`;
  doc.head.append(styled);
}

const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
// Front to back: the screen on top is the one the controller works.
const PANELS = ["[data-pause-menu]", ".px-scrim", "[data-trip-panel]", "[data-story-panel]", "[data-talk-box]", "[data-transport-panel]", "[data-twelve-lead-paper]"];
function topPanel(doc) {
  for (const sel of PANELS) {
    const el = Array.from(doc.querySelectorAll(sel)).find(shown);
    if (el) return el;
  }
  return doc.body;
}

function createMenuFocus(doc) {
  let at = 0, marked = null;
  const items = () => Array.from(topPanel(doc).querySelectorAll("button, input, select, textarea, a[href]"))
    .filter((el) => !el.disabled && shown(el));
  const clear = () => { marked?.classList.remove(FOCUS_CLASS); marked = null; };
  function focus(el) {
    ensureFocusLook(doc);
    clear();
    marked = el;
    el.classList.add(FOCUS_CLASS);
    el.focus();
    el.scrollIntoView?.({ block: "nearest" });
  }
  /** The entry the controller is on, or null when nothing is marked yet. */
  const current = (list) => (list.includes(marked) ? marked : list.includes(doc.activeElement) ? doc.activeElement : null);
  return {
    /** dx: left or right, which sets a slider or a list; dy: up or down, which moves. */
    move(dx, dy) {
      const list = items();
      if (!list.length) return;
      const el = current(list);
      if (!el) { focus(list[Math.min(at, list.length - 1)]); return; }
      if (dx && el.type === "range") {
        if (dx > 0) el.stepUp(); else el.stepDown();
        el.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }
      if (dx && el.tagName === "SELECT") {
        el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + dx));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
      at = (list.indexOf(el) + (dy || dx) + list.length) % list.length;
      focus(list[at]);
    },
    press() {
      const list = items();
      const el = current(list);
      // Nothing marked yet: the first press only shows where you are.
      if (!el) { if (list.length) focus(list[Math.min(at, list.length - 1)]); return; }
      at = list.indexOf(el);
      el.click();
    },
    escape() { sendKey("keydown", "Escape", doc.activeElement ?? doc.body); },
    leave() { if (marked && doc.activeElement === marked) marked.blur(); clear(); at = 0; },
  };
}

/** A d-pad direction or a pushed stick, once on the press and then repeating while held. */
function createRepeater() {
  let was = "", wait = 0;
  return (pad, dt) => {
    const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0;
    const dx = isDown(pad.buttons[PAD.LEFT]) || x < -NAV_PUSH ? -1 : isDown(pad.buttons[PAD.RIGHT]) || x > NAV_PUSH ? 1 : 0;
    const dy = isDown(pad.buttons[PAD.UP]) || y < -NAV_PUSH ? -1 : isDown(pad.buttons[PAD.DOWN]) || y > NAV_PUSH ? 1 : 0;
    const now = dx || dy ? `${dx},${dy}` : "";
    if (now !== was) { was = now; wait = REPEAT_FIRST; return now ? { dx: dy ? 0 : dx, dy } : null; }
    if (!now || (wait -= dt) > 0) return null;
    wait = REPEAT_NEXT;
    return { dx: dy ? 0 : dx, dy };
  };
}

// --- in a call --------------------------------------------------------------------------------

let scenesUp = 0; // while a call or the life scene runs it has the controller, menus included

/**
 * context: () => the ctx padLayout() reads, asked every frame.
 * move:    ({x, y}) the walking stick, y down the screen.
 * look:    (dx, dy) on foot, in pixels as a mouse would report them.
 * cabLook: ({x, y}) where the seated driver's head is turned; zero is the road.
 * actions: { use, self, radio } for the entries that are not a key.
 * ring:    the interaction menu (./interact.js).
 */
export function createGamepadControls({ context, move, look, cabLook, actions = {}, ring, doc = document, getPad = () => firstPad() }) {
  scenesUp++;
  const menus = createMenuFocus(doc);
  const repeat = createRepeater();
  const held = new Map(); // button number -> { id, release }
  let was = pressedNow(getPad()), walking = false, turned = false, mode = "";
  const NONE = { steer: 0, gas: 0, brake: 0 };

  function press(spec) {
    if (spec.action) { actions[spec.action]?.(); return null; }
    if (spec.mouse) { sendMouse("mousedown", {}, doc.body); return () => sendMouse("mouseup", {}, doc.body); }
    const codes = [...(spec.also ?? []), spec.code];
    for (const c of codes) sendKey("keydown", c, doc.body);
    const up = () => { for (const c of [...codes].reverse()) sendKey("keyup", c, doc.body); };
    if (spec.hold) return up;
    up();
    return null;
  }
  const releaseAll = () => { for (const h of held.values()) h.release(); held.clear(); };
  const stand = () => { if (walking) { walking = false; move({ x: 0, y: 0 }); } };
  const faceRoad = () => { if (turned) { turned = false; cabLook({ x: 0, y: 0 }); } };
  const rest = () => { releaseAll(); stand(); faceRoad(); };
  const ac = new AbortController();
  globalThis.addEventListener?.("blur", rest, { signal: ac.signal });

  return {
    /** Once a frame, in real seconds. Returns the driving input: steer -1..1, gas and brake 0..1. */
    update(dt) {
      const pad = getPad();
      if (!pad) { rest(); was = pressedNow(null); return NONE; }
      const down = pressedNow(pad);
      const fresh = (i) => down[i] && !was[i];
      const layout = padLayout(context());
      if (layout.mode !== mode) {
        if (mode === "panel") menus.leave();
        mode = layout.mode;
      }
      // A held button lets go when it comes up, or when it stops meaning what it did.
      for (const [i, h] of held) if (!down[i] || layout.buttons[i]?.id !== h.id) { h.release(); held.delete(i); }
      const nav = repeat(pad, dt);
      if (mode !== "walk") stand();
      if (mode !== "drive") faceRoad();

      if (mode === "panel") {
        if (nav) menus.move(nav.dx, nav.dy);
        if (fresh(PAD.A)) menus.press();
        if (fresh(PAD.B) || fresh(PAD.START)) menus.escape();
        was = down;
        return NONE;
      }
      if (mode === "ring") {
        if (nav) ring.step(nav.dy || nav.dx);
        if (fresh(PAD.A)) ring.confirm();
        if (fresh(PAD.B)) ring.back();
        if (fresh(PAD.Y)) ring.close();
        if (fresh(PAD.START)) { ring.close(); sendKey("keydown", "Escape", doc.body); }
        was = down;
        return NONE;
      }
      for (let i = 0; i < BUTTONS; i++) {
        const spec = layout.buttons[i];
        if (!spec || !fresh(i)) continue;
        const release = press(spec);
        if (release) held.set(i, { id: spec.id, release });
      }
      was = down;

      const left = padStick(pad.axes[0], pad.axes[1]), right = padStick(pad.axes[2], pad.axes[3]);
      if (mode === "hands") {
        const h = right.x || right.y ? right : left;
        if (h.x || h.y) sendMouse("mousemove", { movementX: h.x * HANDS_PPS * dt, movementY: h.y * HANDS_PPS * dt }, doc.body);
        return NONE;
      }
      if (mode === "walk") {
        if (left.x || left.y) { walking = true; move(left); } else stand();
        // Squared, so a small push aims finely.
        const push = Math.hypot(right.x, right.y);
        if (push) look(right.x * push * LOOK_PPS * dt, right.y * push * LOOK_PPS * dt);
        return NONE;
      }
      if (right.x || right.y) { turned = true; cabLook(right); } else faceRoad();
      // A trigger bound to something else (squeezing the bag from the back) is not a pedal.
      const pedal = (i) => { const v = layout.buttons[i] ? 0 : pad.buttons[i]?.value ?? 0; return v > PEDAL_DEAD ? v : 0; };
      return { steer: padStick(pad.axes[0], 0, STEER_DEAD).x, gas: pedal(PAD.RT), brake: pedal(PAD.LT) };
    },
    dispose() { rest(); menus.leave(); ac.abort(); scenesUp--; },
  };
}

let menuLoop = null, menuUsers = 0;

/**
 * The controller on menu screens with no scene running: d-pad or stick moves, A presses, B backs
 * out. Safe to call from every screen that wants it: there is one loop, and each caller stops its own.
 */
export function startPadMenus({ doc = document, win = window, getPad = () => firstPad() } = {}) {
  menuUsers++;
  menuLoop ??= runMenuLoop(doc, win, getPad);
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (--menuUsers === 0) { menuLoop(); menuLoop = null; }
  };
}

function runMenuLoop(doc, win, getPad) {
  const menus = createMenuFocus(doc);
  const repeat = createRepeater();
  let was = pressedNow(getPad()), last = 0, frame = 0;
  const tick = (now) => {
    frame = win.requestAnimationFrame(tick);
    const pad = getPad();
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    const down = pressedNow(pad);
    if (pad && !scenesUp) {
      const nav = repeat(pad, dt);
      if (nav) menus.move(nav.dx, nav.dy);
      if (down[PAD.A] && !was[PAD.A]) menus.press();
      if (down[PAD.B] && !was[PAD.B]) menus.escape();
    }
    was = down;
  };
  frame = win.requestAnimationFrame(tick);
  return () => { win.cancelAnimationFrame(frame); menus.leave(); };
}
