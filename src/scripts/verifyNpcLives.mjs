// verifyNpcLives.mjs: NPCs with lives of their own (W140), pure Node, no browser.
// Covers the lives model (routines, seeded determinism, homes, relationships, traits), presence
// from routines, trust and traits changing real choices, familiar responder greeting through the
// existing run memory, the W073 guard and the wiring in the existing 3D modules.
import { readFileSync } from "node:fs";
import { createLife, createLives, whereIs, homeReason, traitsFor, trustIn, isOnStreet, presentAt, LIFE_LINES, seededRng, JOB_DECK } from "../sim3d/people/npcLives.js";
import { createRunMemory, recordMemory, readRunMemory, serviceTrust, familiarResponder } from "../sim3d/people/runMemory.js";
import { isTrained, actionFor, reactionWeights, HELP_KINDS } from "../sim3d/call/civilianReactions.js";
import { createFamily } from "../sim3d/call/family.js";
import { doorAnswerDelayS } from "../sim3d/call/nightDoor.js";
import { createBystanderJobs } from "../sim3d/call/bystanderJobs.js";
import { createFireCrewJob } from "../sim3d/call/fireCrewJobs.js";
import { reactTo } from "../sim3d/people/reactions.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

// ---- Lives model: seeded, stable, with a job, home, routine, relationships and personality ----
const records = [
  { id: "citizen:clerk", role: "clerk", label: "clerk", name: "Nora Blake", workKind: "shop", workplace: "shop-1" },
  { id: "citizen:resident", role: "resident", label: "resident", name: "Sam Ortiz", homeBuilding: "home-1", job: "office" },
  { id: "bystander:neighbor", role: "neighbor", label: "neighbor", name: "Maya Chen", mustBeHome: true, hour: 3, homeBuilding: "call-1" },
  { id: "citizen:crew", role: "crew", label: "crew", name: "Lee Park", workKind: "station", workplace: "ems-1" },
  { id: "citizen:customer", role: "customer", label: "customer", name: "Jo Ellis" },
];
const a = createLives({ seed: 7, hour: 12, records });
const b = createLives({ seed: 7, hour: 12, records });
const again = createLife(records[0], { seed: 7, hour: 12 });
check("same seed gives the same people on every load", JSON.stringify(a.list()) === JSON.stringify(b.list()) && a.list().length === records.length);
check("a different seed gives different lives", JSON.stringify(createLives({ seed: 8, hour: 12, records }).list()) !== JSON.stringify(a.list()));
check("a life has a name, job, home address, routine, personality and relationships",
  a.list().every((l) => l.name && l.job?.title && l.home?.address && l.routine?.length && l.personality && l.relationships?.length >= 1 && l.relationships.length <= 2));
check("relationships name other people and what they are", a.list().every((l) => l.relationships.every((r) => r.name && r.id && r.relation)));
check("the same person is drawn again from the same id and seed",
  again.id === a.at(records[0].id).id && again.name === a.at(records[0].id).name && again.job.id === a.at(records[0].id).job.id);
check("every routine covers the whole day with no gap", a.list().every((l) => l.routine[0].from === 0
  && l.routine.every((s, i) => i === 0 || s.from === l.routine[i - 1].to)
  && l.routine[l.routine.length - 1].to === 24));
check("the generated number stream is deterministic", seededRng("x")() === seededRng("x")() && seededRng("x")() !== seededRng("y")());

const nurse = createLife({ id: "n1", role: "nurse", name: "Test Nurse", job: "nurse" }, { seed: 1 });
const worker = createLife({ id: "w1", role: "worker", name: "Test Worker", job: "office" }, { seed: 2 });
const retiree = createLife({ id: "r1", role: "retiree", name: "Test Retiree", job: "retiree" }, { seed: 3 });
check("routine puts a night nurse at work at 02:00 and asleep at home at 09:00",
  whereIs(nurse, 2).place === "work" && whereIs(nurse, 9).place === "home" && homeReason(nurse, 9)?.code === "asleep");
check("a day worker is at work at noon, not home, and home in the evening",
  whereIs(worker, 12).place === "work" && homeReason(worker, 12) === null && whereIs(worker, 20).activity === "home in the evening");
check("a retiree is out on the street at 10:30", isOnStreet(retiree, 10.5) && !isOnStreet(worker, 12.5));
const neighbor = createLife({ id: "neighbor:call-1", role: "neighbor", name: "Maya Chen", mustBeHome: true, homeBuilding: "call-1" }, { seed: 7, hour: 3 });
const reason = homeReason(neighbor, 3);
check("a neighbour home at 3 am has a reason the player can find out",
  whereIs(neighbor, 3).place === "home" && !!reason && /asleep|home at this hour/.test(reason.text) && reason.text.includes(neighbor.job.title));
