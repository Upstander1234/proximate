// verifyDeskTimers.mjs: status timers and the quiet-crew welfare check (W312).
// Pure Node, no DOM or Babylon. Run: node src/scripts/verifyDeskTimers.mjs
import { readFileSync } from "node:fs";
import { createDispatch } from "../dispatch/core/index.js";
import { attachCrews } from "../dispatch/radio/index.js";
import { viewOf } from "../dispatch/ui/view.js";
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import {
  STATUS_TIMER_LIMIT_S, WELFARE_QUIET_S, WELFARE_COOLDOWN_S, statusTimer, welfareDue, timerText, welfareText,
} from "../dispatch/core/timers.js";

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) pass++; else { fail++; console.log("FAIL", name); } };

// The thresholds are named and cover the four statuses a dispatcher should notice.
ok(["onscene", "transporting", "atHospital", "unavailable"].every((s) => STATUS_TIMER_LIMIT_S[s] > 0), "four watched statuses have limits");
ok(!("available" in STATUS_TIMER_LIMIT_S) && !("enroute" in STATUS_TIMER_LIMIT_S), "free and responding statuses are not flagged");
const limit = STATUS_TIMER_LIMIT_S.onscene;
ok(statusTimer("onscene", 100, 100 + limit - 1) === null, "no flag one second before the limit");
ok(statusTimer("onscene", 100, 100 + limit)?.overdueS === 0, "a flag at the limit");
ok(statusTimer("available", 0, 999999) === null, "no flag for an available unit");
ok(timerText("Medic 1", "On scene", limit) === "Flag: Medic 1 has been on scene for 15 min", "the timeline flag text is clear");
ok(!timerText("Medic 1", "On scene", limit).includes("\u2014"), "the flag text has no em dash");

// Welfare offer: only for a crew on a call, quiet past the limit, and not during cooldown.
const quietNow = 100 + WELFARE_QUIET_S;
ok(welfareDue({ status: "onscene", incident: "NW-1", since: 100, lastRadioAt: 100 }, quietNow)?.due === true, "a quiet crew on a call is offered a welfare check");
ok(welfareDue({ status: "onscene", incident: "NW-1", since: 100, lastRadioAt: 100 }, quietNow - 1) === null, "no offer before the quiet limit");
ok(welfareDue({ status: "available", incident: null, since: 100, lastRadioAt: 100 }, quietNow) === null, "no offer for a free unit");
ok(welfareDue({ status: "onscene", incident: "NW-1", since: 100, lastRadioAt: 100, lastWelfareAt: quietNow - WELFARE_COOLDOWN_S + 1 }, quietNow)?.due === false, "cooldown after a welfare call");
ok(welfareText("Medic 1").includes("Medic 1") && welfareText("Medic 1").includes("status"), "the welfare radio call names the crew and asks for status");
ok(!welfareText("Medic 1").includes("\u2014"), "the welfare call has no em dash");

// Dispatch core: the timer fact is logged once per status episode, and the unit view carries since.
const map = gameMap();
const d = createDispatch({ map });
const id = d.create(null, { type: "fall", address: map.callAddress }, 1);
d.assign(id, "medic1", 2);
d.send(id, 3);
const start = 100;
d.status("medic1", "onscene", { t: start });
d.radio({ from: "medic1", kind: "findings", text: "Patient is alert.", incident: id }, start + 10);
d.step(start + limit - 1);
ok(!d.timeline(id).some((e) => e.kind === "timer"), "the timeline has no flag before the limit");
d.step(start + limit);
ok(d.unit("medic1").since === start, "the unit view carries the time its status started");
const flags = d.timeline(id).filter((e) => e.kind === "timer");
ok(flags.length === 1 && flags[0].text === "Flag: Medic 1 has been on scene for 15 min" && flags[0].unit === "medic1", "one flag line goes into the incident timeline at the limit");
d.step(start + limit + 30);
ok(d.timeline(id).filter((e) => e.kind === "timer").length === 1, "the same status episode is flagged only once");
d.status("medic1", "transporting", { t: start + limit + 30 });
const transportLimit = STATUS_TIMER_LIMIT_S.transporting;
d.step(start + limit + 30 + transportLimit);
const timers = d.timeline(id).filter((e) => e.kind === "timer");
ok(timers.length === 2 && timers[1].text === "Flag: Medic 1 has been transporting for 20 min", "a new status starts a new timer");
ok(timers.every((e, i, a) => !i || a[i - 1].t <= e.t), "the timeline stays in time order");

// Roster and incident record read timer and welfare flags from the view.
d.radio({ from: "medic1", kind: "findings", text: "Still with the patient.", incident: id }, start + limit + 31);
let view = viewOf(d);
const medic = view.units.find((u) => u.id === "medic1");
ok(medic.timer?.status === "transporting" && medic.timer.limitS === transportLimit, "the view marks the overdue unit for the roster and incident record");
d.step(start + limit + 31 + WELFARE_QUIET_S);
view = viewOf(d);
ok(view.units.find((u) => u.id === "medic1")?.welfare?.due === true, "the view offers a welfare check after a quiet spell");

// Out of service is watched on the roster only (no incident).
d.step(0);
d.outOfService("medic2", 0);
d.step(STATUS_TIMER_LIMIT_S.unavailable);
ok(viewOf(d).units.find((u) => u.id === "medic2")?.timer?.status === "unavailable", "an out-of-service unit gets a roster timer flag");

// The welfare action sends a radio call and records it on the incident.
const crews = attachCrews(d, { rng: () => 0.5, pace: 0 });
const before = d.radioLog(id).length;
const now = d.time;
ok(crews.welfare("medic1", now) === true, "the welfare action works for a unit on a call");
const sent = d.radioLog(id).filter((r) => r.kind === "welfare");
ok(sent.length === 1 && sent[0].from === "dispatch" && sent[0].to === "medic1" && sent[0].text.includes("Medic 1"), "the welfare call is recorded in the radio log");
ok(d.radioLog(id).length > before && d.timeline(id).some((e) => e.kind === "radio" && e.text.startsWith("Dispatch: Medic 1,")), "the welfare call is in the incident timeline");
d.step(now + 1);
ok(viewOf(d).units.find((u) => u.id === "medic1")?.welfare?.due === false, "the offer cools down after the welfare call");
ok(crews.welfare("medic1", now + 1) === true && d.radioLog(id).filter((r) => r.kind === "welfare").length === 2, "a later welfare call can still be sent");
crews.dispose();

// UI wiring: flags in the roster and incident record, a Check on crew button, and the timeline line.
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const panels = read("../dispatch/ui/panels.jsx"), viewSrc = read("../dispatch/ui/view.js"), center = read("../dispatch/ui/DispatchCenter.jsx");
ok(panels.includes("Check on crew") && panels.includes("crews.welfare"), "the desk has a Check on crew action");
ok(panels.includes("u.timer") && panels.includes("Flag:"), "the roster and incident record show a timer flag");
ok(viewSrc.includes("statusTimer") && viewSrc.includes("welfareDue"), "the view computes timer and welfare flags");
ok(center.includes("crews={shift.crews}"), "the desk passes the crews to the record and roster");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
