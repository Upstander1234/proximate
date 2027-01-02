// thirdPerson.js: the player's own body in first person. The body is the character from the first-play
// screen (ui/customize.js): its build, height, shape, skin and hair, in the EMS uniform, since a call is worked
// on duty, or in what opts.look() says (life mode: the save's own look and the clothes worn now; dress() puts
// a changed look on). It walks when the player walks. The body is drawn a little behind the eye with its neck
// and head folded away, so the player sees their own chest, legs and feet and free look never meets the head
// from inside. Its arms fold away while the hands-on arms (people/handsOn.js) are out, so there are never two
// pairs.
import { WALK_CYCLE_M } from "../people/clipPose.js";
import { Color3, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import { spawnPerson } from "../people/person.js";
import { savedLook, applyLook, bodyMeshOf, DEFAULT_LOOK } from "../ui/customize.js";
import { createOutfitSlot } from "../people/playerOutfit.js";
import { HIDES_HAIR } from "../people/outfitIds.js";
import { applyToon } from "../render/toon.js";
import { createHairSwing } from "../people/hairSwing.js";
import { createHairSlot } from "../people/playerHair.js";
import { keepHeadOnNeck } from "../people/headWeights.js";
import { createUndershirt } from "../people/undershirt.js";
import { eyeHeightOf } from "../../world/units.js";
import { createPersonalGearView } from "./gearView.js";
import { DIRT, wearLook } from "../people/wearGrime.js";

const STRIDE = WALK_CYCLE_M; // one gait cycle per WALK_CYCLE_M
// First person: how far the body stands behind the eye, so the neck and shoulders stay out of the near plane [G].
const FP_BACK = 0.16, FP_BACK_CHEST = 0.34;
const FOLD = 0.001; // a joint scaled to this is out of sight

const onDuty = () => ({ ...(savedLook() ?? DEFAULT_LOOK), outfit: "emsuniform" });

export function createThirdPerson(scene, foot, { look: lookOf = onDuty, firstPersonBody = true } = {}) {
  // The first-person eyes sit where this body's eyes are.
  const fitEyes = () => foot.setEyeHeight(eyeHeightOf(lookOf()));
  fitEyes();
  let person = null, loading = null, phase = 0, last = null, gone = false;
  let chestView = () => false;
  let handsShown = () => false, mode = null;
  const own = new Set();
  let outfits = null, model = null, hair = null, undershirt = null;
  let gearView = null, gearSpec = null, wearState = null, wearMats = null, wearKey = "";
  // W287: a hi-vis vest on the player's chest when it has been put on at a road scene.
  let vest = null, vestOn = false;
  function ensureVest() {
    if (vest || !vestOn || !person?.joints?.Spine) return;
    const cloth = new StandardMaterial("hi_vis_vest_cloth", scene);
    cloth.diffuseColor = Color3.FromHexString("#D7F03A"); cloth.emissiveColor = Color3.FromHexString("#3A4208");
    cloth.specularColor = new Color3(0.05, 0.05, 0.05); cloth.backFaceCulling = false;
    const band = new StandardMaterial("hi_vis_vest_band", scene);
    band.diffuseColor = Color3.FromHexString("#EEF3F5"); band.emissiveColor = Color3.FromHexString("#555B60");
    const parts = [];
    for (const side of [-1, 1]) {
      const panel = MeshBuilder.CreateBox("hi_vis_vest_panel", { width: 0.34, height: 0.46, depth: 0.03 }, scene);
      panel.parent = person.joints.Spine; panel.position.set(0, 0.2, side * 0.15); panel.material = cloth;
      panel.isPickable = false; panel.checkCollisions = false; parts.push(panel);
      for (const y of [0.1, 0.3]) {
        const stripe = MeshBuilder.CreateBox("hi_vis_vest_stripe", { width: 0.345, height: 0.035, depth: 0.034 }, scene);
        stripe.parent = person.joints.Spine; stripe.position.set(0, 0.2 + y - 0.06, side * 0.151); stripe.material = band;
        stripe.isPickable = false; stripe.checkCollisions = false; parts.push(stripe);
      }
    }
    vest = parts;
  }
  function syncVest(shown) {
    ensureVest();
    for (const m of vest ?? []) m.setEnabled(vestOn && !!shown);
  }

  // Put the look on the loaded body: a file outfit loads the first time it is worn.
  async function wear(p, look) {
    const meshes = p.root.getChildMeshes(false).filter((m) => !outfits.meshes.includes(m));
    undershirt?.off(); // the body is redrawn for the new clothes
    const worn = await applyLook(meshes, p.root, look, outfits);
    for (const m of worn) { if (!own.has(m)) { applyToon({ getChildMeshes: () => [m] }, scene); keepHeadOnNeck(m); } m.checkCollisions = false; own.add(m); }
    collectWear();
    showHair(look);
    if (mode === "first") undershirt?.on();
  }
  // The clothes and boots that wear state can tint: everything on the body but skin, hair and eyes.
  function collectWear() {
    wearMats = new Map(); wearKey = "";
    for (const m of own) {
      const mt = m.material;
      if (!mt?.albedoColor) continue;
      const nm = `${mt.name ?? ""} ${m.name ?? ""}`;
      if (/MH_(skin|Lid|eyes|brows|lashes|pupils|Hair)|\bHair\b|hair_|\bskin\b|\beyes\b/i.test(nm)) continue;
      if (!wearMats.has(mt)) wearMats.set(mt, { color: mt.albedoColor.clone(), roughness: mt.roughness ?? 0.8 });
    }
  }
  function applyWear() {
    if (!wearState || !wearMats) return;
    const st = wearState.state;
    const key = [st.wet, st.dirty, st.creased].map((v) => Math.round(v * 60)).join(",");
    if (key === wearKey) return;
    wearKey = key;
    const look = wearLook(st), dirt = Color3.FromHexString(DIRT).toLinearSpace();
    for (const [mt, base] of wearMats) {
      const c = base.color.scale(look.shade);
      mt.albedoColor = look.dirt > 0 ? Color3.Lerp(c, dirt, look.dirt) : c;
      if ("roughness" in mt) mt.roughness = Math.max(0.18, Math.min(1, (base.roughness ?? 0.8) * look.roughness));
    }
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
      collectWear();
      person = p;
      gearView?.dispose();
      gearView = createPersonalGearView(scene, p.joints, gearSpec ?? { state: () => ({}) });
      return p;
    })();
    return loading;
  }

  let swing = null;
  /** Fold a joint (and everything hung from it, such as the hair) out of sight, or bring it back. */
  function fold(joint, away) { joint?.scaling.setAll(away ? FOLD : 1); }
  function update(dt) {
    if (person?.root.isEnabled()) swing?.update(dt);
    // A close-up (interact/session.js) borrows the view and gives this camera back when it ends.
    const first = firstPersonBody && foot.active && scene.activeCamera === foot.camera;
    if (first && !loading) load();
    const shown = first ? "first" : null;
    if (!person) return;
    applyWear();
    gearView?.update();
    person.root.setEnabled(!!shown);
    syncVest(shown);
    if (shown !== mode) {
      mode = shown; last = null;
      fold(person.joints.Neck, mode === "first"); // the head hangs from the neck, so it goes too
      if (mode === "first") undershirt?.on(); else undershirt?.off();
      for (const j of ["UpperArm_L", "UpperArm_R"]) fold(person.joints[j], false);
    }
    if (!shown) return;
    if (mode === "first") for (const j of ["UpperArm_L", "UpperArm_R"]) fold(person.joints[j], handsShown());
    const eye = foot.position, yaw = foot.yaw;
    const ground = eye.y - foot.eyeM;
    const r = person.root;
    r.rotationQuaternion = null;
    // Feet on the floor (the camera is at this body's eye height), standing a hand's width behind the eye.
    // Filmed from the chest (render/bodycam.js) the view is down inside the collar, so the body stands further back.
    const back = chestView() ? FP_BACK_CHEST : FP_BACK;
    r.position.set(eye.x - Math.sin(yaw) * back, ground, eye.z - Math.cos(yaw) * back);
    r.rotation.set(0, yaw + Math.PI, 0);
    const moved = last ? Math.hypot(eye.x - last.x, eye.z - last.z) : 0;
    last = { x: eye.x, z: eye.z };
    if (dt > 0 && moved / dt > 0.2) { phase += moved / STRIDE; person.setPose("walk", phase); }
    else person.setPose("stand");
  }

  return {
    update,
    /** fn() -> true while the hands-on arms are out; the first-person body folds its own arms then. */
    setHandsShown(fn) { handsShown = fn ?? (() => false); },
    /** fn() -> true while first person is filmed from the chest. */
    setChestView(fn) { chestView = fn ?? (() => false); },
    /** True for a mesh of the player's own body or hair (not a wall, for sound and camera probes). */
    owns: (m) => own.has(m),
    /** The responder's badge, stethoscope and shears: { name, service, state: () => locations }. */
    setPersonalGear(spec) {
      gearSpec = spec;
      gearView?.dispose();
      gearView = person ? createPersonalGearView(scene, person.joints, spec) : null;
    },
    /** The call's wear state (people/wearGrime.js): its clothes and boots take the tint. */
    setWear(w) { wearState = w; wearKey = ""; },
    /** W287: show or hide the hi-vis vest worn at a road scene. */
    setVest(on) { vestOn = !!on; syncVest(person?.root?.isEnabled?.()); },
    /** Put opts.look() on again (the clothes changed). A change of build reloads the body. */
    async dress() {
      fitEyes();
      if (!person) return;
      const look = lookOf();
      if (look.body !== model) {
        const old = person; person = null; loading = null; swing = null; mode = null;
        gearView?.dispose(); gearView = null; wearMats = null;
        outfits?.dispose(); undershirt = null; old.dispose(); own.clear();
        const p = await load();
        p?.root.setEnabled(false);
        return;
      }
      await wear(person, look);
    },
    dispose() { gone = true; gearView?.dispose(); outfits?.dispose(); person?.dispose(); },
  };
}
