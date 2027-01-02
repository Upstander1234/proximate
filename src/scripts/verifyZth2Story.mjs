// Zero-To-Hero hands-on story beats (the diner arrest, Beatrice's pressure, the First Aid check) and activity notes.
// Two-sided assertions on the pure logic, plus a source check that the hub actually mounts the minigames.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { newLife, doActivity, attendCourse, enrollCourse, advance, COURSES, ACTIVITIES } from "../campaign/life.js";
import { eventById, resolveEvent, cprGrade, choiceOutcome } from "../campaign/storyEvents.js";
import { activityNotes, POOLS } from "../campaign/activityNotes.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const D = newLife().day;
const g = (life = {}, o = {}) => ({ level: "none", money: 500, debt: 0, fatigue: 0, knowledge: 10, confidence: 10, fitness: 10, ambition: 10,
  reputation: 0, relationships: {}, ...o, life: { ...newLife("workforce"), ...life } });
const strip = (x) => JSON.stringify(x);

// ── grade ────────────────────────────────────────────────────────────────
const GOOD = { count: 60, avgDepth: 5.5, goodDepth: 0.8, rate: 110, quality: 0.85 };
const FEW = { ...GOOD, count: 12 };
const SHALLOW = { ...GOOD, goodDepth: 0.2, quality: 0.3 };
ok(cprGrade(GOOD) === "good", "a full cycle of good compressions grades good");
ok(cprGrade(FEW) === "rough", "too few compressions is rough");
ok(cprGrade(SHALLOW) === "rough", "poor depth is rough");
ok(cprGrade({ ...GOOD, quality: 0.5 }) === "rough", "low overall quality is rough");
ok(cprGrade(null) === null && cprGrade(undefined) === null, "no summary has no grade");

// ── diner_collapse ───────────────────────────────────────────────────────
const base = g({ day: D, hour: 18, seen: { arrival: D - 1 } });
const res = (i, r) => resolveEvent(base, "diner_collapse", i, r);
const today = resolveEvent(base, "diner_collapse", 0);
ok(strip(res(0, null)) === strip(today), "a null result is exactly today's outcome");
const good = res(0, GOOD), rough = res(0, FEW);
ok(good.confidence > today.confidence && good.knowledge > today.knowledge, "good compressions add confidence and knowledge");
ok(good.relationships.dana.friendship > today.relationships.dana.friendship, "good compressions add Dana friendship");
ok(rough.confidence === today.confidence && rough.knowledge === today.knowledge
  && rough.relationships.dana.friendship === today.relationships.dana.friendship, "rough compressions add no bonus");
ok(rough.confidence >= today.confidence && rough.life.mood >= today.life.mood && rough.ambition >= today.ambition, "rough is never worse than null");
ok([today, good, rough].every((x) => x.life.flags.calledAtDiner === true), "every branch keeps calledAtDiner");
ok(strip(resolveEvent(base, "diner_collapse", 1, GOOD)) === strip(resolveEvent(base, "diner_collapse", 1)), "the freeze choice ignores a result");
ok(choiceOutcome("diner_collapse", 1, GOOD).bonus === null, "the freeze choice has no bonus");
const goodReply = choiceOutcome("diner_collapse", 0, GOOD), roughReply = choiceOutcome("diner_collapse", 0, FEW);
const nullReply = choiceOutcome("diner_collapse", 0, null);
ok(strip(nullReply.reply) === strip(eventById("diner_collapse").choices[0].reply), "null result shows today's reply");
ok(strip(goodReply.reply) !== strip(nullReply.reply) && strip(roughReply.reply) !== strip(goodReply.reply), "the reply varies with the grade");
ok([goodReply, roughReply, nullReply].every((o) => /pulse/.test(o.reply.map((l) => l.text).join(" "))), "he has a pulse in every branch");
const diner = eventById("diner_collapse");
ok(diner.choices[0].minigame === "cpr" && !diner.choices[1].minigame, "only the first diner choice opens compressions");
ok(diner.choices[0].bridge?.some((l) => l.who === "dana"), "Dana hands over the compressions before the overlay");
const dinerText = JSON.stringify(diner);
ok(!/scrubs/i.test(dinerText), "no scrubs in the diner scene");
ok(/EMS uniform/.test(dinerText), "Dana is in an EMS uniform");
ok(!/—/.test(JSON.stringify([goodReply, roughReply, diner.choices[0].bridge])), "no em dash in the new diner lines");

// ── home_bea_bp ──────────────────────────────────────────────────────────
const bea = eventById("home_bea_bp");
ok(bea.choices[1].minigame === "bp", "Admit you're rusty carries the bp marker");
ok(!bea.choices[0].minigame, "Take it carefully does not");
const beaG = g({ day: D + 5, hour: 16 });
ok(strip(resolveEvent(beaG, "home_bea_bp", 1, null)) === strip(resolveEvent(beaG, "home_bea_bp", 1)), "bp skip is today's outcome");
const beaOk = choiceOutcome("home_bea_bp", 1, { sbp: 132, dbp: 78 });
ok(/132 over 78/.test(beaOk.reply.map((l) => l.text).join(" ")), "a reading quotes the player's own marks");
const beaFail = choiceOutcome("home_bea_bp", 1, { failed: true });
const failText = beaFail.reply.map((l) => l.text).join(" ");
ok(/another day/i.test(failText) && !/148|86/.test(failText), "a failed reading is friendly and does not leak the true value");
ok(strip(resolveEvent(beaG, "home_bea_bp", 1, { failed: true })) === strip(resolveEvent(beaG, "home_bea_bp", 1)), "a failed reading keeps the base effects");

