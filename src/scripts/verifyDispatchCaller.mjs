// The 911 caller engine: every written case can ring, answer questions and be hung up on.
// Run: node src/scripts/verifyDispatchCaller.mjs
import { createCaller, truthFor, attachCaller } from "../dispatch/caller/index.js";
import { createDispatch } from "../dispatch/core/index.js";
import { needsFor } from "../dispatch/generate/needs.js";
import { intentsOf } from "../dispatch/caller/questions.js";
import { buildCityMap } from "../sim3d/world/maps/cityMap.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const map = buildCityMap();
const house = map.buildings.find((b) => b.type === "house" && /^\d\d+ /.test(b.name));
const address = house.name.replace(/\s*\(.*/, "");
const calm = { temperament: "calm", sight: 0.9, dropsAfter: null, withPatient: true };
const make = (scen, profile = {}, extra = {}) => createCaller({ scen, map, at: house.id, profile: { ...calm, ...profile }, ...extra });
const text = (out) => out.lines.map((l) => l.text).join(" | ");
const report = (out, field) => out.reports.find((r) => r.field === field)?.value;
// Let a caller's delayed lines arrive.
const wait = (c, from, seconds) => {
  const all = { lines: [], reports: [], events: [] };
  for (let t = from + 1; t <= from + seconds; t++) { const o = c.tick(t); for (const k of Object.keys(all)) all[k].push(...o[k]); }
  return all;
};

const QUESTIONS = ["911, what is your emergency?", "What is the address?", "Can you repeat the address?", "What is your callback number?",
  "What is your name?", "How many people are hurt?", "Is the patient awake?", "Is the patient breathing normally?", "Is there any bleeding?",
  "Are you somewhere safe?", "How old are they?", "Are they male or female?", "What is their name?", "Any medical history?", "Any medications?",
  "Any allergies?", "Did they take any drugs?", "When did this start?", "Are they in pain?", "What color are their lips?", "Any seizure?",
  "Is there a cross street?", "What can you see around you?", "Which floor?", "Can we get in the door?", "Are they pregnant?",
  "Is their face drooping?", "Who are they to you?", "Start CPR", "Put pressure on it with a towel", "Roll them on their side",
  "Don't let them move", "Help is on the way", "Stay on the line", "Purple monkey dishwasher"];

// Every case, several callers each, every question: nothing throws and nothing reads broken.
let lines = 0;
const bad = /undefined|null|NaN|\[object|—|–|\bhe am\b|\bI is\b|got had /;
for (const scen of Object.keys(SCEN).filter((k) => k !== "baseline")) {
  for (const seed of ["a", "b", "c"]) {
    const c = createCaller({ scen, map, at: house.id, seed: `${scen}:${seed}`, profile: { dropsAfter: null } });
    let t = 0, said = text(c.answer(t));
    for (const q of QUESTIONS) { t += 3; said += " | " + text(c.ask(q, t)); said += " | " + text(wait(c, t, 40)); t += 40; }
    lines += c.transcript.length;
    const hit = bad.exec(said);
    if (hit) ok(`${scen} ${seed} reads cleanly`, false, `"${said.slice(Math.max(0, hit.index - 60), hit.index + 40)}"`);
  }
}
ok("callers said something", lines > 5000, String(lines));

// Questions are read from free text.
for (const [q, want] of [["Is he awake and breathing?", "conscious,breathing"], ["Tell me exactly what happened", "what"], ["Any blood thinners?", "meds"],
  ["Help is on the way, take a deep breath", "reassure"], ["Say now every time he takes a breath", "breathingCount"], ["Repeat that address for me", "verify"]])
  ok(`intent: ${q}`, intentsOf(q).join(",") === want, intentsOf(q).join(","));

// Nothing is given away unasked: the overdose friend does not report drugs, breathing or an address.
const od = make("od", { relation: "friend" });
const hello = od.answer(0);
ok("opening line gives only the complaint", hello.reports.every((r) => r.field === "complaint"), JSON.stringify(hello.reports));
ok("address when asked", report(od.ask("What is the address?", 2), "location").text === address);
ok("asked twice, still right", report(od.ask("Repeat the address", 4), "location").text === address);
ok("drugs denied while afraid", report(od.ask("Did he take any drugs?", 6), "drugs") === "denied");
od.ask("Help is on the way", 8);
ok("admitted once reassured", report(od.ask("Did he take any drugs?", 10), "drugs") === "suspected");

// Agonal breathing sounds like breathing until the dispatcher probes.
const poor = make("od", { relation: "friend", sight: 0.4 });
poor.answer(0);
ok("snoring passes for breathing", report(poor.ask("Is he breathing?", 2), "breathing") === "normal");
ok("asking again finds it", report(poor.ask("Is he breathing normally?", 4), "breathing") === "abnormal");
poor.ask("Say now each time he takes a breath", 6);
const counted = wait(poor, 6, 40);
ok("breaths counted slowly", report(counted, "breathGapSeconds") === 11 && text(counted).split("Now.").length === 4, text(counted));

// A rattled caller can get the number wrong, and fixes it when asked to repeat it.
let slipped = 0;
for (let i = 0; i < 40; i++) {
  const c = make("chest", { temperament: "anxious", sight: 0.3 }, { seed: `slip${i}` });
  c.answer(0);
  const first = report(c.ask("What is the address?", 1), "location")?.text;
  if (first && first !== address) { slipped++; ok("corrected on repeat", report(c.ask("Say that again", 2), "location").text === address, first); }
}
ok("some addresses come out wrong", slipped > 0, String(slipped));

// Repetitive persistence: a panicked caller may not answer at once, but does when asked again.
let deflected = 0;
for (let i = 0; i < 40; i++) {
  const c = make("respArrest", { temperament: "panicked", relation: "daughter" }, { seed: `panic${i}` });
  c.answer(0);
  const first = c.ask("What is the address?", 1);
  if (!first.reports.length) { deflected++; ok("answers the second time", !!report(c.ask("I need the address", 2), "location")); }
}
ok("panicked callers deflect", deflected > 5, String(deflected));

// Away from the patient: they have to go and look.
const away = make("respArrest", { withPatient: false });
away.answer(0);
const nothing = away.ask("Is she breathing?", 1);
ok("cannot see from the other room", !nothing.reports.length);
const went = wait(away, 1, 10);
ok("goes and looks", went.events.some((e) => e.type === "went_to_patient") && !!report(went, "breathing"), text(went));

// The scene changes under the caller.
const worse = make("chest");
worse.answer(0);
worse.ask("Is she awake?", 1);
worse.update({ conscious: false, breathing: "none" }, 2);
const noticed = wait(worse, 2, 20);
ok("notices she stopped breathing", report(noticed, "breathing") === "none" && report(noticed, "conscious") === false, text(noticed));

// Silence, hold and a dropped line.
const quiet = make("chest");
quiet.answer(0);
ok("speaks up after silence", wait(quiet, 0, 60).lines.length > 0);
quiet.hold(61);
const gone = wait(quiet, 61, 300);
ok("gives up on hold", gone.events.some((e) => e.type === "disconnected"));
let back = 0;
for (let t = 400; t < 410 && !back; t++) back = quiet.callBack(t).events.filter((e) => e.type === "answered").length;
ok("can be rung back", back === 1);

const prank = make("prankCall");
prank.answer(0);
ok("prank hangs up", prank.ask("What is the address?", 1).events.some((e) => e.type === "disconnected"));
ok("prank does not pick up again", prank.callBack(30).events.some((e) => e.type === "no_answer"));

// Plugged into the dispatch core: lines and claims land on the call, then the incident.
const d = createDispatch({ map });
let roll = 0.1;
const phone = attachCaller(d, { rng: () => (roll = (roll * 9301 + 0.49297) % 1) });
const situation = (scen, caller = {}) => ({ at: house.id, type: "overdose", scen, caller: { name: "Marcus Webb", phone: "555-0142", relation: "friend", persona: "calm", ...caller } });
const run = (from, to) => { for (let t = from; t <= to; t++) { d.step(t); phone.step(t); } };
const one = d.ring(situation("od"), { t: 1 }), two = d.ring(situation("chest", { relation: "husband" }), { t: 2 });
d.answer(one, 3);
ok("the caller speaks on pickup", d.call(one).lines[0]?.who === "caller");
phone.say(one, "What is the address?", 4);
phone.say(one, "Repeat the address", 5);
phone.say(one, "Is he awake?", 6);
run(7, 12);
ok("address lands as a building", d.call(one).reported.address?.value === house.id, String(d.call(one).reported.address?.value));
ok("claims use the record's names", d.call(one).reported.conscious?.value === "no" && d.call(one).reported.type?.value === "unconscious", JSON.stringify(d.call(one).reported));
const n = d.create(one, {}, 13);
phone.say(one, "What is your callback number?", 14);
ok("later claims reach the incident", d.incidentById(n).reported.callback?.value === "555-0142" && d.incidentById(n).address === house.id);
phone.say(one, "Is he breathing normally?", 15);
ok("the timeline keeps them", d.timeline(n).some((e) => e.text.includes("breathing: abnormal")));
d.answer(two, 16);
ok("picking up another line holds the first", d.call(one).state === "held" && d.call(two).state === "active");
ok("a held caller cannot be asked", phone.say(one, "Hello?", 17) === null);
d.answer(one, 30);
ok("and comes back", d.call(one).state === "active" && d.call(two).state === "held");
run(31, 500);
ok("a line left on hold is lost", d.call(two).state === "ended" && d.call(two).endedBy === "caller");
let again = null;
for (let t = 501; t < 520 && !again; t++) again = phone.callBack(two, t);
ok("ringing back opens a new live call", again && d.call(again).state === "active" && d.call(again).lines.length > 0);
d.hangUp(one, "dispatcher", 521);
ok("after release there is no one to ask", phone.say(one, "Hello?", 522) === null);
const quietCall = d.ring(situation("benignFaint", { relation: "roommate" }), { t: 600 });
run(601, 900);
ok("an unanswered call is abandoned", d.call(quietCall).state === "ended");
let rung = null;
for (let t = 901; t < 920 && !rung; t++) rung = phone.callBack(quietCall, t);
ok("and can be rung back", rung && d.call(rung).lines.length > 0);
const bye = d.ring(situation("chest"), { t: 920 });
d.answer(bye, 921);
phone.say(bye, "Okay, you can hang up now.", 922);
ok("saying goodbye ends the call", d.call(bye).state === "ended");
const blaze = d.ring({ at: house.id, type: "fire", scen: null }, { t: 923 });
d.answer(blaze, 924);
ok("a fire can be phoned in", /fire/i.test(d.call(blaze).lines[0].text + phone.say(blaze, "What happened?", 925)));
ok("nothing is suggested unasked", phone.suggestions(blaze).length === 0 && phone.suggestions(blaze, { hints: true }).length > 0);
const arrest = d.ring({ at: house.id, type: "cardiacArrest", scen: "choking40", caller: { relation: "bystander", persona: "calm", location: "exact" } }, { t: 930 });
d.answer(arrest, 931);
phone.say(arrest, "Is she breathing normally?", 932);
run(933, 945);
// The recommender's own rules (generate/needs.js) read the values a caller's claims are filed with.
const claims = Object.fromEntries(Object.entries(d.call(arrest).reported).map(([k, v]) => [k, v.value]));
ok("the recommender hears not breathing", needsFor("sick", claims).priority === 1, JSON.stringify(claims));
phone.dispose();

const wireline = make("chest", { phoneType: "wireline" }), cell = make("chest", { phoneType: "wireless" });
ok("landline shows the address", wireline.ali().address === address);
ok("cell shows only a circle", cell.ali().address === null && cell.ali().radiusM > 0);
ok("same seed, same truth", JSON.stringify(truthFor("ami", { seed: "x" }).history) === JSON.stringify(truthFor("ami", { seed: "x" }).history));

console.log(`dispatch caller: ${pass} passed, ${fail} failed, ${lines} lines read`);
process.exit(fail ? 1 : 0);
