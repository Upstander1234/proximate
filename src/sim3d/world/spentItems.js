// spentItems.js: what the hands are finished with does not vanish. Gloves, the naloxone carton and
// the fired spray are let go beside the player and fall (world/physics.js). Needles and lancets go
// into a sharps container that the crew set down. None of it is in the walking colliders, so it
// never blocks a step. Sizes are in ../../world/gravity.js SPENT.
import { Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { SPENT } from "../../world/gravity.js";

/** Where each thing leaves the hands, meters ahead of and to the right of the player. */
const FROM = { gloves: [0.18, -0.2], carton: [0.22, 0.02], sprayer: [0.18, 0.2], sharps: [0.1, 0.22] };
const DROP_M = 0.45;   // the hands of somebody kneeling or bent over, above the floor
const KEEP = 6;        // of each kind, so a player pulling gloves on and off does not pile them up
const SHARPS_M = 3;    // further from the container than this and it comes with you
// Gloves as the hands wear them (people/handsOn.js), the carton and spray as in interact/session.js.
const HEX = { gloves: "#6B54B4", board: "#F1F0EC", band: "#5A6E8C", plastic: "#ECEAE4", plunger: "#B4303A", bin: "#C8312B", lid: "#E9EEF2", steel: "#9AA4AC" };

/** where(): { eye, forward } of the player on foot, or null when there is no floor of theirs to drop on. */
export function createSpentItems({ scene, physics, where }) {
  const mats = new Map(), dropped = new Map(), later = [];
  let box = null, used = 0, count = 0;
  const mat = (name, alpha = 1) => {
    let m = mats.get(name);
    if (!m) {
      m = new StandardMaterial(`spent_${name}`, scene);
      m.diffuseColor = Color3.FromHexString(HEX[name]); m.specularColor = new Color3(0.15, 0.15, 0.15); m.alpha = alpha;
      mats.set(name, m);
    }
    return m;
  };
  const part = (mesh, material, parent, x = 0, y = 0, z = 0) => { mesh.material = material; mesh.parent = parent; mesh.position.set(x, y, z); mesh.isPickable = false; return mesh; };
  const block = (w, h, d) => MeshBuilder.CreateBox("spent", { width: w, height: h, depth: d }, scene);

  /** The drawn thing, its origin under the middle of its base. */
  function draw(kind) {
    const { w, h, d } = SPENT[kind], root = new TransformNode(`spent_${kind}_${count++}`, scene);
    if (kind === "gloves") {
      for (const [x, z, s] of [[-0.012, 0.004, 1], [0.016, -0.006, 0.85]]) {
        const wad = part(MeshBuilder.CreateIcoSphere("spent", { radius: 0.5, subdivisions: 1 }, scene), mat("gloves"), root, x, h / 2, z);
        wad.scaling.set(w * 0.72 * s, h * s, d * s);
      }
    } else if (kind === "carton") {
      part(block(w, h, d), mat("board"), root, 0, h / 2);
      part(block(w + 0.001, 0.03, d + 0.001), mat("band"), root, 0, h / 2 - 0.03);
    } else if (kind === "sprayer") {
      part(block(w, 0.012, d), mat("plastic"), root, 0, 0.05);
      for (const side of [-1, 1]) part(block(0.01, 0.026, d), mat("plastic"), root, side * 0.02, 0.031);
      part(MeshBuilder.CreateCylinder("spent", { height: 0.028, diameter: 0.011 }, scene), mat("plunger"), root, 0, 0.014);
      part(MeshBuilder.CreateCylinder("spent", { height: 0.014, diameterTop: 0.0095, diameterBottom: 0.012 }, scene), mat("plastic"), root, 0, 0.063);
    } else {
      part(block(w, h * 0.75, d), mat("bin"), root, 0, h * 0.375);
      part(block(w * 0.96, h * 0.25, d * 0.94), mat("lid", 0.35), root, 0, h * 0.875); // clear, so what went in shows
    }
    return root;
  }

  /** Put root at kind's place beside the player. False when there is nowhere. */
  function place(root, kind, height) {
    const at = where();
    if (!at) return false;
    const f = new Vector3(at.forward.x, 0, at.forward.z).normalize(), [ahead, right] = FROM[kind];
    const x = at.eye.x + f.x * ahead + f.z * right, z = at.eye.z + f.z * ahead - f.x * right;
    const floor = physics.surfaceUnder(x, z, at.eye.y) ?? at.eye.y - at.eyeM;
    root.position.set(x, floor + height, z);
    return true;
  }

  function letGo(kind) {
    const root = draw(kind);
    if (!place(root, kind, DROP_M)) { root.dispose(); return null; }
    // A little off level and turned, so it does not land standing to attention.
    root.rotation.set(0.5 + (count % 3) * 0.3, count * 2.4, 0.2);
    const thing = physics.item(root, SPENT[kind]);
    thing.drop();
    const mine = dropped.get(kind) ?? dropped.set(kind, []).get(kind);
    mine.push({ root, thing });
    if (mine.length > KEEP) { const old = mine.shift(); old.thing.dispose(); old.root.dispose(); }
    return root;
  }

  /** A used needle or lancet: into the container, which is set down the first time. */
  function sharp() {
    const at = where();
    if (!at) return null;
    if (!box) {
      const root = draw("sharps");
      place(root, "sharps", 0.02);
      box = { root, thing: physics.item(root, SPENT.sharps) };
      box.thing.drop();
    } else if (Vector3.Distance(box.root.position, at.eye) > SHARPS_M) {
      box.thing.take();
      place(box.root, "sharps", 0.02);
      box.thing.drop();
    }
    if (used < 12) {
      const pin = part(MeshBuilder.CreateCylinder("spent", { height: 0.055, diameter: 0.004 }, scene), mat("steel"), box.root,
        -0.06 + (used % 6) * 0.024, SPENT.sharps.h * 0.77 + (used % 2) * 0.006, (used < 6 ? -1 : 1) * 0.015);
      pin.rotation.set(0, used * 1.9, Math.PI / 2 - 0.15);
    }
    used++;
    return box.root;
  }

  const drop = (kind) => (kind === "sharp" ? sharp() : letGo(kind));

  return {
    drop,
    /** drop, after the hands have had `seconds` to finish with it. */
    dropAfter(kind, seconds) { later.push({ kind, left: seconds }); },
    update(dt) {
      for (let i = later.length - 1; i >= 0; i--) if ((later[i].left -= dt) <= 0) drop(later.splice(i, 1)[0].kind);
    },
    /** For checks only. */
    get all() { return [...[...dropped.values()].flat(), ...(box ? [box] : [])]; },
  };
}
