// verifyFiregroundCommand.mjs: fireground command and accountability (W137). Covers zones and
// sectors, crew jobs, staging and check-in, PAR on demand and on its timer, Mayday and rapid
// intervention, evacuation and withdrawal, rehab rotation, safety officer, command transfer,
// status board, after-call report, save/resume and workstation UI wiring.
// node src/scripts/verifyFiregroundCommand.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createDispatch } from "../dispatch/core/index.js";
import { attachFireground } from "../dispatch/fireground/index.js";
import {
  ZONE_KEYS, JOBS, JOB_KEYS, MAYDAY_TYPES, SECTOR_STATUSES, DEFAULT_TIMERS,
  createCommandState, markZone, addSector, setSectorLeader, setSectorStatus,
  stageCrew, checkIn, assignCrew, canCrewDo, requestPar, parBack, stepCommand,
  signalEvacuation, withdrawCrew, raiseMayday, assignRit, sendRit, clearMayday,
  establishRehab, sendToRehab, releaseRehab, setSafetyOfficer, flagHazard, clearHazard, stopWork, resumeWork,
  transferCommand, commandBoard, afterAction,
} from "../dispatch/fireground/command.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

const TEST_MAP = {
  id: "firecommand-test", bounds: { width: 400, height: 400 },
  nodes: [{ id: "w", x: 0, y: 0 }, { id: "e", x: 300, y: 0 }],
  edges: [
    { id: "w>e", from: "w", to: "e", type: "local", name: "Test Street", speedMph: 25 },
    { id: "e>w", from: "e", to: "w", type: "local", name: "Test Street", speedMph: 25 },
  ],
  buildings: [
    { id: "fs9", type: "fireStation", name: "Fire Station 9", node: "w", pos: { x: 30, y: 14 }, vehicles: { engine: 1, truck: 1, rescue: 1, brush: 1, hazmat: 1, waterTender: 1, qrv: 1 } },
    { id: "near", type: "house", name: "10 Test Street", node: "e", pos: { x: 150, y: 22 } },
  ],
};
const FIRE = { t0: -500, floor: 0, floors: 3, areaM2: 400, ventM: 40, loadMJm2: 420 };

// 1. Zones, sectors, divisions and sector status and leaders (pure).
{
  const st = createCommandState("F1", { t: 0, floors: 4 });
  check("a scene starts with hot, warm and cold zones unmarked", ZONE_KEYS.length === 3 && ZONE_KEYS.every((k) => st.zones[k].marked === false));
  check("a tall building gets A to D sides plus division floors", st.sectors.filter((s) => s.kind === "side").length === 4 && st.sectors.filter((s) => s.kind === "division").map((s) => s.floor).join() === "2,3,4");
  check("marking the hot, warm and cold zones is recorded", markZone(st, "hot", true, 10).ok && markZone(st, "warm", true, 11).ok && markZone(st, "cold", true, 12).ok && commandBoard(st, 12).zones.hot.marked && commandBoard(st, 12).zones.cold.markedAt === 12);
  check("an unknown zone is refused", !markZone(st, "frozen", true, 12).ok);
  const added = addSector(st, { name: "Roof" }, 13);
  check("a custom sector can be added and duplicate names refused", added.ok && added.sector.name === "Roof" && !addSector(st, { name: "Roof" }, 13).ok);
  check("a sector has its own leader and status", addSector(st, { name: "Basement" }, 14).ok && setSectorLeader(st, added.sector.id, { unit: "u1", callsign: "Engine 1" }, 15).ok && added.sector.leaderCallsign === "Engine 1" && added.sector.status === "assigned", added.sector.status);
  check("sector status moves between assigned, working, clear and evacuated", setSectorStatus(st, "side-a", "working", 16).ok && setSectorStatus(st, "side-a", "clear", 17).ok && setSectorStatus(st, "side-a", "evacuated", 18).ok && !setSectorStatus(st, "side-a", "lost", 18).ok && SECTOR_STATUSES.length === 5);
  const b = commandBoard(st, 20);
  check("the board lists sectors with leaders and status", b.sectors.some((s) => s.name === "Sector A" && s.status === "evacuated") && b.sectors.some((s) => s.name === "Roof" && s.leaderCallsign === "Engine 1"));
}

