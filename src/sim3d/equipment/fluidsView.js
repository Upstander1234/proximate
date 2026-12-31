// fluidsView.js: the IV fluid line as things in the world: the fluid bag, the tubing with its
// drip chamber, and the pressure bag. It follows the bags and monitor: each part rides in the
// ambulance at its stow spot, and shows at the patient when the kit's state says it is up. The
// rules and state live in ems/fluids/kit.js; this file only shows them and never decides
// whether a step is allowed. Primitive meshes only, no new assets or dependencies.
import { MeshBuilder, TransformNode, Color3 } from "@babylonjs/core";
import { toonMaterial } from "../render/toon.js";
import { LOOSE, RELEASE_M } from "../../world/gravity.js";

const STOW = {
  bag: { x: -0.86, y: 1.0, z: 0.28 },
  line: { x: -0.86, y: 0.92, z: 0.36 },
  pressureBag: { x: -0.86, y: 0.94, z: 0.44 },
};
const LOOK = {
  bag: { loose: "ivBag", color: "#DCE8EE", accent: "#2C6FA8" },
  line: { loose: "ivTubing", color: "#E8E2D4", accent: "#3B8E5A" },
  pressureBag: { loose: "ivPressureBag", color: "#31424E", accent: "#D8A31E" },
};

export function createFluidView(scene, host, id, { physics = null } = {}) {
  const look = LOOK[id], stowAt = STOW[id];
  const root = new TransformNode(`fluid_${id}`, scene);
  const mat = (name, hex) => toonMaterial(scene, `fluid_${id}_${name}`, Color3.FromHexString(hex));
  const body = mat("body", look.color), accent = mat("accent", look.accent);
  const box = (name, size, pos, m) => {
    const b = MeshBuilder.CreateBox(`fluid_${id}_${name}`, size, scene);
    b.parent = root; b.position.set(...pos); b.material = m; return b;
  };
  if (id === "bag") {
    box("bag", { width: 0.16, height: 0.28, depth: 0.07 }, [0, 0.14, 0], body);
    box("port", { width: 0.05, height: 0.04, depth: 0.04 }, [0, 0.0, 0], accent);
    box("label", { width: 0.1, height: 0.09, depth: 0.012 }, [0, 0.15, 0.04], accent);
  } else if (id === "line") {
    box("chamber", { width: 0.045, height: 0.11, depth: 0.045 }, [0, 0.55, 0], body);
    box("tubing", { width: 0.012, height: 0.55, depth: 0.012 }, [0, 0.24, 0], body);
    box("clamp", { width: 0.035, height: 0.05, depth: 0.025 }, [0, 0.3, 0], accent);
  } else {
    box("cuff", { width: 0.2, height: 0.34, depth: 0.1 }, [0, 0.17, 0], body);
    box("bulb", { width: 0.06, height: 0.08, depth: 0.06 }, [0.13, 0.08, 0], accent);
  }
  root.parent = host; root.position.set(stowAt.x, stowAt.y, stowAt.z); root.rotation.set(0, 0, 0);
  // Put down, it has weight: it drops the last bit and rests on whatever is there (world/physics.js).
  const weight = physics?.item(root, LOOSE[look.loose]) ?? null;
  function stow() {
    weight?.take();
    root.parent = host; root.position.set(stowAt.x, stowAt.y, stowAt.z); root.rotation.set(0, 0, 0); root.setEnabled(true);
  }
  let visible = true;
  return {
    root, id,
    stow,
    setDown(x, z, y = 0, yaw = 0) {
      weight?.take(); root.parent = null;
      root.position.set(x, y + (weight ? RELEASE_M : 0), z); root.rotation.set(0, yaw, 0); root.setEnabled(true);
      weight?.drop();
    },
    /** Show the kit's state. `at` places the line on a patient when there is one. */
    sync(s = {}, at = null) {
      if (id === "bag") {
        if (!s.spiked) { visible = false; stow(); return; }
        visible = true;
        if (at) {
          root.parent = null;
          root.position.set(at.x + 0.5, at.y + (s.hung ? s.heightM : 0.05), at.z);
          root.rotation.set(0, at.yaw ?? 0, 0);
        } else if (root.parent !== host) stow();
        root.setEnabled(true);
      } else if (id === "line") {
        if (!s.spiked || !s.primed || !at) { visible = false; stow(); return; }
        visible = true;
        root.parent = null;
        root.position.set(at.x + 0.44, at.y + (s.hung ? Math.max(0.1, s.heightM - 0.55) : 0.05), at.z);
        root.rotation.set(0, at.yaw ?? 0, 0);
        root.setEnabled(true);
      } else {
        if (!s.spiked || s.pressure !== "inflated" || !at) { visible = false; stow(); return; }
        visible = true;
        root.parent = null;
        root.position.set(at.x + 0.5, at.y + (s.hung ? s.heightM : 0.05), at.z);
        root.rotation.set(0, at.yaw ?? 0, 0);
        root.setEnabled(true);
      }
    },
    get visible() { return visible; },
  };
}

/** One view per part, in bag, line and pressure bag order, stowed in the ambulance host. */
export function createFluidViews(scene, host, { physics = null } = {}) {
  return new Map(["bag", "line", "pressureBag"].map((id) => [id, createFluidView(scene, host, id, { physics })]));
}
