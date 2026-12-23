// verifyFingerstick.mjs: the capillary sample, against WHO's own guidance and against the real
// engine. Rules only, no renderer: src/sim3d/interact/fingerstick.js is plain numbers for exactly
// this reason, so what the game draws and what this measures are one model.
//
// Run: node src/scripts/verifyFingerstick.mjs
import {
  DEPTH_MAX_MM, DEPTH_ADULT_MM, DEPTH_CHILD_MM, DEPTH_MIN_USEFUL_MM, DEPTH_DIAL,
  FINGERS, FINGER_KEYS, FINGER_X, PREFERRED_FINGERS, PAD_STING, PAD_YIELD, THIN_DEPTH_MM,
  MILKING_FORCE, SIDE_DY, FINGERSTICK, fingerAt, fingerstickDef,
  dropRate, stickPain, flinch, lance, technique,
} from "../sim3d/interact/fingerstick.js";
import { meterReading, MIN_DROP } from "../call/glucometer.js";
import { physio, activePatient } from "../physiology.js";

let pass = 0, fail = 0;
const check = (what, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS ${what}${detail ? ` (${detail})` : ""}`); }
  else { fail++; console.log(`  FAIL ${what}${detail ? ` (${detail})` : ""}`); }
};
const well = { glucose: 110, map: 90, alphaTone: 0.26 };
const shut = { glucose: 110, map: 55, alphaTone: 0.9 };

console.log("[WHO'S OWN TECHNIQUE]");
check("a finger-prick is held under 2.4 mm", DEPTH_MAX_MM === 2.4, `${DEPTH_MAX_MM} mm`);
check("the adult setting is 2.2 mm", DEPTH_ADULT_MM === 2.2, `${DEPTH_ADULT_MM} mm`);
check("a child under eight is 1.5 mm", DEPTH_CHILD_MM === 1.5, `${DEPTH_CHILD_MM} mm`);
check("the dial can be set wrong in both directions", DEPTH_DIAL[0] < DEPTH_MIN_USEFUL_MM && DEPTH_DIAL[1] > DEPTH_MAX_MM,
  `${DEPTH_DIAL[0]} to ${DEPTH_DIAL[1]} mm`);
check("the middle and ring fingers are the two WHO names", PREFERRED_FINGERS.join(",") === "middle,ring");
check("and they are the 1.0 the other three are set against",
  FINGERS.middle.yield === 1 && FINGERS.ring.yield === 1 && FINGERS.middle.sting === 1 && FINGERS.ring.sting === 1);
check("a callused thumb gives less blood", FINGERS.thumb.yield < 1, `${FINGERS.thumb.yield}`);
check("so does a callused index finger", FINGERS.index.yield < 1, `${FINGERS.index.yield}`);
check("a thin little finger stings more", FINGERS.little.sting > 1, `${FINGERS.little.sting}`);
check("the centre of the ball stings more than its side", PAD_STING > 1, `x${PAD_STING}`);
check("and gives less", PAD_YIELD < 1, `x${PAD_YIELD}`);
check("all five fingers are there to choose from", FINGER_KEYS.length === 5, FINGER_KEYS.join(", "));

console.log("\n[THE DROP]");
const best = dropRate({ finger: "middle", onSide: true, depthMm: DEPTH_ADULT_MM, pat: well });
check("a clean stick on a well-perfused middle finger bleeds", best > 0, best.toFixed(3));
check("too shallow and nothing comes", dropRate({ depthMm: DEPTH_MIN_USEFUL_MM - 0.1, pat: well }) === 0);
check("the centre of the pad gives less than the side",
  dropRate({ finger: "middle", onSide: false, depthMm: DEPTH_ADULT_MM, pat: well }) < best);
check("a callused thumb gives less than a middle finger",
  dropRate({ finger: "thumb", onSide: true, depthMm: DEPTH_ADULT_MM, pat: well }) < best);
const shutRate = dropRate({ finger: "middle", onSide: true, depthMm: DEPTH_ADULT_MM, pat: shut });
check("a shut-down fingertip is slow to bleed", shutRate < best * 0.7, `${shutRate.toFixed(3)} vs ${best.toFixed(3)}`);
check("but it still bleeds a little", shutRate > 0, shutRate.toFixed(3));
check("depth past the useful minimum helps, then stops mattering",
  dropRate({ depthMm: DEPTH_ADULT_MM, pat: well }) > dropRate({ depthMm: DEPTH_MIN_USEFUL_MM + 0.05, pat: well })
  && Math.abs(dropRate({ depthMm: 3.0, pat: well }) - dropRate({ depthMm: DEPTH_ADULT_MM, pat: well })) < 1e-9);

console.log("\n[THE PAIN AND THE FLINCH]");
const sidePain = stickPain({ finger: "middle", onSide: true, depthMm: DEPTH_ADULT_MM });
check("a correct stick hurts a little", sidePain > 0 && sidePain < 0.5, sidePain.toFixed(3));
check("the centre of the pad hurts more",
  stickPain({ finger: "middle", onSide: false, depthMm: DEPTH_ADULT_MM }) > sidePain);
const deepPain = stickPain({ finger: "middle", onSide: true, depthMm: DEPTH_DIAL[1] });
check("past WHO's ceiling hurts measurably more", deepPain > sidePain * 1.3,
  `${deepPain.toFixed(3)} vs ${sidePain.toFixed(3)}, a factor of ${(deepPain / sidePain).toFixed(2)}`);
check("and the dial's top is the worst it gets",
  deepPain >= stickPain({ finger: "middle", onSide: true, depthMm: DEPTH_MAX_MM }), deepPain.toFixed(3));
check("a little finger reaches that sooner than the others", THIN_DEPTH_MM < DEPTH_MAX_MM
  && stickPain({ finger: "little", onSide: true, depthMm: 2.2 }) > stickPain({ finger: "middle", onSide: true, depthMm: 2.2 }));
check("an awake patient pulls the hand back", flinch({ pain: 0.6, consciousness: "awake" }) > 0.5);
check("a drowsy one barely moves", flinch({ pain: 0.6, consciousness: "drowsy" }) < 0.3);
check("an unresponsive one does not move at all", flinch({ pain: 1, consciousness: "unresponsive" }) === 0);
check("no pain, no flinch", flinch({ pain: 0, consciousness: "awake" }) === 0);

console.log("\n[THE LANCET]");
const off = lance({ target: null, pat: well });
check("fired at skin that is not a fingertip, nothing is struck", off.struck === false && off.rate === 0);
check("and it says so", /not a fingertip/.test(off.why), off.why);
const shallow = lance({ target: "middle_side", depthMm: 1.0, pat: well });
check("set too shallow it marks the skin and no more", shallow.struck && shallow.broke === false && shallow.rate === 0);
check("and it says so", /barely marks/.test(shallow.why), shallow.why);
const good = lance({ target: "middle_side", depthMm: DEPTH_ADULT_MM, pat: well, consciousness: "awake" });
check("a correct stick breaks skin and bleeds", good.broke && good.rate > 0 && good.finger === "middle" && good.onSide);
const padStick = lance({ target: "ring_pad", depthMm: DEPTH_ADULT_MM, pat: well, consciousness: "awake" });
check("the centre of the pad is read as the centre of the pad", padStick.finger === "ring" && padStick.onSide === false);
check("and it hurts more than the side did", padStick.pain > good.pain, `${padStick.pain.toFixed(3)} vs ${good.pain.toFixed(3)}`);
check("an unresponsive patient does not flinch at any of it",
  lance({ target: "middle_pad", depthMm: 3.0, pat: well, consciousness: "unresponsive" }).flinch === 0);

console.log("\n[THE MOVES]");
const ids = FINGERSTICK.moves.map((m) => m.id);
check("the chain is strip, insert, wipe, lance, squeeze, apply",
  ids.join(",") === "strip,insert,wipe,lance,squeeze,apply", ids.join(", "));
check("the squeeze is a hold move, so force builds and the hand tires",
  FINGERSTICK.moves.find((m) => m.id === "squeeze").kind === "hold");
check("the lancet is a seat move, so it fires where it is held",
  FINGERSTICK.moves.find((m) => m.id === "lance").kind === "seat");
const targets = FINGERSTICK.moves.find((m) => m.id === "lance").targets.map((t) => t.id);
check("every fingertip is a target, twice", targets.length === 10
  && FINGER_KEYS.every((k) => targets.includes(`${k}_side`) && targets.includes(`${k}_pad`)));
check("the side of the ball and the centre are apart on the tip", SIDE_DY > 0, `${SIDE_DY} m`);
const d1 = fingerstickDef(), d2 = fingerstickDef();
d1.moves.find((m) => m.id === "apply").targets[0].x = 0.123;
check("each session gets its own chain, so one call's finger is not the next call's",
  d2.moves.find((m) => m.id === "apply").targets[0].x === 0
  && FINGERSTICK.moves.find((m) => m.id === "apply").targets[0].x === 0);
check("the swab over the middle finger is read as the middle finger", fingerAt(FINGER_X.middle) === "middle");
check("over the little finger, as the little finger", fingerAt(FINGER_X.little) === "little");
check("off the hand, as none of them", fingerAt(0.4) === null);
check("the fingers are laid out in order across the hand",
  FINGER_X.thumb < FINGER_X.index && FINGER_X.index < FINGER_X.middle
  && FINGER_X.middle < FINGER_X.ring && FINGER_X.ring < FINGER_X.little);

console.log("\n[WHAT THE METER DOES WITH IT]");
check("a hard squeeze is a milked drop", technique({ squeeze: MILKING_FORCE + 0.1 }).milked === true);
check("a gentle one is not", technique({ squeeze: MILKING_FORCE - 0.1 }).milked === false);
const cleanT = technique({ drop: 0.8, squeeze: 0.3, wet: false, firstDrop: false });
const firstT = technique({ drop: 0.8, squeeze: 0.3, wet: false, firstDrop: true });
check("a clean stick on a well-perfused finger reads the real sugar",
  meterReading(well, cleanT).mgdl === Math.round(well.glucose),
  `${meterReading(well, cleanT).mgdl} vs ${Math.round(well.glucose)}`);
check("the drop the lancet raised first reads low",
  meterReading(well, firstT).mgdl < meterReading(well, cleanT).mgdl,
  `${meterReading(well, firstT).mgdl} vs ${meterReading(well, cleanT).mgdl}`);
check("wet alcohol reads low too",
  meterReading(well, technique({ drop: 0.8, wet: true, firstDrop: false })).mgdl < meterReading(well, cleanT).mgdl);
check("a drop too small is an error, not a number",
  meterReading(well, technique({ drop: MIN_DROP - 0.05 })).error === "insufficient sample");
check("every fault together still reads low rather than blank",
  meterReading(shut, technique({ drop: 0.8, squeeze: 1, wet: true, firstDrop: true })).mgdl > 0);

console.log("\n[THROUGH THE REAL ENGINE]");
const S = (scen) => ({ scen, t: 0, log: [], given: {}, done: {}, vitals: {}, crew: [], roster: [], bags: [] });
const settle = (scen, secs) => { const s = S(scen); physio(s);
  for (let t = 0; t < secs; t += 1) { s.t = t; physio(s); } return s; };

const od = activePatient(settle("od", 300));
const odRate = dropRate({ finger: "middle", onSide: true, depthMm: DEPTH_ADULT_MM, pat: od });
check("a real overdose patient's finger bleeds readily", odRate > 0.3, odRate.toFixed(3));
check("and he is too far gone to pull his hand back",
  lance({ target: "middle_side", depthMm: DEPTH_ADULT_MM, pat: od, consciousness: "unresponsive" }).flinch === 0);
const shocked = activePatient(settle("respArrest", 95));
const shockedRate = dropRate({ finger: "middle", onSide: true, depthMm: DEPTH_ADULT_MM, pat: shocked });
check("a collapsing patient's finger is slow", shockedRate < odRate * 0.8,
  `${shockedRate.toFixed(3)} vs ${odRate.toFixed(3)}`);
check("so the same squeeze raises a smaller drop in the time available",
  shockedRate * 10 < odRate * 10, `${(shockedRate * 10).toFixed(2)} vs ${(odRate * 10).toFixed(2)} of a drop in 10 s`);

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
