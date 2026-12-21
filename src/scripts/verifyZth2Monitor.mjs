// Monitor alarms, the NIBP interval and the measured-only nitro debrief.
//   node src/scripts/verifyZth2Monitor.mjs
import fs from "node:fs";
import { monitorAlarms, alarmAudible, silenceAlarms, keepSilenced, nibpTick } from "../monitorAlarms.js";
import { measuredSystolic } from "../nitroCause.js";
import { SCEN } from "../data/scenarios.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log(`  FAIL: ${m}`); } };
const types = (v, d, t = 100) => monitorAlarms(v, d, t).map((a) => a.type).join();
const at = (value, when = 100) => ({ value, at: when });

// Alarms: fires out of range with the device on, silent otherwise.
const cases = [
  ["SpO₂", "pulseox", "spo2", "85%", null, "96%"],
  ["PR", "pulseox", "pr", "44", "150", "80"],
  ["HR", "leads", "hr", "44", "152", "88"],
  ["RR", "leads", "rr", "6", "34", "16"],
  ["RR", "capno", "rr", "6", "34", "16"],
  ["EtCO₂", "capno", "etco2", "20", "60", "38"],
  ["BP (R)", "bpcuff", "sbp", "82/50", "190/100", "112/81"],
  ["BP (L)", "bpcuff", "sbp", "82/50", "190/100", "112/81"],
];
for (const [key, dev, id, low, high, fine] of cases) {
  const d = { [dev]: { at: 0 } };
  ok(types({ [key]: at(low) }, d) === `${id}Low`, `${key} low fires with ${dev}`);
  if (high) ok(types({ [key]: at(high) }, d) === `${id}High`, `${key} high fires with ${dev}`);
  ok(types({ [key]: at(fine) }, d) === "", `${key} in range is silent`);
  ok(types({ [key]: at(low) }, {}) === "", `${key} with no device is silent`);
  ok(types({ [key]: at(low) }, d, 221) === "", `${key} stale is silent`);
}
ok(types({ "BP (R)": at("80/40", 10), "BP (L)": at("120/80", 90) }, { bpcuff: 1 }) === "", "newest cuff reading wins");
ok(types({}, { pulseox: 1, leads: 1, capno: 1, bpcuff: 1 }) === "", "nothing measured is silent");

// Silence holds until a new alarm type appears.
const d = { pulseox: 1, leads: 1 };
const one = monitorAlarms({ "SpO₂": at("85%") }, d, 100);
const two = monitorAlarms({ "SpO₂": at("84%"), HR: at("150") }, d, 100);
const hushed = silenceAlarms(one);
ok(alarmAudible(one, []), "unsilenced alarm is audible");
ok(!alarmAudible(one, hushed), "silenced alarm is quiet");
ok(!alarmAudible(monitorAlarms({ "SpO₂": at("70%") }, d, 100), hushed), "same type, worse value, stays quiet");
ok(alarmAudible(two, hushed), "new type re-arms");
ok(!alarmAudible([], hushed), "no alarm, no sound");
ok(keepSilenced(hushed, two).join() === "spo2Low", "silence kept while the alarm persists");
ok(alarmAudible(one, keepSilenced(hushed, [])), "an alarm that cleared and came back sounds again");

// NIBP: only when enabled with a cuff.
const base = { t: 100, devices: { bpcuff: 1 }, autoBPEvery: 3, autoBPAt: null, autoBPLast: null };
ok(nibpTick(base).autoBPAt === 100, "enabled with a cuff starts a cycle");
ok(nibpTick({ ...base, autoBPEvery: 0 }).autoBPAt === null, "off never cycles");
ok(nibpTick({ ...base, autoBPEvery: undefined }).autoBPAt === null, "older save without the field never cycles");
ok(nibpTick({ ...base, t: 279, autoBPLast: 100 }).autoBPAt === null, "3 min not yet due");
ok(nibpTick({ ...base, t: 280, autoBPLast: 100 }).autoBPAt === 280, "3 min due");
ok(nibpTick({ ...base, t: 399, autoBPLast: 100, autoBPEvery: 5 }).autoBPAt === null, "5 min not yet due");
ok(nibpTick({ ...base, t: 400, autoBPLast: 100, autoBPEvery: 5 }).autoBPAt === 400, "5 min due");
ok(nibpTick({ ...base, autoBPEvery: 0, autoBPAt: 90 }).autoBPAt === 90, "a single manual cycle is left running");
const off = nibpTick({ ...base, devices: {}, autoBPAt: 90 });
ok(off.autoBPAt === null && off.autoBPEvery === 0, "removing the cuff stops it");