// 2. Crews, jobs and job limits (pure and board).
{
  const st = createCommandState("F2", { t: 0, floors: 2 });
  stageCrew(st, { unit: "u1", callsign: "Engine 1", names: ["A. Reed"] }, 5);
  stageCrew(st, { unit: "u2", callsign: "Truck 1", names: ["B. Cole"] }, 6);
  check("arriving units report to staging and are not yet on scene", !assignCrew(st, "u1", "attack", null, 7).ok && commandBoard(st, 7).staging.staged === 2 && commandBoard(st, 7).staging.onScene === 0);
  const ci = checkIn(st, "u1", 8); checkIn(st, "u2", 8);
  check("the incident commander checks a crew in and the first checked-in officer takes command", ci.ok && ci.tookCommand && st.commander?.callsign === "Engine 1");
  stageCrew(st, { unit: "u3", callsign: "Rescue 1" }, 8); checkIn(st, "u3", 9);
  stageCrew(st, { unit: "u4", callsign: "Brush 1" }, 9); checkIn(st, "u4", 10);
  stageCrew(st, { unit: "u5", callsign: "Tender 1" }, 10); checkIn(st, "u5", 11);
  stageCrew(st, { unit: "u6", callsign: "Ladder 1" }, 9);
  check("checked-in crews appear on scene and staged crews stay staged", commandBoard(st, 11).staging.onScene === 5 && commandBoard(st, 11).staging.staged === 1 && commandBoard(st, 11).crews.find((r) => r.unit === "u6").checkIn === "staged");
  check("every fireground job exists", JOB_KEYS.join() === "attack,search,ventilation,exposure,water" && JOBS.ventilation.label === "Ventilation" && JOBS.exposure.label === "Exposure protection" && JOBS.water.label === "Water supply");
  check("attack, search, ventilation, exposure and water crews can be assigned", assignCrew(st, "u1", "attack", "side-a", 12).ok && assignCrew(st, "u3", "search", "side-b", 12).ok && assignCrew(st, "u2", "ventilation", "side-c", 12).ok && assignCrew(st, "u4", "exposure", "side-d", 12).ok && assignCrew(st, "u5", "water", null, 12).ok);
  check("a crew only does its own job", canCrewDo(st, "u1", "fire attack").ok && canCrewDo(st, "u1", "hose deployment").ok && !canCrewDo(st, "u1", "ventilation").ok && canCrewDo(st, "u2", "ventilation").ok && !canCrewDo(st, "u2", "search").ok && canCrewDo(st, "u3", "search").ok && !canCrewDo(st, "u3", "fire attack").ok && canCrewDo(st, "u4", "exposure protection").ok && canCrewDo(st, "u5", "water supply").ok);
  const denied = canCrewDo(st, "u1", "ventilation");
  check("the refusal names the crew, its job and the task", /Engine 1/.test(denied.reason) && /Attack/.test(denied.reason) && /ventilation/.test(denied.reason), denied.reason);
  const b = commandBoard(st, 12);
  check("the board shows what each crew is doing and every job's crews", b.crews.find((r) => r.callsign === "Engine 1").activity === "Attack" && b.crews.find((r) => r.callsign === "Truck 1").sectorName === "Sector C" && b.jobs.find((j) => j.key === "attack").crews.join() === "Engine 1" && b.jobs.find((j) => j.key === "ventilation").crews.join() === "Truck 1");
}