check("a call bystander constrained to be home has a routine that places them home",
  JOB_DECK.some((j) => j.shift === "home") && whereIs(neighbor, 3).place === "home" && neighbor.home.building === "call-1");

// Routines decide where people are: the existing place-person roles only appear when their routine says so.
const clerk = createLife({ id: "place:shop-1:0", role: "clerk", label: "clerk", name: "Nora Blake", job: "clerk", workplace: "shop-1" }, { seed: 9, hour: 12 });
const shopper = createLife({ id: "place:shop-1:1", role: "customer", label: "customer", name: "Jo Ellis", job: "office" }, { seed: 9, hour: 12 });
const resident = createLife({ id: "place:home-1:0", role: "resident", label: "resident", name: "Sam Ortiz", job: "office", homeBuilding: "home-1" }, { seed: 9, hour: 12 });
check("a clerk is in the shop while at work and not there at night",
  presentAt(clerk, 12, { buildingId: "shop-1", role: "clerk" }) && !presentAt(clerk, 23, { buildingId: "shop-1", role: "clerk" }));
check("a resident is home and awake in the evening, and not there while at work",
  presentAt(resident, 20, { buildingId: "home-1", role: "resident" }) && !presentAt(resident, 12, { buildingId: "home-1", role: "resident" }));
check("a customer is out on an errand only when their routine has them shopping",
  !presentAt(shopper, 12, { role: "customer" }) && presentAt(shopper, 18, { role: "customer" }));

// ---- Trust and traits move with the existing run memory ----
const store = createRunMemory().state;
recordMemory(store, "neighbor:call-1", { role: "neighbor", outcome: "rough", service: "fire", brushed: true, responder: "partner", at: 1 });
recordMemory(store, "neighbor:call-1", { role: "neighbor", outcome: "save", service: "ems", listened: true, responder: "player", at: 2 });
const rec = readRunMemory(store, "neighbor:call-1");
check("recordMemory keeps per-service history in the same run record",
  rec.met === 2 && rec.services?.ems?.met === 1 && rec.services?.fire?.met === 1 && rec.responders?.player?.met === 1 && rec.responders?.partner?.met === 1);
check("trust in each service is separate: EMS up after a save, fire down after a bad run",
  serviceTrust(rec, "ems") > 0.5 && serviceTrust(rec, "fire") < 0.4 && serviceTrust(rec, "police") === 0.5);
check("a stranger starts neutral and is not familiar", serviceTrust({ met: 0 }, "ems") === 0.5 && !familiarResponder({ met: 0 }));
const familiarTraits = traitsFor(neighbor, rec);
const strangerTraits = traitsFor(neighbor, null);
check("traits carry first aid, risk tolerance, trust per service and familiarity",
  typeof familiarTraits.firstAid === "number" && typeof familiarTraits.riskTolerance === "number"
  && ["ems", "fire", "police"].every((s) => typeof familiarTraits.trust[s] === "number"));
const warmStore = createRunMemory().state;
recordMemory(warmStore, "neighbor:call-1", { role: "neighbor", outcome: "save", service: "ems", listened: true, at: 3 });
const warmTraits = traitsFor(neighbor, readRunMemory(warmStore, "neighbor:call-1"));
check("familiar responder is trusted more, greets the player and is quicker to help",
  familiarTraits.familiar && familiarTraits.greeting.length > 0
  && familiarTraits.trust.ems > strangerTraits.trust.ems
  && trustIn(neighbor, "ems", rec) > trustIn(neighbor, "ems", null)
  && warmTraits.obeyDelay === 0.3 && warmTraits.greeting.length > 0);
check("a service with a bad run is trusted less than a familiar one",
  familiarTraits.trust.fire < familiarTraits.trust.ems && familiarTraits.trust.fire < strangerTraits.trust.fire);
check("trust in each service is on the person", trustIn(nurse, "ems") > 0 && trustIn(nurse, "ems") < 1 && trustIn(nurse, "police") !== trustIn(nurse, "ems"));

// ---- Traits and trust change real choices already in the game ----
check("first-aid knowledge picks between compressions and just calling",
  HELP_KINDS.includes("call")
  && actionFor("help", { arrest: true, firstAid: 0.1 }, "layperson").kind === "call"
  && actionFor("help", { arrest: true, firstAid: 0.7 }, "layperson").kind === "compress"
  && actionFor("help", { arrest: true }, "layperson").kind === "compress");
