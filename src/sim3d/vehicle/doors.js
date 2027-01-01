// doors.js: the ambulance's hinged doors. Each door is a glTF node whose origin is
// its hinge (tools/blender/ambulance_type3.py), swung about the vertical axis.
import { Quaternion, Vector3 } from "@babylonjs/core";
import { playHand } from "../audio/handSounds.js";

// Sign is the outward direction in the glTF frame. [A] stop angles: a van cab door
// checks at about 70 degrees, a module rear door swings past square to the body.
const DOORS = {
  driver: { node: "Door_Driver", sign: -1, open: 70 },
  passenger: { node: "Door_Passenger", sign: 1, open: 70 },
  rearDriver: { node: "Door_Rear_Driver", sign: -1, open: 110 },
  rearCurb: { node: "Door_Rear_Curb", sign: 1, open: 110 },
  side: { node: "Door_Side", sign: 1, open: 100, optional: true }, // a van has none
};
const DEG_PER_S = 140; // [A] an unhurried swing by hand
const UP = new Vector3(0, 1, 0);

/** Returns null for a model with no door nodes (the plain box). */
export function createDoors(scene) {
  const doors = {};
  for (const [id, d] of Object.entries(DOORS)) {
    const node = scene.getTransformNodeByName(d.node) ?? scene.getMeshByName(d.node);
    if (!node && d.optional) continue;
    if (!node) return null;
    node.rotationQuaternion ??= Quaternion.Identity();
    doors[id] = { ...d, node, angle: 0, target: 0 };
  }
  const set = (ids, open) => {
    let moved = false;
    for (const id of [].concat(ids)) if (doors[id] && doors[id].target !== (open ? doors[id].open : 0)) {
      doors[id].target = open ? doors[id].open : 0; moved = true;
    }
    if (moved) playHand("compartment", open ? 0.8 : 0.7);
  };
  return {
    set,
    /** Asked to be open, whether or not it has finished swinging. */
    isOpen: (id) => (doors[id]?.target ?? 0) > 0,
    has: (id) => !!doors[id],
    angle: (id) => doors[id].angle,
    update(dt) {
      for (const d of Object.values(doors)) {
        if (d.angle === d.target) continue;
        const step = DEG_PER_S * dt;
        d.angle += Math.max(-step, Math.min(step, d.target - d.angle));
        Quaternion.RotationAxisToRef(UP, (d.sign * d.angle * Math.PI) / 180, d.node.rotationQuaternion);
      }
    },
  };
}
