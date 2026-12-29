// The first story collapse in 3D: 911, the drag into shade and PATROL taking over.
// Pure Node. Run: node src/scripts/verifyBystander3d.mjs
import { createBystander, PATROL_ETA_S, HANDOVER_S, HESITATED_S } from "../sim3d/call/bystander.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };
const make = () => {
  const patient = { root: { position: { x: 0, z: 0 } } }, me = { x: 1, z: 0 }, notes = [];
  let moves = 0;
  const b = createBystander({ patient, shade: { x: 0, z: -2 }, you: () => me, pronouns: { obj: "him", subj: "he" }, note: (t) => notes.push(t), moved: () => moves++ });
  return { b, patient, me, notes, moves: () => moves };
};
const press = (b, id, self = false) => b.entries(self, !self).find((e) => e.id === id)?.run();

let c = make();
ok(c.b.entries(false, false).length === 0, "nothing offered away from the patient and yourself");
ok(c.b.entries(true, false).map((e) => e.id).join() === "call911", "the phone is on yourself too");
c.b.update(0); press(c.b, "call911"); press(c.b, "moveToShade");
ok(!c.b.entries(false, true).length, "each is offered once");
c.b.update(2.5);
ok(c.patient.root.position.z < 0 && c.patient.root.position.z > -2 && c.moves() === 0, "the drag takes time");
c.b.update(6);
ok(Math.abs(c.patient.root.position.z + 2) < 1e-9 && c.moves() === 1 && Math.abs(c.me.z + 2) < 1e-9, "they end up in the shade, with you");
c.b.update(PATROL_ETA_S - 1); ok(!c.b.over, "not over before PATROL arrives");
c.b.update(PATROL_ETA_S); ok(!c.b.over, "nor the moment they arrive");
c.b.update(PATROL_ETA_S + HANDOVER_S); ok(c.b.over, "over after the handover");
ok(c.b.outcome.movedToShade && !c.b.outcome.hesitated, "a prompt call with the drag");

c = make(); c.b.update(0); c.b.update(HESITATED_S + 1); press(c.b, "call911", true);
ok(c.b.outcome.hesitated && !c.b.outcome.movedToShade, "a late call, left in the sun");
c = make(); c.b.update(0); c.b.update(1000);
ok(!c.b.over, "without 911 nobody comes");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
