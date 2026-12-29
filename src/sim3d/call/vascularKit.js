// vascularKit.js: IV and IO lines in the 3D call. The menu entries, the two hands-on close-ups
// (../interact/ivSession.js, ioSession.js), what a finished line puts on the patient (the same
// writes the 2D procedure makes, ../../call/lineAccess.js) and on the call's record, and the line
// that stays taped to the patient afterward.
import { MeshBuilder, StandardMaterial, Color3, Vector3 } from "@babylonjs/core";
import { createIvSession, limbGeometry } from "../interact/ivSession.js";
import { createIoSession, ioGeometry } from "../interact/ioSession.js";
import { GAUGE_COLOR } from "../interact/iv.js";
import { IO_SITES } from "../interact/io.js";
import { placeLine } from "../../call/lineAccess.js";
import { recordIvMark, IV_GAUGES } from "../../access.js";

const LIMB_LABEL = { armR: "Right arm", armL: "Left arm", legR: "Right leg", legL: "Left leg" };
const LIMB_WORDS = { armR: "right arm", armL: "left arm", legR: "right leg", legL: "left leg", torso: "breastbone" };

export function createVascularKit({ scene, canvas, patient, handsOn, runtime, sceneUi, signal, onSpent }) {
  const lines = []; // { kind, limb or site, gauge, along, off, mesh }
  const has = (kind, region) => (runtime.state.accessTypes?.[region] ?? []).includes(kind);

  const placed = (mesh, hex) => {
    const m = new StandardMaterial("line", scene);
    m.diffuseColor = Color3.FromHexString(hex); m.emissiveColor = m.diffuseColor.scale(0.15);
    mesh.material = m; mesh.isPickable = false; return mesh;
  };
  function tape(line) {
    const root = placed(MeshBuilder.CreateBox("line_tape", { width: 0.04, height: 0.0015, depth: 0.026 }, scene), "#E9EEF2");
    root.material.alpha = 0.75;
    const hub = placed(MeshBuilder.CreateCylinder("line_hub", { height: 0.026, diameter: 0.009, tessellation: 10 }, scene),
      line.kind === "iv" ? GAUGE_COLOR[line.gauge][1] : "#3A78C8");
    hub.parent = root; hub.position.set(0, 0.006, 0);
    if (line.kind === "iv") hub.rotation.x = Math.PI / 2; // an IV lies along the limb, an IO stands up
    line.mesh = root; lines.push(line);
  }
  function settle() {
    const shown = patient.root?.isEnabled?.() !== false;
    for (const line of lines) {
      line.mesh.setEnabled(shown);
      if (!shown) continue;
      const geo = line.kind === "iv" ? limbGeometry(patient, line.region) : ioGeometry(patient, line.site);
      const at = line.kind === "iv" ? geo.skin(line.along * geo.len - 0.012, line.off, 0.001) : geo.skin(geo.land.u, geo.land.v, 0.002);
      line.mesh.position.copyFrom(at);
      line.mesh.rotationQuaternion = null;
      line.mesh.rotation = Vector3.RotationFromAxis(geo.right, geo.n, geo.axis);
    }
  }

  const iv = createIvSession({ scene, canvas, patient, handsOn, runtime, signal, note: sceneUi.note, onSpent,
    onPlaced: ({ limb, gauge, along, off, cleaned }) => {
      placeLine(runtime.state, { kind: "iv", site: limb, gauge });
      sceneUi.record("procedure", { id: "iv", site: limb, gauge, cleaned });
      tape({ kind: "iv", region: limb, gauge, along, off });
    },
    onFailed: ({ limb, mark, why }) => {
      if (mark) recordIvMark(runtime.patient, mark.limb, mark.x);
      sceneUi.record("wasted", { id: "iv", site: limb, why });
    } });
  const io = createIoSession({ scene, canvas, patient, handsOn, runtime, signal, note: sceneUi.note, onSpent,
    onPlaced: ({ site }) => {
      const region = IO_SITES[site].region;
      placeLine(runtime.state, { kind: "io", site: region });
      sceneUi.record("procedure", { id: "io", site: region, at: site });
      tape({ kind: "io", region, site });
    },
    onFailed: ({ site, why }) => sceneUi.record("wasted", { id: "io", site: IO_SITES[site].region, why }) });

  // A needle takes both hands: the mask goes down unless a partner has the bag.
  const bothHands = () => { if (sceneUi.bagging && !sceneUi.mask?.helping) sceneUi.mask.off(); };

  // The catheter is the player's to pick out of the drug box, by the color of its hub.
  const actions = [
    { id: "iv", label: "IV line", children: () => Object.entries(LIMB_LABEL).map(([limb, label]) => ({ id: `iv_${limb}`, label,
      ...(has("IV", limb) ? { disabled: true, reason: `There is already a line in the ${LIMB_WORDS[limb]}.` }
        : { children: () => IV_GAUGES.map((g) => ({ id: `iv_${limb}_${g}`, label: `${g} g, ${GAUGE_COLOR[g][0]}`, run: () => { bothHands(); iv.start(limb, g); } })) }) })) },
    { id: "io", label: "IO needle", children: () => Object.entries(IO_SITES).map(([site, s]) => ({ id: `io_${site}`, label: s.label,
      ...(has("IO", s.region) ? { disabled: true, reason: `There is already a needle in the ${LIMB_WORDS[s.region]}.` } : { run: () => { bothHands(); io.start(site); } }) })) },
  ];

  return {
    actions, iv, io,
    get active() { return iv.active || io.active; },
    update(dt) { iv.update(dt); io.update(dt); settle(); },
    end() { iv.end(); io.end(); },
    dispose() { iv.dispose(); io.dispose(); for (const l of lines) l.mesh.dispose(false, true); },
  };
}
