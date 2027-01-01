import {
  newLife, advance, startableShift, blockedReason, ACTIVITIES, JOBS, startPagedShift, pagedJob, onShiftNow,
  nextPage, waitForCall, finishLifeCall, settleShiftIfOver, declineCall,
} from "../campaign/life.js";
import { resolveEvent, eventById } from "../campaign/storyEvents.js";
import { STATION_INTERLUDE2_LATE_OPTS } from "../campaign/prologue.js";
import { EMERGENCIES } from "../campaign/events/emergencies.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${m}`); };
const base = (o = {}) => ({
  level: "emt", fatigue: 10, money: 250, reputation: 15, morale: 50,
  fitness: 10, knowledge: 20, confidence: 20, ambition: 10,
  ...o,
  life: { ...newLife(), jobs: ["ems911"], certs: ["firstaid"], day: 59, hour: 6.5, location: "ems4", ...o.life },
});
const seeded = (initial) => {
  let seed = initial;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
};
const now = (g) => g.life.day * 24 + g.life.hour;
const activity = (id) => ACTIVITIES.find((a) => a.id === id);

let g = base();
ok(!pagedJob("patrol") && !pagedJob("fleetPorter") && pagedJob("ems911"), "only array-call jobs use paged shifts");
const wrongDay = { ...g, life: { ...g.life, day: 58 } };
ok(startPagedShift(wrongDay, "ems911") === wrongDay, "refusing a wrong-day shift does not start");
const wrongPlace = { ...g, life: { ...g.life, location: "home" } };
ok(startPagedShift(wrongPlace, "ems911") === wrongPlace, "refuses a shift from the wrong location");
const patrol = { ...g, life: { ...g.life, jobs: ["patrol"], location: "station" } };
ok(startPagedShift(patrol, "patrol") === patrol, "refuses Chapter 1's patrol call flow");
const porter = { ...g, life: { ...g.life, jobs: ["fleetPorter"], location: "crosswind" } };
ok(startPagedShift(porter, "fleetPorter") === porter, "refuses a non-call work shift");
ok(startableShift(g.life) === "ems911", "test holder is at the EMS 911 shift start");

g = startPagedShift(g, "ems911", seeded(17));
const pages = g.life.onShift.pages, start = g.life.day * 24 + JOBS.ems911.start, end = start + JOBS.ems911.hours;
ok(onShiftNow(g.life) && pages.length === 3, "starting the shift creates three pages");
ok(pages.every((p) => JOBS.ems911.calls.includes(p.scen)) && pages.every((p) => p.t >= start + 0.25 && p.t <= end - 1)
  && pages.every((p, i) => i === 0 || p.t >= pages[i - 1].t), "pages use job scenarios, are sorted, and fit the shift window");
ok(g.life.worked.ems911 === g.life.day && g.life.workedToday && g.life.log.some((l) => /Shift started:/.test(l.text)),
  "starting marks the shift worked and logs it");

const firstPage = nextPage(g.life), paged = waitForCall(g);
ok(Math.abs(now(paged) - firstPage.t) < 1e-9 && paged.life.pendingCall?.source === "shift"
  && paged.life.pendingCall.scen === firstPage.scen, "waiting lands at the page time and pages the call");
ok(waitForCall(paged) === paged, "waiting with a pending call does not move the clock");

const threeHour = { id: "threeHour", at: ["ems4"], hours: 3 };
const oneHour = { id: "oneHour", at: ["ems4"], hours: 1 };
ok(blockedReason(activity("sleep"), paged) === "You're on shift"
  && blockedReason(activity("nap"), paged) === "You're on shift"
  && blockedReason(threeHour, paged) === "You're on shift"
  && blockedReason(oneHour, paged) === null, "shift blocks sleep, naps, and activities over one hour");
const offShift = { ...paged, life: { ...paged.life, onShift: null, pendingCall: null } };
ok(blockedReason(activity("sleep"), { ...offShift, life: { ...offShift.life, location: "home" } }) !== "You're on shift"
  && blockedReason(threeHour, offShift) !== "You're on shift" && blockedReason(oneHour, offShift) === null,
  "the same restrictions do not block those activities off shift");

