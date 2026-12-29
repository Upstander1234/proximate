// circles.js: the interaction circles on a device in the hands. A circle sits on a part of the model.
// The player's hand is a small dot the mouse moves (a controller or a finger moves it the same way),
// and holding the button on a circle takes hold of that part until it is let go. What taking hold
// does is each device's own business. Nothing here orders the circles or says what to do with them;
// a circle names its part only while the hand is over it.
import { Matrix, Vector3 } from "@babylonjs/core";
import { ensureLook, FONT, INK } from "../ui/look.js";

/** How near the hand has to be to a circle to take hold of it, screen pixels. [G] */
export const GRAB_PX = 30;

/** The circle nearest (x, y) within reach, or null. `points` is [{ id, x, y }]. */
export function nearest(points, x, y, reach = GRAB_PX) {
  let best = null, near = reach;
  for (const p of points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= near) { near = d; best = p.id; }
  }
  return best;
}

/**
 * `circles()` lists what is on the device now: [{ id, part, at }] with `at` a world point.
 * `onGrab(id)`, `onDrag(id, dx, dy, dt)` and `onDrop(id)` are the device's.
 */
export function createCircles({ scene, canvas, cam, circles, onGrab, onDrag, onDrop }) {
  let x = 0, y = 0, held = null, layer = null;

  const box = () => canvas.getBoundingClientRect();
  /** A world point on the screen, pixels from the window's corner. */
  function screen(at) {
    const r = box();
    const p = Vector3.Project(at, Matrix.Identity(), cam.getViewMatrix().multiply(cam.getProjectionMatrix()), cam.viewport.toGlobal(r.width, r.height));
    return { x: r.left + p.x, y: r.top + p.y };
  }
  const points = () => { cam.computeWorldMatrix(true); scene.activeCamera?.getViewMatrix(); return circles().map((c) => ({ ...c, ...screen(c.at) })); };

  /** The hand starts between the eyes' middle and the device. */
  function reset() { const r = box(); x = r.left + r.width / 2; y = r.top + r.height / 2; held = null; }

  function move(dx, dy, dt) {
    const r = box();
    x = Math.max(r.left, Math.min(r.right, x + dx));
    y = Math.max(r.top, Math.min(r.bottom, y + dy));
    if (held) onDrag?.(held, dx, dy, dt);
  }
  function down() {
    if (held) return;
    held = nearest(points(), x, y);
    if (held) onGrab?.(held);
  }
  function up() {
    if (!held) return;
    const id = held;
    held = null;
    onDrop?.(id);
  }

  const dot = (p, size, fill, border) => `<div style="position:fixed;left:${p.x - size / 2}px;top:${p.y - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;background:${fill};border:${border};box-sizing:border-box"></div>`;
  function draw() {
    if (typeof document === "undefined") return;
    if (!layer) {
      ensureLook();
      layer = document.createElement("div");
      layer.dataset.circles = "";
      layer.style.cssText = `position:fixed;inset:0;z-index:11;pointer-events:none;font:12px ${FONT.body};color:${INK.text}`;
      document.body.append(layer);
    }
    const list = points(), over = held ?? nearest(list, x, y);
    const html = list.map((p) => dot(p, 24, p.id === held ? "#ffffff66" : "#0e100e44", `2px solid ${p.id === over ? "#ffffff" : "#ffffffaa"}`)
      + (p.id === over ? `<span style="position:fixed;left:${p.x + 16}px;top:${p.y - 9}px;background:#0e100ee6;border-radius:4px;padding:1px 6px;white-space:nowrap">${p.part}</span>` : "")).join("")
      + dot({ x, y }, 9, "#ffffff", "1px solid #000000aa");
    if (layer.innerHTML !== html) layer.innerHTML = html;
  }
  const hide = () => { layer?.remove(); layer = null; held = null; };

  return {
    reset, move, down, up, draw, hide,
    get held() { return held; },
    get hand() { return { x, y }; },
    /** Where each circle is on the screen, for checks. */
    points,
    screen,
  };
}
