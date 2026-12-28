// thirdPerson.js: the player's own body, seen from behind and above the shoulder. C toggles it while on
// foot. The body is the character from the first-play screen (ui/customize.js): its build, height, shape,
// skin and hair, in the EMS uniform, since a call is worked on duty, or in what opts.look() says (life mode:
// the save's own look and the clothes worn now; dress() puts a changed look on). It walks when the player walks. The
// camera pulls in where a wall, a vehicle or a person would come between it and the head. Off while kneeling at
// the patient's face and during close-ups.
// The same body is there in first person too (owner, 2026-12-21: the full body when looking down): drawn a
// little behind the eye with its neck and head folded away, so the player sees their own chest, legs and feet
// and free look never meets the head from inside. Its arms
// fold away while the hands-on arms (people/handsOn.js) are out, so there are never two pairs.
import { WALK_CYCLE_M } from "../people/clipPose.js";
import { standIdle } from "../people/standIdle.js";
import { FreeCamera, Vector3, Ray } from "@babylonjs/core";
import { spawnPerson } from "../people/person.js";
import { savedLook, applyLook, bodyMeshOf, DEFAULT_LOOK } from "../ui/customize.js";
import { createOutfitSlot } from "../people/playerOutfit.js";
import { HIDES_HAIR } from "../people/outfitIds.js";
import { applyToon } from "../render/toon.js";
import { createHairSwing } from "../people/hairSwing.js";
import { createHairSlot } from "../people/playerHair.js";
import { keepHeadOnNeck } from "../people/headWeights.js";
import { createUndershirt } from "../people/undershirt.js";
import { EYE_M } from "./onFoot.js";

const BACK = 2.4, UP = 0.35, STRIDE = WALK_CYCLE_M; // camera distance and rise (m); one gait cycle per WALK_CYCLE_M
// First person: how far the body stands behind the eye, so the neck and shoulders stay out of the near plane,
// and how far its own eye height may differ from the camera's before the feet would show it [G].
const FP_BACK = 0.16, FP_BACK_CHEST = 0.34, FP_EYE_SLACK = 0.2, EYE_ABOVE_HEAD_JOINT = 0.09;
const FOLD = 0.001; // a joint scaled to this is out of sight

const onDuty = () => ({ ...(savedLook() ?? DEFAULT_LOOK), outfit: "emsuniform" });