// 3. PAR on demand and on a timer, plus the not accounted for list (pure).
{
  const st = createCommandState("F3", { t: 0 });
  stageCrew(st, { unit: "a", callsign: "Engine 1" }, 0); checkIn(st, "a", 0);
  stageCrew(st, { unit: "b", callsign: "Truck 1" }, 0); checkIn(st, "b", 0);
  check("PAR on demand marks every checked-in crew awaiting", requestPar(st, { by: "Engine 1" }, 10).ok && commandBoard(st, 10).par.pending === 2 && commandBoard(st, 10).par.notAccountedCount === 2);
  const back = parBack(st, "a", 12);
  check("a crew answers PAR and the open PAR stays open until all answer", back.ok && !back.completed && st.par.active && commandBoard(st, 12).par.accounted === 1);
  check("PAR back is refused for an already accounted crew", !parBack(st, "a", 13).ok);
  const done = parBack(st, "b", 14);
  check("PAR completes when every checked-in crew answers", done.completed && !st.par.active && st.par.completedAt === 14);
  const timed = createCommandState("F4", { t: 0 });
  stageCrew(timed, { unit: "a", callsign: "Engine 1" }, 0); checkIn(timed, "a", 0);
  stageCrew(timed, { unit: "b", callsign: "Truck 1" }, 0); checkIn(timed, "b", 0);
  const ev1 = stepCommand(timed, DEFAULT_TIMERS.parTimerS);
  check("a PAR is requested on its timer", ev1.some((e) => e.type === "parRequested" && e.auto) && timed.par.active && timed.par.dueAt === DEFAULT_TIMERS.parTimerS + DEFAULT_TIMERS.parDueS);
  const ev2 = stepCommand(timed, DEFAULT_TIMERS.parTimerS + DEFAULT_TIMERS.parDueS);
  const tb = commandBoard(timed, 400);
  check("crews that miss the PAR deadline are listed as not accounted for", ev2.some((e) => e.type === "parOverdue") && timed.par.overdue && tb.notAccounted.map((n) => n.callsign).sort().join() === "Engine 1,Truck 1" && tb.par.missing === 2);
  parBack(timed, "a", 400);
  check("the not accounted for list clears as crews answer", commandBoard(timed, 400).notAccounted.map((n) => n.callsign).join() === "Truck 1");
}

// 4. Mayday and rapid intervention, plus evacuation, withdrawal and PAR (pure).
{
  const st = createCommandState("F5", { t: 0 });
  stageCrew(st, { unit: "a", callsign: "Engine 1" }, 0); checkIn(st, "a", 0);
  stageCrew(st, { unit: "b", callsign: "Truck 1" }, 0); checkIn(st, "b", 0);
  stageCrew(st, { unit: "c", callsign: "Rescue 1" }, 0); checkIn(st, "c", 0);
  assignCrew(st, "a", "attack", "side-a", 1); assignCrew(st, "b", "ventilation", "side-c", 1); assignCrew(st, "c", "search", "side-b", 1);
  check("a Mayday needs a location and a listed type", !raiseMayday(st, { unit: "a", location: "", type: MAYDAY_TYPES[0] }, 5).ok && !raiseMayday(st, { unit: "a", location: "Division 2", type: "Unknown" }, 5).ok && raiseMayday(st, { unit: "a", location: "Division 2 stairwell", type: MAYDAY_TYPES[1] }, 5).ok);
  check("raising a Mayday starts the alarm and marks the crew not accounted for", st.mayday.active && st.mayday.alarm && commandBoard(st, 5).mayday.location === "Division 2 stairwell" && commandBoard(st, 5).mayday.type === "Trapped or pinned" && commandBoard(st, 5).mayday.alarm && commandBoard(st, 5).notAccounted.some((n) => n.callsign === "Engine 1"));
  check("the Mayday crew cannot be its own rapid intervention crew", !assignRit(st, "a", 6).ok);
  check("a rapid intervention crew can be assigned and sent", assignRit(st, "c", 6).ok && st.crews.c.rit && sendRit(st, 7).ok && st.mayday.ritDispatchedAt === 7);
  check("clearing the Mayday before the rescue is refused", !clearMayday(st, 8).ok && st.mayday.active);
  const mid = stepCommand(st, 7 + DEFAULT_TIMERS.ritRescueS - 1);
  check("the Mayday is still active before the rescue time", !mid.some((e) => e.type === "maydayRescued") && st.mayday.rescuedAt == null);
  const rescued = stepCommand(st, 7 + DEFAULT_TIMERS.ritRescueS);
  const rescueS = 7 + DEFAULT_TIMERS.ritRescueS - 5;
  check("the dispatched rapid intervention crew completes the rescue on time", rescued.some((e) => e.type === "maydayRescued" && e.rescueS === rescueS) && st.mayday.rescuedAt === 7 + DEFAULT_TIMERS.ritRescueS && st.mayday.resolution, `rescueS=${st.mayday.rescueS}`);
  check("the rescued crew is accounted for and moved to rehab", st.crews.a.par === "accounted" && st.crews.a.rehab.state === "in");
  const cl = clearMayday(st, 150);
  check("the Mayday can be cleared after the rescue and the alarm stops", cl.ok && !st.mayday.alarm && !st.mayday.active && st.mayday.clearS === 145);
  const rep = afterAction(st, 160);
  check("the after-call report records the time to rescue", rep.timeToRescueS === rescueS && rep.mayday.timeToRescueS === rescueS && /Time to rescue: 1:32/.test(rep.text), rep.lines.find((l) => /Time to rescue/.test(l)));

  const ev = createCommandState("F6", { t: 0 });
  stageCrew(ev, { unit: "a", callsign: "Engine 1" }, 0); checkIn(ev, "a", 0);
  stageCrew(ev, { unit: "b", callsign: "Truck 1" }, 0); checkIn(ev, "b", 0);
  assignCrew(ev, "a", "attack", "side-a", 1); assignCrew(ev, "b", "ventilation", "side-c", 1);
  check("the evacuation signal is heard by the whole scene and sets every sector evacuated", signalEvacuation(ev, 20).ok && ev.evacuation.phase === "withdraw" && ev.sectors.filter((s) => s.kind !== "rehab").every((s) => s.status === "evacuated") && ev.par.active);
  check("PAR back before withdrawing is refused", !parBack(ev, "a", 21).ok);
  const w1 = withdrawCrew(ev, "a", 22);
  check("crews withdraw from the zones before PAR", w1.ok && !w1.allWithdrawn && ev.evacuation.phase === "withdraw" && parBack(ev, "a", 23).ok && ev.evacuation.completedAt == null);
  check("a crew already withdrawn cannot withdraw again", !withdrawCrew(ev, "a", 24).ok);
  const w2 = withdrawCrew(ev, "b", 25);
  check("when all crews withdraw the evacuation moves to PAR", w2.ok && w2.allWithdrawn && ev.evacuation.phase === "par");
  const p2 = parBack(ev, "b", 26);
  check("evacuation completes only after everyone PARs back", p2.evacuationComplete && !ev.evacuation.active && ev.evacuation.phase === "complete" && ev.evacuation.completedAt === 26);
  check("PAR back before an evacuation signal is refused", !parBack(createCommandState("F7", { t: 0 }), "x", 1).ok);
}

