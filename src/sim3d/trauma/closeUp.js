// closeUp.js: the close view every hands-on trauma item shares. The player looks down at one place
// on the patient and works there with the mouse: it moves what is in their hands, the left button
// grips or presses, Escape or the right button puts everything down. No prompts and no targets are
// drawn. A tool is data and handlers: { begin(), end(), site(), grip(down), drag(dx, dy, dt),
// key(code), update(dt, view) } where `view` turns meters on the skin into world points.
import { Vector3, FreeCamera, Ray } from "@babylonjs/core";

// Where the eyes and elbows are for someone kneeling at the patient's side, meters. [G]
const EYE_UP = 0.42, EYE_OUT = 0.26, ELBOW_UP = 0.17, ELBOW_OUT = 0.36, ELBOW_APART = 0.2;

export function createCloseUp({ scene, canvas, handsOn, signal, patient }) {
  const cam = new FreeCamera("traumaClose", new Vector3(0, 1, 0), scene);
  cam.minZ = 0.22; cam.fov = 0.8; // a table or a sofa arm right under the eyes is not drawn over the work
  let tool = null, before = null, locked = false, lastT = 0, view = null, flip = 1;

  const eyeAt = (site, side) => { const k = site.far ?? 1; return site.at.add(site.n.scale(EYE_UP * k)).add(side.scale(EYE_OUT * k)); };
  const isPatient = (m) => { for (let p = m; p; p = p.parent) if (p === patient.root) return true; return false; };
  // The player's own hands, and what these tools draw, are never in the way.
  const ours = (m) => /^(tr|tq|sp|cc|cs|nd)_/.test(m.name) || /^hands_/.test(m.material?.name ?? "");
  const scenery = (m) => m.isVisible && m.isEnabled() && !ours(m) && !isPatient(m);
  /** How much of the work a table or a sofa hides from someone kneeling on that side. */
  function blocked(site, side) {
    const eye = eyeAt(site, side);
    let hidden = 0;
    for (const [along, out] of [[0, 0], [-0.18, 0], [0.18, 0], [0, 0.15], [-0.18, 0.15], [0.18, 0.15]]) {
      const from = site.at.add(site.along.scale(along)).add(side.scale(out)).add(site.n.scale(0.05));
      const to = eye.subtract(from), far = to.length();
      if (scene.pickWithRay(new Ray(from, to.normalize(), far), scenery)?.hit) hidden++;
    }
    return hidden;
  }

  function frame(raw) {
    const site = flip > 0 ? raw : { ...raw, side: raw.side.scale(-1) };
    cam.position = eyeAt(site, site.side);
    cam.upVector = site.n.clone();
    cam.setTarget(site.at.clone());
    const fwd = site.at.subtract(cam.position).normalize();
    const right = Vector3.Cross(site.n, fwd).normalize(), top = Vector3.Cross(fwd, right).normalize();
    // On the skin: x to the player's right, y away from them, out from the skin.
    const away = Vector3.Cross(right, site.n).normalize();
    const elbow = (s) => site.at.add(site.n.scale(ELBOW_UP)).add(site.side.scale(ELBOW_OUT)).add(right.scale(s * ELBOW_APART));
    view = { ...site, right, top, away, elbowL: elbow(-1), elbowR: elbow(1),
      point: (x, y, out = 0) => site.at.add(right.scale(x)).add(away.scale(y)).add(site.n.scale(out)) };
  }

  function open(next) {
    if (tool) return false;
    const site = next.site();
    if (!site) return false;
    tool = next; before = scene.activeCamera;
    // Kneel on the other side of the patient when something is in the way on this one.
    flip = blocked(site, site.side.scale(-1)) < blocked(site, site.side) ? -1 : 1;
    frame(site);
    scene.activeCamera = cam;
    canvas.requestPointerLock?.()?.catch?.(() => {});
    tool.begin?.();
    return true;
  }

  function end() {
    if (!tool) return;
    const was = tool;
    tool = null;
    scene.activeCamera = before;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    locked = false;
    handsOn.hold(null);
    was.end?.();
  }

  // Captured first, so walking, the ring and the pause menu do not also act on these.
  const listen = (type, fn) => addEventListener(type, (e) => { if (!tool) return; e.stopImmediatePropagation(); e.preventDefault(); fn(e); }, { capture: true, signal });
  listen("mousemove", (e) => {
    const dt = Math.max(1 / 240, (e.timeStamp - (lastT || e.timeStamp - 16)) / 1000);
    lastT = e.timeStamp;
    tool.drag?.(e.movementX, e.movementY, dt);
  });
  listen("mousedown", (e) => { if (e.button === 0) tool.grip?.(true); else end(); });
  listen("mouseup", () => tool.grip?.(false));
  listen("contextmenu", () => {});
  listen("click", () => { if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); });
  listen("keydown", (e) => { if (e.code === "Escape") end(); else if (!e.repeat) tool.key?.(e.code); });
  addEventListener("blur", () => tool?.grip?.(false), { signal });
  // Key releases are not swallowed: a key held when the close-up opened must still come up for the feet.
  addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) locked = true; else if (tool && locked) end();
  }, { signal });

  return {
    open, end,
    get active() { return !!tool; },
    get tool() { return tool; },
    update(dt) {
      if (!tool) return;
      const site = tool.site();
      if (!site) { end(); return; }
      frame(site); // the part can move under the hands: a roll, a sit-up, the cot
      tool.update?.(dt, view);
    },
    dispose() { end(); cam.dispose(); },
  };
}
