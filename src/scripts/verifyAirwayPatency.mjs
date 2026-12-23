// The pharynx as a collapsible tube: physio/airwayPatency.js, its coefficients on
// the procedures that relieve it, and what it costs the breath in the real engine.
//
// Run: node src/scripts/verifyAirwayPatency.mjs
import {
  TONE_BY_CONSCIOUSNESS, LATERAL_RELIEF, COLLAPSE_FLOOR,
  pharyngealToneLoss, lateralRelief, positionalObstruction, airwayFlowFraction,
} from "../physio/airwayPatency.js";
import { PROCS } from "../data/procedures.js";
import { physio, activePatient, giveDose } from "../physiology.js";

let pass = 0, fail = 0;
const ok = (label, cond, detail = "") => {
  if (cond) { pass++; console.log("  PASS " + label); }
  else { fail++; console.log("  FAIL " + label + (detail ? "  " + detail : "")); }
};
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
const section = (name) => console.log("\n[" + name + "]");

// A patient settled for `minutes` with `proc` running and lying `lateral` far over.
function settle({ proc = null, lateral = 0, minutes = 6, scen = "od" } = {}) {
  const s = { t: 0, scen, given: {}, doses: [], log: [], done: {} };
  physio(s);
  const pat = activePatient(s);
  if (proc) giveDose(s, { id: proc, at: 0, route: "proc" });
  for (let t = 0; t < minutes; t += 0.25) {
    s.t = t;
    if (lateral) pat.lateral = lateral;
    physio(s);
  }
  return { s, pat, v: physio(s) };
}

section("THE TONE THAT HOLDS IT OPEN");
ok("an awake patient loses none of it",
  pharyngealToneLoss({ consciousness: "awake" }) === 0);
ok("an unconscious one has lost most of it",
  pharyngealToneLoss({ consciousness: "unconscious" }) >= 0.6);
ok("and a comatose one more still",
  pharyngealToneLoss({ consciousness: "coma" }) > pharyngealToneLoss({ consciousness: "unconscious" }));
ok("the tiers never run backwards",
  TONE_BY_CONSCIOUSNESS.awake < TONE_BY_CONSCIOUSNESS.confused &&
  TONE_BY_CONSCIOUSNESS.confused < TONE_BY_CONSCIOUSNESS.drowsy &&
  TONE_BY_CONSCIOUSNESS.drowsy < TONE_BY_CONSCIOUSNESS.unconscious &&
  TONE_BY_CONSCIOUSNESS.unconscious < TONE_BY_CONSCIOUSNESS.coma);
ok("paralysis takes the tone of an awake patient",
  pharyngealToneLoss({ consciousness: "awake", neuromuscularBlock: 1 }) === 1);
ok("a sedative takes it in proportion to the dose",
  near(pharyngealToneLoss({ consciousness: "awake", sedationDepth: 0.4 }), 0.4));
ok("being unconscious AND sedated is one lost airway, not two",
  pharyngealToneLoss({ consciousness: "unconscious", sedationDepth: 0.62 }) <= 0.62 + 1e-9);

section("NO STEP AT A TIER BOUNDARY");
// neuro.js calls a patient drowsy above sedationDepth 0.25 and unconscious above
// 0.6, and holds a transition for half a minute, so a patient sitting ON a
// boundary flickers between the two tiers. The tone must not flicker with it.
for (const sed of [0.25, 0.6]) {
  const below = pharyngealToneLoss({ consciousness: sed > 0.25 ? "drowsy" : "confused", sedationDepth: sed });
  const above = pharyngealToneLoss({ consciousness: sed > 0.25 ? "unconscious" : "drowsy", sedationDepth: sed });
  ok("sedation " + sed + " reads the same on either side of the dwell",
    near(below, above), "below " + below + " above " + above);
}
ok("and the measured overdose sedation reads the same either way",
  near(pharyngealToneLoss({ consciousness: "drowsy", sedationDepth: 0.62 }),
       pharyngealToneLoss({ consciousness: "unconscious", sedationDepth: 0.62 })));