// 5. Rehab rotation and safety officer (pure).
{
  const st = createCommandState("F8", { t: 0 });
  stageCrew(st, { unit: "a", callsign: "Engine 1" }, 0); checkIn(st, "a", 0);
  stageCrew(st, { unit: "b", callsign: "Truck 1" }, 0); checkIn(st, "b", 0);
  assignCrew(st, "a", "attack", "side-a", 1);
  check("the rehab sector opens and crews rotate through it", establishRehab(st, 2).ok && st.sectors.some((s) => s.id === "rehab" && s.name === "Rehab Sector") && sendToRehab(st, "a", 10).ok && !assignCrew(st, "a", "attack", null, 11).ok && st.crews.a.rehab.state === "in");
  check("the rehab board shows crews in rehab and their elapsed time", commandBoard(st, 100).rehab.members.some((m) => m.callsign === "Engine 1" && m.elapsedS === 90 && m.rehabState === "in"));
  const early = stepCommand(st, 10 + DEFAULT_TIMERS.rehabS - 1);
  check("a crew is not ready before its rehab rotation", !early.some((e) => e.type === "rehabReady") && st.crews.a.rehab.state === "in");
  const ready = stepCommand(st, 10 + DEFAULT_TIMERS.rehabS);
  check("a crew is ready after its rehab rotation and can be released", ready.some((e) => e.type === "rehabReady") && st.crews.a.rehab.state === "ready" && releaseRehab(st, "a", 10 + DEFAULT_TIMERS.rehabS).ok && assignCrew(st, "a", "attack", "side-a", 10 + DEFAULT_TIMERS.rehabS + 1).ok);
  check("a released crew keeps its rehab rotation count on the report", commandBoard(st, 700).crews.find((r) => r.unit === "a").rehabCycles === 1 && /rotations: Engine 1 \(1\)/.test(afterAction(st, 700).text));
  check("the rehab sector can only be opened once", establishRehab(st, 3).ok === false);

  check("a safety officer is required to flag hazards or stop work", flagHazard(st, "Loose parapet", 20).ok === false && stopWork(st, "Unstable wall", 20).ok === false && setSafetyOfficer(st, st.crews.b, 21).ok);
  const hz = flagHazard(st, "Loose parapet", 22, { sector: "side-b" });
  check("the safety officer flags a hazard on a sector", hz.ok && hz.hazard.sector === "side-b" && commandBoard(st, 22).safety.openHazards === 1 && commandBoard(st, 22).safety.hazards[0].sectorName === "Sector B");
  check("the safety officer stops unsafe work and job assignment is refused", stopWork(st, "Unstable wall", 23).ok && st.safety.stopWork.active && !assignCrew(st, "b", "ventilation", null, 24).ok && canCrewDo(st, "a", "fire attack").ok === false);
  check("the report records the stop and the officer", /Safety officer: Truck 1; hazards flagged 1, open 1; work stops 1/.test(afterAction(st, 30).text));
  check("work resumes and the hazard can be cleared", resumeWork(st, 25).ok && !st.safety.stopWork.active && assignCrew(st, "b", "ventilation", null, 26).ok);
  const cleared = st.safety.hazards[0].id;
  const ch = clearHazard(st, cleared, 27);
  check("clearing a flagged hazard closes it on the board", ch.ok && commandBoard(st, 27).safety.openHazards === 0 && commandBoard(st, 27).safety.hazards[0].clearedAt === 27);
}

