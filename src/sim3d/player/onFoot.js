// onFoot.js: the player on foot. A first-person camera with an ellipsoid collider
// (Babylon's camera collisions against meshes with checkCollisions), gravity, and
// walking speeds from gait studies. Mouse look uses pointer lock while on foot: the mouse turns
// the body, and in free look (freeLook.js) only the head, so the walk keeps its heading.
import { UniversalCamera, Vector3 } from "@babylonjs/core";
import { STICK_HURRY } from "../ui/touchMap.js";
import { onKeysLost } from "./keyGuard.js";
import { EYE_HEIGHT_M, GRAVITY } from "../../world/units.js";

// Comfortable walking speed about 1.4 m/s; brisk/jog for an emergency about 2.5 m/s
// (Bohannon 1997, Age Ageing 26:15; jog threshold about 2.0-2.5 m/s). [A]
export const WALK_MPS = 1.4, HURRY_MPS = 2.5;
// Colliders in this group do not stop the walker: a low step like the sidewalk is stood on through
// setGround, because the ellipsoid cannot reliably climb a 0.15 m ledge.
export const STEP_GROUP = 2;
// How far the head turns from the body in free look, and how far the view tips, radians [G].
const HEAD_YAW = 2.4, PITCH_MAX = 1.45;
const clamp = (v, m) => Math.max(-m, Math.min(m, v));

