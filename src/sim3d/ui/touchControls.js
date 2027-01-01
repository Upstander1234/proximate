// touchControls.js: the whole touch layer for phones and tablets, in one place. A walking (or
// driving) stick on the left, drag anywhere to look, and buttons on the right. Buttons send the
// same key and mouse events a keyboard and mouse would, so every rule about what a press does
// stays where it already is; only the stick and the look drag go through callbacks.
// Which buttons show is data in ./touchMap.js.
import { ensureLook, FONT, INK } from "./look.js";
import { stickValue, touchLayout } from "./touchMap.js";
import { sendKey, sendMouse } from "./inputEvents.js";

/** A phone or tablet: the main pointer is a finger. ?touch=1 or ?touch=0 overrides. */
export function isTouchDevice(win = globalThis.window) {
  try {
    const q = new URLSearchParams(win.location?.search ?? "").get("touch");
    if (q === "1") return true;
    if (q === "0") return false;
    return !!win.matchMedia?.("(pointer: coarse)").matches;
  } catch { return false; }
}

const LOOK_PX = 1.7;     // a drag turns a little farther than the same mouse travel [G]
const HANDS_PX = 1.4;    // the same, for moving what is held in a close-up [G]
const STICK_R = 56;      // px of travel either way

// Keep a finger's events coming to where it went down, even if it slides off. A browser refuses
// this for a pointer that has already lifted, which is nothing to stop for.
const capture = (el, id) => { try { el.setPointerCapture?.(id); } catch { /* already lifted */ } };

// The rest of the HUD makes room for thumbs. Inline styles set the desktop places.
const SHEET = `
.px-touch canvas{touch-action:none}
.px-touch{overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.px-touch input,.px-touch textarea{-webkit-user-select:text;user-select:text;font-size:16px!important}
.px-touch [data-scene-feed]{top:max(8px,env(safe-area-inset-top))!important;bottom:auto!important;left:auto!important;
  right:max(8px,env(safe-area-inset-right))!important;max-width:min(46vw,420px)!important;font-size:12px!important;pointer-events:none}
.px-touch [data-scene-ox]{left:max(12px,env(safe-area-inset-left))!important;right:auto!important;bottom:200px!important}
.px-touch [data-bp-gauge]{left:204px!important;right:auto!important;top:12px!important;bottom:auto!important;pointer-events:none}
.px-touch [data-call-hud]{left:max(12px,env(safe-area-inset-left))!important;top:calc(200px / var(--px-zoom,1))!important;bottom:auto!important;max-width:60vw}
.px-touch [data-talk-box]{top:12px!important;bottom:auto!important;width:min(560px,94vw)!important}
.px-touch [data-mic-sign]{bottom:auto!important;top:40%!important}
@media (max-width:760px),(max-height:520px){
  .px-touch [data-minimap]{width:104px!important;height:104px!important;left:max(8px,env(safe-area-inset-left))!important;top:max(8px,env(safe-area-inset-top))!important}
  .px-touch [data-call-hud]{top:calc(120px / var(--px-zoom,1))!important;font-size:11px!important}
  .px-touch [data-bp-gauge]{left:124px!important;top:8px!important;width:130px!important}
  .px-touch [data-bp-gauge] svg{width:130px;height:130px}
  .px-touch [data-life-hud]{left:124px!important;font-size:11px!important;gap:3px 8px!important;padding:5px 8px!important}
}
@media (orientation:portrait) and (max-width:760px){
  .px-touch [data-scene-feed]{top:170px!important;max-width:74vw!important;left:8px!important;right:auto!important}
}
.px-touchbtn{pointer-events:auto;touch-action:none;box-sizing:border-box;min-width:64px;min-height:52px;padding:6px 8px;border-radius:12px;
  background:#121512cc;border:1px solid ${INK.ruleHi};color:${INK.text};font:600 16px/1.05 ${FONT.label};-webkit-tap-highlight-color:transparent}
.px-touchbtn[data-primary="1"]{background:${INK.vis}e6;border-color:${INK.vis};color:${INK.visInk}}
.px-touchbtn[data-down="1"]{background:${INK.vis};color:${INK.visInk}}
.px-touchbtn{min-width:calc(64px * var(--px-button,1));min-height:calc(52px * var(--px-button,1));font-size:calc(16px * var(--px-button,1))}
.px-contrast .px-touchbtn:not([data-primary="1"]):not([data-down="1"]){background:#000;border-color:#fff;color:#fff}
.px-lefty [data-touch-stick]{left:auto!important;right:max(18px,env(safe-area-inset-right))!important}
.px-lefty [data-touch-pad]{right:auto!important;left:max(10px,env(safe-area-inset-left))!important;flex-direction:row!important}
.px-touch.px-lefty [data-scene-ox]{left:auto!important;right:max(12px,env(safe-area-inset-right))!important}
.px-onehand-right [data-touch-stick]{left:auto!important;right:max(14px,env(safe-area-inset-right))!important;bottom:max(24px,env(safe-area-inset-bottom))!important}
.px-onehand-right [data-touch-pad]{right:max(10px,env(safe-area-inset-right))!important;left:auto!important;bottom:calc(max(26px,env(safe-area-inset-bottom)) + 140px)!important;width:min(304px,calc(100vw - 20px))!important;flex-direction:row-reverse!important}
.px-onehand-left [data-touch-stick]{left:max(14px,env(safe-area-inset-left))!important;right:auto!important;bottom:max(24px,env(safe-area-inset-bottom))!important}
.px-onehand-left [data-touch-pad]{left:max(10px,env(safe-area-inset-left))!important;right:auto!important;bottom:calc(max(26px,env(safe-area-inset-bottom)) + 140px)!important;width:min(304px,calc(100vw - 20px))!important;flex-direction:row!important}
`;

