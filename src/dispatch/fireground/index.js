// fireground/index.js: what fire apparatus does at a structure fire, and the work a player can do
// with special apparatus. Every engine, truck, brush truck or crash truck that goes on scene at an
// address with a recorded fire (incident/domains/fires.js) stretches a handline, fights it from its
// own tank, charges a hydrant supply, and opens its second line if the fire is still burning. Water
// goes into the shared incident state as fire.water facts; the fire itself, its growth and what
// water does to it stay in fires.js.
// Works alongside the AI crews (../radio/), which stay on scene until the fire is out.
//
// The hydrant is a real one on the kerb: the nearest of the map's hydrants (sim3d/world/hydrants.js)
// within hose reach of the fire (HYDRANT_REACH_M). With none in reach the apparatus fights from its
// tank only, runs dry, and says so on the radio.
//
// Special apparatus (roles.js, work.js, inspections.js):
//   - On scene, any fire apparatus with a role gets a work state: pump engage and discharge, tank
//     water, hose deployment and hydrant supply, aerial ladder raise, and hazmat entry with a suit
//     and air supply. Manual actions on a pumping unit take over from the automatic fire attack.
//   - At the station before the shift, inspections and pump tests are recorded per apparatus. A
//     failed result puts the apparatus out of service; a later pass puts it back.
//
// attachFireground(dispatch, { pace, saved, hydrants }) -> { step(t), status(incidentId), save(),
//   apparatus(unit), inspect(unit, checks, t), pumpTest(unit, reading, t), engagePump(unit),
//   disengagePump(unit), deployHose(unit, line), openLine(unit, line), closeLine(unit, line),
//   connectSupply(unit), raiseLadder(unit), lowerLadder(unit), donSuit(unit), airOn(unit), airOff(unit),
//   enterHazmat(unit), leaveHazmat(unit), dispose() }
//   pace multiplies every delay (below 1 hurries them), like the crews' pace.
//   hydrants: a hydrant list to use instead of the map's own (checks pass their own).
//
// [G] every delay below is a game setting.
import { APPARATUS, GPM_TO_LPS } from "./apparatus.js";
import { fireAt, stepFires } from "../../incident/domains/fires.js";
import { hydrantIndex, nearestHydrant, HYDRANT_REACH_M } from "../../sim3d/world/hydrants.js";
import { roleForKind, hasRole, resolveKind, isPumpingKind } from "./roles.js";
import {
  createWork, tickWork, workFlow, workView, engagePump as workEngagePump, disengagePump as workDisengagePump,
  deployHose as workDeployHose, openLine as workOpenLine, closeLine as workCloseLine, connectSupply as workConnectSupply,
  raiseLadder as workRaiseLadder, lowerLadder as workLowerLadder, donSuit as workDonSuit, airOn as workAirOn,
  airOff as workAirOff, enterHazmat as workEnterHazmat, leaveHazmat as workLeaveHazmat,
} from "./work.js";
import { evaluateInspection, evaluatePumpTest, apparatusReadiness } from "./inspections.js";
import {
  DEFAULT_TIMERS, ZONES, SECTOR_STATUS_LABELS, JOBS, MAYDAY_TYPES, durText,
  createCommandState, markZone, addSector, setSectorLeader, setSectorStatus,
  stageCrew, checkIn as commandCheckInPure, checkOutCrew, assignCrew as commandAssignCrewPure, crewDoTask,
  requestPar as commandRequestParPure, parBack as commandParBackPure,
  signalEvacuation as commandSignalEvacuationPure, withdrawCrew as commandWithdrawCrewPure,
  raiseMayday as commandRaiseMaydayPure, assignRit as commandAssignRitPure, sendRit as commandSendRitPure, clearMayday as commandClearMaydayPure,
  establishRehab as commandEstablishRehabPure, sendToRehab as commandSendToRehabPure, releaseRehab as commandReleaseRehabPure,
  setSafetyOfficer as commandSetSafetyOfficerPure, flagHazard as commandFlagHazardPure, clearHazard as commandClearHazardPure,
  stopWork as commandStopWorkPure, resumeWork as commandResumeWorkPure,
  takeCommand as commandTakeCommandPure, transferCommand as commandTransferCommandPure,
  stepCommand, commandBoard, afterAction,
} from "./command.js";

const FIRST_LINE_S = 30; // stretch and charge the first attack line after arrival
const SECOND_LINE_S = 20; // open the larger line once the supply is charged, if it is still burning

