// verifyCareerScreen.mjs: the 3D career and roster screen's data (src/sim3d/menu/careerData.js)
// and the start menu wiring that opens it. Pure Node, no browser: fake save metadata and fake
// loaders stand in for localStorage, and the menu is checked by reading its source.
//   node src/scripts/verifyCareerScreen.mjs
import { readFileSync } from "node:fs";
import { newLife, JOBS, CERT_NAME } from "../campaign/life.js";
import { rankOf } from "../campaign/career.js";
import { PARTNERS, savedPartnerId } from "../call/partnerRoster.js";
import { careerSlots, careerScreenModel, slotSummary, jobNeeds, pickTopJob } from "../sim3d/menu/careerData.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");

const save = (o = {}, l = {}) => ({
  level: "emt", money: 482.5, reputation: 12, fatigue: 5, morale: 60,
  life: { ...newLife("community"), ...l },
  ...o,
});

// An IFT EMT hired on day 20 with a few points, and a senior 911 EMT promoted in the ladder.
const iftSave = save({}, { day: 20, jobs: ["ift"], certs: ["firstaid", "emt"], career: { ift: 4 }, ranks: { ift: "emt" }, location: "crosswind", callsRun: 7, worked: { ift: 19 } });
const emsSave = save({ reputation: 14 }, { day: 44, jobs: ["ems911", "barista"], certs: ["firstaid", "emt", "fto"], career: { ems911: 24 }, ranks: { ems911: "fto" }, location: "ems4", callsRun: 41 });
const plainSave = save({ level: "layperson", reputation: 0, money: 120 }, { day: 3, jobs: [], certs: [], path: "workforce", callsRun: 0 });
const metas = [
  { id: "s1", name: "Rook", updatedAt: 300, gmode: "career" },
  { id: "s2", name: "Veteran", updatedAt: 200, gmode: "career", renderMode: "3d" },
  { id: "s3", name: "Fresh start", updatedAt: 100, gmode: "career" },
  { id: "s4", name: "Prologue", updatedAt: 400, gmode: "career" },
  { id: "s5", name: "Broken", updatedAt: 50, gmode: "career" },
];
const store = { s1: iftSave, s2: emsSave, s3: plainSave, s4: { learningMode: "zth" }, s5: null };
const load = (id) => store[id] ?? null;

// ---- the slot list: the start menu's own order, with a career summary per save --------------
const slots = careerSlots(metas, load);
ok(slots.lives.map((s) => s.id).join() === "s2,s1,s3", "lives come in the start menu's order (3D-played first, then newest)", slots.lives.map((s) => s.id).join());
ok(slots.chapters.length === 1 && slots.chapters[0].id === "s4" && slots.early === 2, "saves in the opening chapters are kept apart, and saves that fail to load are counted early");
ok(slots.lives[0].model.name === "Veteran" && slots.lives[1].model.name === "Rook", "each slot keeps its save name for the header");
ok(slots.lives[0].state === emsSave && slots.lives[1].state === iftSave, "each slot carries the loaded state the screen lists");
const rook = slots.lives[1], vet = slots.lives[0], fresh = slots.lives[2];
ok(rook.summary === "Day 20 | IFT EMT | 7 calls", "the list line names the day, the rank held and calls run", rook.summary);
ok(vet.summary === "Day 44 | Field Training Officer | 41 calls", "a top rank reads by its rank title", vet.summary);
ok(fresh.summary === "Day 3 | No job | 0 calls", "a save with no job says so", fresh.summary);
ok(rook.top.id === "ift" && rook.model.topJob.id === "ift", "the slot exposes the job that sums up the career");
const broken = careerSlots([{ id: "x", name: "Broken", updatedAt: 1, gmode: "career" }], () => null);
ok(broken.lives.length === 0 && broken.early === 1, "a save that cannot be read is not shown as a life");
const empty = careerSlots([], () => null);
ok(empty.lives.length === 0 && empty.chapters.length === 0 && empty.early === 0, "no saves on the device gives an empty list, not an error");

// ---- the screen model for the IFT EMT -------------------------------------------------------
const rm = rook.model;
ok(rm.player.day === 20 && rm.player.money === 482.5 && rm.player.reputation === 12 && rm.player.callsRun === 7 && rm.player.levelName === "EMT",
  "the header reads day, money, reputation, calls and level off the save");
ok(rm.player.pathId === "community" && /community/i.test(rm.player.pathName) && rm.player.pathShort === "Community college student",
  "the school or work path comes from the life state, not a guess", rm.player.pathShort);
ok(rm.jobs.length === 1 && rm.jobs[0].id === "ift" && rm.jobs[0].name === "IFT EMT" && rm.jobs[0].employer === "Crosswind Medical Transport",
  "the job row carries the name and employer from JOBS");
ok(rm.jobs[0].rank === "IFT EMT" && rm.jobs[0].next === "Senior IFT EMT" && rm.jobs[0].points === 4 && rm.jobs[0].nextPoints === 12,
  "the job row shows the rank held and the next rank's point floor", JSON.stringify({ rank: rm.jobs[0].rank, next: rm.jobs[0].next }));
