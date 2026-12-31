// pressure.js: direct pressure and wound packing, by hand. Pressing is the heel of one hand over
// the other on the wound, held without letting up. Packing is gauze fed in with a finger, one push
// per click, until the wound is full, then the same hold on top of it. The dose that reaches the
// patient is the 2D game's own procedure, given only when the work is done.
import { MeshBuilder, StandardMaterial, Color3 } from "@babylonjs/core";
import { createMoves } from "../interact/moves.js";
import { woundSite, faceAlong } from "./sites.js";
import { createHold, createPacking, COVER_M, INTO_M } from "./rules.js";
import { PROCS } from "../../data/procedures.js";
import { playHand } from "../audio/handSounds.js";
import { gauzeBloodHex, graphicMode } from "../render/graphicContent.js";

// Pixels, force and endurance are feel settings with no anchor. A hand that has pressed for a
// minute and a half is giving about two thirds of what it started with.
const PRESS = { id: "press", kind: "hold", metersPerPixel: 0.0004, range: 0.14, pressedDrag: 0.35,
  pressPerSecond: 2.5, maxForce: 1, enduranceS: 90, fatigueLoss: 0.35 };

export function createPressureTool({ scene, patient, handsOn, runtime, wound, pack = false, onDone, graphicContent = "full" }) {
  const made = [], mats = [];
  const mat = (hex) => { const m = new StandardMaterial("tr", scene); m.diffuseColor = Color3.FromHexString(hex); m.emissiveColor = m.diffuseColor.scale(0.25); m.specularColor = new Color3(0.05, 0.05, 0.05); mats.push(m); return m; };
  const gauze = mat("#F1EEE4"), bloody = mat(gauzeBloodHex(graphicContent));
  const piece = (mesh, material) => { mesh.material = material; mesh.isPickable = false; mesh.setEnabled(false); made.push(mesh); return mesh; };
  // The roll in the hand, the tail of gauze running to the wound, and what has been fed in.
  const roll = piece(MeshBuilder.CreateCylinder("tr_roll", { height: 0.05, diameter: 0.035, tessellation: 14 }, scene), gauze);
  const tail = piece(MeshBuilder.CreateBox("tr_tail", { width: 0.012, height: 0.002, depth: 1 }, scene), gauze);
  const heap = piece(MeshBuilder.CreateSphere("tr_heap", { diameter: 0.042, segments: 10 }, scene), bloody);
  const hold = createHold(PROCS[pack ? "pack" : "directPressure"].cost);
  const packing = pack ? createPacking(wound) : null;
  const moves = createMoves({ id: "pressure", start: [0.07, -0.05], yank: 3000, moves: [PRESS] });
  let at = runtime.state.t, poke = 0, off = 1;

  const near = () => Math.hypot(moves.state.x, moves.state.y);

  return {
    site: () => woundSite(patient, wound),
    begin() { at = runtime.state.t; },
    end() {
      moves.grip(false);
      roll.setEnabled(false); tail.setEnabled(false);
    },
    grip(down) {
      // A click with gauze in hand is one push of a fingertip.
      if (down && packing && !packing.full && !moves.state.grip && packing.push(near())) { poke = 0.25; playHand("squish"); }
      else if (down && !moves.state.grip && near() <= COVER_M) playHand("press");
      moves.grip(down);
    },
    drag(dx, dy, dt) { moves.drag(dx, dy, dt); },
    update(dt, view) {
      moves.tick(dt);
      poke = Math.max(0, poke - dt);
      off = near();
      // Held time is the patient's own clock, the one the 2D procedure is timed on.
      const now = runtime.state.t, step = Math.max(0, now - at);
      at = now;
      const pressing = moves.pressing;
      const on = off <= COVER_M && (!packing || packing.full);
      if (hold.update(step, { on, pressing })) onDone?.();

      const { x, y } = moves.state;
      const fingering = packing && !packing.full;
      const down = fingering ? (poke > 0 ? 0 : 0.035) : 0.045 - 0.035 * moves.state.force;
      const hand = view.point(x, y, down);
      if (fingering) {
        handsOn.hold({ R: hand.add(view.n.scale(0.02)), pose: "pinch", grip: 1, L: view.point(x - 0.09, y - 0.02, 0.03), poseL: "packet", elbowL: view.elbowL, elbowR: view.elbowR });
        roll.setEnabled(true); roll.position.copyFrom(view.point(x - 0.09, y - 0.02, 0.05)); faceAlong(roll, view.away, view.right);
        const from = roll.position, to = packing.fill > 0 ? view.point(0, 0, 0.006) : hand;
        const run = to.subtract(from), len = run.length();
        tail.setEnabled(len > 0.01);
        tail.position.copyFrom(from.add(run.scale(0.5))); tail.scaling.z = len; tail.lookAt(to);
      } else {
        roll.setEnabled(false); tail.setEnabled(false);
        // Heel of one hand on the wound, the other stacked on it.
        handsOn.hold({ R: hand, pose: "rest", grip: moves.state.force, L: hand.add(view.n.scale(0.025)).add(view.right.scale(-0.015)), poseL: "rest", gripL: 0.3 + 0.4 * moves.state.force, elbowL: view.elbowL, elbowR: view.elbowR });
      }
      if (packing?.fill > 0) {
        heap.setEnabled(true);
        heap.position.copyFrom(view.point(0, 0, 0.002 + 0.008 * packing.fill));
        faceAlong(heap, view.n, view.along);
        heap.scaling.set(0.4 + 0.7 * packing.fill, 0.15 + 0.6 * packing.fill, 0.4 + 0.7 * packing.fill);
      }
    },
    /** Keep drawing the packed gauze on the wound after the hands leave it. */
    settle() {
      if (!packing || packing.fill <= 0) return;
      const s = woundSite(patient, wound);
      if (s) { heap.position.copyFrom(s.at.add(s.n.scale(0.002 + 0.008 * packing.fill))); faceAlong(heap, s.n, s.along); }
      heap.setEnabled(!!s && patient.root.isEnabled());
    },
    /** Switch the bloodied gauze between the full and reduced looks. */
    setGraphicContent(mode) {
      bloody.diffuseColor = Color3.FromHexString(gauzeBloodHex(graphicMode(mode)));
      bloody.emissiveColor = bloody.diffuseColor.scale(0.25);
    },
    /** For checks: the hand's place, what it is pressing with, and how far the work has got. */
    get state() { return { off, pressing: moves.pressing, held: hold.held, done: hold.done, fill: packing?.fill ?? null, into: INTO_M }; },
    moves,
    dispose() { for (const m of made) m.dispose(); for (const m of mats) m.dispose(); },
  };
}