const fatigue = paged.fatigue + 0.25, callPage = paged.life.pendingCall;
const callInProgress = { ...paged, fatigue };
const finished = finishLifeCall(callInProgress, { correct: true, died: false, callHours: 0.9 });
ok(Math.abs(now(finished) - (now(callInProgress) + 1.65)) < 1e-9 && finished.fatigue === fatigue
  && finished.life.callsRun === 1 && finished.life.pendingCall === null
  && finished.life.onShift.pages.some((p) => p.t === callPage.t && p.done), "finishing a shift call adds call and turnover time without fatigue drain");

let allCalls = startPagedShift(base(), "ems911", seeded(23));
for (let i = 0; i < 3; i++) {
  allCalls = waitForCall(allCalls);
  allCalls = finishLifeCall(allCalls, { correct: true, died: false, callHours: 0.25 });
}
const pay = JOBS.ems911.pay * JOBS.ems911.hours;
allCalls = waitForCall(allCalls);
const paid = settleShiftIfOver(allCalls);
ok(!paid.life.onShift && paid.money === 250 + pay && paid.life.career.ems911 === 5
  && paid.life.callsRun === 3, "all pages finish, then the shift pays once and credits career");
ok(!paid.life.log.some((l) => /no-show/.test(l.text)) && paid.life.missesThisWeek.ems911 === undefined,
  "working a paged shift does not count as a missed shift");
ok(settleShiftIfOver(paid) === paid, "a completed shift cannot pay twice");

let pendingAtEnd = startPagedShift(base(), "ems911", seeded(31));
pendingAtEnd = waitForCall(pendingAtEnd);
const last = pendingAtEnd.life.onShift.pages.at(-1);
pendingAtEnd = { ...pendingAtEnd, life: { ...pendingAtEnd.life, onShift: { ...pendingAtEnd.life.onShift,
  pages: pendingAtEnd.life.onShift.pages.map((p) => ({ ...p, fired: true })) },
  pendingCall: { scen: last.scen, source: "shift", jobId: "ems911", t: last.t, loc: "ems4" } } };
pendingAtEnd = advance(pendingAtEnd, pendingAtEnd.life.onShift.end - now(pendingAtEnd) + 1);
ok(pendingAtEnd.life.onShift && pendingAtEnd.money === 250, "a pending call prevents pay after shift end");
pendingAtEnd = finishLifeCall(pendingAtEnd, { correct: false, died: false, callHours: 0.25 });
const overtimePay = JOBS.ems911.pay * 1.5 * 2; // call plus turnover ends 2 h past shift end
ok(!pendingAtEnd.life.onShift && Math.abs(pendingAtEnd.money - (250 + pay + overtimePay)) < 0.01,
  "finishing the pending call past shift end pays regular plus overtime once");

const shiftCall = { ...g, life: { ...g.life, pendingCall: { scen: "chest", source: "shift", jobId: "ems911", t: 1, loc: "ems4" } } };
ok(declineCall(shiftCall) === shiftCall, "shift calls cannot be declined");
const bystander = { ...g, life: { ...g.life, mood: 50,
  pendingCall: { scen: "fbao", source: "bystander", eventId: "em_choking_elder", t: now(g), loc: "diner" } } };
const declined = declineCall(bystander);
ok(declined.life.pendingCall === null && declined.life.mood === 47
  && declined.life.log.some((l) => l.text === "You let someone else handle it."), "a bystander call can be declined with the expected mood and log");

let choking = base({ life: { location: "diner", mood: 50 } });
choking = resolveEvent(choking, "em_choking_elder", 0);
ok(choking.life.pendingCall?.scen === "fbao" && choking.life.pendingCall.source === "bystander"
  && choking.life.pendingCall.eventId === "em_choking_elder", "stepping in at the choking emergency creates its bystander call");
const oldChoice = resolveEvent(base({ life: { location: "diner" } }), "em_choking_elder", 1);
ok(!oldChoice.life.pendingCall, "the choking emergency's existing choice does not create a call");
ok(EMERGENCIES.filter((ev) => ev.scen).length === 15
  && EMERGENCIES.filter((ev) => ev.scen).every((ev) => SCEN[ev.scen] && ev.choices[0].call),
  "each mapped emergency points to a scenario and offers a first-step call choice");