ok(rm.jobs[0].eligible === false && rm.jobs[0].top === false && rm.jobs[0].track === true, "and marks a mid-ladder job as not yet eligible");
const needKeys = rm.jobs[0].items.map((i) => i.key).join();
ok(needKeys === "points,reputation" && rm.jobs[0].items[0].met === false && rm.jobs[0].items[0].label === "Career points at this job: 4 of 12",
  "requirements read as items with met flags", needKeys);
ok(rm.duties.length === 0 && rm.open.some((j) => j.id === "ems911") && rm.open.every((j) => j.id !== "ift"), "no duties at this rank, and open jobs exclude the one held");
ok(rm.certs.map((c) => c.id).join() === "firstaid,emt" && rm.certs[1].name === CERT_NAME.emt, "qualifications read with their CERT_NAME labels");
ok(rm.tracks.length === 5 && rm.tracks.find((t) => t.jobId === "ift").ranks.length === 4, "all five ladders are listed with four ranks each");

// ---- the senior 911 EMT who took the FTO rank -------------------------------------------------
const vm = vet.model;
ok(vm.jobs.length === 2, "a save with two jobs lists both", String(vm.jobs.length));
const ems = vm.jobs.find((j) => j.id === "ems911");
ok(ems.rank === "Field Training Officer" && ems.top === true && ems.eligible === false && ems.next === null, "the top rank shows as top and cannot be promoted further");
ok(ems.duties.map((d) => d.id).join() === "instruct,precept" && vm.duties.map((d) => d.id).join() === "instruct,precept",
  "a top rank lists both duties once across jobs");
const nonLadder = vm.jobs.find((j) => j.id === "barista");
ok(nonLadder.track === false && nonLadder.rank === null && nonLadder.name === "Barista" && nonLadder.pay === JOBS.barista.pay,
  "a non-ladder job lists without a rank, with its pay from JOBS", JSON.stringify(nonLadder && { track: nonLadder.track, name: nonLadder.name }));
ok(vm.certs.some((c) => c.id === "fto" && c.name === "Field training officer qualification"), "the FTO qualification reads with the career module's label");
ok(vm.open.every((j) => j.id !== "ems911") && vm.open.some((j) => j.id === "medic911" && j.joinable === false), "the paramedic ladder is still open and not yet joinable");

// ---- a fresh layperson: what joining each ladder needs ------------------------------------------
const fm = fresh.model;
ok(fm.jobs.length === 0 && fm.duties.length === 0 && fm.player.levelName === "Layperson" && fm.player.pathShort === "Working", "a fresh save has no jobs, no duties and reads Layperson / Working");
ok(fm.open.length === 5, "all five ladders are open to a fresh save", String(fm.open.length));
const openIft = fm.open.find((j) => j.id === "ift");
ok(openIft.needs.map((n) => n.key).join() === "level" && openIft.needs[0].label === "Needs EMT certification" && openIft.needs[0].met === false
  && openIft.joinable === false,
  "the IFT ladder lists the same needs life.js's job block names", JSON.stringify(openIft.needs));
ok(openIft.firstRank === "Probationary IFT EMT" && openIft.topRank === "IFT Field Training Officer" && openIft.pay === JOBS.ift.pay && openIft.hours === JOBS.ift.hours,
  "an open ladder names its first and top ranks and copies pay and hours from JOBS");
const openPatrol = fm.open.find((j) => j.id === "patrol");
ok(openPatrol.needs.some((n) => n.key === "paths" && /only for university students/i.test(n.label) && n.met === false)
  && openPatrol.needs.some((n) => n.key === "cert" && n.label === "Needs a First Aid and CPR card" && n.met === false),
  "patrol's path and card rules read as the job block words them, checked against this save", JSON.stringify(openPatrol.needs));
const uniPatrol = careerScreenModel(save({ level: "layperson" }, { jobs: [], certs: ["firstaid"], path: "university" }), { name: "Student" }).open.find((j) => j.id === "patrol");
ok(uniPatrol.needs.every((n) => n.met) && uniPatrol.joinable === true, "a university student with a First Aid card can join patrol", JSON.stringify(uniPatrol.needs));
const starred = fm.open.find((j) => j.id === "ems911");
ok(starred.needs.map((n) => n.key).join() === "level,reputation" && starred.needs[1].met === false && starred.needs[1].label === "Needs reputation 10",
  "a reputation floor is listed with the save's value", JSON.stringify(starred.needs));
const readyModel = careerScreenModel(save({ reputation: 10, level: "emt" }, { jobs: [], certs: ["firstaid", "emt"] }), { name: "Ready" });
const readyIft = readyModel.open.find((j) => j.id === "ift");
ok(readyIft.needs.every((n) => n.met) && readyIft.joinable === true, "an EMT with the card is ready to apply to IFT", JSON.stringify(readyIft.needs));
ok(jobNeeds(JOBS.barista, fresh.state).length === 0, "a job with no requirements returns no needs");