export function createOnFoot(scene, canvas, { signal, sensitivity = () => 1, invertY = () => false, tapToHurry = () => false, freePointer = () => false } = {}) {
  scene.collisionsEnabled = true;
  scene.gravity = new Vector3(0, -GRAVITY / 60, 0); // per-frame units for camera gravity
  let eyeM = EYE_HEIGHT_M; // standing eye height; setEyeHeight fits it to the player's body
  const cam = new UniversalCamera("footCam", new Vector3(0, eyeM, 0), scene);
  cam.minZ = 0.1; cam.fov = 1.05; // a nearer near plane makes far surfaces flicker; walls stop 0.25 m out
  // Ellipsoid radii: shoulder half-width 0.25 m; half of eye height so the bottom
  // touches the floor when the eye is at eyeM.
  cam.ellipsoid = new Vector3(0.25, eyeM / 2, 0.25);
  cam.ellipsoidOffset = new Vector3(0, 0, 0);
  cam.checkCollisions = true;
  cam.collisionMask = ~STEP_GROUP;
  cam.applyGravity = false; // gravity is in the displacement passed to the collider below
  cam.inputs.clear(); // movement and look are driven below, not by Babylon's defaults
  let yaw = 0, pitch = 0, active = false;
  let knelt = null; // where the eyes were before kneeling (compressions), or null on your feet
  const KNEEL_BACK_M = 0.3, KNEEL_UP_M = 0.62; // eyes back from and above the breastbone
  let free = false, headYaw = 0, headPitch = 0;
  const viewPitch = () => clamp(pitch + headPitch, PITCH_MAX);
  let pace = null;      // m/s cap while the hands are on something heavy, or null
  let groundAt = null;  // (x, z, feetY) -> height of a stair under the player, or null
  let keepOut = null;   // (from, to, dt) -> where a step past the cot and floor kit ends (keepOut.js)
  const keys = new Set();
  const stick = { x: 0, y: 0 }; // a touch stick (../ui/touchControls.js), y down the screen
  // Tap to hurry: a Shift pressed and let go on its own switches the pace (Shift with another key does not).
  let hurrying = false, lone = null;
  // Held keys are followed even off foot, so a walking key held while stepping out keeps walking.
  const onKey = (e) => {
    const shift = e.code === "ShiftLeft" || e.code === "ShiftRight";
    if (e.type === "keydown") {
      keys.add(e.code);
      if (active && !e.repeat) lone = shift ? e.code : null;
    } else {
      keys.delete(e.code);
      if (active && lone === e.code && tapToHurry()) hurrying = !hurrying;
      if (lone === e.code) lone = null;
    }
  };
  addEventListener("keydown", onKey, { signal }); addEventListener("keyup", onKey, { signal });
  onKeysLost(() => { keys.clear(); lone = null; }, { signal });
  /** Turn by a mouse-sized movement, in pixels. */
  const turn = (dx, dy) => {
    if (!active) return;
    const k = 0.0025 * sensitivity();
    if (invertY()) dy = -dy;
    if (free) {
      headYaw = clamp(headYaw + dx * k, HEAD_YAW);
      headPitch = viewPitch() - pitch - dy * k;
    } else {
      yaw += dx * k;
      pitch = clamp(pitch - dy * k, PITCH_MAX);
    }
  };
  const onMove = (e) => {
    if (document.pointerLockElement !== canvas) return;
    turn(e.movementX, e.movementY);
  };
  addEventListener("mousemove", onMove, { signal });
  canvas.addEventListener("click", () => { if (active && !freePointer() && document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {}); }, { signal });

  function enter(at, facingYaw) {
    knelt = null;
    active = true; hurrying = false; lone = null; yaw = facingYaw; pitch = 0; headYaw = 0; headPitch = 0;
    // Place the ellipsoid center: eye at eyeM above the ground under `at`.
    cam.position.set(at.x, (at.y ?? 0) + eyeM + 0.05, at.z); // at.y: the floor, for an upper storey
    scene.activeCamera = cam;
  }
  /** keepLock: the caller goes on using the mouse (getting into the cab). */
  function stand() { if (knelt) { cam.position.copyFrom(knelt); knelt = null; } }
  /** Down on your knees over `chest` (world), looking at it. Walking, or stand(), gets you up. */
  function kneel(chest) {
    if (!active || knelt) return;
    knelt = cam.position.clone();
    let x = cam.position.x - chest.x, z = cam.position.z - chest.z;
    const d = Math.hypot(x, z) || 1;
    x /= d; z /= d;
    cam.position.set(chest.x + x * KNEEL_BACK_M, chest.y + KNEEL_UP_M, chest.z + z * KNEEL_BACK_M);
    yaw = Math.atan2(-x, -z); headYaw = 0; headPitch = 0; pitch = -Math.atan2(KNEEL_UP_M, KNEEL_BACK_M);
    aim();
  }
  function exit({ keepLock = false } = {}) { stand(); active = false; lone = null; if (!keepLock && document.pointerLockElement === canvas) document.exitPointerLock?.(); }

  function update(dt) {
    if (!active) return;
    let f = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
    let r = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
    const held = keys.has("ShiftLeft") || keys.has("ShiftRight");
    let speed = (tapToHurry() ? hurrying : held) ? HURRY_MPS : WALK_MPS;
    if (knelt) {
      if (!f && !r && !stick.x && !stick.y) { aim(); return; }
      stand();
    }
    let len = Math.hypot(f, r) || 1;
    // A stick part way over is a slow walk; pushed to its rim it is a hurried one.
    const push = Math.min(1, Math.hypot(stick.x, stick.y));
    if (!f && !r && push > 0) {
      f = -stick.y; r = stick.x; len = Math.hypot(f, r);
      speed = push >= STICK_HURRY ? HURRY_MPS : WALK_MPS * (push / STICK_HURRY);
    }
    if (pace != null) speed = Math.min(speed, pace);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const mx = ((f * fx + r * fz) / len) * speed * dt, mz = ((f * fz - r * fx) / len) * speed * dt;
    // Horizontal move plus gravity, resolved against colliders in one call.
    // FreeCamera._collideWithWorld (Babylon internal, returns nothing) moves the camera
    // through the collision coordinator.
    const from = { x: cam.position.x, z: cam.position.z };
    cam._collideWithWorld(new Vector3(mx, scene.gravity.y, mz));
    if (keepOut) { const p = keepOut(from, cam.position, dt); cam.position.x = p.x; cam.position.z = p.z; }
    // Stairs are not colliders (an ellipsoid cannot climb a riser and would slide back down a ramp):
    // a flight is a walking surface the feet are lifted onto.
    if (groundAt) {
      const g = groundAt(cam.position.x, cam.position.z, cam.position.y - eyeM);
      if (g !== null && g > cam.position.y - eyeM) cam.position.y = g + eyeM;
    }
    aim();
  }
  /** Point the eyes where the mouse has turned them. */
  function aim() { if (active) cam.rotation.set(-viewPitch(), yaw + headYaw, 0); }

  return {
    camera: cam, enter, exit, update, aim, kneel, stand,
    get kneeling() { return !!knelt; },
    setStick(v) { stick.x = v.x; stick.y = v.y; },
    look: turn,
    /** While on, the mouse moves the head only; letting go faces the way the body does. */
    setFreeLook(v) { free = !!v; if (!free) { headYaw = 0; headPitch = 0; } },
    /** Where the eyes point: the body's heading plus the head's turn. */
    get viewYaw() { return yaw + headYaw; },
    setGround(fn) { groundAt = fn; },
    setKeepOut(fn) { keepOut = fn; },
    /** Cap the walking speed (m/s), or null for none. */
    setPace(v) { pace = v; },
    // The listeners come off with the caller's AbortController; this releases the
    // pointer lock, which outlives the scene.
    dispose() { if (document.pointerLockElement === canvas) document.exitPointerLock(); },
    get active() { return active; },
    get position() { return cam.position; },
    /** Standing eye height above the feet, meters. position.y - eyeM is the floor. */
    get eyeM() { return eyeM; },
    /** Fit the eyes (and the collider under them) to a body; the feet stay where they are. */
    setEyeHeight(m) {
      const rise = m - eyeM;
      eyeM = m; cam.ellipsoid.y = m / 2;
      if (knelt) knelt.y += rise; else if (active) cam.position.y += rise;
    },
    get yaw() { return yaw; }, set yaw(v) { yaw = v; },
    get pitch() { return pitch; }, set pitch(v) { pitch = v; },
    pressKey: (code, down) => onKey({ type: down ? "keydown" : "keyup", code }),
  };
}