// Nitro debrief, through the real scenario resolve() functions.
const run = (sc, vitals, sbp) => sc.resolve(
  { given: { nitro: 1 }, done: {}, vitals, patient: {}, doses: [], log: [] },
  { sbp, dbp: 40, hr: 90, rr: 16, spo2: 96, glu: 100, ecg: "nsr" }, null);
const nitroKeys = Object.keys(SCEN).filter((k) => {
  try { return String(run(SCEN[k], {}, 73).cause).startsWith("Nitroglycerin was given"); } catch { return false; }
});
ok(nitroKeys.length === 6, `six scenarios use the helper (got ${nitroKeys.length})`);
for (const k of nitroKeys) {
  const low = run(SCEN[k], { "BP (R)": at("88/50") }, 73);
  ok(low.cause.includes("last measured systolic was 88") && !low.cause.includes("73"), `${k} quotes the measured low`);
  const high = run(SCEN[k], { "BP (R)": at("107/66") }, 73);
  ok(high.cause.includes("unknown") && high.cause.includes("107") && !/73|under 100/.test(high.cause), `${k} measured 107: unknown`);
  const none = run(SCEN[k], {}, 73);
  ok(none.cause.includes("unknown") && !/73|under 100/.test(none.cause), `${k} unmeasured: unknown`);
  ok(low.died && high.died && none.died, `${k} outcome still follows physiology`);
  ok(!String(run(SCEN[k], { "BP (R)": at("88/50") }, 120).cause).startsWith("Nitroglycerin"), `${k} no nitro death on an adequate live pressure`);
}
ok(measuredSystolic({ "BP (R)": at("130/80", 1), "BP (L)": at("90/60", 2) }) === 90, "newest arm");
ok(measuredSystolic(undefined) === null, "no record");

// Wiring.
const src = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const app = src("../App.jsx"), scen = src("../data/scenarios.js");
for (const [re, m] of [
  [/monitorAlarms\(g\.vitals,g\.devices,g\.t\)/, "alarms from the measured record"],
  [/useAlarmTone\(alarmLive&&!g\.muted,g\.musicVolume/, "tone respects mute and volume"],
  [/g\.phase==="scene"\|\|g\.phase==="transport"\)&&g\.scen\?monitorAlarms/, "alarms end with the call"],
  [/data-alarm-badge/, "header badge"],
  [/data-monitor-alarm/, "monitor tab alarm"],
  [/onClick=\{silenceNow\}/, "silence button"],
  [/n\.alarmSilenced=keepSilenced\(/, "silence pruned in the tick"],
  [/Object\.assign\(n,nibpTick\(n\)\);/, "interval runs in the tick"],
  [/dv\.bpcuff&&<div[\s\S]{0,400}AUTO BP/, "toggle only with a cuff"],
  [/autoBPEvery:0,autoBPLast:null,alarmSilenced:\[\]/, "defaults in blank()"],
]) ok(re.test(app), `App.jsx: ${m}`);
ok((scen.match(/cause = nitroCause\(s, /g) || []).length === 6, "scenarios.js: all six sites wired");
ok(!/Nitro (on|with) a systolic under 100/.test(scen), "scenarios.js: no unconditional claim left");

console.log(`verifyZth2Monitor: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