// ---- the partner roster and the saved pick ------------------------------------------------------
ok(rook.model.partners.length === PARTNERS.length && rook.model.partners.map((p) => p.name).join() === PARTNERS.map((p) => p.name).join(),
  "the roster lists every partner in PARTNERS order");
ok(rook.model.partners.every((p) => p.notes.length === 3 && p.notes.every((n) => typeof n === "string" && n.length > 0)), "each partner carries the three notes partnerNotes gives");
ok(rook.model.partners.filter((p) => p.saved).length === 1 && rook.model.partners.find((p) => p.saved).id === savedPartnerId(),
  "exactly one partner is marked as the saved pick (Sam when storage is empty)");
ok(rook.model.partners.find((p) => p.saved).saved === true && rook.model.partners.find((p) => !p.saved).saved === false, "the flag is a plain boolean");
const pickedAma = careerScreenModel(iftSave, { name: "Rook", savedPartnerId: "ama" });
ok(pickedAma.partners.find((p) => p.id === "ama").saved === true && pickedAma.partners.find((p) => p.id === "sam").saved === false,
  "a saved pick passed in overrides the stored one (the screen can show any partner as chosen)");
ok(new Set(rook.model.partners.map((p) => p.notes.join())).size === PARTNERS.length, "no two partners read the same");

// ---- pure helpers -------------------------------------------------------------------------------
ok(slotSummary(null) === "No career yet", "a slot with no model still has a list line");
const ranked = [{ id: "a", name: "A", pay: 12, points: 40 }, { id: "b", name: "B", pay: 23, points: 2 }, { id: "c", name: "C", pay: 23, points: 9 }];
ok(pickTopJob(ranked).id === "c" && pickTopJob([]) === null, "the top job is the best paid, counting career points as the tie-break");

// ---- the start menu opens it, and the screen reads only careerData and the roster ---------------
const menu = read("../sim3d/StartMenu3d.jsx");
ok(/const CareerScreen = lazy\(\(\) => import\("\.\/menu\/CareerScreen\.jsx"\)\);/.test(menu), "StartMenu3d lazy-loads the career screen like its other split pages");
ok(/^import\b[^;\n]*\.\.\/campaign\/life\.js/m.test(menu) === false && /^import\b[^;\n]*careerData/m.test(menu) === false,
  "and does not statically import the campaign paths, so the front door stays light");
ok(/screen === "career"\) return <Suspense fallback=\{<LoadingScreen label=\{LOAD_LABELS\.career\} \/>\}><CareerScreen onBack=\{title\} \/><\/Suspense>/.test(menu),
  "the start menu routes the career screen with a named loading stage and the same back handler as its other pages");
ok(/setScreen\("career"\)[^<]*Career and roster/.test(menu), "and has a title-screen link that opens it", "");
const labels = read("../sim3d/ui/loadProgress.js");
ok(/career: "Loading your career and roster"/.test(labels) && new Set([...labels.matchAll(/: "([^"]+)"/g)].map((m) => m[1])).size === [...labels.matchAll(/: "([^"]+)"/g)].length,
  "the loading label for the career page exists and is unique");
const screen = read("../sim3d/menu/CareerScreen.jsx");
ok(/from "\.\/MenuPage\.jsx"/.test(screen) && /<MenuPage title="Career and roster" onBack=\{onBack\}>/.test(screen), "the screen uses the shared menu page frame");
ok(/from "\.\/careerData\.js"/.test(screen) && /from "\.\.\/\.\.\/call\/partnerRoster\.js"/.test(screen), "the screen takes its data from careerData and the partner roster");
ok(!/import[^;\n]*babylon/i.test(screen + read("../sim3d/menu/careerData.js")), "neither the screen nor its data module imports Babylon or its loader, so the start menu stays light");
ok(!/localStorage/.test(screen), "the screen never touches storage itself");
const texts = [screen, read("../sim3d/menu/careerData.js")].join("\n");
ok(!texts.includes("\u2014") && !/Career and roster[^\n]*\u2014/.test(menu), "no em dashes in the text the screen shows");
// Every string literal the screen or data module shows to a player, for the em dash rule above,
// is covered by reading the files; check the visible literals directly too.
const shown = [...read("../sim3d/menu/CareerScreen.jsx").matchAll(/"([^"\n]{6,})"/g)].map((m) => m[1]);
ok(shown.length > 10 && shown.every((t) => !t.includes("\u2014")), "and the screen's own strings are clean", String(shown.length));

// ---- the ladder the screen lists is the one the life loop enforces -----------------------------
const probe = save({ level: "paramedic" }, { jobs: ["ift"], certs: ["firstaid", "emt"], career: { ift: 4 } });
ok(rankOf(probe, "ift").title === "Probationary IFT EMT" && ems.rank === rankOf(emsSave, "ems911").title, "rank titles in the model are the career module's own");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
