// verifyDispatchRadio.mjs: the field crews and their radio (src/dispatch/radio/).
// node src/scripts/verifyDispatchRadio.mjs
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { createIncident } from "../incident/incident.js";
import { createCallRadio } from "../dispatch/radio/callRadio.js";
import { createBackup } from "../sim3d/call/backup.js";
import { linkCall } from "../sim3d/call/incidentLink.js";
import { attachCrews } from "../dispatch/radio/index.js";
import { readTransmission } from "../dispatch/radio/replies.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const map = gameMap();

function shift() {
  const d = createDispatch({ map });
  const crews = attachCrews(d, { rng: mulberry32(7) });
  let t = 0;
  const run = (until, cap = 2000) => { for (let i = 0; i < cap; i++) { if (until()) return true; t += 2; d.step(t); crews.step(t); } return until(); };
  const wait = (s) => { const end = t + s; run(() => t >= end); };
  const call = (truth, fields = {}) => {
    const c = d.ring(truth, { t });
    d.answer(c, t);
    d.heard(c, { address: truth.at, conscious: "no", ...fields }, t);
    return d.create(c, { type: truth.type }, t);
  };
  const air = (id) => d.radioLog(id).map((r) => `${r.from}>${r.kind}: ${r.text}`);
  return { d, crews, run, wait, call, air, get t() { return t; } };
}
const od = { at: map.callAddress, type: "overdose", scen: "od", patients: 1, hazards: [], caller: { name: "Marcus Webb", phone: "555-0142" } };

// One ambulance, ring to quarters.
{
  const s = shift(), { d } = s;
  const id = s.call(od);
  d.assign(id, "medic1", 0);
  d.send(id, 0);
  const page = d.radioLog(id).find((r) => r.kind === "page");
  check("the unit is paged with what was reported", /Medic 1, respond Priority 1 to .+ for: overdose/.test(page?.text ?? "") && /not conscious/.test(page.text), page?.text);
  check("the page says nothing the caller did not", !/breathing|naloxone|opioid/i.test(page.text));
  check("the crew copies and responds", s.run(() => d.unit("medic1").status === "enroute") && s.air(id).some((x) => x.startsWith("medic1>ack")) && s.air(id).some((x) => /Responding, ETA \d+ minute/.test(x)));
  check("nothing about the patient is on the record before contact", !d.incidentById(id).reported.breathing);
  const from = d.position("medic1");
  s.wait(20);
  const moved = d.position("medic1");
  check("the ambulance moves on the map", Math.hypot(moved.x - from.x, moved.y - from.y) > 20);
  check("it arrives and makes patient contact", s.run(() => d.incidentById(id).status === "patientContact"));
  check("it reports what it finds", s.run(() => s.air(id).some((x) => x.startsWith("medic1>report"))), s.air(id).find((x) => x.startsWith("medic1>report")));
  const rep = d.incidentById(id).reported;
  check("the findings go on the incident record under the unit", rep.breathing?.from === "medic1" && rep.age != null && rep.conscious?.value != null, JSON.stringify(rep.breathing));
  s.crews.say("medic1", "Medic 1, patient update?", s.t);
  const n = s.air(id).filter((x) => x.startsWith("medic1>report")).length;
  s.wait(10);
  check("asked, it reports again", s.air(id).filter((x) => x.startsWith("medic1>report")).length > n);
  check("it asks for a destination", s.run(() => s.air(id).some((x) => /requesting a destination/.test(x))));
  s.crews.say("medic1", "Medic 1, transport to Harbor General.", s.t);
  check("it takes the hospital dispatch names", s.run(() => d.unit("medic1").status === "transporting") && d.incidentById(id).destination === "harbor-hospital", d.incidentById(id).destination);
  s.wait(10);
  s.crews.say("medic1", "cancel", s.t);
  s.wait(10);
  check("it will not be cancelled with a patient aboard", d.unit("medic1").status === "transporting" && s.air(id).some((x) => /patient aboard/.test(x)));
  check("it arrives at the hospital", s.run(() => d.incidentById(id).status === "atHospital"));
  check("it clears and the incident clears", s.run(() => d.incidentById(id).status === "cleared") && !d.unit("medic1").incident);
  check("it gets back to quarters and says so", s.run(() => d.unit("medic1").status === "available") && d.radioLog().some((r) => r.from === "medic1" && /Available at/.test(r.text)));
  const tl = d.timeline(id).map((x) => x.text);
  for (const want of ["Call received", "Medic 1: Dispatched", "Medic 1: Responding", "Medic 1: On scene", "Medic 1: Patient contact", "Medic 1 reports", "Medic 1: Transporting", "Medic 1: At hospital", "Medic 1: Returning"]) {
    check(`timeline: ${want}`, tl.some((x) => x.startsWith(want)));
  }
}