section("WHAT RELIEVES IT");
const relief = (id) => PROCS[id].airwayFix;
ok("a head tilt relieves most of a collapse", relief("headTilt") >= 0.5 && relief("headTilt") < 1);
ok("a jaw thrust reaches further than a head tilt", relief("jawThrust") > relief("headTilt"));
ok("an adjunct holds it without a hand, between the two",
  relief("opa") > relief("headTilt") && relief("opa") < relief("jawThrust"));
ok("a nasal airway is worth the same as an oral one", relief("npa") === relief("opa"));
ok("a tube through the cords bypasses the pharynx altogether",
  relief("ett") === 1 && relief("cric") === 1);
ok("lying on their side is the weakest of them",
  relief("recovery") < relief("headTilt"));
ok("and the recovery procedure is worth exactly what lying over is worth",
  relief("recovery") === LATERAL_RELIEF, "proc " + relief("recovery") + " module " + LATERAL_RELIEF);
ok("half way over is worth half the relief", near(lateralRelief(0.5), LATERAL_RELIEF / 2));
ok("flat on their back is worth none of it", lateralRelief(0) === 0);

section("THE COLLAPSE ITSELF");
const bare = positionalObstruction({ toneLoss: 1 });
ok("a fully atonic pharynx with nothing done is nearly shut", bare > 0.8, String(bare));
ok("an awake patient does not obstruct", positionalObstruction({ toneLoss: 0 }) === 0);
ok("a slightly obtunded one does not either",
  positionalObstruction({ toneLoss: TONE_BY_CONSCIOUSNESS.confused }) === 0);
ok("more tone lost is more collapse",
  positionalObstruction({ toneLoss: 0.8 }) > positionalObstruction({ toneLoss: 0.5 }));
ok("a hand on the jaw clears an atonic pharynx",
  positionalObstruction({ toneLoss: 1, opening: relief("jawThrust") }) === 0);
ok("a head tilt alone leaves a residual in one",
  positionalObstruction({ toneLoss: 1, opening: relief("headTilt") }) > 0,
  String(positionalObstruction({ toneLoss: 1, opening: relief("headTilt") })));
// 0.62 is what the overdose scenario settles at, measured; see the [THROUGH THE
// REAL ENGINE] section below, which reads it off the patient rather than hard-coding it.
ok("at the tone the shipped unresponsive patient actually has, a hand is not quite enough",
  positionalObstruction({ toneLoss: 0.62, opening: relief("headTilt") }) > 0,
  String(positionalObstruction({ toneLoss: 0.62, opening: relief("headTilt") })));
ok("and an adjunct in the same patient is",
  positionalObstruction({ toneLoss: 0.62, opening: relief("opa") }) === 0);
ok("which is the taught reason to reach for the next thing",
  positionalObstruction({ toneLoss: 1, opening: relief("headTilt") }) >
  positionalObstruction({ toneLoss: 1, opening: relief("opa") }));
ok("rolling them over relieves it part way, not fully",
  positionalObstruction({ toneLoss: 1, lateral: 1 }) > 0 &&
  positionalObstruction({ toneLoss: 1, lateral: 1 }) < bare);
ok("a jaw thrust held over an adjunct is one open airway, not two",
  positionalObstruction({ toneLoss: 1, opening: relief("jawThrust") }) ===
  positionalObstruction({ toneLoss: 1, opening: Math.max(relief("jawThrust"), relief("opa")) }));
ok("and a hand beats being on their side rather than adding to it",
  near(positionalObstruction({ toneLoss: 0.8, opening: relief("jawThrust"), lateral: 1 }),
       positionalObstruction({ toneLoss: 0.8, opening: relief("jawThrust") })));
