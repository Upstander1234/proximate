// verifyPartnerTalk.mjs: orders, questions, suggestions both ways and a shared plan.
import { createPartnerTalk } from "../sim3d/call/partnerTalk.js";
import { jobLevel } from "../sim3d/call/partnerProtocol.js";
import scope from "../scopes/northwood.js";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${n} ${x}`); } };
const state = { t: 0, onSceneAt: 0 }, seen = {}, given = [];
const partner = { name: "Sam", job: null, cancel() { this.job = null; } };
const order = (id) => { given.push(id); partner.job = { id }; return { say: `SAM: "Doing ${id}."` }; };
// As a call starts: no monitor beside the patient, so no leads or pads to offer.
const noMonitor = (id) => id !== "leads" && id !== "applyPads";
const make = (extra = {}) => createPartnerTalk({ partner, order, state, observed: () => seen, can: noMonitor, ...extra });
let talk = make();
const said = async (t) => (await talk.hear(t)).map((l) => l.say).join(" ");

ok("a single order is carried out", /Doing vitals/.test(await said("Get me a set of vitals")) && given.join() === "vitals");
partner.job = null; given.length = 0;
ok("an unmeasured reading is not made up", /Don't have one/.test(await said("What's the pressure?")) && !given.length);
ok("yes takes the offer up", /Doing attachBpCuff/.test(await said("Yeah, do it")));
partner.job = null; given.length = 0;
seen.bp = { value: { sys: 128, dia: 82 }, at: 0 }; state.t = 130;
ok("a measured one is read back with its age", /128 over 82, 2 minutes ago/.test(await said("what was the BP?")));
ok("the time is from the call", /2 minutes on scene/.test(await said("How long have we been here?")) || /seconds|minute/.test(await said("time check")));
talk = make();
let a = await said("You get the pulse ox on, then check pupils, and I'll do the history");
ok("a plan is split between the two", /I've got the pulse ox then pupils\. You've got the history/.test(a), a);
ok("the partner starts on theirs", given[0] === "attachPulseOx");
partner.job = null;
ok("and moves to the next when free", talk.tick().some((l) => /assessPupils/.test(l.say)));
partner.job = null; state.sampleAsked = state.opqrstAsked = 1;
ok("asked history ticks itself off", /Nothing left/.test(await said("what's the plan?")));
ok("saying no drops an idea", /\?/.test(await said("Any ideas?")) && /holding off/.test(await said("not yet")));
talk = make(); state.sampleAsked = 0; delete seen.bp; given.length = 0; state.t = 0;
talk.tick(); state.t = 100;
ok("speaks up after a while with nothing measured", talk.tick().some((l) => /pulse ox/.test(l.say)) && !given.length);
ok("but not again at once", !talk.tick().length);
ok("without a model, unplaced talk is asked again", /Say again/.test(await said("nice house")));
talk = make({ config: { get: () => ({ provider: "server" }) }, ask: async () => '{"reply":"Sat is 71, give narcan.","facts":[]}' });
ok("a model cannot invent a reading", /Say again/.test(await said("nice house")));
talk = make({ config: { get: () => ({ provider: "server" }) }, ask: async () => '{"reply":"Want me on pupils?","facts":["assessPupils","rm"]}' });
partner.job = null; given.length = 0;
await said("hmm, this is odd"); await said("sure");
ok("a model's idea waits for a yes, from the list only", given.join() === "assessPupils", given.join());
// What the partner can SEE, ahead of the fixed ladder. The patient here is the one from
// call/patientSigns.js: no monitor numbers, only what a person in the room can see or hear.
const seeing = (sg) => { talk = make({ signs: () => sg }); partner.job = null; given.length = 0; state.t = 0; talk.tick(); state.t = 400; return talk.tick().map((l) => l.say).join(" "); };

for (const k of Object.keys(seen)) delete seen[k];
state.sampleAsked = state.opqrstAsked = 0;

let v = seeing({ awake: true, breathing: "shallow", rate: "slow", cyanosis: "none", noise: null });
ok("barely moving air gets the bag offered, not a blood pressure", /bag/i.test(v) && !/cuff|vitals/i.test(v), v);

v = seeing({ awake: true, breathing: "normal", rate: "normal", cyanosis: "none", noise: "gurgle" });
ok("a gurgling airway comes before the breathing", /suction/i.test(v), v);

v = seeing({ awake: false, breathing: "normal", rate: "normal", cyanosis: "none", noise: null });
// The protocol's own order: the monitoring and a set of vitals come before the sugar.
const ladder = async () => { const out = [v]; for (let i = 0; i < 4; i++) { await said("no"); state.t += 400; out.push(talk.tick().map((l) => l.say).join(" ")); } return out.join(" | "); };
const asleep = await ladder();
ok("nobody can wake: the protocol's order, then a sugar", /pulse ox.*cuff.*vitals.*sugar/i.test(asleep), asleep);

v = seeing({ awake: true, breathing: "normal", rate: "normal", cyanosis: "mild", noise: null });
ok("blue lips get the pulse ox", /pulse ox/i.test(v), v);

v = seeing({ awake: true, breathing: "normal", rate: "normal", cyanosis: "none", noise: null });
ok("a patient who looks well gets the protocol's first step", /pulse ox/i.test(v), v);
ok("and a scene with no signs at all still works", /pulse ox/i.test(seeing(null)));

// The offer has to be a job, not just a sentence.
talk = make({ signs: () => ({ awake: false, breathing: "none", rate: "none", cyanosis: "severe", noise: null }) });
partner.job = null; given.length = 0; state.t = 0; talk.tick(); state.t = 400; talk.tick();
await said("yes");
ok("and taking it up hands over that job", given.join() === "bvm", given.join());

// Two jobs the talk layer could not reach before: one of the partner's own, one of the player's.
talk = make(); partner.job = null; given.length = 0;
ok("a sugar can be ordered in words", /Doing glucoseCheck/.test(await said("Get me a blood sugar")) && given.join() === "glucoseCheck", given.join());
partner.job = null; given.length = 0;
seen.glu = { value: "48 mg/dL", at: 0 }; state.t = 120;
ok("and read back once it is taken", /Sugar was 48 mg\/dL/.test(await said("what was his sugar?")), await said("what was his sugar?"));
delete seen.glu;
ok("asked with none taken, the offer is the meter and not the pulse ox", /sugar/i.test(await said("do we have a sugar?")));
partner.job = null; given.length = 0;
await said("yes");
ok("which hands over the sugar", given.join() === "glucoseCheck", given.join());

talk = make(); partner.job = null; given.length = 0;
const plan = await said("I'll suction him, then you get a set of vitals");
ok("suction goes on the plan as the player's own job", /You've got suctioning the airway/.test(plan) && /I've got a set of vitals/.test(plan), plan);

// The patient is described in the words the scenario uses for them, never guessed.
// With the monitoring done and a pulse counted, the sugar is the next step.
state.devices = { thermometer: {} };
seen.spo2 = { value: 97, at: 390 }; seen.bp = { value: { sys: 120, dia: 80 }, at: 390 }; seen.pr = { value: 80, at: 390 };
v = seeing({ awake: false, breathing: "normal", rate: "normal", cyanosis: "none", noise: null });
ok("the default words are the same as the family's", /out of him/.test(v), v);
talk = make({ signs: () => ({ awake: false, breathing: "normal", rate: "normal", cyanosis: "none", noise: null }), pr: { subj: "she", obj: "her", poss: "her" } });
partner.job = null; given.length = 0; state.t = 0; talk.tick(); state.t = 400;
v = talk.tick().map((l) => l.say).join(" ");
ok("and they follow the scenario", /out of her/.test(v) && !/out of him/.test(v), v);

// From a cab seat there is nothing to do for the patient, so nothing is offered.
let inCab = true;
talk = make({ seated: () => inCab, away: () => inCab }); partner.job = null; given.length = 0; state.t = 0; state.onSceneAt = null;
for (const k of Object.keys(seen)) delete seen[k];
ok("asked what next on the way over, they offer no job", /get there first/.test(await said("what should we do?")));
ok("and a yes after it orders nothing", /Say again/.test(await said("yes")) && !given.length, given.join());
ok("a missing reading is not offered to be taken", /Don't have one/.test(await said("What's the pressure?")) && !/want me/i.test(await said("do we have a sugar?")));
talk.tick(); state.t = 400;
ok("nor do they speak up with one", !talk.tick().length);
ok("a plan made on the way is agreed", /Copy/.test(await said("you get a set of vitals and I'll do the history")) && !given.length, given.join());
inCab = false; state.onSceneAt = 400;
ok("and starts once they are with the patient", talk.tick().some((l) => /Doing vitals/.test(l.say)) && given.join() === "vitals", given.join());

// A job named in a "don't" is not ordered.
talk = make(); partner.job = null; given.length = 0;
ok("told not to, they hold off", /holding off/.test(await said("Don't put the cuff on yet")) && !given.length, given.join());

partner.job = null; given.length = 0;
ok("but don't forget is still an order", /Doing vitals/.test(await said("Don't forget a set of vitals")) && given.join() === "vitals", given.join());

// An order is said back in words that do not sound already done.
const { createPartner } = await import("../call/partner.js");
const real = createPartner({ state: { doses: [] }, name: "Sam" });
ok("the pulse ox order is read back", real.order("attachPulseOx").say === 'SAM: "Pulse ox, copy."');

{ // the monitor, a temperature and pads are offered, and put on only on a yes
  const { protocolSteps } = await import("../sim3d/call/partnerProtocol.js");
  const tasks = (o) => protocolSteps({ state: { doses: [], vitals: {}, devices: {}, done: {}, ...o.state }, pulse: o.pulse }).map((r) => r.task);
  ok("the protocol offers leads and a temperature", ["leads", "attachThermo"].every((t) => tasks({}).includes(t)));
  ok("and not what is already on", !["leads", "attachThermo"].some((t) => tasks({ state: { devices: { leads: 1, thermometer: {} } } }).includes(t)));
  ok("no pulse, pads", tasks({ pulse: { present: false, t: 1 } }).includes("applyPads"));
  ok("a pulse, no pads", !tasks({ pulse: { present: true, t: 1 } }).includes("applyPads"));
  ok("no pads offered twice", !tasks({ pulse: { present: false, t: 1 }, state: { done: { pads: 1 } } }).includes("applyPads"));
  partner.job = null; given.length = 0;
  const t = make({ pulse: () => ({ present: false, t: 1 }), can: (id) => id === "applyPads" || id === "leads" });
  ok("asked what next, they offer pads and do nothing yet", /compressions|pads|leads/i.test((await t.hear("what next?"))[0].say) && !given.length);
  for (const [words, id] of [["Put the pads on", "applyPads"], ["get him on the monitor", "leads"], ["take a temperature", "attachThermo"], ["get the monitor", "fetchMonitor"]]) {
    partner.job = null; given.length = 0; await make().hear(words);
    ok(`"${words}" orders ${id}`, given.join() === id, given.join());
  }
  const real2 = createPartner({ state: { doses: [], t: 0 }, name: "Sam", rng: () => 1 });
  for (const id of ["leads", "applyPads"]) { real2.order(id); const r = real2.tick(60, true); ok(`${id} finishes for the scene to attach`, r?.taskId === id && !r.failed, JSON.stringify(r)); }
}

{ // the other end of the cot is asked for by talking, not only off the menu
  const asked = [];
  const t = make({ cotEnd: (want) => { asked.push(want); return { say: "SAM: ok" }; } });
  for (const words of ["Grab the other end", "help me with the stretcher", "take that cot with me"]) await t.hear(words);
  ok("asking for a hand with the cot puts them on it", asked.length === 3 && asked.every((w) => w === true), asked.join());
  await t.hear("let go");
  ok("and they let go when told", asked.at(-1) === false);
  const before = asked.length;
  await t.hear("let's get him on the cot then go");
  ok("talking about getting the patient onto it is still the plan, not the cot's end", asked.length === before);
}

// The Northwood protocol and scope files.
for (const k of Object.keys(seen)) delete seen[k];
state.sampleAsked = state.opqrstAsked = 0;
const asleepBreathing = { awake: false, breathing: "none", rate: "none", cyanosis: "none", noise: null };
const offerAfter = (extra) => { talk = make(extra); partner.job = null; given.length = 0; state.t = 0; talk.tick(); state.t = 400; return talk.tick().map((l) => l.say).join(" "); };
v = offerAfter({ signs: () => asleepBreathing, pulse: () => ({ present: false, t: 390 }) });
ok("no pulse felt: compressions are offered", /compressions/.test(v) && !given.length, v);
await said("yes");
ok("and a yes starts them", given.join() === "cpr", given.join());
v = offerAfter({ signs: () => asleepBreathing });
ok("an unfelt pulse is not guessed at", /bag/.test(v), v);
state.doses = [{ id: "bvm" }];
v = offerAfter({ signs: () => asleepBreathing });
ok("nobody is offered a job already being done", !/bag/i.test(v), v);
state.doses = [];
seen.spo2 = { value: 97, at: 0 }; seen.bp = { value: { sys: 120, dia: 80 }, at: 0 }; seen.pr = { value: 80, at: 0 };
state.vitals = { HR: { value: "80", at: 0 } };
v = offerAfter({ signs: () => null });
ok("a stable patient's vitals are not repeated early", !/another set/.test(v), v);
state.t = 1000; await said("no"); state.t = 1400;
v = talk.tick().map((l) => l.say).join(" ");
ok("rechecks are not offered unprompted by default", !/another set|fresh set/.test(v), v);
talk = make({ reminders: () => true, signs: () => null }); partner.job = null; state.t = 0; talk.tick(); state.t = 400; talk.tick();
await said("no"); state.t = 1400;
v = talk.tick().map((l) => l.say).join(" ");
ok("but are offered again when the opt-in reminder setting is on", /another set/.test(v), v);
delete state.vitals;
ok("the scope file sets the level for a job", jobLevel("attachPulseOx", 9) === scope.levels.pulseox && jobLevel("assessPupils", 0) === 0);

// A bad call: the partner speaks up once, and only on what has been found.
state.doses = []; partner.job = null; given.length = 0;
const awayNot = { awake: false, breathing: "shallow", rate: "slow" }, fine = { awake: false, breathing: "normal", rate: "normal" };
const pick = (action, extra, opts) => { talk = make(extra); return talk.picked(action, opts).map((l) => l.say).join(" "); };
ok("narcan before any breaths gets the bag offered", /Breathing comes first/.test(pick("naloxone", { signs: () => awayNot })));
await said("yes");
ok("and a yes starts bagging", given.join() === "bvm", given.join());
partner.job = null; given.length = 0;
ok("narcan while bagging is not questioned", !pick("naloxone", { signs: () => awayNot }, { ventilating: true }));
ok("narcan with no pulse is questioned", /compressions, not Narcan/.test(pick("naloxone", { signs: () => ({ awake: false, breathing: "none", rate: "none" }), pulse: () => ({ present: false, t: 0 }) })));
ok("narcan on someone breathing fine is questioned", /breathing fine/.test(pick("naloxone", { signs: () => fine })));
ok("compressions over a felt pulse are questioned", /felt a pulse/.test(pick("cpr", { signs: () => awayNot, pulse: () => ({ present: true, t: 0 }) })));
ok("compressions on someone breathing with no pulse check are questioned", /Check for a pulse/.test(pick("cpr", { signs: () => fine })));
ok("compressions on no pulse are not", !pick("cpr", { signs: () => awayNot, pulse: () => ({ present: false, t: 0 }) }));
ok("nothing from a partner who is not with the patient", !pick("cpr", { signs: () => fine, away: () => true }));
talk = make({ signs: () => fine });
ok("said once, not twice", talk.picked("cpr").length === 1 && !talk.picked("cpr").length);

// Oxygen: an order puts it on the partner's list, a question or taking it off does not.
for (const [words, yes] of [["get him on oxygen", true], ["Put a non-rebreather on", true], ["can you give high flow O2?", true],
  ["is he on oxygen at home?", false], ["take the oxygen off", false], ["put a nasal cannula on for oxygen", false]]) {
  partner.job = null; given.length = 0; await make().hear(words);
  ok(`"${words}" ${yes ? "orders" : "does not order"} oxygen`, given.includes("o2") === yes, given.join());
}
for (const k of Object.keys(seen)) delete seen[k];
seen.spo2 = { value: 86, at: 0 }; state.doses = []; state.done = {}; state.devices = { pulseox: 1 };
ok("a low sat gets oxygen offered", /Sat's 86\. Want oxygen on/.test(offerAfter({ signs: () => ({ awake: true, breathing: "normal", rate: "normal" }) })));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