let styled = null;
function ensureSheet(doc) {
  if (styled?.isConnected) return;
  styled = doc.createElement("style");
  styled.dataset.pxTouch = "1";
  styled.textContent = SHEET;
  doc.head.append(styled);
}

/**
 * canvas:  the 3D view; dragging on it looks round.
 * context: () => the ctx touchLayout() reads, asked every frame.
 * move:    ({x, y}) the stick, y down the screen.
 * look:    (dx, dy) a drag, in pixels as a mouse would report them; lookEnd when the finger lifts.
 * actions: { use, self, radio } for the buttons that are not a key.
 * onGesture: called on every finger lift, which is when a phone allows sound to start.
 */
export function createTouchControls({ canvas, context, move, look, lookEnd = () => {}, actions = {}, onGesture = () => {}, touchDevice = true, doc = document }) {
  ensureLook(doc);
  ensureSheet(doc);
  if (touchDevice) doc.documentElement.classList.add("px-touch");
  const ac = new AbortController();
  const listen = (target, type, fn, opts = {}) => target.addEventListener(type, fn, { ...opts, signal: ac.signal });

  const wrap = doc.createElement("div");
  wrap.dataset.touchControls = "1";
  wrap.style.cssText = "position:fixed;inset:0;z-index:11;pointer-events:none";
  const base = doc.createElement("div");
  base.dataset.touchStick = "1";
  base.style.cssText = `position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(30px,env(safe-area-inset-bottom));width:${STICK_R * 2 + 16}px;height:${STICK_R * 2 + 16}px;`
    + `border-radius:50%;background:#12151266;border:2px solid #ffffff55;pointer-events:auto;touch-action:none;display:none`;
  const knob = doc.createElement("div");
  knob.style.cssText = "position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:#e8e6ddcc;pointer-events:none";
  base.append(knob);
  const pad = doc.createElement("div");
  pad.dataset.touchPad = "1";
  pad.style.cssText = "position:absolute;right:max(10px,env(safe-area-inset-right));bottom:max(26px,env(safe-area-inset-bottom));"
    + "width:min(304px,calc(100vw - 172px));display:flex;flex-direction:row-reverse;flex-wrap:wrap-reverse;gap:8px;align-content:flex-start";
  wrap.append(base, pad);
  doc.body.append(wrap);

  // What the game hears (./inputEvents.js).
  const key = (type, code) => sendKey(type, code, doc.body);
  const mouse = (type, extra = {}) => sendMouse(type, extra, doc.body);

  // --- buttons -----------------------------------------------------------------------------
  const live = new Map(); // id -> { el, release }
  let shown = "";
  function press(spec) {
    if (spec.action) { actions[spec.action]?.(); return () => {}; }
    if (spec.mouse) { mouse("mousedown"); return () => mouse("mouseup"); }
    const codes = [...(spec.also ?? []), spec.code];
    for (const c of codes) key("keydown", c);
    const up = () => { for (const c of [...codes].reverse()) key("keyup", c); };
    if (spec.hold) return up;
    up();
    return () => {};
  }
  function button(spec) {
    const el = doc.createElement("button");
    el.type = "button";
    el.className = "px-touchbtn";
    el.dataset.touch = spec.id;
    if (spec.primary) el.dataset.primary = "1";
    el.textContent = spec.label;
    const entry = { el, release: null };
    const lift = () => { el.removeAttribute("data-down"); entry.release?.(); entry.release = null; };
    listen(el, "pointerdown", (e) => {
      e.preventDefault();
      capture(el, e.pointerId);
      if (entry.release) return;
      if (spec.hold) { el.dataset.down = "1"; entry.release = press(spec); }
    });
    // A tap acts when the finger lifts, as buttons do, so a phone counts it as a gesture
    // (needed to open the keyboard or start sound).
    listen(el, "pointerup", (e) => { e.preventDefault(); if (spec.hold) lift(); else press(spec); });
    listen(el, "pointercancel", lift);
    listen(el, "lostpointercapture", lift);
    listen(el, "touchstart", (e) => e.preventDefault(), { passive: false }); // no imitation mouse events
    listen(el, "contextmenu", (e) => e.preventDefault());
    entry.lift = lift;
    return entry;
  }
  function render(layout) {
    const sig = layout.buttons.map((b) => `${b.id}:${b.label}`).join("|");
    if (sig !== shown) {
      shown = sig;
      // Buttons that stay keep their element, so a finger holding one is not dropped.
      const next = new Set(layout.buttons.map((b) => b.id));
      for (const [id, entry] of live) if (!next.has(id)) { entry.lift(); entry.el.remove(); live.delete(id); }
      for (const spec of layout.buttons) {
        let entry = live.get(spec.id);
        if (!entry) live.set(spec.id, (entry = button(spec)));
        entry.el.textContent = spec.label;
        if (entry.el.parentNode !== pad) pad.append(entry.el);
      }
    }
    base.style.display = layout.stick ? "block" : "none";
    if (!layout.stick) endStick();
  }

  // --- the stick ---------------------------------------------------------------------------
  let stickId = null;
  const setStick = (v) => { knob.style.transform = `translate(${v.x * STICK_R}px,${v.y * STICK_R}px)`; move(v); };
  const fromEvent = (e) => {
    const r = base.getBoundingClientRect();
    return stickValue(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), STICK_R);
  };
  function endStick() { if (stickId === null) return; stickId = null; setStick({ x: 0, y: 0 }); }
  listen(base, "pointerdown", (e) => { e.preventDefault(); if (stickId !== null) return; stickId = e.pointerId; capture(base, e.pointerId); setStick(fromEvent(e)); });
  listen(base, "pointermove", (e) => { if (e.pointerId === stickId) setStick(fromEvent(e)); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) listen(base, type, (e) => { if (e.pointerId === stickId) endStick(); });
  listen(base, "touchstart", (e) => e.preventDefault(), { passive: false });

  // --- looking round -----------------------------------------------------------------------
  let drag = null, layout = { stick: false, look: false, buttons: [] };
  listen(canvas, "pointerdown", (e) => {
    if (drag || !layout.look) return;
    e.preventDefault();
    capture(canvas, e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  listen(canvas, "pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (context().session) mouse("mousemove", { movementX: dx * HANDS_PX, movementY: dy * HANDS_PX });
    else if (layout.look) look(dx * LOOK_PX, dy * LOOK_PX);
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) { drag = null; lookEnd(); } };
  listen(canvas, "pointerup", endDrag);
  listen(canvas, "pointercancel", endDrag);
  listen(canvas, "touchstart", (e) => e.preventDefault(), { passive: false });

  listen(window, "pointerup", () => onGesture(), { capture: true });
  // A call or a notification over the game must not leave a key held down.
  const releaseAll = () => { for (const entry of live.values()) entry.lift(); endStick(); drag = null; };
  listen(window, "blur", releaseAll);
  listen(doc, "visibilitychange", () => { if (doc.hidden) releaseAll(); });

  return {
    /** Once a frame: show the buttons that fit what the player is doing now. */
    update() { layout = touchLayout(context()); render(layout); },
    element: wrap,
    dispose() {
      releaseAll();
      ac.abort();
      wrap.remove();
      if (touchDevice) doc.documentElement.classList.remove("px-touch");
    },
  };
}
