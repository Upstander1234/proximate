// Runs every enabled activity at every place, at several hours and for several player profiles, and checks the result:
// no throw, finite state, the clock moved forward, nothing mutated its input, money/fatigue stay in range.
// Run: node src/scripts/sweepActivities.mjs
import { ACTIVITIES, advance, doActivity, newLife, blockedReason, visibleLocations, LOCATIONS } from "../campaign/life.js";
const seeded = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const profiles = {
  freshUniversity: (loc, hour) => ({ money: 500, fatigue: 5, reputation: 0, knowledge: 10, level: "layperson", life: { ...newLife("university"), location: loc, hour, day: 59 } }),
  workforceBroke: (loc, hour) => ({ money: 3, fatigue: 60, reputation: 0, knowledge: 10, level: "layperson", life: { ...newLife("workforce"), location: loc, hour, day: 60, satiety: 20, mood: 25 } }),
  richAdult: (loc, hour) => ({ money: 20000, fatigue: 0, reputation: 30, knowledge: 40, level: "emt", life: { ...newLife("university"), location: loc, hour, day: 400, birthDay: 400 - 25 * 112, certs: ["firstaid", "emr", "emt"], friends: { roommates: [{ name: "Sam" }] } } }),
};
const problems = []; let ran = 0, shown = 0;
const bad = (m) => { if (problems.length < 60) problems.push(m); };
for (const [pname, mk] of Object.entries(profiles)) {
  for (const loc of Object.keys(LOCATIONS)) for (const hour of [8, 14, 22]) {
    const base = mk(loc, hour);
    for (const a of ACTIVITIES) {
      if (!a.at.includes(loc)) continue;
      let why; try { why = blockedReason(a, structuredClone(base)); } catch (e) { bad(`${pname} ${loc}@${hour} ${a.id}: blockedReason threw ${e.message}`); continue; }
      shown++; if (why) continue;
      const g = structuredClone(base), snap = JSON.stringify(g);
      let out; try { out = doActivity(g, a.id, seeded(11)); } catch (e) { bad(`${pname} ${loc}@${hour} ${a.id}: doActivity threw ${e.message.slice(0, 90)}`); continue; }
      ran++;
      if (JSON.stringify(g) !== snap) bad(`${pname} ${loc}@${hour} ${a.id}: mutated its input`);
      if (!out || !out.life) { bad(`${pname} ${loc}@${hour} ${a.id}: returned no life`); continue; }
      const t0 = base.life.day * 24 + base.life.hour, t1 = out.life.day * 24 + out.life.hour;
      if (!Number.isFinite(t1) || t1 < t0) bad(`${pname} ${loc}@${hour} ${a.id}: clock ${t0} -> ${t1}`);
      for (const k of ["money", "fatigue"]) if (!Number.isFinite(out[k])) bad(`${pname} ${loc}@${hour} ${a.id}: ${k} = ${out[k]}`);
      if (out.money < 0 && base.money >= 0) bad(`${pname} ${loc}@${hour} ${a.id}: money went negative (${out.money}) though the button was enabled`);
      for (const k of ["mood", "satiety"]) if (!(out.life[k] >= 0 && out.life[k] <= 100)) bad(`${pname} ${loc}@${hour} ${a.id}: ${k} = ${out.life[k]}`);
      if (out.fatigue < 0 || out.fatigue > 100) bad(`${pname} ${loc}@${hour} ${a.id}: fatigue ${out.fatigue} out of range`);
    }
  }
}
console.log(`${ran} activity runs across ${shown} button states`);
console.log(problems.length ? `${problems.length}${problems.length >= 60 ? "+" : ""} problems:\n - ` + problems.join("\n - ") : "no problems");
process.exit(problems.length ? 1 : 0);
