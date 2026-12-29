// seal.js: a vented chest seal, by hand. A drag over the wound with the button held wipes it with
// gauze; holding still presses the seal on, and letting go lays it. It stays only on wiped skin,
// covering the hole, laid while the chest is falling. Nothing says so: the seal shows it. The 2D
// game's own procedure is given once it stays.
import { Mesh, MeshBuilder, VertexData, Vector3, StandardMaterial, Color3 } from "@babylonjs/core";
import { createMoves } from "../interact/moves.js";
import { woundSite, faceAlong, surfaceDepths } from "./sites.js";
import { createSeal, SEAL_REACH_M, EXHALE_FROM } from "./rules.js";
import { playHand } from "../audio/handSounds.js";

// How far off the measured surface a laid seal sits, so that breathing does not bury it.
const LIE_M = 0.008;
const R_M = 0.075, RINGS = 3, SPOKES = 20;

/** The seal laid on the chest: a disc following the body under it, in the frame faceAlong gives. */
function drape(scene, patient, site) {
  const y = site.n.normalizeToNew(), x = Vector3.Cross(y, site.along).normalize(), z = Vector3.Cross(x, y).normalize();
  const middle = Vector3.Dot(site.at.subtract(site.core), y), flat = [];
  for (let r = 0; r <= RINGS; r++) for (let i = 0; i < SPOKES; i++) {
    const a = i / SPOKES * Math.PI * 2, d = R_M * r / RINGS;
    flat.push([Math.cos(a) * d, Math.sin(a) * d]);
  }
  const depths = surfaceDepths(patient, flat.map(([u, v]) => site.core.add(x.scale(u)).add(z.scale(v))), y);
  const positions = flat.flatMap(([u, v], i) => [u, Math.max(-0.05, Math.min(0.03, (depths[i] ?? middle) - middle)), v]);
  const indices = [], normals = [];
  for (let r = 0; r < RINGS; r++) for (let i = 0; i < SPOKES; i++) {
    const a = r * SPOKES + i, b = r * SPOKES + (i + 1) % SPOKES;
    indices.push(a, a + SPOKES, b, b, a + SPOKES, b + SPOKES);
  }
  VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new Mesh("cs_laid", scene), data = new VertexData();
  Object.assign(data, { positions, indices, normals });
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  return mesh;
}

// Pixels and reach are feel settings with no anchor.
const HAND = { id: "seal", kind: "hold", metersPerPixel: 0.0004, range: 0.16, pressedDrag: 1,
  pressPerSecond: 3, maxForce: 1, enduranceS: 90, fatigueLoss: 0 };

const LAID = {
  off: "The hole still sucks air past the edge of the seal.",
  wet: "The seal slides on the wet skin and will not stick.",
  air: "Air caught under the seal lifts an edge, and it comes away.",
  sealed: "The seal lies flat and its vent flutters as air leaves.",
};

