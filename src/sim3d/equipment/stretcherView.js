// stretcherView.js: the cot's model (public/models/stretcher.glb) driven by the
// cot's state (createStretcher in stretcher.js). The state owns the rules; this
// file only shows them, so nothing here may decide whether a move is allowed.
//
// The glb is built at the load height with the head end toward Babylon +z (spec:
// src/assets/equipment/stretcher.md). Named nodes: CotDeck translates in y for
// the height, CotLegs scales in y from the ground for the same height, CotRailL /
// CotRailR fold down about their own hinge, CotStraps is shown while strapped.
import "@babylonjs/loaders/glTF";
import { ImportMeshAsync, TransformNode, MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { applyToon } from "../render/toon.js";
import { HEIGHTS, TRAVEL_S } from "./stretcher.js";
import { publicUrl } from "../../publicUrl.js";
import { playHand } from "../audio/handSounds.js";

/** The deck height the model was built at, in meters. Matches tools/blender/stretcher.py. */
export const BUILT_H = 0.83;

/** Rails folded: a quarter turn plus a little, so the rail hangs down the side. */
const RAIL_DOWN = 1.75;

/** Rolling into the mount: how far along +z (head first) the cot travels. */
export const LOAD_TRAVEL = 2.2;

export async function createStretcherView(scene, { url = publicUrl("/models/stretcher.glb"), toon = true, lightDir } = {}) {
  const res = await ImportMeshAsync(url, scene);
  const root = res.meshes[0];                 // glTF __root__
  const host = new TransformNode("stretcher", scene);
  root.parent = host;
  root.position.set(0, 0, 0);
  const materials = toon ? applyToon(root, scene, lightDir ? { lightDir } : {}) : new Map();

  const find = (n) => scene.getNodeByName(n) ?? scene.getNodeById(n);
  const deck = find("CotDeck"), legs = find("CotLegs");
  const railL = find("CotRailL"), railR = find("CotRailR"), straps = find("CotStraps");
  for (const n of [deck, legs, railL, railR, straps]) if (n) n.rotationQuaternion = null;
  // W327: the linen on the deck. Clean is a white sheet, used is a soiled pad, stripped is none.
  const linenMat = new StandardMaterial("cot_linen_mat", scene);
  linenMat.diffuseColor = Color3.FromHexString("#E8EAE6");
  const linen = MeshBuilder.CreateBox("cot_linen", { width: 0.46, height: 0.035, depth: 1.6 }, scene);
  linen.material = linenMat; linen.parent = host; linen.isPickable = false;
  let linenState = "clean";
  function setLinen(state) {
    const s = ["clean", "used", "stripped"].includes(state) ? state : "clean";
    if (s === linenState) return;
    linenState = s;
    linenMat.diffuseColor = Color3.FromHexString(s === "clean" ? "#E8EAE6" : "#C7BBA4");
  }

  /** Put the cot on the ground somewhere in the world, facing a heading in radians. */
  function place(x, z, yaw = 0, y = 0) { host.position.set(x, y, z); host.rotation.y = yaw; }

  // Where the cot sits once it is locked in the mount; the roll in and out is
  // measured back from here along the module's own -z.
  let mount = null;
  let prevSig = null, prevProgress = null, prevPos = null;
  /** Ride with the ambulance: parent to the vehicle model's host, on the box floor. */
  function stow(parent, { x = 0, y = 0, z = 0, yaw = 0 } = {}) {
    host.parent = parent; mount = { x, y, z, yaw };
    host.position.set(x, y, z); host.rotation.y = yaw;
  }
  function unstow() { host.parent = null; mount = null; }

  /** Show the cot's state. Call it every frame; it reads, it never writes. `linen` is the W327 linen state. */
  function sync(state, linenNow = null) {
    if (linenNow != null) setLinen(linenNow);
    const from = state.moving ? HEIGHTS[state.moving.from] : HEIGHTS[state.heightIndex];
    const to = state.moving ? HEIGHTS[state.moving.to] : from;
    // Mid-travel the deck sits between the two stops, by how much of the move is done.
    const k = state.moving ? Math.min(1, Math.max(0, 1 - state.moving.left / TRAVEL_S)) : 1;
    const h = from + (to - from) * k;
    if (deck) deck.position.y = h - BUILT_H;
    if (legs) legs.scaling.y = h / BUILT_H;
    if (railL) railL.rotation.z = state.railL === "up" ? 0 : -RAIL_DOWN;
    if (railR) railR.rotation.z = state.railR === "up" ? 0 : RAIL_DOWN;
    if (straps) straps.setEnabled(!!state.strapped && !!state.patient);
    linen.setEnabled(linenState !== "stripped");
    linen.position.set(0, h + 0.02, 0);
    if (linenState === "used") { linen.position.x = 0.03; linen.rotation.y = 0.04; } else { linen.position.x = 0; linen.rotation.y = 0; }
    // Loading: the cot rolls head first into the mount, and its legs fold as the
    // undercarriage reaches the floor, which the model stands in for by scaling.
    // loadProgress runs 0 to 1 rolling in and 1 to 0 rolling out, so the cot is seen leaving too.
    const p = state.loadProgress;
    if (p > 0 && legs) legs.scaling.y = Math.max(0.02, (h / BUILT_H) * (1 - p));
    if (mount) host.position.z = mount.z - (1 - p) * LOAD_TRAVEL;
    // Gear sounds: a latch clicks when the rails, straps, brake, height stop or lock change, and
    // the wheels roll while the cot is pushed or rolled into the mount.
    const sig = [state.railL, state.railR, state.strapped, state.brake, state.locked, state.site, state.heightIndex].join("|");
    if (prevSig !== null && sig !== prevSig) playHand("cotLatch", 0.7);
    const rolled = prevProgress !== null && Math.abs(p - prevProgress) > 1e-4;
    const moved = !!prevPos && Math.hypot(host.position.x - prevPos.x, host.position.z - prevPos.z, host.position.y - prevPos.y) > 0.0015;
    if (rolled || moved) playHand("cotWheel", rolled ? 0.8 : 0.55);
    prevSig = sig; prevProgress = p; prevPos = { x: host.position.x, y: host.position.y, z: host.position.z };
    return { h, loadProgress: p };
  }

  function dispose() {
    try { linen.dispose(); } catch { /* already gone */ }
    try { linenMat.dispose(); } catch { /* already gone */ }
    try { host.dispose(false, true); } catch { /* already gone */ }
  }

  return { host, root, materials, place, stow, unstow, sync, setLinen, dispose, nodes: { deck, legs, railL, railR, straps, linen } };
}