// ── First Aid ────────────────────────────────────────────────────────────
const fa = COURSES.firstaid;
let f = enrollCourse(g({ day: D, hour: 10 }), "firstaid");
const k = f.life.course;
f = { ...f, life: { ...f.life, day: k.startDay, hour: fa.start, location: fa.location } };
const attended = attendCourse(f);
ok(attended.life.course.attended === 1, "attendCourse with no result still attends");
ok(attendCourse(f, { score: 0.9 }).life.course.attended === 1, "attendCourse with a lecture result still attends");
const after = advance(attended, 48);
ok((after.life.certs || []).includes("firstaid"), "the card comes after advance");
ok(!(advance(f, 48).life.certs || []).includes("firstaid"), "no card without attending");

// ── activity notes ───────────────────────────────────────────────────────
for (const a of ["class", "edObserve", "shift:stocker", "laundry", "study", "trivia"]) {
  const n = activityNotes({ activity: a, day: 10, hour: 9, hours: 3 });
  ok(n.length >= 2 && n.length <= 3 && new Set(n).size === n.length, `${a}: 2 or 3 distinct lines`);
  ok(activityNotes({ activity: a, day: 10, hour: 9, hours: 1.5 }).length === 0, `${a}: none under 2 hours`);
  ok(strip(n) === strip(activityNotes({ activity: a, day: 10, hour: 9, hours: 3 })), `${a}: deterministic`);
  const days = new Set(Array.from({ length: 12 }, (_, d) => strip(activityNotes({ activity: a, day: d, hour: 9, hours: 3 }))));
  ok(days.size >= 4, `${a}: varies across days (${days.size})`);
}
ok(activityNotes({ activity: "shift:patrol", day: 3, hour: 8, hours: 8, quiet: true }).every((l) => POOLS.quietShift.includes(l)), "a quiet on-call shift uses the quiet pool");
const all = Object.values(POOLS).flat();
ok(all.every((l) => !/—/.test(l)), "no em dash in any pool line");
ok(all.every((l) => !/\d/.test(l)), "no numbers in any pool line");
ok(!/(cardiac arrest|CPR|resuscitat|code|pulse)/i.test([...POOLS.generic, ...POOLS.shift, ...POOLS.quietShift].join(" ")), "quiet pools invent no emergencies");

const ed = ACTIVITIES.find((a) => a.id === "edObserve");
const edG = g({ day: D + 3, hour: 10, location: "hospital" });
const edFrozen = strip(edG);
const edOut = doActivity(edG, "edObserve", () => 0.5);
ok(strip(edG) === edFrozen, "doActivity does not mutate its input");
const newLog = edOut.life.log.slice(edG.life.log.length);
const notes = activityNotes({ activity: "edObserve", day: edG.life.day, hour: edG.life.hour, hours: ed.hours });
const ni = notes.map((t) => newLog.findIndex((e) => e.text === t));
const summary = newLog.findIndex((e) => e.text.startsWith(`${ed.name}.`));
ok(notes.length >= 2 && ni.every((i) => i >= 0), "edObserve logs its notes");
ok(summary >= 0 && ni.every((i) => i < summary), "the notes come before the summary line");
ok(newLog.filter((e) => notes.includes(e.text)).every((e) => e.day === edG.life.day && e.hour === edG.life.hour), "notes carry the start day and hour");
const short = ACTIVITIES.find((a) => a.hours < 2 && !a.sleep && !a.board && !a.course && !a.dress && !a.shop && !a.panel && a.at?.includes("home"));
if (short) {
  const sG = g({ day: D + 3, hour: 12, location: "home" });
  const sOut = doActivity(sG, short.id, () => 0.5);
  const added = sOut.life.log.slice(sG.life.log.length).map((e) => e.text);
  ok(sOut !== sG && !added.some((t) => all.includes(t)), `a sub-2 h activity (${short.id}) logs no notes`);
} else ok(false, "found a sub-2 h home activity to test");

// ── the hub wiring (source check: fails if the UI never mounts the minigames) ──
const hub = readFileSync(fileURLToPath(new URL("../campaign/LifeHub.jsx", import.meta.url)), "utf8");
ok(/import CprMinigame from "\.\.\/components\/CprMinigame\.jsx"/.test(hub), "LifeHub imports CprMinigame");
ok(/import BpMinigame from "\.\.\/components\/BpMinigame\.jsx"/.test(hub), "LifeHub imports BpMinigame");
ok((hub.match(/<CprMinigame\b/g) || []).length >= 2, "LifeHub renders CprMinigame for the diner and First Aid");
ok(/<BpMinigame\b[^>]*onResolve=/.test(hub), "LifeHub renders BpMinigame with onResolve");
ok(/resolveEvent\(s, ev\.id, i, result\)/.test(hub) && /choiceOutcome\(/.test(hub), "story choices resolve with the minigame result and show its reply");
ok(/cprGrade\(/.test(hub) && /attendCourse\(s, check\.result\)/.test(hub), "First Aid passes only through cprGrade, lecture result unchanged");
ok(!/>Skip</.test(hub) && />Retry</.test(hub) && />Step out</.test(hub), "openers have no Skip; Retry and Step out exist");
ok(!/<CprMinigame\b[^>]*onResolve=/.test(hub), "CprMinigame is not given a prop it does not have");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
