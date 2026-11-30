// Static checks on every story event: unique ids, known speakers/places/courses/effects, no dashes in player text,
// conditions don't throw on a fresh or a late-game save, and resolveEvent works for every choice.
import { EVENTS, CAST, resolveEvent } from "../campaign/storyEvents.js";
import { LOCATIONS, COURSES, newLife } from "../campaign/life.js";
import { BACKDROP } from "../campaign/events/backdrops.js";
import { existsSync } from "node:fs";
let fail = 0; const bad = (m) => { fail++; console.log("FAIL", m); };
const EFF = new Set(["fatigue", "satiety", "mood", "money", "knowledge", "confidence", "fitness", "ambition", "stamina", "burnout"]);
const ids = new Set();
const texts = [];
for (const ev of EVENTS) {
  if (ids.has(ev.id)) bad(`duplicate id ${ev.id}`); ids.add(ev.id);
  const where = ev.where === "any" ? [] : [].concat(ev.where);
  for (const w of where) if (w !== "home" && !LOCATIONS[w]) bad(`${ev.id}: unknown place ${w}`);
  const lines = [...ev.lines, ...(ev.choices || []).flatMap((c) => c.reply || [])];
  for (const l of lines) { if (l.who && l.who !== "you" && !CAST[l.who]) bad(`${ev.id}: unknown speaker ${l.who}`); texts.push([ev.id, l.text]); }
  texts.push([ev.id, ev.title]);
  for (const c of ev.choices || []) {
    texts.push([ev.id, c.text]);
    for (const k of Object.keys(c.effects || {})) if (!EFF.has(k)) bad(`${ev.id}: unknown effect ${k}`);
    for (const k of Object.keys(c.rel || {})) if (!CAST[k]) bad(`${ev.id}: unknown rel ${k}`);
    if (c.enroll && !COURSES[c.enroll]) bad(`${ev.id}: unknown course ${c.enroll}`);
    if (c.goto && !LOCATIONS[c.goto]) bad(`${ev.id}: unknown goto ${c.goto}`);
  }
}
for (const [id, t] of texts) if (/[—–]| - /.test(t || "")) bad(`${id}: dash in "${t}"`);
for (const [bg, list] of Object.entries(BACKDROP)) for (const id of list) if (!ids.has(id)) bad(`backdrop ${bg}: no event ${id}`);
const missingBg = [...new Set(EVENTS.filter((e) => e.bg).map((e) => e.bg))].filter((b) => !existsSync(`public/assets/backgrounds/events/${b}.jpg`));
if (missingBg.length) console.log(`note: ${missingBg.length} backdrops not generated yet: ${missingBg.join(", ")}`);
// conditions on a fresh save and a busy late save
const fresh = { level: "layperson", money: 300, fatigue: 20, relationships: {}, life: newLife() };
const late = { level: "emt", money: 900, fatigue: 70, reputation: 20, knowledge: 22, fitness: 20, debt: 500,
  relationships: Object.fromEntries(Object.keys(CAST).map((k) => [k, { met: true, friendship: 40, romance: 60, dating: k === "priya" }])),
  life: { ...newLife(), day: 200, hour: 20, jobs: ["ems911", "eventMedic"], certs: ["firstaid", "emr", "emt"], callsRun: 60, burnout: 70, mood: 30,
    course: { id: "paramedic", startDay: 190, endDay: 260 }, flags: { therapy: true, hobby: "garden", danaCoordinator: true }, seen: { rom_priya_first: 20 } } };
let firedFresh = 0, firedLate = 0;
for (const ev of EVENTS) for (const [g, inc] of [[fresh, () => firedFresh++], [late, () => firedLate++]]) {
  try { if (!ev.when || ev.when(g)) inc(); } catch (e) { bad(`${ev.id}: when() threw ${e.message}`); }
}
// every choice resolves without throwing
for (const ev of EVENTS) for (let i = 0; i < Math.max(1, (ev.choices || []).length); i++) {
  try { resolveEvent(late, ev.id, ev.choices?.length ? i : null); } catch (e) { bad(`${ev.id}#${i}: resolve threw ${e.message}`); }
}
console.log(`${EVENTS.length} events, ${texts.length} text strings; conditions true on fresh save: ${firedFresh}, late save: ${firedLate}`);
console.log(fail ? `${fail} FAILED` : "all checks passed");
process.exit(fail ? 1 : 0);