// 6. Command transfer and spoken brief (pure), plus report content.
{
  const st = createCommandState("F9", { t: 0 });
  stageCrew(st, { unit: "a", callsign: "Battalion 1", names: ["M. Hale"] }, 0); checkIn(st, "a", 0);
  stageCrew(st, { unit: "b", callsign: "Engine 1", names: ["J. Park"] }, 0); checkIn(st, "b", 0);
  assignCrew(st, "b", "attack", "side-a", 2);
  markZone(st, "hot", true, 2);
  check("command cannot transfer before it is taken or to the same officer", !transferCommand(st, createCommandState("x")?.crews?.b ?? {}, 1).ok && !transferCommand(st, st.crews.a, 3).ok);
  const tr = transferCommand(st, st.crews.b, 30);
  check("command transfers to another officer with a spoken transfer", tr.ok && tr.commander.callsign === "Engine 1" && tr.text.includes("Command transfer from Battalion 1 to Engine 1") && tr.text.includes("Sector A Working") && tr.text.includes("Engine 1 Attack at Sector A") && tr.text.length > 40, tr.text);
  const b = commandBoard(st, 31);
  check("the board shows the new commander and keeps the transfer history", b.commander.callsign === "Engine 1" && b.transfers.length === 1 && b.transfers[0].from.callsign === "Battalion 1" && b.transferText.includes("Engine 1"));
  const noCmd = createCommandState("F11", { t: 0 });
  stageCrew(noCmd, { unit: "a", callsign: "Battalion 1" }, 0);
  check("transfer needs a current commander", !transferCommand(noCmd, noCmd.crews.a, 1).ok && /Take command/.test(transferCommand(noCmd, noCmd.crews.a, 1).reason));
  const report = commandBoard(st, 40).report;
  check("the after-call report covers zones, sectors, crews, PAR, Mayday, evacuation, rehab, safety and transfers", ["Zones marked:", "Sectors (", "Crew assignments:", "PAR:", "Mayday:", "Evacuation:", "Rehab:", "Safety officer:", "Command transfers: 1"].every((s) => report.text.includes(s)));
}