export function createSealTool({ scene, patient, handsOn, runtime, wound, onSeal, say }) {
  const mats = [];
  const mat = (name, hex, alpha = 1) => { const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.FromHexString(hex); m.emissiveColor = m.diffuseColor.scale(0.22); m.specularColor = new Color3(0.2, 0.2, 0.2); m.alpha = alpha; mats.push(m); return m; };
  const film = mat("cs_film", "#D8E4E8", 0.6), vent = mat("cs_vent", "#F4F4F0"), cotton = mat("cs_gauze", "#F1EEE4");
  film.backFaceCulling = false;
  const clean = cotton.diffuseColor.clone(), red = Color3.FromHexString("#8A2A28");
  const sheet = MeshBuilder.CreateCylinder("cs_sheet", { height: 0.002, diameter: 0.15, tessellation: 28 }, scene);
  const valve = MeshBuilder.CreateCylinder("cs_valve", { height: 0.008, diameter: 0.045, tessellation: 20 }, scene);
  const pad = MeshBuilder.CreateBox("cs_pad", { width: 0.06, height: 0.01, depth: 0.06 }, scene);
  sheet.material = film; valve.material = vent; pad.material = cotton;
  for (const m of [sheet, valve, pad]) { m.isPickable = false; m.setEnabled(false); }

  const seal = createSeal();
  const moves = createMoves({ id: "seal", start: [0.1, -0.06], yank: 3000, moves: [HAND] });
  let travel = 0, laid = null;
  let current = null; // the wound as last measured, for draping the seal on it
  const off = () => Math.hypot(moves.state.x, moves.state.y);
  const wiping = () => moves.state.grip && !seal.moved(travel);

  /** Stuck to the chest: the draped disc, shaped once, carried by the wound's frame from then on. */
  function lie(site) {
    if (!laid) { laid = drape(scene, patient, site); laid.material = film; }
    sheet.setEnabled(false);
    for (const [m, lift] of [[laid, LIE_M], [valve, LIE_M + 0.004]]) {
      m.position.copyFrom(site.at.add(site.n.scale(lift))); faceAlong(m, site.n, site.along); m.setEnabled(true);
    }
  }
  function place(at, n, along, lift) {
    sheet.position.copyFrom(at.add(n.scale(lift))); faceAlong(sheet, n, along);
    valve.position.copyFrom(at.add(n.scale(lift + 0.004))); faceAlong(valve, n, along);
    sheet.setEnabled(true); valve.setEnabled(true);
  }

  return {
    site: () => (current = woundSite(patient, wound)),
    begin() {},
    end() {
      moves.grip(false); pad.setEnabled(false);
      if (!seal.done) { sheet.setEnabled(false); valve.setEnabled(false); }
    },
    grip(down) {
      if (seal.done) return;
      if (down) { travel = 0; moves.grip(true); return; }
      if (!moves.state.grip) return;
      moves.grip(false);
      if (seal.moved(travel)) return; // that was a wipe
      const rr = runtime.pres.chest > 0;
      const got = seal.lay({ off: off(), exhaling: !rr || runtime.pres.breathPhase >= EXHALE_FROM });
      say?.(LAID[got]);
      playHand("stick");
      playHand(got === "sealed" ? "vent" : got === "off" ? "suck" : "peel");
      if (got === "sealed") onSeal?.();
    },
    drag(dx, dy, dt) {
      const { x, y, grip } = moves.state;
      moves.drag(dx, dy, dt);
      if (!grip || seal.done) return;
      const run = Math.hypot(moves.state.x - x, moves.state.y - y);
      travel += run;
      if (off() <= SEAL_REACH_M * 2) { seal.wipe(run); if (run > 0.001) playHand("wipe"); }
    },
    update(dt, view) {
      moves.tick(dt);
      const { x, y } = moves.state;
      if (seal.done) {
        handsOn.hold({ R: view.point(0.13, -0.06, 0.05), pose: "rest", grip: 0.2, L: view.point(-0.13, -0.06, 0.05), poseL: "rest", gripL: 0.2, elbowL: view.elbowL, elbowR: view.elbowR });
        if (current) lie(current);
        pad.setEnabled(false);
        return;
      }
      const swab = moves.state.grip && !wiping();
      const lift = moves.state.grip ? 0.008 : 0.06;
      const hand = view.point(x, y, lift);
      // Wiping, the gauze is in the right hand; otherwise the seal is.
      pad.setEnabled(swab);
      if (swab) {
        pad.position.copyFrom(view.point(x, y, 0.008)); faceAlong(pad, view.n, view.along);
        cotton.diffuseColor = Color3.Lerp(clean, red, seal.wiped); cotton.emissiveColor = cotton.diffuseColor.scale(0.22);
        sheet.setEnabled(false); valve.setEnabled(false);
      } else place(view.point(x, y, 0), view.n, view.along, lift);
      handsOn.hold({ R: hand.add(view.n.scale(0.015)).add(view.right.scale(swab ? 0 : 0.07)), pose: "pinch", grip: moves.state.grip ? 1 : 0.6,
        L: swab ? view.point(-0.11, -0.05, 0.04) : hand.add(view.n.scale(0.015)).add(view.right.scale(-0.07)),
        poseL: swab ? "rest" : "pinch", gripL: 0.6, elbowL: view.elbowL, elbowR: view.elbowR });
    },
    /** The seal stays on the chest after the hands leave it. */
    settle() {
      const s = seal.done && patient.root.isEnabled() ? woundSite(patient, wound) : null;
      if (s) { lie(s); return; }
      sheet.setEnabled(false); valve.setEnabled(false); laid?.setEnabled(false);
    },
    get done() { return seal.done; },
    /** For checks. */
    get state() { return { off: off(), wiped: seal.wiped, done: seal.done }; },
    moves,
    dispose() { sheet.dispose(); valve.dispose(); pad.dispose(); laid?.dispose(); for (const m of mats) m.dispose(); },
  };
}
