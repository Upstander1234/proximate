// extricationView.js: the extrication equipment as things in the world, one view per device
// (scoop stretcher, long backboard, head blocks, patient straps, vacuum mattress, KED). It
// follows the bags and monitor: the device rides in the ambulance at its stow spot, is carried
// by a rescuer, and can be set down with weight (world/physics.js). The rules and state live
// in ems/extrication/kit.js; this file only shows them and never decides whether a move is
// allowed. Primitive meshes only, no new assets or dependencies.
import { MeshBuilder, TransformNode, Color3 } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";
import { LOOSE, RELEASE_M } from "../../world/gravity.js";
import { DEVICES } from "../../ems/extrication/devices.js";

const LOOK = {
  scoop: { loose: "scoopStretcher", color: "#D8A31E", accent: "#3B3F42" },
  board: { loose: "longBoard", color: "#C9772B", accent: "#E6E2D8" },
  headBlocks: { loose: "headBlocks", color: "#D9D3C4", accent: "#1F5FA8" },
  straps: { loose: "strapsPouch", color: "#2F5D8A", accent: "#1B1D1F" },
  vacuum: { loose: "vacuumMattress", color: "#3E6E52", accent: "#D9D3C4" },
  ked: { loose: "ked", color: "#54606B", accent: "#C9772B" },
};

export function createExtricationView(scene, host, id, { physics = null } = {}) {
  const def = DEVICES[id], look = LOOK[id];
  const root = new TransformNode(`ext_${id}`, scene);
  const mat = (name, hex) => toonMaterial(scene, `ext_${id}_${name}`, Color3.FromHexString(hex));
  const body = mat("body", look.color), accent = mat("accent", look.accent);
  const box = (name, size, pos, m) => {
    const b = MeshBuilder.CreateBox(`ext_${id}_${name}`, size, scene);
    b.parent = root; b.position.set(...pos); b.material = m; return b;
  };
  const parts = {};
  if (id === "scoop") {
    parts.left = box("left", { width: 0.2, height: 0.06, depth: 1.95 }, [-0.11, 0.03, 0], body);
    parts.right = box("right", { width: 0.2, height: 0.06, depth: 1.95 }, [0.11, 0.03, 0], body);
    for (const sx of [-1, 1]) {
      box(`latch${sx}`, { width: 0.05, height: 0.03, depth: 0.1 }, [sx * 0.05, 0.07, 0.85], accent);
      box(`latchb${sx}`, { width: 0.05, height: 0.03, depth: 0.1 }, [sx * 0.05, 0.07, -0.85], accent);
    }
  } else if (id === "board") {
    box("deck", { width: 0.43, height: 0.05, depth: 1.84 }, [0, 0.025, 0], body);
    for (const sz of [-0.7, -0.25, 0.25, 0.7]) box(`hole${sz}`, { width: 0.28, height: 0.012, depth: 0.06 }, [0, 0.052, sz], accent);
  } else if (id === "headBlocks") {
    for (const sx of [-1, 1]) box(`block${sx}`, { width: 0.11, height: 0.13, depth: 0.16 }, [sx * 0.13, 0.065, 0], body);
    parts.strap = box("strap", { width: 0.34, height: 0.012, depth: 0.04 }, [0, 0.14, 0], accent);
  } else if (id === "straps") {
    box("pouch", { width: 0.25, height: 0.13, depth: 0.17 }, [0, 0.065, 0], body);
    box("zip", { width: 0.26, height: 0.012, depth: 0.02 }, [0, 0.09, 0.07], accent);
  } else if (id === "vacuum") {
    parts.pad = box("pad", { width: 0.53, height: 0.12, depth: 1.92 }, [0, 0.06, 0], body);
    parts.valve = box("valve", { width: 0.05, height: 0.035, depth: 0.05 }, [0.17, 0.1, 0.9], accent);
  } else if (id === "ked") {
    box("vest", { width: 0.4, height: 0.55, depth: 0.1 }, [0, 0.28, 0], body);
    box("collar", { width: 0.26, height: 0.1, depth: 0.14 }, [0, 0.62, 0], accent);
    parts.straps = [-1, 0, 1].map((i) => box(`strap${i}`, { width: 0.42, height: 0.04, depth: 0.11 }, [0, 0.16 + i * 0.16, 0], accent));
  }
  let where = "stowed";
  // Put down, it has weight: it drops the last bit and rests on whatever is there (world/physics.js).
  const weight = physics?.item(root, LOOSE[look.loose]) ?? null;
  function stow() {
    weight?.take(); where = "stowed";
    root.parent = host; root.position.set(def.stow.x, def.stow.y, def.stow.z); root.rotation.set(0, 0, 0); root.setEnabled(true);
  }
  stow();
  return {
    root, id,
    get where() { return where; },
    stow,
    carry() { weight?.take(); where = "carried"; root.parent = null; root.setEnabled(false); },
    carryBy(node) { weight?.take(); where = "carried"; root.parent = node; root.position.set(0.28, 0.75, 0.24); root.setEnabled(true); },
    setDown(x, z, y = 0, yaw = 0) {
      weight?.take(); where = "down"; root.parent = null;
      root.position.set(x, y + (weight ? RELEASE_M : 0), z); root.rotation.set(0, yaw, 0); root.setEnabled(true);
      weight?.drop();
    },
    position() { root.computeWorldMatrix(true); return root.getAbsolutePosition(); },
    /** Show the kit's state for this device. `at` places a device that is on the patient. */
    sync(s = {}, at = null) {
      where = s.where ?? where;
      if (where === "onPatient" && at) {
        root.parent = null; root.setEnabled(true);
        root.position.set(at.x, at.y, at.z); root.rotation.set(0, at.yaw ?? 0, 0);
      } else if (where === "carried") root.setEnabled(false);
      else if (where === "stowed" || where === "down") root.setEnabled(true);
      if (id === "scoop") {
        const gap = s.split && !s.under ? 0.16 : 0;
        if (parts.left) parts.left.position.x = -0.11 - gap;
        if (parts.right) parts.right.position.x = 0.11 + gap;
      } else if (id === "headBlocks") {
        if (parts.strap) parts.strap.setEnabled(!!s.strapped);
      } else if (id === "vacuum") {
        if (parts.pad) parts.pad.scaling.y = s.rigid ? 0.75 : 1.25;
      } else if (id === "ked") {
        for (const m of parts.straps ?? []) m.setEnabled(!!s.applied);
      }
    },
  };
}

/** One view per device, in DEVICES order, stowed in the ambulance host. */
export function createExtricationViews(scene, host, { physics = null } = {}) {
  return new Map(Object.keys(DEVICES).map((id) => [id, createExtricationView(scene, host, id, { physics })]));
}
