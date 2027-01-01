// verifyLifeOvertime.mjs: a call that runs past the end of a shift, with overtime and a pay stub.
//   node src/scripts/verifyLifeOvertime.mjs
import { readFileSync } from "node:fs";
import { newLife, JOBS, startPagedShift, waitForCall, finishLifeCall, settleShiftIfOver, advance, OVERTIME_RATE } from "../campaign/life.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const seeded = (a) => () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
const now = (g) => g.life.day * 24 + g.life.hour;
const base = () => ({ level: "emt", fatigue: 5, money: 250, reputation: 0, knowledge: 15, confidence: 14,
  life: { ...newLife(), jobs: ["ems911"], certs: ["firstaid"], day: 59, hour: 6.5, location: "ems4" } });

let g = startPagedShift(base(), "ems911", seeded(31));
g = waitForCall(g);
const job = JOBS.ems911, pay = job.pay * job.hours;
const last = g.life.onShift.pages.at(-1);
g = { ...g, life: { ...g.life, onShift: { ...g.life.onShift,
  pages: g.life.onShift.pages.map((p) => ({ ...p, fired: true })) },
  pendingCall: { scen: last.scen, source: "shift", jobId: "ems911", t: last.t, loc: "ems4" } } };
g = advance(g, g.life.onShift.end - now(g) + 1);
const endNow = now(g);
const noted = settleShiftIfOver(g);
check("a pending call past shift end keeps the shift open and does not pay yet",
  !!noted.life.onShift && noted.money === 250 && Math.abs(now(noted) - endNow) < 1e-9);
check("the game says you are on overtime once", noted.life.log.filter((l) => /You are on overtime/.test(l.text)).length === 1);
const notedAgain = settleShiftIfOver(noted);
check("the overtime notice is not repeated", notedAgain.life.log.filter((l) => /You are on overtime/.test(l.text)).length === 1);

const done = finishLifeCall(noted, { correct: false, died: false, callHours: 0.25 });
const overtimeHours = 2; // 1 h already past end plus 0.25 call and 0.75 turnover
const overtimePay = job.pay * OVERTIME_RATE * overtimeHours;
const total = pay + overtimePay;
check("finishing the late call clears the shift and pays regular plus overtime",
  !done.life.onShift && Math.abs(done.money - (250 + total)) < 0.01);
const stub = done.life.payStub;
check("the pay stub records the day, job and regular hours", stub?.day === done.life.day && stub?.jobId === "ems911"
  && stub?.name === job.name && stub?.regularHours === job.hours && Math.abs(stub.regularPay - pay) < 0.01);
check("the pay stub records the extra time at time and a half", stub?.overtimeHours === overtimeHours
  && Math.abs(stub.overtimeRate - job.pay * OVERTIME_RATE) < 0.01 && Math.abs(stub.overtimePay - overtimePay) < 0.01);
check("the pay stub total is regular pay plus overtime", Math.abs(stub.total - total) < 0.01);
check("the log carries the overtime hours and the pay stub", done.life.log.some((l) => /^Overtime: 2 hours at \$/.test(l.text))
  && done.life.log.some((l) => /^Pay stub: .* plus .* overtime/.test(l.text)));
check("settling again does not pay twice", settleShiftIfOver(done) === done);

// A shift that ends on time writes a stub with zero overtime and no overtime notice.
const onTime = base();
const start = onTime.life.day * 24 + job.start;
onTime.life = { ...onTime.life, hour: job.start + job.hours + 0.01, worked: { ems911: onTime.life.day }, workedToday: true,
  onShift: { jobId: "ems911", end: start + job.hours, pages: [{ scen: "chest", t: start + 1, fired: true, done: true }] } };
const settled = settleShiftIfOver(onTime);
check("a shift that ends on time has no overtime and a regular stub",
  settled.life.payStub?.overtimeHours === 0 && settled.life.payStub?.overtimePay === 0
  && Math.abs(settled.life.payStub.total - pay) < 0.01 && !settled.life.log.some((l) => /on overtime/.test(l.text)));

const life = src("campaign/life.js");
check("overtime uses the existing shift clock and pay code, and no physiology",
  /OVERTIME_RATE/.test(life) && /payStub/.test(life) && /settleShiftIfOver/.test(life) && !/from\s+["'][^"']*physio/i.test(life));
const world = src("sim3d/life/lifeWorld.js");
check("the shift review shows the pay stub and overtime lines",
  /Pay stub:/.test(world) && /Overtime:/.test(world) && /Total pay:/.test(world) && /stub\.overtimeHours/.test(world));

console.log(`${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