// 7. End to end on the dispatch core: arrival auto-staging, check-in, jobs, PAR, Mayday alarm,
//    RIT rescue, rehab, safety, transfer, evacuation, report and save/resume.
{
  const d = createDispatch({ map: TEST_MAP });
  const fg = attachFireground(d, {});
  const id = d.create(null, { type: "fire", address: "near" }, 1);
  d.incident.post("fire.started", { id: "f1", at: "near", ...FIRE }, FIRE.t0);
  let t = 0;
  const step = (to) => { const n = Math.max(1, Math.ceil((to - t) / 1)); for (let i = 0; i < n; i++) { t++; d.step(t); fg.step(t); } };
  const unitOf = (kind) => d.units().find((u) => u.kind === kind).id;
  const send = (kind, at) => {
    const u = unitOf(kind);
    d.assign(id, u, 1); d.send(id, 1);
    d.status(u, "enroute", { at: "near", t: 2 });
    d.status(u, "onscene", { t: at });
    step(Math.max(t, at));
    return u;
  };
  const air = () => d.radioLog(id).map((r) => `${r.from}>${r.kind}: ${r.text}`);
  const engine = send("engine", 20), truck = send("truck", 21), rescue = send("rescue", 22), brush = send("brush", 23), tender = send("waterTender", 24);
  const board0 = fg.command(id);
  check("arriving fire units report to staging on the command board", board0 && board0.staging.staged === 5 && board0.staging.onScene === 0 && air().filter((x) => /reporting to staging/.test(x)).length >= 1, board0 ? JSON.stringify(board0.staging) : "no board");
  check("the command board starts with A to D sides and division floors for the building", board0.sectors.filter((s) => s.kind === "side").length === 4 && board0.sectors.filter((s) => s.kind === "division").length >= 1, board0.sectors.map((s) => s.name).join(", "));
  check("incident commander checks crews in from staging", fg.checkIn(id, engine).ok && fg.command(id).commander?.unit === engine && fg.checkIn(id, truck).ok && fg.checkIn(id, rescue).ok && fg.checkIn(id, brush).ok && fg.checkIn(id, tender).ok && fg.command(id).staging.staged === 0 && fg.command(id).staging.onScene === 5);
  check("configuration and command actions are said on the radio", air().some((x) => x.startsWith(`${engine}>`) && /checked in/.test(x)) && air().some((x) => /incident commander/.test(x)));
  check("zones can be marked on the command board", fg.zone(id, "hot", true).ok && fg.zone(id, "warm", true).ok && fg.zone(id, "cold", true).ok && fg.command(id).zones.hot.marked && air().some((x) => /Hot zone marked/.test(x)));
  check("sectors can be added, led and given a status", fg.addSector(id, { name: "Roof" }).ok && fg.sectorLeader(id, "side-a", engine).ok && fg.sectorStatus(id, "side-a", "working").ok && fg.sectorLeader(id, "roof", truck).ok && fg.command(id).sectors.find((s) => s.name === "Roof").leaderCallsign === d.unit(truck).callsign);
  check("crews are assigned to attack, search, ventilation, exposure and water supply", fg.assignCrew(id, engine, "attack", "side-a").ok && fg.assignCrew(id, rescue, "search", "side-b").ok && fg.assignCrew(id, truck, "ventilation", "side-c").ok && fg.assignCrew(id, brush, "exposure", "side-d").ok && fg.assignCrew(id, tender, "water", null).ok);
  check("a crew only does its own job on the controller", fg.crewTask(id, engine, "fire attack").ok && !fg.crewTask(id, engine, "ventilation").ok && /does not do ventilation/.test(fg.crewTask(id, engine, "ventilation").reason));
  check("the controller board shows what each crew is doing", fg.command(id).jobs.find((j) => j.key === "attack").crews.length === 1 && fg.command(id).crews.find((r) => r.unit === truck).activity === "Ventilation");
  check("PAR on demand can be requested and answered", fg.requestPar(id).ok && fg.command(id).par.active && air().some((x) => /PAR requested/.test(x)) && fg.parBack(id, engine).ok && !fg.parBack(id, engine).ok && fg.parBack(id, truck).ok && fg.parBack(id, rescue).ok && fg.parBack(id, brush).ok && fg.parBack(id, tender).ok && !fg.command(id).par.active && air().some((x) => /PAR complete/.test(x)));

  const raised = fg.raiseMayday(id, engine, { location: "Division 2 stairwell", type: MAYDAY_TYPES[1] });
  check("a firefighter Mayday with location and type sounds the alarm and is broadcast", raised.ok && fg.fireAlarm()?.unit === engine && air().some((x) => /^.*>mayday: Mayday, Mayday, Mayday\./.test(x) && /Division 2 stairwell/.test(x) && /Trapped or pinned/.test(x)));
  check("a rapid intervention crew can be assigned and sent from the controller", fg.assignRit(id, truck).ok && fg.sendRit(id).ok && fg.command(id).mayday.rit === truck && fg.fireAlarm() != null);
  check("clearing the Mayday before the rescue is refused", !fg.clearMayday(id).ok && fg.fireAlarm() != null);
  const maydayAt = fg.command(id).mayday.at, sentAt = t;
  step(sentAt + DEFAULT_TIMERS.ritRescueS - 1);
  check("the Mayday alarm is still sounding before the rescue completes", fg.fireAlarm() != null && fg.command(id).mayday.rescuedAt == null);
  step(sentAt + DEFAULT_TIMERS.ritRescueS);
  const mb = fg.command(id), expectedRescueS = sentAt + DEFAULT_TIMERS.ritRescueS - maydayAt;
  check("the rapid intervention crew completes the rescue and the report records the time to rescue", mb.mayday.rescuedAt === sentAt + DEFAULT_TIMERS.ritRescueS && mb.report.timeToRescueS === expectedRescueS && air().some((x) => /rescued by rapid intervention crew/.test(x) && /Time to rescue/.test(x)), `timeToRescueS=${mb.report.timeToRescueS} expected=${expectedRescueS}`);
  check("clearing the Mayday after the rescue stops the alarm", fg.clearMayday(id).ok && fg.fireAlarm() === null && air().some((x) => /Mayday cleared/.test(x)));

  check("rehab can be opened and a crew rotated through it", fg.establishRehab(id).ok && fg.sendToRehab(id, rescue).ok && fg.command(id).rehab.members.some((m) => m.unit === rescue) && /rehab/.test(fg.assignCrew(id, rescue, "search", "side-b").reason));
  check("a crew can be released from rehab", fg.releaseRehab(id, rescue).ok && fg.assignCrew(id, rescue, "search", "side-b").ok);
  check("a safety officer flags a hazard and stops unsafe work", fg.setSafetyOfficer(id, engine).ok && fg.flagHazard(id, "Loose parapet", { sector: "side-b" }).ok && fg.command(id).safety.openHazards === 1 && fg.stopWork(id, "Unstable wall").ok && !fg.assignCrew(id, brush, "exposure", null).ok && /stopped/.test(fg.assignCrew(id, brush, "exposure", null).reason));
  check("the safety officer resumes work and clears a hazard", fg.resumeWork(id).ok && fg.clearHazard(id, fg.command(id).safety.hazards[0].id).ok && fg.command(id).safety.openHazards === 0 && fg.assignCrew(id, brush, "exposure", "side-d").ok);
  const tc = fg.transferCommand(id, rescue);
  check("command transfers with a spoken transfer that lists the scene", tc.ok && tc.text.includes("Command transfer from") && tc.to.unit === rescue && fg.command(id).commander.unit === rescue && air().some((x) => x.startsWith(`${d.unit(engine).id}>command:`) || x.includes(">command: Command transfer")));
  check("the command board shows the new commander", fg.command(id).commander.callsign === d.unit(rescue).callsign && fg.command(id).transfers.length === 1);

  check("the evacuation signal is broadcast, then crews withdraw, then PAR", fg.signalEvacuation(id).ok && air().some((x) => /Evacuation signal/.test(x)) && fg.command(id).evacuation.phase === "withdraw" && !fg.parBack(id, engine).ok);
  for (const u of [engine, truck, rescue, brush, tender]) {
    if (fg.command(id).crews.find((r) => r.unit === u)?.withdrawnAt == null) check(`withdraw ${d.unit(u).callsign}`, fg.withdrawCrew(id, u).ok);
  }
  check("after all crews withdraw the evacuation reaches PAR", fg.command(id).evacuation.phase === "par");
  for (const u of [engine, truck, rescue, brush, tender]) {
    if (fg.command(id).crews.find((r) => r.unit === u)?.par !== "accounted") fg.parBack(id, u);
  }
  check("evacuation completes after everyone PARs back", !fg.command(id).evacuation.active && fg.command(id).evacuation.phase === "complete" && fg.command(id).notAccountedCount === 0 && air().some((x) => /Evacuation complete/.test(x)));
  const rep = fg.commandReport(id);
  check("the controller after-call report has rescue time and all sections", rep.timeToRescueS > 0 && rep.text.includes("Time to rescue:") && rep.text.includes("Command transfers: 1") && rep.text.includes("Evacuation:"));

  const saved = fg.save();
  const d2 = createDispatch({ map: TEST_MAP });
  const id2 = d2.create(null, { type: "fire", address: "near" }, 1);
  const restoredSaved = { ...saved, command: saved.command.map(([k, v]) => [k === id ? id2 : k, v]) };
  const fg2 = attachFireground(d2, { saved: restoredSaved });
  const b2 = fg2.command(id2);
  check("save and resume keep commander, sectors, crews, PAR, Mayday, evacuation, rehab, safety, transfers and report", b2 && b2.commander.unit === rescue && b2.sectors.length === fg.command(id).sectors.length && b2.evacuation.phase === "complete" && b2.mayday.rescuedAt === fg.command(id).mayday.rescuedAt && b2.report.timeToRescueS === rep.timeToRescueS && b2.transfers.length === 1 && b2.safety.officer.unit === engine && b2.zones.hot.marked && b2.rehab.established);
  fg.dispose(); fg2.dispose();
}