check("a trained first aider has good technique and a low-knowledge layperson does not",
  isTrained("layperson", 0.7) && !isTrained("layperson", 0.1)
  && actionFor("help", { arrest: true, firstAid: 0.7 }, "layperson").quality.depth === "good"
  && actionFor("help", { arrest: true, firstAid: 0.1 }, "layperson").kind === "call");
const unsafe = { arrest: true, urgency: 3, safe: false, people: 1 };
const calmScene = { arrest: true, urgency: 3, safe: true, people: 1 };
check("risk tolerance changes whether a person goes into a hazard",
  reactionWeights({ ...unsafe, riskTolerance: 0.9 }).help > reactionWeights({ ...unsafe, riskTolerance: 0.1 }).help * 2);
check("trust in the service changes willingness to help",
  reactionWeights({ ...calmScene, trust: 0.9, service: "ems" }).help > reactionWeights({ ...calmScene, trust: 0.1, service: "ems" }).help);
check("a familiar responder gets more help and less refusal",
  reactionWeights({ ...calmScene, familiar: true }).help > reactionWeights(calmScene).help
  && reactionWeights({ ...calmScene, familiar: true }).refuse < reactionWeights(calmScene).refuse);

const lowTrustFamily = createFamily({ label: "neighbor", traits: { trust: { ems: 0.1 }, riskTolerance: 0.5, firstAid: 0.2, panic: 0.5, obey: 0.3, familiar: false } });
const plainFamily = createFamily({ label: "neighbor" });
check("low trust balks once at an instruction before obeying; default still obeys at once",
  lowTrustFamily.standBack() === false && lowTrustFamily.standBack() === true && plainFamily.standBack() === true);
const highTrustFamily = createFamily({ label: "neighbor", traits: { trust: { ems: 0.9 }, riskTolerance: 0.5, firstAid: 0.4, panic: 0.5, obey: 0.7, familiar: true } });
const lowTrustFamily2 = createFamily({ label: "neighbor", traits: { trust: { ems: 0.1 }, riskTolerance: 0.5, firstAid: 0.2, panic: 0.5, obey: 0.3, familiar: false } });
check("trust and personality set how close a person stands",
  lowTrustFamily2.update({}, 1).wantDistance > highTrustFamily.update({}, 1).wantDistance);

const lateRand = () => 0.5;
const doorPlain = doorAnswerDelayS(23, lateRand);
const doorFamiliar = doorAnswerDelayS(23, lateRand, { trust: 0.9, familiar: true });
const doorCold = doorAnswerDelayS(23, lateRand, { trust: 0.1, familiar: false });
check("late-night door: a trusted, familiar crew gets an answer sooner and a distrusted one later",
  doorPlain === 7 && doorFamiliar < doorPlain && doorCold > doorPlain);
check("daytime door answer is still immediate", doorAnswerDelayS(12, lateRand, { trust: 0.1 }) === 0);

const unwillingJobs = createBystanderJobs({ willing: () => false });
const willingJobs = createBystanderJobs({ obeyDelay: () => 0 });
const slowJobs = createBystanderJobs({ obeyDelay: () => 2 });
const refused = unwillingJobs.ask("light", { near: true });
const normalAsk = willingJobs.ask("light", { near: true });
const slowAsk = slowJobs.ask("light", { near: true });
check("a distrusted crew gets a refusal; a trusted one gets help",
  refused.ok === false && refused.why === "distrust" && /not doing that/.test(refused.line) && normalAsk.ok === true);
check("obey delay delays when the job gets done",
  slowAsk.ok && slowAsk.arriveAt === normalAsk.arriveAt + 2 && slowAsk.doneAt === normalAsk.doneAt + 2);

const fireRun = (state) => {
  const notes = [], events = [];
  const f = createFireCrewJob({ now: () => 0, note: (l) => notes.push(l), record: (k, e) => events.push({ k, ...e }), rng: () => 0.5 });
  f.start("door", state);
  return { dur: f.state.doneAt, notes, events, f };
};
const firePlain = fireRun({});
const fireCold = fireRun({ serviceTrust: 0.1, label: "neighbor" });
const fireTrusted = fireRun({ serviceTrust: 0.9, familiar: true, label: "neighbor" });
check("fire service trust changes how long a job takes and gives a cooler reaction at low trust",
  firePlain.dur === 12 && fireCold.dur > firePlain.dur * 1.4 && fireTrusted.dur < firePlain.dur
  && fireCold.notes.some((l) => /steps in front/.test(l)) && fireCold.events.some((e) => e.waited === true)
  && !firePlain.notes.some((l) => /steps in front/.test(l)));