export function createThirdPerson(scene, foot, { signal, allowed = () => true, look: lookOf = onDuty, firstPersonBody = true } = {}) {
  const cam = new FreeCamera("thirdCam", new Vector3(0, EYE_M, 0), scene);
  cam.minZ = 0.1; // as onFoot.js
  cam.fov = foot.camera.fov;
  let on = false, person = null, loading = null, phase = 0, last = null, gone = false, idleT = 0;
  let chestView = () => false;
  let handsShown = () => false, bodyEye = null, mode = null;
  const own = new Set();
  let outfits = null, model = null, hair = null, undershirt = null;

  // Put the look on the loaded body: a file outfit loads the first time it is worn.
  async function wear(p, look) {
    const meshes = p.root.getChildMeshes(false).filter((m) => !outfits.meshes.includes(m));
    undershirt?.off(); // the body is redrawn for the new clothes
    const worn = await applyLook(meshes, p.root, look, outfits);
    for (const m of worn) { if (!own.has(m)) { applyToon({ getChildMeshes: () => [m] }, scene); keepHeadOnNeck(m); } m.checkCollisions = false; own.add(m); }
    showHair(look);
    if (mode === "first") undershirt?.on();
  }
  // Some outfits cover the hair (a hijab).
  function showHair(look) { for (const m of hair?.meshes ?? []) m.setEnabled(!HIDES_HAIR.has(look.outfit)); }

  function load() {
    loading ??= (async () => {
      const look = lookOf();
      model = look.body;
      const p = await spawnPerson(scene, { model: `player_${look.body}` }, { name: "self" });
      if (gone || scene.isDisposed) { p.dispose(); return null; } // left 3D while it loaded
      p.root.setEnabled(false); // not placed or folded until update(): a half-dressed body must not show
      const meshes = p.root.getChildMeshes(false);
      for (const m of meshes) keepHeadOnNeck(m);
      outfits = createOutfitSlot(scene, bodyMeshOf(meshes), { prefix: "self_" });
      undershirt = createUndershirt(bodyMeshOf(meshes), meshes.find((m) => /(?:^|_)base_0$/.test(m.name)));
      await wear(p, look);
      if (gone || scene.isDisposed) { p.dispose(); return null; }
      hair = createHairSlot(scene, p.joints.Head);
      const worn = await hair.wear(look.body, look.hair, look.hairColor);
      showHair(look);
      if (gone || scene.isDisposed) { p.dispose(); return null; }
      for (const m of worn) own.add(m);
      swing = createHairSwing(worn, p.joints.Head);
      for (const m of meshes) { m.isPickable = false; m.checkCollisions = false; own.add(m); }
      person = p;
      return p;
    })();
    return loading;
  }

  function set(want) {
    if (want === on) return;
    on = want;
    scene.activeCamera = on ? cam : foot.camera;
    if (on) { load(); swing?.reset(); }
    person?.root.setEnabled(on);
    last = null;
  }

  addEventListener("keydown", (e) => {
    if (e.code !== "KeyC" || e.repeat || !foot.active) return;
    if (!on && !allowed()) return;
    set(!on);
  }, { signal });

  // Anything solid that can be seen: a vehicle's body is drawn by meshes that are not its collider.
  const walls = (m) => m.isEnabled() && m.isVisible && (m.isPickable || m.checkCollisions) && !own.has(m);

  let swing = null;
  /** Fold a joint (and everything hung from it, such as the hair) out of sight, or bring it back. */
  function fold(joint, away) { joint?.scaling.setAll(away ? FOLD : 1); }
  /** The body's eye height above its feet, standing, from where its head joint is. */
  function measureEye() {
    person.setPose("stand");
    const r = person.root;
    r.computeWorldMatrix(true);
    for (const j of [person.joints.Hips, person.joints.Head]) j?.computeWorldMatrix(true);
    const head = person.joints.Head;
    return head ? head.getAbsolutePosition().y - r.position.y + EYE_ABOVE_HEAD_JOINT : EYE_M;
  }
  function update(dt) {
    if (person?.root.isEnabled()) swing?.update(dt);
    if (on && (!foot.active || !allowed())) {
      on = false; // getting back in already set the cab camera
      person?.root.setEnabled(false);
    }
    if (!on && scene.activeCamera === cam) scene.activeCamera = foot.camera;
    if (on && scene.activeCamera === foot.camera) scene.activeCamera = cam; // foot.enter (a door, the stairs) took it back
    // A close-up (interact/session.js) borrows the view and gives this camera back when it ends.
    const first = firstPersonBody && !on && foot.active && scene.activeCamera === foot.camera;
    if (first && !loading) load();
    const shown = on && scene.activeCamera === cam ? "third" : first ? "first" : null;
    if (!person) return;
    person.root.setEnabled(!!shown);
    if (shown !== mode) {
      mode = shown; last = null;
      fold(person.joints.Neck, mode === "first"); // the head hangs from the neck, so it goes too
      if (mode === "first") undershirt?.on(); else undershirt?.off();
      for (const j of ["UpperArm_L", "UpperArm_R"]) fold(person.joints[j], false);
    }
    if (!shown) return;
    if (mode === "first") for (const j of ["UpperArm_L", "UpperArm_R"]) fold(person.joints[j], handsShown());
    const eye = foot.position, yaw = foot.yaw;
    const ground = eye.y - EYE_M;
    const r = person.root;
    r.rotationQuaternion = null;
    if (mode === "first") {
      // Its own eye at the camera's height (within the slack), standing a hand's width behind it.
      bodyEye ??= measureEye();
      const lift = Math.max(-FP_EYE_SLACK, Math.min(FP_EYE_SLACK, EYE_M - bodyEye));
      // Filmed from the chest (render/bodycam.js) the view is down inside the collar, so the body stands further back.
      const back = chestView() ? FP_BACK_CHEST : FP_BACK;
      r.position.set(eye.x - Math.sin(yaw) * back, ground + lift, eye.z - Math.cos(yaw) * back);
    } else r.position.set(eye.x, ground, eye.z);
    r.rotation.set(0, yaw + Math.PI, 0);
    const moved = last ? Math.hypot(eye.x - last.x, eye.z - last.z) : 0;
    last = { x: eye.x, z: eye.z };
    if (dt > 0 && moved / dt > 0.2) { phase += moved / STRIDE; person.setPose("walk", phase); idleT = 0; }
    // Standing still in the body view they breathe and shift their weight, and ease out of the stride rather than snap
    // out of it (standIdle.js); the first-person body is only hands and feet, and stays as it was.
    else if (mode === "third" && dt > 0) { idleT += dt; person.drive(standIdle(idleT, { arms: "side" }), 1 - Math.exp(-12 * dt)); }
    else person.setPose("stand");
    if (mode === "first") return;

    const pitch = foot.camera.rotation.x; // down is positive
    const look = foot.viewYaw; // free look swings the camera round a body that keeps its heading
    const dir = new Vector3(Math.sin(look) * Math.cos(pitch), -Math.sin(pitch), Math.cos(look) * Math.cos(pitch));
    const head = new Vector3(eye.x, eye.y + 0.05, eye.z);
    const want = head.subtract(dir.scale(BACK)).add(new Vector3(0, UP, 0));
    const toCam = want.subtract(head);
    const len = toCam.length();
    toCam.normalize();
    // Five rays, the middle and four 25 cm round it, so the view does not slip through a doorway or
    // between seats into a cab: the camera stops short of the nearest thing any of them meets.
    const side = Vector3.Cross(toCam, Vector3.Up()).normalize(), up = Vector3.Cross(side, toCam).normalize();
    let d = len;
    for (const [a, b] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
      const from = head.add(side.scale(a)).add(up.scale(b));
      const hit = scene.pickWithRay(new Ray(from, toCam, len), walls);
      if (hit?.hit) d = Math.min(d, Math.max(0.3, hit.distance - 0.2));
    }
    cam.position.copyFrom(head.add(toCam.scale(d)));
    cam.setTarget(head.add(dir.scale(3)));
  }

  return {
    camera: cam, update,
    get active() { return on; },
    /** fn() -> true while the hands-on arms are out; the first-person body folds its own arms then. */
    setHandsShown(fn) { handsShown = fn ?? (() => false); },
    /** fn() -> true while first person is filmed from the chest. */
    setChestView(fn) { chestView = fn ?? (() => false); },
    /** True for a mesh of the player's own body or hair (not a wall, for sound and camera probes). */
    owns: (m) => own.has(m),
    /** Put opts.look() on again (the clothes changed). A change of build reloads the body. */
    async dress() {
      if (!person) return;
      const look = lookOf();
      if (look.body !== model) {
        const old = person; person = null; loading = null; swing = null; bodyEye = null; mode = null;
        outfits?.dispose(); undershirt = null; old.dispose(); own.clear();
        const p = await load();
        p?.root.setEnabled(on);
        return;
      }
      await wear(person, look);
    },
    off: () => set(false),
    dispose() { gone = true; outfits?.dispose(); person?.dispose(); cam.dispose(); },
  };
}