const lpsOf = (gpm) => gpm * GPM_TO_LPS;
const no = (reason) => ({ ok: false, reason });

/** [G] When the tank runs dry if no supply is charged: the first line's flow times its size. */
const tankDryAt = (u) => u.firstAt + u.tankL / lpsOf(APPARATUS[u.kind].lines[0].gpm);

/** One apparatus's water on the fire at t, L/s. Tank water first, hydrant water after supplyAt. */
function waterOf(u, t) {
  if (u.manual) return 0; // a player is working this pump by hand (work state below)
  if (t < u.firstAt) return 0;
  const a = APPARATUS[u.kind], first = lpsOf(a.lines[0].gpm);
  // supplyAt is null (or missing in an old save) when there is no hydrant in reach: tank only.
  const supplyAt = u.supplyAt ?? Infinity;
  if (t < supplyAt) return t < tankDryAt(u) ? first : 0;
  const second = u.second && a.lines[1] && t >= u.secondAt ? lpsOf(a.lines[1].gpm) : 0;
  return first + second;
}

export function attachFireground(dispatch, { pace = 1, saved = null, hydrants = null, commandTimers = {} } = {}) {
  const commits = new Map(); // unit id -> what that apparatus is doing at the fire
  const waterOn = new Map(); // incident id -> when water first went on the fire
  const works = new Map(); // unit id -> { incident, work, lastT } for special apparatus on scene
  const checks = new Map(); // unit id -> { inspection, pumpTest } recorded at the station
  const outByCheck = new Set(); // units kept out of service by a failed check
  const commands = new Map(); // incident id -> fireground command state (command.js)
  const timers = { ...DEFAULT_TIMERS, ...commandTimers };
  let now = saved?.now ?? dispatch.time;
  // The map's hydrants, made the first time an apparatus needs one.
  let supply = hydrants;
  const hydrantList = () => (supply ??= hydrantIndex(dispatch.map));

  const firesAt = (address) => Object.values(dispatch.incident.read("fire").byId).filter((f) => f.at === address);

  function commit(unit, kind, incident, address, at) {
    const a = APPARATUS[kind];
    const place = address != null ? dispatch.placeOf(address) : null;
    const found = place ? nearestHydrant(hydrantList(), place, HYDRANT_REACH_M) : null;
    const hydrant = found ? { x: found.hydrant.x, y: found.hydrant.y, distM: Math.round(found.distM * 10) / 10, road: found.hydrant.road } : null;
    commits.set(unit, {
      unit, kind, incident, at, tankL: a.tankL, hydrant,
      firstAt: at + FIRST_LINE_S * pace,
      // A hydrant inside hose reach is charged after this apparatus's supply time. With none, null:
      // the tank is all the water there is (null, not Infinity, so a JSON save keeps its meaning).
      supplyAt: hydrant ? at + a.supplyS * pace : null,
      secondAt: at + (a.supplyS + SECOND_LINE_S) * pace,
      second: false, drySaid: false,
    });
  }

  // A pumping apparatus going on scene at an address with a fire joins the fireground.
  const off = dispatch.on("unit.status", (e) => {
    if (e.fact.status !== "onscene") return;
    const view = dispatch.unit(e.fact.id);
    if (!view || view.agency !== "fire" || !view.incident) return;
    if (APPARATUS[view.kind] && !commits.has(view.id)) {
      const call = dispatch.incidentById(view.incident);
      if (call?.address && firesAt(call.address).length) commit(view.id, view.kind, call.id, call.address, e.t);
    }
  });
  // Every fire apparatus with a role gets a work state for the player's manual actions.
  const offWork = dispatch.on("unit.status", (e) => {
    if (e.fact.status !== "onscene") return;
    const view = dispatch.unit(e.fact.id);
    if (!view || view.agency !== "fire" || !view.incident) return;
    if (hasRole(view.kind) && !works.has(view.id)) {
      works.set(view.id, { incident: view.incident, work: createWork(view.kind), lastT: e.t });
    }
  });

  // Fireground command (command.js): arriving fire crews report to staging, and leaving crews are
  // taken off the command board. The board and its actions are exposed on the controller below.
  const sayAt = (from, incident, text, kind = "status") => dispatch.radio({ from, to: from === "dispatch" ? "all" : "dispatch", kind, incident, text }, now);
  function ensureCommand(incidentId, t = now) {
    const inc = dispatch.incidentById(incidentId);
    if (!inc) return null;
    let st = commands.get(incidentId);
    if (!st) {
      const fires = inc.address ? firesAt(inc.address) : [];
      const place = inc.address ? dispatch.placeOf(inc.address) : null;
      const floors = Math.max(1, ...fires.map((f) => f.floors ?? 1), place?.floors ?? 1);
      st = createCommandState(incidentId, { t, floors, timers });
      commands.set(incidentId, st);
    }
    return st;
  }
  const offCommand = dispatch.on("unit.status", (e) => {
    const { id, status } = e.fact;
    const view = dispatch.unit(id);
    if (!view || view.agency !== "fire") return;
    if (status === "onscene") {
      const incidentId = view.incident;
      if (!incidentId) return;
      const inc = dispatch.incidentById(incidentId);
      if (!inc) return;
      const isFire = inc.type === "fire" || (inc.address && firesAt(inc.address).length > 0);
      if (!isFire && !commands.has(incidentId)) return;
      const st = ensureCommand(incidentId, e.t);
      if (!st) return;
      if (!st.crews[id] || st.crews[id].leftAt) {
        stageCrew(st, { unit: id, callsign: view.callsign, names: (view.personnel ?? []).map((p) => p.name) }, e.t);
        dispatch.radio({ from: id, to: "dispatch", kind: "status", incident: incidentId, text: `${view.callsign} on scene, reporting to staging.` }, e.t);
      }
      return;
    }
    if (status === "clear" || status === "available" || status === "unavailable") {
      for (const [incidentId, st] of commands) {
        if (!st.crews[id] || st.crews[id].leftAt) continue;
        if (view.incident && view.incident !== incidentId) continue;
        checkOutCrew(st, id, e.t);
      }
    }
  });

  // ---- Work on scene ----
  const say = (unit, incident, kind, text) => dispatch.radio({ from: unit, kind, incident, text }, now);
  const onScene = (unit) => {
    const e = works.get(unit);
    const v = dispatch.unit(unit);
    if (!e || !v || v.status !== "onscene" || v.incident !== e.incident) return null;
    return e;
  };
  // A manual action on a pumping unit takes over its water from the automatic attack.
  const takeOver = (unit) => { const c = commits.get(unit); if (c) c.manual = true; };

  function actOn(unit, fn, message) {
    const e = onScene(unit);
    if (!e) return no("That apparatus is not on scene.");
    const r = fn(e.work);
    if (!r.ok) return r;
    if (message) say(unit, e.incident, "status", typeof message === "function" ? message(r) : message);
    return r;
  }

  const engagePump = (unit) => { takeOver(unit); return actOn(unit, workEngagePump, "Pump engaged."); };
  const disengagePump = (unit) => { takeOver(unit); return actOn(unit, workDisengagePump, "Pump disengaged."); };
  const deployHose = (unit, index = 0) => { takeOver(unit); return actOn(unit, (w) => workDeployHose(w, index), (r) => `${r.line.name}: stretching.`); };
  const openLine = (unit, index = 0) => { takeOver(unit); return actOn(unit, (w) => workOpenLine(w, index), (r) => `${r.line.name} open.`); };
  const closeLine = (unit, index = 0) => { takeOver(unit); return actOn(unit, (w) => workCloseLine(w, index), (r) => `${r.line.name} shut down.`); };
  const raiseLadder = (unit) => actOn(unit, workRaiseLadder, "Raising the aerial.");
  const lowerLadder = (unit) => actOn(unit, workLowerLadder, "Aerial coming down.");
  const donSuit = (unit) => actOn(unit, workDonSuit, "Donning a chemical suit.");
  const airOn = (unit) => actOn(unit, workAirOn, "Air supply on.");
  const airOff = (unit) => actOn(unit, workAirOff, "Air supply off.");
  const enterHazmat = (unit) => actOn(unit, workEnterHazmat, "Entering the hot zone in suit and air.");
  const leaveHazmat = (unit) => actOn(unit, workLeaveHazmat, "Out of the hot zone.");

  /** Connect this apparatus to the nearest hydrant in reach of the incident address. */
  function connectSupply(unit) {
    const e = onScene(unit);
    if (!e) return no("That apparatus is not on scene.");
    const call = dispatch.incidentById(e.incident);
    const place = call?.address != null ? dispatch.placeOf(call.address) : null;
    const found = place ? nearestHydrant(hydrantList(), place, HYDRANT_REACH_M) : null;
    if (!found) return no("No hydrant is in hose reach of this scene.");
    const r = workConnectSupply(e.work);
    if (!r.ok) return r;
    takeOver(unit);
    const c = commits.get(unit);
    if (c && !c.hydrant) c.hydrant = { x: found.hydrant.x, y: found.hydrant.y, distM: Math.round(found.distM * 10) / 10, road: found.hydrant.road };
    e.work.supply.said = false;
    say(unit, e.incident, "status", `Connecting to the hydrant at ${found.hydrant.road}.`);
    return r;
  }

  function stepWork(t) {
    for (const [id, e] of works) {
      if (dispatch.unit(id)?.incident !== e.incident) { works.delete(id); continue; }
      const dt = Math.max(0, t - (e.lastT ?? t));
      e.lastT = t;
      const w = e.work;
      const wasAirOn = w.hazmat.airOn;
      tickWork(w, dt);
      if (w.supply.charged && !w.supply.said) { w.supply.said = true; say(id, e.incident, "status", "Hydrant supply charged."); }
      if (w.ladder.raised && !w.ladder.said) { w.ladder.said = true; say(id, e.incident, "status", `Aerial ladder at working angle, ${Math.round(w.ladder.angleDeg)} degrees.`); }
      if (wasAirOn && !w.hazmat.airOn && w.hazmat.airFraction <= 0) say(id, e.incident, "status", "Air supply is out. The crew is coming out.");
    }
  }

  const manualLps = (incident) => {
    let lps = 0;
    for (const [id, e] of works) if (e.incident === incident && dispatch.unit(id)?.incident === incident) lps += workFlow(e.work);
    return lps;
  };
  const manualUnit = (incident) => {
    for (const [id, e] of works) if (e.incident === incident && workFlow(e.work) > 0) return id;
    return null;
  };

  function step(t) {
    now = Math.max(now, t);
    // Fireground command timers: PAR on its timer, PAR overdue, rehab rotation, RIT rescue.
    for (const [incidentId, st] of commands) {
      for (const ev of stepCommand(st, now)) {
        if (ev.type === "parRequested") {
          sayAt(st.commander?.unit ?? "dispatch", incidentId, ev.auto ? "Scheduled PAR requested. All crews report." : "PAR requested. All crews report.");
        } else if (ev.type === "parOverdue") {
          sayAt(st.commander?.unit ?? "dispatch", incidentId, `PAR overdue. Not accounted for: ${ev.callsigns.join(", ")}.`);
        } else if (ev.type === "rehabReady") {
          sayAt(ev.unit, incidentId, `${ev.callsign} is ready to leave rehab.`);
        } else if (ev.type === "maydayRescued") {
          sayAt(st.mayday.rit ?? "dispatch", incidentId, `Mayday: ${ev.callsign} rescued by rapid intervention crew. Time to rescue ${durText(ev.rescueS)}.`, "mayday");
          if (ev.evacuationComplete) sayAt("dispatch", incidentId, "Evacuation complete. All personnel accounted for.");
        }
      }
    }
    // A unit that is no longer on its incident takes its water with it.
    for (const [id, u] of commits) if (dispatch.unit(id)?.incident !== u.incident) commits.delete(id);
    stepWork(now);

    const byIncident = new Map();
    for (const u of commits.values()) (byIncident.get(u.incident) ?? byIncident.set(u.incident, []).get(u.incident)).push(u);
    // An incident can have manual apparatus water with no automatic commit (for example a tender).
    for (const e of works.values()) if (!byIncident.has(e.incident) && manualLps(e.incident) > 0) byIncident.set(e.incident, []);
    // A fire we had water on that now has no apparatus left on scene: the line is shut down.
    for (const id of waterOn.keys()) {
      if (byIncident.has(id)) continue;
      const call = dispatch.incidentById(id);
      for (const f of call?.address ? firesAt(call.address) : []) dispatch.incident.post("fire.water", { id: f.id, lps: 0, t: now }, now);
    }
    for (const [id, list] of byIncident) {
      const call = dispatch.incidentById(id);
      const fires = call?.address ? firesAt(call.address).filter((f) => !f.out) : [];
      if (!fires.length) continue;
      const burning = fires.some((f) => fireAt(f, now).floors.length > 0);
      // A second line is only worth opening while there is still fire to put it on. (A change in
      // flow restarts the 60 s sweep-in of fire.water, so the crews do not open it needlessly.)
      for (const u of list) {
        // Without a hydrant supply (supplyAt null) there is no water for a second line either.
        if (!u.second && APPARATUS[u.kind].lines[1] && u.supplyAt != null && now >= u.secondAt && burning) u.second = true;
      }
      const auto = list.reduce((s, u) => s + waterOf(u, now), 0);
      const hand = manualLps(id);
      const lps = auto + hand;
      for (const f of fires) dispatch.incident.post("fire.water", { id: f.id, lps, t: now }, now);
      // No hydrant in reach: an engine that has pumped its tank dry says so, once.
      for (const u of list) {
        if (u.manual || u.supplyAt != null || u.drySaid || now < tankDryAt(u)) continue;
        u.drySaid = true;
        dispatch.radio({ from: u.unit, kind: "status", incident: id, text: "Tank is dry and no hydrant is in reach. We are out of water." }, now);
      }
      if (lps > 0 && !waterOn.has(id)) {
        waterOn.set(id, now);
        const first = list.slice().sort((a, b) => a.at - b.at || (a.unit < b.unit ? -1 : 1))[0];
        const from = first?.unit ?? manualUnit(id);
        if (from) dispatch.radio({ from, kind: "status", incident: id, text: "Water on the fire." }, now);
      }
    }
    // Fires grow, spread and go out by the clock even when nobody is on scene yet.
    if (Object.keys(dispatch.incident.read("fire").byId).length) stepFires(dispatch.incident, now);
  }

  /**
   * What the fireground is doing at an incident: total L/s, the units, when water went on, and for
   * each unit the hydrant it took (null when none was in reach) and when its supply is charged
   * (null when it stays on the tank). `apparatus` lists the manual work states on scene.
   */
  function status(incidentId) {
    const call = dispatch.incidentById(incidentId);
    const fires = call?.address ? firesAt(call.address) : [];
    const units = [...commits.values()].filter((u) => u.incident === incidentId).map((u) => ({
      unit: u.unit, kind: u.kind, at: u.at, lps: waterOf(u, now), hydrantAt: u.supplyAt, secondAt: u.second ? u.secondAt : null,
      hydrant: u.hydrant ?? null, manual: !!u.manual,
    }));
    const apparatus = [...works.entries()].filter(([id, e]) => e.incident === incidentId && dispatch.unit(id)?.incident === incidentId)
      .map(([id, e]) => ({ unit: id, kind: e.work.kind, role: roleForKind(e.work.kind)?.role ?? e.work.kind, ...workView(e.work) }));
    return {
      lps: units.reduce((s, u) => s + u.lps, 0) + manualLps(incidentId),
      waterOnAt: waterOn.get(incidentId) ?? null,
      burning: fires.some((f) => !f.out && fireAt(f, now).floors.length > 0),
      units,
      apparatus,
    };
  }

  // ---- Fireground command ----
  const commandBoardFor = (incidentId) => {
    const st = ensureCommand(incidentId, now);
    return st ? commandBoard(st, now) : null;
  };
  const commandIncidents = () => [...commands.keys()];
  function commandZone(incidentId, zoneKey, marked = true) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = markZone(st, zoneKey, marked, now);
    if (r.ok) sayAt("dispatch", incidentId, marked ? `${ZONES[zoneKey].label} marked.` : `${ZONES[zoneKey].label} unmarked.`);
    return r;
  }
  function commandAddSector(incidentId, data = {}) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = addSector(st, data, now);
    if (r.ok) sayAt("dispatch", incidentId, `${r.sector.name} added.`);
    return r;
  }
  function commandSectorLeader(incidentId, sectorId, unit = null) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    let crew = null;
    if (unit) {
      crew = st.crews[unit];
      if (!crew || crew.leftAt) return no("That crew is not on the incident.");
      if (crew.checkIn !== "checked-in") return no("Check the crew in before making it a sector leader.");
    }
    const r = setSectorLeader(st, sectorId, crew ? { unit: crew.unit, callsign: crew.callsign } : null, now);
    if (r.ok) sayAt("dispatch", incidentId, crew ? `${crew.callsign} is ${r.sector.name} leader.` : `${r.sector.name} has no leader.`);
    return r;
  }
  function commandSectorStatus(incidentId, sectorId, status) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = setSectorStatus(st, sectorId, status, now);
    if (r.ok) sayAt("dispatch", incidentId, `${r.sector.name}: ${SECTOR_STATUS_LABELS[status]}.`);
    return r;
  }
  function commandCheckIn(incidentId, unit) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandCheckInPure(st, unit, now);
    if (!r.ok) return r;
    sayAt(unit, incidentId, `${r.crew.callsign} checked in.`);
    if (r.tookCommand) sayAt("dispatch", incidentId, `${r.commander.callsign} is incident commander.`);
    return r;
  }
  function commandAssignCrew(incidentId, unit, job, sectorId = null) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandAssignCrewPure(st, unit, job, sectorId, now);
    if (!r.ok) return r;
    const sector = r.crew.sector ? st.sectors.find((s) => s.id === r.crew.sector) : null;
    sayAt("dispatch", incidentId, r.job ? `${r.crew.callsign} assigned to ${JOBS[r.job].label}${sector ? ` at ${sector.name}` : ""}.` : `${r.crew.callsign} is available for assignment.`);
    return r;
  }
  function commandTask(incidentId, unit, task) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    return crewDoTask(st, unit, task, now);
  }
  function commandRequestPar(incidentId, { by = null } = {}) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandRequestParPure(st, { by: by ?? st.commander?.callsign ?? null, auto: false }, now);
    if (r.ok) sayAt(st.commander?.unit ?? "dispatch", incidentId, "PAR requested. All crews report.");
    return r;
  }
  function commandParBack(incidentId, unit) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandParBackPure(st, unit, now);
    if (!r.ok) return r;
    sayAt(unit, incidentId, `PAR: ${r.crew.callsign} accounted for.`);
    if (r.completed) sayAt(st.commander?.unit ?? "dispatch", incidentId, "PAR complete. All personnel accounted for.");
    if (r.evacuationComplete) sayAt("dispatch", incidentId, "Evacuation complete. All personnel accounted for.");
    return r;
  }
  function commandSignalEvacuation(incidentId) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandSignalEvacuationPure(st, now);
    if (r.ok) sayAt("dispatch", incidentId, "Evacuation signal. All crews withdraw from the zones and PAR.", "evacuation");
    return r;
  }
  function commandWithdrawCrew(incidentId, unit) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandWithdrawCrewPure(st, unit, now);
    if (!r.ok) return r;
    sayAt(unit, incidentId, `${r.crew.callsign} withdrawing from the zone.`);
    if (r.allWithdrawn) sayAt("dispatch", incidentId, "All crews withdrawn. PAR.");
    if (r.evacuationComplete) sayAt("dispatch", incidentId, "Evacuation complete. All personnel accounted for.");
    return r;
  }
  function commandRaiseMayday(incidentId, unit, { location = "", type = MAYDAY_TYPES[0] } = {}) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandRaiseMaydayPure(st, { unit, location, type }, now);
    if (r.ok) sayAt(unit, incidentId, `Mayday, Mayday, Mayday. ${st.crews[unit].callsign}, ${st.mayday.location}. ${st.mayday.type}.`, "mayday");
    return r;
  }
  function commandAssignRit(incidentId, unit) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandAssignRitPure(st, unit, now);
    if (r.ok) sayAt("dispatch", incidentId, `${r.crew.callsign} assigned as rapid intervention crew.`, "mayday");
    return r;
  }
  function commandSendRit(incidentId) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandSendRitPure(st, now);
    if (!r.ok) return r;
    const rit = st.mayday.rit;
    if (rit) sayAt(rit, incidentId, `${st.mayday.ritCallsign} responding to the Mayday.`, "mayday");
    else sayAt("dispatch", incidentId, "Rapid intervention crew deployed.", "mayday");
    return r;
  }
  function commandClearMayday(incidentId) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandClearMaydayPure(st, now);
    if (!r.ok) return r;
    sayAt(st.commander?.unit ?? "dispatch", incidentId, `Mayday cleared. ${st.mayday.resolution}. Time to rescue ${durText(st.mayday.rescueS)}.`, "mayday");
    return r;
  }
  function commandEstablishRehab(incidentId) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandEstablishRehabPure(st, now);
    if (r.ok) sayAt("dispatch", incidentId, "Rehab sector open.");
    return r;
  }
  function commandSendToRehab(incidentId, unit) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandSendToRehabPure(st, unit, now);
    if (r.ok) sayAt(unit, incidentId, `${r.crew.callsign} entering rehab.`);
    return r;
  }
  function commandReleaseRehab(incidentId, unit) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandReleaseRehabPure(st, unit, now);
    if (r.ok) sayAt(unit, incidentId, `${r.crew.callsign} released from rehab.`);
    return r;
  }
  function commandSetSafetyOfficer(incidentId, unit = null) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const crew = unit ? st.crews[unit] : null;
    if (unit && !crew) return no("That crew is not on the incident.");
    const r = commandSetSafetyOfficerPure(st, crew, now);
    if (r.ok) sayAt(crew?.unit ?? "dispatch", incidentId, crew ? `${crew.callsign} is safety officer.` : "Safety officer cleared.");
    return r;
  }
  function commandFlagHazard(incidentId, text, { sector = null } = {}) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandFlagHazardPure(st, text, now, { sector });
    if (r.ok) sayAt(st.safety.officer?.unit ?? "dispatch", incidentId, `Safety hazard: ${r.hazard.text}.`);
    return r;
  }
  function commandClearHazard(incidentId, id) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandClearHazardPure(st, id, now);
    if (r.ok) sayAt(st.safety.officer?.unit ?? "dispatch", incidentId, `Hazard ${id} cleared.`);
    return r;
  }
  function commandStopWork(incidentId, reason) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandStopWorkPure(st, reason, now);
    if (r.ok) sayAt(st.safety.officer?.unit ?? "dispatch", incidentId, `Stop work: ${r.stopWork.reason}.`, "safety");
    return r;
  }
  function commandResumeWork(incidentId) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const r = commandResumeWorkPure(st, now);
    if (r.ok) sayAt(st.safety.officer?.unit ?? "dispatch", incidentId, "Work resumed.");
    return r;
  }
  function commandTakeCommand(incidentId, unit) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const crew = st.crews[unit];
    if (!crew) return no("That crew is not on the incident.");
    const r = commandTakeCommandPure(st, crew, now);
    if (r.ok) sayAt(unit, incidentId, `${crew.callsign} is assuming command.`, "command");
    return r;
  }
  function commandTransferCommand(incidentId, unit) {
    const st = ensureCommand(incidentId, now);
    if (!st) return no("No such incident.");
    const crew = st.crews[unit];
    if (!crew) return no("That crew is not on the incident.");
    const r = commandTransferCommandPure(st, crew, now);
    if (r.ok) sayAt(r.from.unit, incidentId, r.text, "command");
    return r;
  }
  const commandReport = (incidentId) => {
    const st = ensureCommand(incidentId, now);
    return st ? afterAction(st, now) : null;
  };
  const fireAlarm = () => {
    for (const st of commands.values()) {
      if (st.mayday.active) {
        return { incidentId: st.incidentId, unit: st.mayday.unit, callsign: st.mayday.callsign, location: st.mayday.location, type: st.mayday.type, at: st.mayday.at };
      }
    }
    return null;
  };

  // ---- Inspections and pump tests at the station ----
  const atStation = (unit) => {
    const u = dispatch.unit(unit);
    return !!u && !u.incident && u.at === u.home;
  };

  /** Apply a recorded check result to the unit's service status and say so on the radio. */
  function applyReadiness(unit, t, what) {
    const u = dispatch.unit(unit);
    const readiness = apparatusReadiness(u.kind, checks.get(unit) ?? null);
    if (!readiness.ready) {
      if (dispatch.outOfService(unit, t)) outByCheck.add(unit);
    } else if (outByCheck.has(unit)) {
      if (dispatch.inService(unit, t)) outByCheck.delete(unit);
    }
    const text = `${what} ${readiness.ready ? "Ready for service." : `Out of service. ${readiness.reasons.join(" ")}`}`;
    dispatch.radio({ from: unit, kind: "status", text }, t);
    return { ok: true, ...readiness, detail: what };
  }

  /** Record a station inspection. checks: { itemId: true | false }. */
  function inspect(unit, checksIn = {}, t = now) {
    const u = dispatch.unit(unit);
    if (!u || !hasRole(u.kind)) return no("That unit is not a fire apparatus.");
    if (!atStation(unit)) return no("Inspections are done at the station, before the shift.");
    const result = evaluateInspection(u.kind, checksIn);
    const rec = checks.get(unit) ?? {};
    rec.inspection = { checks: { ...checksIn }, pass: result.pass, failed: result.failed, missing: result.missing, at: t };
    checks.set(unit, rec);
    const what = result.pass ? "Inspection passed." : `Inspection failed: ${result.failed.length ? result.failed.join(", ") : "items not checked"}.`;
    return applyReadiness(unit, t, what);
  }

  /** Record a pump test reading: { pressurePsi, flowGpm, durationMin, leakMlMin }. */
  function pumpTest(unit, reading = {}, t = now) {
    const u = dispatch.unit(unit);
    if (!u || !hasRole(u.kind)) return no("That unit is not a fire apparatus.");
    if (!isPumpingKind(resolveKind(u.kind))) return no("That apparatus has no pump to test.");
    if (!atStation(unit)) return no("Pump tests are done at the station, before the shift.");
    const result = evaluatePumpTest(u.kind, reading);
    const rec = checks.get(unit) ?? {};
    rec.pumpTest = { reading: { ...reading }, pass: result.pass, reasons: result.reasons, at: t };
    checks.set(unit, rec);
    const what = result.pass ? "Pump test passed." : `Pump test failed: ${result.reasons.join(" ")}`;
    return applyReadiness(unit, t, what);
  }

  /** Role, capacity, readiness and on-scene work for a fire apparatus, or null for another unit. */
  function apparatus(unit) {
    const u = dispatch.unit(unit);
    const role = u ? roleForKind(u.kind) : null;
    if (!role) return null;
    const rec = checks.get(unit) ?? null;
    const readiness = apparatusReadiness(u.kind, rec);
    const e = works.get(unit);
    return {
      unit, kind: u.kind, role: role.role, short: role.short, seats: role.seats, capacity: role.capacity, jobs: role.jobs,
      pumping: isPumpingKind(resolveKind(u.kind)),
      readiness, inspection: rec?.inspection ?? null, pumpTest: rec?.pumpTest ?? null,
      work: e ? { incident: e.incident, ...workView(e.work) } : null,
    };
  }

  if (saved) {
    for (const u of saved.commits ?? []) commits.set(u.unit, structuredClone(u));
    for (const [k, v] of saved.waterOn ?? []) waterOn.set(k, v);
    for (const e of saved.works ?? []) works.set(e.unit, structuredClone({ incident: e.incident, work: e.work, lastT: e.lastT ?? saved.now ?? 0 }));
    for (const [k, v] of saved.checks ?? []) checks.set(k, structuredClone(v));
    for (const id of saved.outByCheck ?? []) outByCheck.add(id);
    for (const [id, st] of saved.command ?? []) {
      const copy = structuredClone(st);
      copy.timers = { ...DEFAULT_TIMERS, ...(copy.timers ?? {}) };
      commands.set(id, copy);
    }
  }
  const save = () => structuredClone({
    now, commits: [...commits.values()], waterOn: [...waterOn],
    works: [...works.entries()].map(([unit, e]) => ({ unit, incident: e.incident, work: e.work, lastT: e.lastT })),
    checks: [...checks.entries()], outByCheck: [...outByCheck], command: [...commands.entries()],
  });

  return {
    step, status, save,
    apparatus, inspect, pumpTest,
    engagePump, disengagePump, deployHose, openLine, closeLine, connectSupply,
    raiseLadder, lowerLadder, donSuit, airOn, airOff, enterHazmat, leaveHazmat,
    // Fireground command board and actions (command.js).
    command: commandBoardFor, commandIncidents, commandReport, fireAlarm,
    zone: commandZone, addSector: commandAddSector, sectorLeader: commandSectorLeader, sectorStatus: commandSectorStatus,
    checkIn: commandCheckIn, assignCrew: commandAssignCrew, crewTask: commandTask,
    requestPar: commandRequestPar, parBack: commandParBack,
    signalEvacuation: commandSignalEvacuation, withdrawCrew: commandWithdrawCrew,
    raiseMayday: commandRaiseMayday, assignRit: commandAssignRit, sendRit: commandSendRit, clearMayday: commandClearMayday,
    establishRehab: commandEstablishRehab, sendToRehab: commandSendToRehab, releaseRehab: commandReleaseRehab,
    setSafetyOfficer: commandSetSafetyOfficer, flagHazard: commandFlagHazard, clearHazard: commandClearHazard,
    stopWork: commandStopWork, resumeWork: commandResumeWork,
    takeCommand: commandTakeCommand, transferCommand: commandTransferCommand,
    dispose() {
      off(); offWork(); offCommand();
      commits.clear(); waterOn.clear(); works.clear(); checks.clear(); outByCheck.clear(); commands.clear();
    },
  };
}