ok("the floor is where it stops costing anything",
  positionalObstruction({ toneLoss: COLLAPSE_FLOOR }) === 0 &&
  positionalObstruction({ toneLoss: COLLAPSE_FLOOR + 0.1 }) > 0);
ok("a shut pharynx passes no air", airwayFlowFraction(1) === 0);
ok("an open one passes all of it", airwayFlowFraction(0) === 1);
ok("and half shut passes half", near(airwayFlowFraction(0.5), 0.5));

section("THROUGH THE REAL ENGINE");
const flat = settle({});
ok("an unresponsive overdose patient left flat obstructs",
  flat.pat.positionalObstruction > 0.2, String(flat.pat.positionalObstruction));
ok("nothing is holding the airway open", (flat.pat.airwayOpening || 0) === 0);
const tilt = settle({ proc: "headTilt" });
ok("a head tilt registers its own relief on the patient",
  near(tilt.pat.airwayOpening, relief("headTilt")), String(tilt.pat.airwayOpening));
ok("and it opens the airway", tilt.pat.positionalObstruction < flat.pat.positionalObstruction);
ok("which is a bigger breath",
  tilt.pat.vt > flat.pat.vt * 1.2, flat.pat.vt.toFixed(3) + " -> " + tilt.pat.vt.toFixed(3));
ok("and more alveolar ventilation",
  tilt.pat.va > flat.pat.va * 1.2, flat.pat.va.toFixed(2) + " -> " + tilt.pat.va.toFixed(2));
ok("and a better saturation",
  tilt.v.spo2 > flat.v.spo2 + 3, flat.v.spo2.toFixed(0) + " -> " + tilt.v.spo2.toFixed(0));

const opa = settle({ proc: "opa" });
ok("an oropharyngeal airway does the same without a hand",
  opa.pat.positionalObstruction < flat.pat.positionalObstruction && opa.v.spo2 > flat.v.spo2 + 3);

const rolled = settle({ lateral: 1 });
ok("rolling them onto their side helps too",
  rolled.pat.positionalObstruction < flat.pat.positionalObstruction,
  flat.pat.positionalObstruction.toFixed(3) + " -> " + rolled.pat.positionalObstruction.toFixed(3));
ok("but less than a hand on the jaw does",
  rolled.pat.positionalObstruction > tilt.pat.positionalObstruction);
const half = settle({ lateral: 0.5 });
ok("and letting go half way leaves them half the relief",
  half.pat.positionalObstruction > rolled.pat.positionalObstruction &&
  half.pat.positionalObstruction < flat.pat.positionalObstruction);
const proc2d = settle({ proc: "recovery" });
ok("the 2D recovery procedure earns what the 3D roll earns",
  near(proc2d.pat.positionalObstruction, rolled.pat.positionalObstruction, 0.02),
  proc2d.pat.positionalObstruction.toFixed(3) + " vs " + rolled.pat.positionalObstruction.toFixed(3));

section("IT COMES BACK WHEN THE HAND DOES");
// A dose that has stopped must stop holding the airway, which is the thing the
// old latch could not do: it set pat.airway clear for good.
const letGo = settle({ proc: "headTilt" });
letGo.s.doses = [];
letGo.s.t += 0.25;
physio(letGo.s);
ok("taking the hand away costs them the airway again on the next tick",
  letGo.pat.airwayOpening === 0 && letGo.pat.positionalObstruction > 0.2,
  "opening " + letGo.pat.airwayOpening + " collapse " + letGo.pat.positionalObstruction.toFixed(3));

section("WHO DOES NOT PAY FOR IT");
const awake = settle({ scen: "chronicBackPain" });
ok("an awake patient has no collapse at all", (awake.pat.positionalObstruction || 0) === 0,
  String(awake.pat.positionalObstruction) + " cons " + awake.pat.consciousness);
ok("and a full breath", awake.pat.vt > 0.4, String(awake.pat.vt));

console.log("\n" + pass + " passed, " + fail + " failed.");
process.exit(fail ? 1 : 0);