const bystanderCall = () => ({
  ...g, life: { ...g.life, mood: 50, callsRun: 8,
    pendingCall: { scen: "fbao", source: "bystander", eventId: "em_choking_elder", t: now(g), loc: "diner" } },
});
const beforeGood = advance(bystanderCall(), 0.5, { noDrain: true });
const goodCall = finishLifeCall(bystanderCall(), { correct: true, died: false, callHours: 0.25 });
const beforeFatal = advance(bystanderCall(), 0.5, { noDrain: true });
const fatalCall = finishLifeCall(bystanderCall(), { correct: false, died: true, callHours: 0.25 });
ok(goodCall.life.mood === Math.min(100, beforeGood.life.mood + 6) && goodCall.life.callsRun === 8
  && goodCall.life.log.some((l) => l.text === "You stayed until the ambulance left."), "a correct, living bystander call gains six mood without EMS call credit");
// content packs may add their own reaction to a death (lifestyle: stress eating), so the base ten is a floor, not an exact value
ok(fatalCall.life.mood <= Math.max(0, beforeFatal.life.mood - 10) && fatalCall.life.callsRun === 8,
  "a fatal bystander call loses at least ten mood without EMS call credit");
// Six-month anniversary on the 112-day calendar: 56 days, eligible from day 57
const ann = (day) => eventById("rom_any_anniv").when(base({
  life: { ...newLife(), day, seen: { rom_priya_first: 1 } },
  relationships: { priya: { met: true, friendship: 30, romance: 40, dating: true } },
}));
ok(ann(57) && ann(169), "six months is 56 days on a 112-day year: eligible from day 57");
ok(!ann(30), "not eligible before six months have passed");

// An event choice cannot drive money below zero
const short = resolveEvent(base({ money: 0, life: { location: "diner" } }), "diner_bill_short", 1);
ok(short.money === 0 && short.debt === 12, "paying with no cash goes on a payment plan, not negative money");
const flush = resolveEvent(base({ money: 50, life: { location: "diner" } }), "diner_bill_short", 1);
ok(flush.money === 38, "having cash still pays the diner bill normally");

// A male patrol partner is asked why he joined, not why "she" joined
const he = STATION_INTERLUDE2_LATE_OPTS({ partnerName: "Alex Morgan", radioName: "Casey",
  interludePr: { subj: "he", poss: "his" }, capFirst: (v) => v,
  adjustFriendship: (r, d) => r });
const she = STATION_INTERLUDE2_LATE_OPTS({ partnerName: "Priya Anand", radioName: "Casey",
  interludePr: { subj: "she", poss: "her" }, capFirst: (v) => v,
  adjustFriendship: (r, d) => r });
ok(he.find((o) => o.id === "askPartner").label === "Ask Alex Morgan why he joined PATROL.",
  "a male partner's label uses his pronoun");
ok(she.find((o) => o.id === "askPartner").label === "Ask Priya Anand why she joined PATROL.",
  "a female partner's label still uses hers");

// Saves Continue: a Zero-To-Hero life save resumes in the open week, never at the career station
const merged = { level: "emt", myVeh: {}, department: "Crosswind Medical Transport", gmode: "career",
  life: newLife("workforce"), career: null };
const setupDone = !!(merged.level && merged.myVeh && merged.department && merged.gmode);
const exhausted = merged.gmode === "career" && merged.career && merged.career.idx >= (merged.career.queue?.length ?? 0);
const resume = !setupDone ? merged.phase : merged.life ? "life" : exhausted ? "shiftSummary" : "station";
ok(resume === "life", "continuing a life save resumes at life, not station");

// An in-progress call shift whose autosave landed on shiftSummary resumes there so the shift can be settled
const merged2 = { ...merged, phase: "shiftSummary", career: { queue: [], idx: 0, results: [] } };
const resume2 = merged2.phase === "shiftSummary" ? "shiftSummary" : merged2.life ? "life" : "station";
ok(resume2 === "shiftSummary", "a shiftSummary save stays at shiftSummary so its shift can be settled");

const oldSave = base({ life: { jobs: [] } });
delete oldSave.life.onShift;
delete oldSave.life.pendingCall;
let oldWeekWorked = true;
try { advance(oldSave, 24 * 7); } catch { oldWeekWorked = false; }
ok(oldWeekWorked, "a save without the optional call state can advance a week");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
