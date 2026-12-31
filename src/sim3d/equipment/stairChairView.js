// stairChairView.js: the stair chair's model (public/models/stair_chair.glb) driven by the chair's
// state (createStairChair in stairChair.js). The state owns the rules; this file only shows them,
// so nothing here may decide whether a move is allowed. Same split as stretcherView.js.
//
// The glb is built OPEN, with the patient facing Babylon +z, which is the way the cot's head end
// faces too, so a chair and a cot placed in the same scene agree about forward without an extra
// turn. Node names and the origin each one turns or slides about (spec:
// src/assets/equipment/stair_chair.md, built by tools/blender/stair_chair.py):
//
//   ChairFrame      origin on the floor between the rear wheels; the chair tilts about this line
//   ChairSeat       origin at the seat-back hinge; swings up to fold
//   ChairFootrest   origin at the front of the seat rails; swings up to stow
//   ChairTopHandle  origin at its stowed height; slides up the back frame
//   ChairLiftBar    origin at its stowed position; slides forward (+z) out of the frame
//   ChairTracks     origin at the lower rear of the back frame; swings out to lie on the nosings
//   ChairStraps     shown while the patient is strapped in
//
// src/scripts/verifyStairChair.mjs holds those seven names against the model's own, so a rename on
// either side is caught without a browser.
import "@babylonjs/loaders/glTF";
import { ImportMeshAsync, TransformNode } from "@babylonjs/core";
import { applyToon } from "../render/toon.js";
import { TRACK_RAKE_DEG, NODES, HANDLE_RISE } from "./stairChair.js";
import { publicUrl } from "../../publicUrl.js";

const RAD = Math.PI / 180;
/** Folded: the seat pan lies against the back frame, a quarter turn up about its hinge. */
const SEAT_FOLD = Math.PI / 2;
/** Stowed: the footrest swings up against the front legs, a little past vertical so it latches. */
const FOOT_STOW = 1.75;
/** How far the foot lift bar pulls forward out of the frame, in meters. Our design. */
export const LIFT_OUT = 0.18;

export async function createStairChairView(scene, { url = publicUrl("/models/stair_chair.glb"), toon = true, lightDir } = {}) {
  const res = await ImportMeshAsync(url, scene);
  const root = res.meshes[0];                 // glTF __root__
  const host = new TransformNode("stairChair", scene);
  root.parent = host;
  root.position.set(0, 0, 0);
  const materials = toon ? applyToon(root, scene, lightDir ? { lightDir } : {}) : new Map();

  const find = (n) => scene.getNodeByName(n) ?? scene.getNodeById(n);
  const node = Object.fromEntries(NODES.map((n) => [n, find(n)]));
  // Euler, not quaternion, because every motion here is one hinge about one axis.
  for (const n of Object.values(node)) if (n) n.rotationQuaternion = null;

  /** Put the chair on the ground somewhere in the world, facing a heading in radians. */
  function place(x, z, yaw = 0, y = 0) { host.position.set(x, y, z); host.rotation.y = yaw; }
  /** Ride with something else: the ambulance module, or a rescuer's hands. */
  function attach(parent, { x = 0, y = 0, z = 0, yaw = 0 } = {}) {
    host.parent = parent; host.position.set(x, y, z); host.rotation.y = yaw;
  }
  function detach() { host.parent = null; }

  /** Show the chair's state. Call it every frame; it reads, it never writes. */
  function sync(chair) {
    const s = chair.state;
    // Part way through a fold or a track swing the node sits between its two ends. The rules keep
    // the clock and publish how far through it is (`busyPart`); this only reads it. `busy` names
    // the move: "unfold", "fold", "tracks_deployed" or "tracks_stowed".
    const k = chair.busyPart ?? 1;
    const openK = chair.busy === "unfold" ? k : chair.busy === "fold" ? 1 - k : (s.open ? 1 : 0);
    if (node.ChairSeat) node.ChairSeat.rotation.x = SEAT_FOLD * (1 - openK);
    if (node.ChairFootrest) node.ChairFootrest.rotation.x = s.footrest === "down" ? 0 : FOOT_STOW;
    if (node.ChairTopHandle) node.ChairTopHandle.position.y = s.topHandle === "extended" ? HANDLE_RISE : 0;
    if (node.ChairLiftBar) node.ChairLiftBar.position.z = s.liftBar === "out" ? LIFT_OUT : 0;
    // The tracks swing out off the back frame by the rake the rules measure a descent against.
    const trackK = chair.busy === "tracks_deployed" ? k : chair.busy === "tracks_stowed" ? 1 - k
      : (s.tracks === "deployed" ? 1 : 0);
    // The hinge is at the lower rear and the tracks run up the back frame when stowed, so a
    // positive turn swings their upper end back away from the frame, onto the nosings.
    if (node.ChairTracks) node.ChairTracks.rotation.x = TRACK_RAKE_DEG * RAD * trackK;
    if (node.ChairStraps) node.ChairStraps.setEnabled(!!s.patient && (s.straps.chest || s.straps.legs));
    // The whole chair tilts back about the line between its rear wheels, which is where
    // ChairFrame's own origin is, so this is the same pivot the descent rules reason about.
    if (node.ChairFrame) node.ChairFrame.rotation.x = (s.tilt ?? 0) * RAD;
  }

  function dispose() { host.dispose(false, true); }

  return { host, node, materials, place, attach, detach, sync, dispose };
}