// Nobody answers the destination request.
{
  const s = shift(), { d } = s;
  const id = s.call(od);
  d.assign(id, "medic1", 0); d.send(id, 0);
  check("with no answer the crew picks a hospital itself", s.run(() => d.unit("medic1").status === "transporting") && !!d.incidentById(id).destination && !/behavioral|childrens/.test(d.incidentById(id).destination), d.incidentById(id).destination);
}

// Cancelled on the way.
{
  const s = shift(), { d } = s;
  const id = s.call(od);
  d.assign(id, "medic1", 0); d.send(id, 0);
  s.run(() => d.unit("medic1").status === "enroute");
  s.crews.say("medic1", "Medic 1 you can cancel, return to quarters.", s.t);
  check("a cancel turns it round", s.run(() => !d.unit("medic1").incident) && s.run(() => d.unit("medic1").status === "available") && s.air(id).some((x) => /cancelled/.test(x)));
  check("and it never reaches the patient", !d.timeline(id).some((e) => /On scene/.test(e.text)));
}

// A wrong address, then the right one.
{
  const s = shift(), { d } = s;
  const wrong = d.findAddress("station")[0].id;
  const id = s.call(od, { address: wrong });
  d.assign(id, "medic1", 0); d.send(id, 0);
  check("at the wrong address it asks", s.run(() => s.air(id).some((x) => /confirm the address/.test(x))));
  d.report(id, { address: od.at }, { from: "caller", t: s.t });
  check("told the right one, it goes there", s.run(() => d.incidentById(id).status === "patientContact") && s.air(id).some((x) => /the address is now/.test(x)));
}

// An engine first, with no ambulance assigned.
{
  const s = shift(), { d } = s;
  const id = s.call(od);
  const engine = d.units().find((u) => u.kind === "engine").id;
  d.assign(id, engine, 0); d.send(id, 0);
  check("a first responder asks for an ambulance", s.run(() => d.radioLog(id).some((r) => r.kind === "request" && r.info?.need === "als")));
  d.assign(id, "medic1", s.t); d.send(id, s.t);
  check("and stays until the ambulance leaves", s.run(() => d.unit("medic1").status === "transporting") && d.unit(engine).incident === id);
  check("then clears", s.run(() => !d.unit(engine).incident));
}

// No patient at all.
{
  const s = shift(), { d } = s;
  const id = s.call({ ...od, patients: 0, scen: null });
  d.assign(id, "medic1", 0); d.send(id, 0);
  check("with nobody there the crew says so and clears", s.run(() => d.incidentById(id).status === "cleared") && s.air(id).some((x) => /No patient found/.test(x)));
}

// A person plays Medic 1.
{
  const s = shift(), { d, crews } = s;
  crews.claim("medic1");
  const id = s.call(od);
  d.assign(id, "medic1", 0); d.send(id, 0);
  s.wait(300);
  check("a claimed unit is paged and left alone", d.unit("medic1").status === "dispatched" && d.radioLog(id).length === 1);
  const me = crews.crew("medic1");
  me.copy("Copy."); me.enroute(); me.onScene(); me.contact();
  me.report("Unresponsive, breathing slowly.", { conscious: "no", breathing: "abnormal" });
  me.transporting("harbor-hospital"); me.atHospital("harbor-hospital"); me.clear();
  const inc = d.incidentById(id);
  check("its own keys run the incident", inc.status === "cleared" && inc.destination === "harbor-hospital" && inc.reported.breathing.from === "medic1");
  check("and every transmission is filed with the incident", d.radioLog(id).length === 9, String(d.radioLog(id).length));
}

