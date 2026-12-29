// verifyMedicalControl.mjs: the base hospital call on the 3D radio (src/sim3d/call/medicalControl.js).
// node src/scripts/verifyMedicalControl.mjs
import { createMedicalControl, askedFor, decide } from "../sim3d/call/medicalControl.js";
import { createCallRadio } from "../dispatch/radio/callRadio.js";
import { createIncident } from "../incident/incident.js";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { SCEN } from "../data/scenarios.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const names = (t) => askedFor(t).map((i) => i.name).join(",");

check("a request names what is asked for", names("Requesting an order for morphine") === "morphine");
check("a short line is a request", names("nitro?") === "nitroglycerin");
check("what was already given is not asked for again", names("Gave aspirin, requesting nitro") === "nitroglycerin");
check("a report asks for nothing", names("He took fentanyl about an hour ago and he is not breathing well") === "");
check("push-dose is not plain epinephrine", names("request push dose epi") === "push-dose epinephrine");

// The files decide. A knows-nothing context, then one the protocol's rules read.
const blank = { v: {}, s: { t: 0, doses: [], vitals: {}, devices: {}, done: {} } };
const item = (t) => askedFor(t)[0];
const slow = { v: { hr: 60, rr: 7 }, s: { ...blank.s } };
check("above the scope is refused", decide(item("norepi"), { level: 4, ctx: blank }) === "scope");
check("a protocol step is a standing order", decide(item("naloxone"), { level: 4, ctx: slow }) === "standing");
check("past the standing doses, medical control gives it", decide(item("naloxone"), { level: 4, ctx: { v: slow.v, s: { ...slow.s, doses: [1, 2, 3, 4].map((at) => ({ id: "naloxone_iv", at })) } } }) === "approved");
check("no indication, no order", decide(item("morphine"), { level: 4, ctx: blank }) === "denied");

const chest = SCEN.chest.micn();
check("the physician's own order is approved", decide(item("nitro"), { level: 4, ctx: blank, ordered: chest.order }) === "approved");
check("what the physician took back is held", decide(item("nitro"), { level: 4, ctx: blank, ordered: chest.onRefuseYes }) === "held");

const make = (over = {}) => {
  const flags = [], recs = [], said = [];
  const mc = createMedicalControl({ level: () => 4, order: () => SCEN.chest.micn(), context: () => blank, evidence: () => [],
    flag: (f) => flags.push(f), record: (kind, e) => recs.push(e.id), onLine: (l) => said.push(l), ...over });
  return { mc, flags, recs, said };
};
{
  const { mc, flags, recs, said } = make();
  mc.call(1);
  check("the call opens with the case's order", /Aspirin and nitro/.test(said[0]) && mc.options().length === 4, said[0]);
  mc.send("mc_question", 2);
  check("questioning leaves the order open", mc.options().length === 4);
  mc.send("mc_refuse", 3);
  check("no finding, no refusal", mc.options().length === 4 && !flags.includes("refused") && /Based on what/.test(said.at(-1)));
  mc.send("mc_accept", 4);
  check("accepting a wrong order marks the call", flags.includes("base") && flags.includes("badOrder") && recs.includes("accepted") && mc.options().length === 1);
  mc.send("mc_end", 5); mc.call(6);
  check("calling back does not repeat the order", said.at(-1) === "Medical control. Go ahead." && mc.options().length === 1);
}
{
  const { mc, flags, said } = make({ evidence: () => ["Absent left radial: pulse deficit."] });
  mc.call(1); mc.send("mc_refuse", 2);
  check("a finding of their own refuses it", flags.includes("refused") && /HOLD the nitro/.test(said.at(-1)) && mc.options().length === 1, said.at(-1));
  mc.say("requesting nitro", 3);
  check("the held drug stays held", /holding nitroglycerin/.test(said.at(-1)), said.at(-1));
}
check("only a paramedic calls the base", !make({ level: () => 2 }).mc.call(1));

// On the radio itself.
{
  const { mc } = make({ order: () => null });
  const state = { call: "onScene", transport: "scene" };
  const radio = createCallRadio({ map: gameMap(), incident: createIncident(), scen: "od", scenario: {}, address: gameMap().callAddress, state: () => state, medcon: mc, rng: mulberry32(3) });
  radio.step(1);
  check("the radio offers medical control on scene", radio.options().some((o) => o.id === "medcon"));
  radio.send("medcon");
  check("on the line, the radio is the physician's", radio.line === "medcon" && radio.options().every((o) => o.id.startsWith("mc_")));
  radio.say("requesting morphine");
  check("typed words go to the physician", radio.log().some((l) => l.who === "Medical control" && /not ordering morphine/.test(l.text)));
  radio.send("mc_end");
  check("clearing hands the radio back to dispatch", radio.line === "dispatch" && radio.options().some((o) => o.id === "medcon"));
  radio.send("medcon"); state.transport = "atHospital"; radio.step(2);
  check("the line drops at the hospital", radio.line === "dispatch" && !radio.options().some((o) => o.id === "medcon"));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
