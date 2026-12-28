// verifyBayMove: the cot-to-bed move at the bay (call/bayMove.js) run against the real rules, with the scene
// stood in for by two points. Asserts both sides: the move refuses for each blocker and goes when none is left.
import { createTransport } from "../sim3d/call/transport.js";
import { createStretcher, HEIGHTS } from "../sim3d/equipment/stretcher.js";
import { createBayMove, COT_PAD } from "../sim3d/call/bayMove.js";
import { SLIDE_S } from "../sim3d/call/edBay.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${n} ${d}`); } };

function setup({ radio = true, cotAt = { x: 0, z: 0 }, weightKg = 80 } = {}) {
  const log = [], t = { v: 0 };
  const tr = createTransport({ map: SLICE_MAP, log, now: () => t.v });
  const cot = createStretcher({ patient: { id: "patient" } });
  const bay = tr.hospital.bay;
  tr.state.phase = "scene"; tr.loadPatient(0); tr.depart(1);
  if (radio) tr.radioIn(2, "55 year old male overdose, resus team please");
  tr.update(0.1, 60, { x: bay.x, y: bay.y, vx: 0, vy: 0 });
  const said = [];
  let across = 0;
  const mv = createBayMove({ transport: tr, cot, cotPos: () => cotAt, bedPos: () => ({ x: 1.1, z: 0 }), say: (s) => said.push(s), now: () => t.v, weightKg: () => weightKg, onBed: () => { across++; } });
  return { tr, cot, mv, said, t, get across() { return across; } };
}

// the stretcher module's own API: find what we need
const w = setup();
check("at the bay the transport has a bed", !!w.tr.bay?.bed);
check("the cot has a patient", !!w.cot.state.patient);
const slideBefore = () => w.mv.entries().find((e) => e.id === "bed_slide");
check("the menu offers raise, lower, rails, slide", ["bed_up", "bed_down", "bed_rails", "bed_slide"].every((id) => w.mv.entries().some((e) => e.id === id)));

// a prepared bay: rails down already, so what is in the way is on the cot
w.said.length = 0;
slideBefore().run();
check("the move refuses while the cot's brake or straps or rails are wrong, with the rule's own sentence", w.said.length === 1 && typeof w.said[0] === "string" && w.said[0].length > 8, w.said.join("|"));
check("and nothing has started", !w.mv.moving);

// clear every blocker
w.cot.state.brake = true; w.cot.state.strapped = false; w.cot.state.railL = "down"; w.cot.state.railR = "down";
w.tr.bay.bed.state.rails = "down";
w.said.length = 0;
slideBefore().run();
check("with nothing in the way the slide starts", w.mv.moving, w.said.join("|"));
check("and the entry is disabled while it runs", slideBefore().disabled());
check("not across yet", !w.mv.done && w.across === 0);
for (let i = 0; i < 4; i++) w.mv.update(1);
check("still sliding a few seconds in", !w.mv.done);
for (let i = 0; i < Math.ceil(SLIDE_S * 4); i++) w.mv.update(1);
check("then the patient is on the bed, once", w.mv.done && w.across === 1, `${w.mv.done} ${w.across}`);
check("the cot is empty and the bed has the patient", !w.cot.state.patient && !!w.tr.bay.bed.state.patient);
check("the transport knows the patient is no longer aboard", w.tr.state.patientAboard === false);
for (let i = 0; i < 5; i++) w.mv.update(1);
check("the arrival is reported once, not every frame", w.across === 1);
check("after it, the bed offers no more moves", w.mv.entries().length === 0);

// bed controls
const w2 = setup();
const h0 = w2.tr.bay.bed.height;
w2.mv.entries().find((e) => e.id === "bed_up").run();
for (let i = 0; i < 20; i++) w2.mv.update(1);
check("raising the bed raises it", w2.tr.bay.bed.height > h0 + 0.05, `${h0} -> ${w2.tr.bay.bed.height}`);
for (let i = 0; i < 20; i++) { w2.mv.entries().find((e) => e.id === "bed_up").run(); for (let j = 0; j < 20; j++) w2.mv.update(1); }
check("it stops at the top of its travel and says so", w2.said.some((s) => /as high as it goes/.test(s)));
w2.mv.entries().find((e) => e.id === "bed_rails").run();
check("the rails entry flips the rail state", w2.tr.bay.bed.state.rails === "up");

// too far apart
const w3 = setup({ cotAt: { x: 9, z: 9 } });
w3.cot.state.brake = true; w3.cot.state.railL = "down"; w3.cot.state.railR = "down"; w3.cot.state.strapped = false; w3.tr.bay.bed.state.rails = "down";
w3.said.length = 0;
w3.mv.entries().find((e) => e.id === "bed_slide").run();
check("a cot across the apron is not alongside", !w3.mv.moving && /alongside/i.test(w3.said.join(" ")), w3.said.join("|"));

// the clear rule only bites once a transfer was attached
const w4 = setup();
w4.mv.update(0.1);   // the first frame at the bay attaches the move, with no menu opened
check("clear is refused while the patient is on our cot", (w4.tr.state.phase = "handoff", w4.tr.clear(70) === false));
const w5 = setup();
w5.mv.update(0.1);
w5.cot.state.brake = true; w5.cot.state.railL = "down"; w5.cot.state.railR = "down"; w5.cot.state.strapped = false; w5.tr.bay.bed.state.rails = "down";
w5.mv.entries().find((e) => e.id === "bed_slide").run();
for (let i = 0; i < 40; i++) w5.mv.update(1);
w5.tr.state.phase = "handoff";
check("and once the patient is across, clearing is allowed", w5.tr.clear(90) === true);
// heights matched first: the slide is easy and nobody says anything
const w7 = setup();
w7.cot.state.brake = true; w7.cot.state.railL = "down"; w7.cot.state.railR = "down"; w7.cot.state.strapped = false; w7.tr.bay.bed.state.rails = "down";
w7.tr.bay.bed.state.height = HEIGHTS[w7.cot.state.heightIndex] + COT_PAD;
w7.mv.entries().find((e) => e.id === "bed_slide").run();
for (let i = 0; i < 40; i++) w7.mv.update(1);
check("an easy move gets no remark", w7.mv.done && !w7.said.some((s) => /more hands/.test(s)), w7.said.join("|"));

// a heavy patient on a few hands, heights matched as far as the controls go: it goes, but not smoothly
const w6 = setup({ weightKg: 180 });
w6.cot.state.brake = true; w6.cot.state.railL = "down"; w6.cot.state.railR = "down"; w6.cot.state.strapped = false; w6.tr.bay.bed.state.rails = "down";
w6.tr.bay.bed.state.board = false;
w6.tr.bay.bed.state.height = HEIGHTS[w6.cot.state.heightIndex] + COT_PAD + 0.1;
w6.mv.entries().find((e) => e.id === "bed_slide").run();
check("the heavy move still starts", w6.mv.moving, w6.said.join("|"));
check("nothing is said about it while it runs", !w6.said.some((s) => /more hands/.test(s)));
for (let i = 0; i < 80; i++) w6.mv.update(1);
check("a rough move gets one remark, once it is across", w6.mv.done && w6.said.filter((s) => /more hands/.test(s)).length === 1, w6.said.join("|"));
check("the cot pad constant is the model's 70 mm", COT_PAD === 0.07 && HEIGHTS.length > 0);

console.log(`verifyBayMove: ${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