// The crew a person plays on a 3D call.
{
  const incident = createIncident(), heard = [];
  const state = { call: "available", transport: "scene" };
  const asked = [];
  const police = { state: { phase: "none" }, request: (t) => { asked.push(t); police.state.phase = "enroute"; } };
  const radio = createCallRadio({ map, incident, scen: "od", scenario: { dispatch: ["Male, not waking up."] }, address: map.callAddress, state: () => state, police, rng: mulberry32(3), onLine: (l) => heard.push(l) });
  let t = 0;
  const step = (s = 4) => { for (let i = 0; i < s; i++) radio.step(++t); };
  const link = (status) => incident.post("unit.status", { id: "medic1", agency: "ems", status, at: map.callAddress }, t);
  step();
  check("nothing is on the air before the call drops", !radio.incidentId && !radio.options().length && !heard.length);
  state.call = "enroute"; step(); link("enroute"); step();
  check("the crew is paged with the dispatch lines and no diagnosis", /respond Priority 2 to .+\./.test(heard[0] ?? "") && /caller reports: Male, not waking up/.test(heard[1] ?? "") && !/overdose|poison/i.test(heard.join(" ")), heard[0]);
  step(60);
  check("with no copy, dispatch asks", heard.some((l) => /Did you copy/.test(l)));
  check("copy is answered", radio.send("copy") && (step(8), /copy, responding at \d\d:\d\d/.test(heard.at(-1))), heard.at(-1));
  state.call = "onScene"; link("onscene"); step();
  check("on scene offers contact", radio.options().some((o) => o.id === "contact"));
  radio.send("contact"); step();
  // The 3D call's own link to the incident keeps saying the unit is on scene.
  linkCall(incident, { call: { state: { phase: "onScene" } }, transport: { state: { phase: "scene" } }, address: map.callAddress, scen: "od" })(t);
  step();
  check("patient contact is not undone by still being on scene", incident.read("unit").byId.medic1.status === "patientContact");
  step(500);
  check("a quiet crew gets a status check", heard.some((l) => /status check/.test(l)));
  radio.say("24 year old male, unresponsive, breathing slowly, agonal respirations."); step(8);
  const call = incident.read("dispatch").incidents[radio.incidentId];
  check("a report in the crew's own words goes on the record", call.reported.conscious?.from === "medic1" && call.reported.breathing?.value === "abnormal", JSON.stringify(call.reported.breathing));
  radio.say("we need police"); step();
  check("asking for police on the air sends them", asked.length === 1 && !radio.options().some((o) => o.id === "police"));
  state.transport = "transporting"; link("transporting"); step();
  radio.send("transporting"); state.transport = "cleared"; link("clear"); step();
  check("clearing releases the unit", call.status === "cleared" && !incident.read("dispatch").assigned.medic1, call.status);
  radio.send("clear"); step(8);
  check("the history holds both sides", radio.log().some((l) => l.who === "Dispatch") && radio.log().some((l) => l.who === "Medic 1") && /copy, clear/.test(radio.log().at(-1).text));
  check("the dev map works too", !!createCallRadio({ map: gameMap("slice"), incident: createIncident(), scen: "od", scenario: {}, address: "slice-house1", state: () => state }));
  radio.dispose();
}

// Another ambulance and an engine, by button and in the crew's own words.
{
  const incident = createIncident(), state = { call: "onScene", transport: "scene" }, lines = [];
  const make = () => Object.fromEntries(["ambulance", "engine"].map((k) => [k, createBackup(k, { rng: () => 0.5, note: (x) => lines.push(x) })]));
  const open = (backup) => { const r = createCallRadio({ map, incident: createIncident(), scen: "od", scenario: {}, address: map.callAddress, state: () => state, backup, rng: mulberry32(3) }); r.step(1); return r; };
  let backup = make(), radio = open(backup);
  const ids = () => radio.options().map((o) => o.id);
  check("the radio offers another ambulance and an engine", ids().includes("ambulance") && ids().includes("engine"));
  radio.send("ambulance"); radio.send("engine");
  check("asking sends both, once", backup.ambulance.state.phase === "enroute" && backup.engine.state.phase === "enroute" && !ids().includes("engine") && !radio.send("engine"));
  check("the request goes out on the air", radio.log().filter((l) => /Requesting/.test(l.text)).length === 2);
  backup.ambulance.update(backup.ambulance.state.dueAt - 1);
  check("not there early", backup.ambulance.state.phase === "enroute");
  backup.ambulance.update(backup.ambulance.state.dueAt);
  check("then it pulls up", backup.ambulance.state.phase === "here" && lines.at(-1) === "A second ambulance pulls up.");
  radio.dispose();
  for (const [words, want] of [["send me another ambulance", "ambulance"], ["requesting an engine", "engine"], ["we need another medic unit and an engine", "ambulance,engine"], ["male found in the engine bay, breathing", ""], ["loading him into the ambulance", ""]]) {
    backup = make(); radio = open(backup); radio.say(words);
    const got = Object.values(backup).filter((b) => b.state.phase === "enroute").map((b) => b.kind).join();
    check(`"${words}" sends ${want || "nobody"}`, got === want, got);
    radio.dispose();
  }
}

// What a dispatcher might say.
const h = shift().d.hospitals();
for (const [said, ask] of [["Medic 2, what's your ETA?", "eta"], ["Medic 2 status", "status"], ["say again", "repeat"], ["copy", "none"], ["Disregard", "cancel"], ["divert to West Community", "destination"], ["where are you", "location"]]) {
  check(`reads "${said}"`, readTransmission(said, h).ask === ask, readTransmission(said, h).ask);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
