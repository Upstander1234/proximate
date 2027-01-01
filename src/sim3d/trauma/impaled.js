// impaled.js: an object stuck in a wound, worked in the shared wound close-up. The player grips
// the object to steady it, then places gauze pads around it. Dragging the object away is refused
// with a plain reason, and the object never comes out. It stays drawn on the wound for the rest of
// the call. No physiology is written here: the completion is a call record and a scene note.
import { MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { createMoves } from "../interact/moves.js";
import { woundSite, faceAlong } from "./sites.js";
import { playHand } from "../audio/handSounds.js";
import { createImpaledWork, IMPALED_HOLD_R_M, IMPALED_PULL_M, IMPALED_PADS, impaledSteadyNote, impaledPullNote } from "./impaledObject.js";

// Pixels and reach are feel settings with no anchor.
const HAND = { id: "impaled", kind: "hold", metersPerPixel: 0.0004, range: 0.16, pressedDrag: 1,
  pressPerSecond: 0, maxForce: 1, enduranceS: 90, fatigueLoss: 0 };

export function createImpaledTool({ scene, patient, handsOn, wound, where = "body", onDone, onPull, say }) {
  const made = [], mats = [];
  const mat = (name, hex) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.emissiveColor = m.diffuseColor.scale(0.2);
    m.specularColor = new Color3(0.25, 0.25, 0.25);
    mats.push(m);
    return m;
  };
  const steel = mat("tr_object_mat", "#4B5058");
  const gauze = mat("tr_impad_mat", "#F1EEE4");
  const piece = (mesh, material) => { mesh.material = material; mesh.isPickable = false; mesh.setEnabled(false); made.push(mesh); return mesh; };
  const object = piece(MeshBuilder.CreateCylinder("tr_object", { height: 0.13, diameter: 0.022, tessellation: 12 }, scene), steel);
  const pads = Array.from({ length: IMPALED_PADS }, (_, i) =>
    piece(MeshBuilder.CreateSphere(`tr_impad${i}`, { diameter: 0.034, segments: 8 }, scene), gauze));

  const work = createImpaledWork();
  const moves = createMoves({ id: "impaled", start: [0.07, -0.05], yank: 3000, moves: [HAND] });
  let holdingObj = false, pulled = false, steadySaid = false;
  const near = () => Math.hypot(moves.state.x, moves.state.y);

  function drawObject(s) {
    if (!s || !patient.root.isEnabled()) { object.setEnabled(false); return; }
    object.position.copyFrom(s.at.add(s.n.scale(0.052)));
    faceAlong(object, s.n, s.along);
    object.setEnabled(true);
  }
  function drawPads(s) {
    const show = !!s && patient.root.isEnabled();
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!show || i >= work.pads) { p.setEnabled(false); continue; }
      const a = (i / pads.length) * Math.PI * 2 + Math.PI / 4;
      const dir = s.along.scale(Math.cos(a)).add(s.side.scale(Math.sin(a))).normalize();
      p.position.copyFrom(s.at.add(dir.scale(0.03)).add(s.n.scale(0.008)));
      faceAlong(p, s.n, dir);
      p.scaling.set(0.9, 0.32, 0.9);
      p.setEnabled(true);
    }
  }

  return {
    loc: wound.loc,
    kind: "impaled",
    site: () => woundSite(patient, wound),
    begin() {
      work.reset();
      holdingObj = false; pulled = false; steadySaid = false;
      moves.state.x = 0.07; moves.state.y = -0.05;
      moves.grip(false);
    },
    end() { moves.grip(false); holdingObj = false; },
    grip(down) {
      if (!down) { holdingObj = false; moves.grip(false); return; }
      if (work.done) return;
      const d = near();
      if (d <= IMPALED_HOLD_R_M) {
        holdingObj = true; pulled = false; moves.grip(true);
        playHand("press");
        return;
      }
      if (work.steadyDone && work.setPad(d)) {
        playHand("squish");
        if (work.done) onDone?.();
      }
      moves.grip(false);
    },
    drag(dx, dy, dt) {
      moves.drag(dx, dy, dt);
      if (holdingObj && !pulled && near() > IMPALED_PULL_M) {
        pulled = true;
        say?.(impaledPullNote(where));
        onPull?.();
      }
    },
    update(dt, view) {
      moves.tick(dt);
      const onObj = holdingObj && near() <= IMPALED_HOLD_R_M && moves.state.grip;
      if (work.hold(dt, onObj) === "steady" && !steadySaid) {
        steadySaid = true;
        say?.(impaledSteadyNote(where));
      }
      drawObject(view);
      drawPads(view);
      const { x, y } = moves.state;
      const grips = { elbowL: view.elbowL, elbowR: view.elbowR };
      if (work.done) {
        handsOn.hold({ R: view.point(0.12, -0.06, 0.05), pose: "rest", grip: 0.2,
          L: view.point(-0.12, -0.06, 0.05), poseL: "rest", gripL: 0.2, ...grips });
        return;
      }
      if (work.steadyDone) {
        // One hand keeps the object still while the other brings gauze to the wound edge.
        handsOn.hold({ L: view.point(0, 0, 0.035), poseL: "wrap", gripL: 0.8,
          R: view.point(x, y, 0.03), pose: "pinch", grip: moves.state.grip ? 1 : 0.5, ...grips });
      } else {
        const hand = view.point(x, y, 0.025);
        handsOn.hold({ R: hand, pose: "wrap", grip: onObj ? 0.8 : 0.2,
          L: view.point(-0.1, -0.06, 0.03), poseL: "rest", gripL: 0.3, ...grips });
      }
    },
    /** The object, and any padding placed so far, stay on the wound after the hands leave. */
    settle() {
      const s = patient.root.isEnabled() ? woundSite(patient, wound) : null;
      drawObject(s);
      drawPads(s);
    },
    /** For checks: how far the hand is and how the steadying and padding have gone. */
    get state() {
      return { off: near(), holding: holdingObj, steady: work.steady, steadyDone: work.steadyDone,
        pads: work.pads, done: work.done, objectVisible: object.isEnabled() };
    },
    moves,
    dispose() { for (const m of made) m.dispose(); for (const m of mats) m.dispose(); },
  };
}
