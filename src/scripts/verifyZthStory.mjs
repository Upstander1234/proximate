// Story pacing and message regressions from the 2026-12-14 Zero-To-Hero click-test.
import { newLife } from "../campaign/life.js";
import { EVENTS, eventById, resolveEvent, waitingHere } from "../campaign/storyEvents.js";
import { RUNG_NAME } from "../campaign/content/neighbors.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const D = newLife().day;
const g = (life = {}, o = {}) => ({ level: "none", money: 500, debt: 0, fatigue: 0, knowledge: 10, confidence: 10, fitness: 10, ambition: 10,
  reputation: 0, relationships: {}, ...o, life: { ...newLife("workforce"), ...life } });
const when = (id, x) => !!eventById(id).when(x);

// Follow-up beats wait for a later day.
for (const id of ["diner_sal_intro", "flyer", "home_bea_intro"]) {
  const same = g({ day: D + 2, hour: 17, seen: { diner_collapse: D + 2 } });
  ok(!when(id, same), `${id} does not fire the day of the collapse`);
}
ok(when("flyer", g({ day: D + 1, hour: 9, seen: { diner_collapse: D } })), "flyer the next day");
ok(when("home_bea_intro", g({ day: D + 2, hour: 17, seen: { diner_collapse: D } })), "Beatrice two days later, in the evening");
ok(!when("home_bea_intro", g({ day: D + 2, hour: 13, seen: { diner_collapse: D } })), "Beatrice's eight o'clock show is not due at 13:00");
ok(!when("diner_rudy", g({ day: D + 3, seen: { diner_sal_intro: D + 2 } })), "Rudy is not back the next morning");
ok(when("diner_rudy", g({ day: D + 9, seen: { diner_sal_intro: D + 2 } })), "Rudy is back a few days later");
ok(!/plantain/.test(eventById("home_bea_intro").lines.map((l) => l.text).join(" ")), "Beatrice holds what the art shows");

// One story talk per speaker a day, three in all.
let t = g({ day: D + 9, hour: 12, location: "diner", seen: { diner_collapse: D }, certs: [] });
let talks = 0;
for (let i = 0; i < 12; i++) {
  const ev = waitingHere(t).find((e) => e.chance == null);
  if (!ev) break;
  t = resolveEvent(t, ev.id, ev.choices?.length ? 0 : null); talks++;
  t = { ...t, life: { ...t.life, location: "diner" } };
}
ok(talks >= 1 && talks <= 3, `talks in one day (${talks})`);
ok((t.life.talks?.who || []).length === new Set(t.life.talks?.who || []).size, "no speaker twice in a day");
const full = g({ day: D + 9, location: "diner", hour: 12, seen: { diner_collapse: D }, talks: { day: D + 9, count: 3, who: [] } });
ok(!waitingHere(full).some((e) => e.chance == null), "daily cap holds");
ok(waitingHere({ ...full, life: { ...full.life, day: D + 10 } }).some((e) => e.chance == null), "cap resets next day");

// Conditions that did not match the world.
ok(!when("life_car_trouble", g({ day: D + 30 })), "no car, no car trouble");
ok(when("life_car_trouble", g({ day: D + 30, transport: { car: "beater", bike: null, tickets: [], license: { suspendedUntil: 0 } } })), "a car owner can have car trouble");
ok(!when("home_first_paycheck", g({ worked: { stocker: D } })), "grocery pay is not an EMS paycheck");
ok(when("home_first_paycheck", g({ worked: { edTech: D } })), "ED tech pay is");
ok(eventById("mo_puddle").where === "park", "the puddle is outdoors");
ok(!when("sea_fall_start", g({ day: 57, economy: { weather: "smoke", weatherDay: 57 } })), "no crisp morning under smoke");
ok(when("sea_fall_start", g({ day: 57, economy: { weather: "clear", weatherDay: 57 } })), "clear fall morning fires");
ok(Object.values(RUNG_NAME).every((n) => !/[a-z][A-Z]/.test(n)), "complaint rungs have readable names");
ok(EVENTS.every((e) => !/next morning/.test(JSON.stringify(e.choices || []))), "nothing instant claims to arrive tomorrow");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