const walker = { x: 0, z: 0, road: null, ux: undefined, uz: undefined };
const what = { truck: null, emergency: { x: 5, z: 0 } };
const waryWalker = reactTo({ ...walker, life: { riskTolerance: 0.1, trust: { ems: 0.5 } } }, 0, what, 0.1);
const boldWalker = reactTo({ ...walker, life: { riskTolerance: 0.8, trust: { ems: 0.7 } } }, 0, what, 0.1);
const coldWalker = reactTo({ ...walker, life: { riskTolerance: 0.8, trust: { ems: 0.1 } } }, 0, what, 0.1);
const plainWalker = reactTo({ ...walker }, 0, what, 0.1);
check("risk tolerance and trust in EMS decide whether a passer-by keeps their distance",
  waryWalker.from && waryWalker.stance === "walk" && coldWalker.from && coldWalker.stance === "walk"
  && boldWalker.stance === "watch" && boldWalker.face === what.emergency && plainWalker.stance === "watch");

// ---- W073 fact guard and plain wording ----
check("lives lines pass the W073 fact guard and have no em dash",
  LIFE_LINES.every((line) => truthfulLine(line, {}).ok && !line.includes("\u2014"))
  && [reason.text, ...LIFE_LINES].every((line) => truthfulLine(line, {}).ok && !line.includes("\u2014")));
check("the lives model imports no physiology", !/from\s+["'][^"']*physiolog/i.test(src("../sim3d/people/npcLives.js")));

// ---- Wiring in the existing modules, one world and the existing memory ----
const call3d = src("../sim3d/game/call3d.js"), life3d = src("../sim3d/game/life3d.js");
const placePeople = src("../sim3d/people/placePeople.js"), crowd = src("../sim3d/people/crowd.js");
const reactions = src("../sim3d/people/reactions.js"), family = src("../sim3d/call/family.js");
const patientRuntime = src("../sim3d/call/patientRuntime.js"), nightDoor = src("../sim3d/call/nightDoor.js");
const bystanderJobs = src("../sim3d/call/bystanderJobs.js"), fireCrewJobs = src("../sim3d/call/fireCrewJobs.js");
const runMemory = src("../sim3d/people/runMemory.js");
check("call wiring builds the caller's life, traits, home reason, memory and trust",
  ["createLife", "callerLife", "callerRecord", "traitsFor(callerLife", "homeReason(callerLife", "callerPerson?.familiar",
    "willing:", "obeyDelay:", "serviceTrust: callerPerson?.trust?.fire", 'service: "ems"', 'service: "fire"', 'service: "police"',
    "policeHere:", "hour: CALL_HOUR, seed: SEED", "lives: pedLives", "createLives({ seed: SEED, hour: CALL_HOUR"].every((s) => call3d.includes(s)));
check("street and place placement use the same world and routine filter",
  life3d.includes("hour: () => g.life.hour, seed: 7")
  && placePeople.includes("presentAt(life, hourNow()") && placePeople.includes("createLives({ seed")
  && crowd.includes("isOnStreet(w.life, hour)") && reactions.includes("w.life?.riskTolerance"));
check("traits are read by the existing door, family, job and fire crew rules",
  patientRuntime.includes("traitsFor(callerLife") && patientRuntime.includes("doorAnswerDelayS(hour, () => 0.5, doorTraits)")
  && nightDoor.includes("doorAnswerDelayS(hour, rand = Math.random, traits = null)")
  && family.includes("person?.firstAid") && family.includes("policeHere") && family.includes("trustEms < 0.25")
  && bystanderJobs.includes("willing = () => true, obeyDelay = () => 0") && fireCrewJobs.includes("sceneState.serviceTrust")
  && runMemory.includes("MEMORY_SERVICES") && runMemory.includes("export function serviceTrust"));
const features = src("../../FEATURES.md"), wishlist = src("../../WISHLIST.md");
check("FEATURES.md names the lives model and its check, and WISHLIST.md has no W140 line",
  features.includes("src/sim3d/people/npcLives.js") && features.includes("verifyNpcLives")
  && !wishlist.includes("- NPCs should have individual schedules, jobs, homes, relationships and daily routines. Also personalities, first-aid knowledge, risk tolerance, trust in each service and responder, and recognizing familiar responders."));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