// 8. No protected imports, no em dash in player text, and UI wiring and phone layout in source.
{
  const files = ["src/dispatch/fireground/command.js", "src/dispatch/fireground/index.js", "src/dispatch/ui/FireCommandPanel.jsx", "src/dispatch/ui/firecommand.css", "src/dispatch/ui/DispatchCenter.jsx"];
  const sources = Object.fromEntries(files.map((f) => [f, read(f)]));
  const protectedRe = /(^|\/)(physio\/|physiology\.js|ecg\.js|twelveLead|data\/drugs\.js|data\/procedures\.js)|from\s+["'][^"']*(physio|physiology|ecg|twelveLead|drugs\.js|procedures\.js)/;
  check("fireground command files import no protected physiology module", files.every((f) => !protectedRe.test(sources[f])), files.filter((f) => protectedRe.test(sources[f])).join(", "));
  check("fireground command player text has no em dash", files.every((f) => !sources[f].includes("\u2014")));
  check("the panel covers all command sections and actions", ["Zones", "Sectors", "Staging and check-in", "Crews and assignments", "Accountability and PAR", "Mayday and rapid intervention", "Evacuation and withdrawal", "Rehab", "Safety officer", "Command transfer", "After-call report", "Request PAR", "Signal evacuation", "Raise Mayday", "Clear Mayday", "Transfer command"].every((s) => sources["src/dispatch/ui/FireCommandPanel.jsx"].includes(s)));
  check("the workstation opens the fire command board and sounds the Mayday alarm", /FireCommandPanel/.test(sources["src/dispatch/ui/DispatchCenter.jsx"]) && /Fire command/.test(sources["src/dispatch/ui/DispatchCenter.jsx"]) && /fireAlarm/.test(sources["src/dispatch/ui/DispatchCenter.jsx"]) && /Mayday/.test(sources["src/dispatch/ui/DispatchCenter.jsx"]) && /AudioContext/.test(sources["src/dispatch/ui/DispatchCenter.jsx"]));
  check("the command board CSS has a single-column phone layout", /@media \(max-width: 640px\)/.test(sources["src/dispatch/ui/firecommand.css"]) && /grid-template-columns: minmax\(0, 1fr\)/.test(sources["src/dispatch/ui/firecommand.css"]));
  check("the fireground controller exports the command actions and saves command state", ["command:", "zone:", "checkIn:", "assignCrew:", "requestPar:", "parBack:", "signalEvacuation:", "withdrawCrew:", "raiseMayday:", "assignRit:", "sendRit:", "clearMayday:", "establishRehab:", "sendToRehab:", "releaseRehab:", "setSafetyOfficer:", "flagHazard:", "stopWork:", "resumeWork:", "takeCommand:", "transferCommand:", "fireAlarm", "commandReport"].every((s) => sources["src/dispatch/fireground/index.js"].includes(s)) && /command: \[\.\.\.commands\.entries\(\)\]/.test(sources["src/dispatch/fireground/index.js"]));
}

console.log(`\nFireground command: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
