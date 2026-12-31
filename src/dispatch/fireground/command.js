// command.js: fireground command, crews, staging, accountability, Mayday, evacuation, rehab,
// safety and command transfer. Pure state and plain functions: no dispatch, no DOM, no clock of
// its own. The caller passes sim time t (seconds from the incident start) to every change and
// calls stepCommand(state, t) as the shift runs.
//
// [G] every timer below is a game setting unless marked [A]. The zones, sectors, crew jobs,
// paragraphs and PAR wording follow the usual US fireground command model. No medical procedure
// or patient state is read or changed here.

export const ZONES = {
  hot: { label: "Hot zone", note: "Immediately dangerous area. Protected attack and search crews only." },
  warm: { label: "Warm zone", note: "Decontamination and support area behind the hot zone." },
  cold: { label: "Cold zone", note: "Staging, command, rehab and apparatus area." },
};
export const ZONE_KEYS = ["hot", "warm", "cold"];

export const SIDE_KEYS = ["A", "B", "C", "D"];
export const SECTOR_STATUSES = ["unassigned", "assigned", "working", "clear", "evacuated"];
export const SECTOR_STATUS_LABELS = {
  unassigned: "Unassigned", assigned: "Leader assigned", working: "Working", clear: "Clear", evacuated: "Evacuated",
};

export const JOBS = {
  attack: { label: "Attack", tasks: ["fire attack", "hose deployment", "pump operation"], zone: "hot" },
  search: { label: "Search", tasks: ["search", "patient removal", "aerial rescue"], zone: "hot" },
  ventilation: { label: "Ventilation", tasks: ["ventilation"], zone: "warm" },
  exposure: { label: "Exposure protection", tasks: ["exposure protection"], zone: "warm" },
  water: { label: "Water supply", tasks: ["water supply", "water shuttle", "tank refill"], zone: "cold" },
};
export const JOB_KEYS = Object.keys(JOBS);

export const MAYDAY_TYPES = [
  "Lost or disoriented", "Trapped or pinned", "Low air", "Fall or injury", "Structural collapse", "Fire involvement",
];
export const MAYDAY_RESOLUTIONS = ["Rescued by rapid intervention crew"];

// [G] PAR every 5 min with 60 s to answer; RIT rescue takes 90 s; rehab rotation 10 min.
export const DEFAULT_TIMERS = { parTimerS: 300, parDueS: 60, ritRescueS: 90, rehabS: 600 };

const no = (reason) => ({ ok: false, reason });
const ok = (extra = {}) => ({ ok: true, ...extra });
const pad2 = (n) => String(n).padStart(2, "0");
export const durText = (s) => {
  const n = Math.max(0, Math.floor(Number(s) || 0));
  return `${Math.floor(n / 60)}:${pad2(n % 60)}`;
};
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "sector";

export function defaultSectors(floors = 1) {
  const list = SIDE_KEYS.map((k) => ({
    id: `side-${k.toLowerCase()}`, name: `Sector ${k}`, kind: "side", floor: null,
    leader: null, leaderCallsign: null, status: "unassigned", updatedAt: null,
  }));
  const top = Math.max(1, Math.floor(Number(floors) || 1));
  for (let floor = 2; floor <= top; floor++) {
    list.push({
      id: `division-${floor}`, name: `Division ${floor}`, kind: "division", floor,
      leader: null, leaderCallsign: null, status: "unassigned", updatedAt: null,
    });
  }
  return list;
}

export function createCommandState(incidentId, { t = 0, floors = 1, timers = {} } = {}) {
  const tt = { ...DEFAULT_TIMERS, ...timers };
  return {
    incidentId, createdAt: t, updatedAt: t,
    zones: Object.fromEntries(ZONE_KEYS.map((k) => [k, { marked: false, markedAt: null, note: "" }])),
    sectors: defaultSectors(floors),
    crews: {},
    commander: null,
    staging: { active: true },
    par: {
      active: false, requestedAt: null, dueAt: null, completedAt: null, overdue: false,
      by: null, auto: false, nextAt: t + tt.parTimerS,
    },
    mayday: {
      active: false, alarm: false, at: null, unit: null, callsign: null, location: null, type: null,
      rit: null, ritCallsign: null, ritAssignedAt: null, ritDispatchedAt: null, rescueDueAt: null,
      rescuedAt: null, clearedAt: null, resolution: null, rescueS: null, clearS: null, history: [],
    },
    evacuation: { active: false, signaledAt: null, phase: "none", parCompletedAt: null, completedAt: null },
    rehab: { established: false, sectorId: "rehab", rotationS: tt.rehabS, establishedAt: null },
    safety: { officer: null, hazards: [], nextHazardId: 1, stopWork: { active: false, reason: "", at: null, by: null }, stops: [] },
    transfers: [],
    timers: tt,
  };
}

const touch = (state, t) => { state.updatedAt = t; };
const sectorOf = (state, idOrName) => state.sectors.find((s) => s.id === idOrName || s.name === idOrName) ?? null;
const officerOf = (crew) => ({ unit: crew.unit, callsign: crew.callsign, name: crew.names?.[0] ?? crew.callsign });
const activeCrews = (state) => Object.values(state.crews).filter((c) => !c.leftAt);
const checkedInCrews = (state) => activeCrews(state).filter((c) => c.checkIn === "checked-in");

// ---- Zones and sectors ----
export function markZone(state, zone, marked, t, note = null) {
  if (!ZONE_KEYS.includes(zone)) return no(`unknown zone: ${zone}`);
  const z = state.zones[zone];
  z.marked = !!marked;
  z.markedAt = marked ? t : null;
  if (note != null) z.note = String(note);
  touch(state, t);
  return ok({ zone });
}

export function addSector(state, { name, kind = "custom", floor = null } = {}, t = 0) {
  const label = String(name ?? "").trim();
  if (!label) return no("Give the sector a name.");
  let id = slug(label);
  if (state.sectors.some((s) => s.id === id || s.name.toLowerCase() === label.toLowerCase())) return no("That sector already exists.");
  state.sectors.push({ id, name: label, kind, floor, leader: null, leaderCallsign: null, status: "unassigned", updatedAt: t });
  touch(state, t);
  return ok({ sector: state.sectors[state.sectors.length - 1] });
}

export function setSectorLeader(state, sectorId, leader, t) {
  const sector = sectorOf(state, sectorId);
  if (!sector) return no("No such sector.");
  sector.leader = leader?.unit ?? null;
  sector.leaderCallsign = leader?.callsign ?? null;
  if (leader && sector.status === "unassigned") sector.status = "assigned";
  if (!leader && sector.status === "assigned") sector.status = "unassigned";
  sector.updatedAt = t;
  touch(state, t);
  return ok({ sector });
}

export function setSectorStatus(state, sectorId, status, t) {
  const sector = sectorOf(state, sectorId);
  if (!sector) return no("No such sector.");
  if (!SECTOR_STATUSES.includes(status)) return no(`unknown sector status: ${status}`);
  sector.status = status;
  sector.updatedAt = t;
  touch(state, t);
  return ok({ sector });
}

// ---- Crews, staging and check-in ----
export function stageCrew(state, { unit, callsign, names = [] }, t) {
  const old = state.crews[unit];
  if (old && !old.leftAt && old.checkIn !== "left") {
    return ok({ crew: old, already: true });
  }
  const crew = {
    unit, callsign: callsign ?? unit, names: [...names], job: null, jobAt: null, sector: null,
    checkIn: "staged", stagedAt: t, checkInAt: null, par: "accounted", parAt: t,
    withdrawnAt: null, leftAt: null, rit: false, lastTask: null, lastTaskAt: null,
    rehab: { state: "none", since: null, readyAt: null, releasedAt: null, cycles: old?.rehab?.cycles ?? 0 },
  };
  state.crews[unit] = crew;
  touch(state, t);
  return ok({ crew });
}

export function checkIn(state, unit, t) {
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew has not reported to staging.");
  if (crew.checkIn === "checked-in") return no("That crew is already checked in.");
  if (crew.checkIn !== "staged") return no("That crew is not at staging.");
  crew.checkIn = "checked-in";
  crew.checkInAt = t;
  crew.par = "accounted";
  crew.parAt = t;
  const tookCommand = !state.commander;
  if (tookCommand) state.commander = officerOf(crew);
  touch(state, t);
  return ok({ crew, tookCommand, commander: state.commander });
}

export function checkOutCrew(state, unit, t) {
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  crew.leftAt = t;
  crew.job = null;
  crew.sector = null;
  crew.rit = false;
  crew.rehab = { ...crew.rehab, state: "none" };
  touch(state, t);
  return ok({ crew });
}

// ---- Crew jobs ----
export function assignCrew(state, unit, job, sectorId = null, t = 0) {
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  if (crew.checkIn !== "checked-in") return no("Check the crew in before assigning a job.");
  if (state.safety.stopWork.active) return no("Work is stopped by the safety officer.");
  if (crew.rehab.state === "in" || crew.rehab.state === "ready") return no("Release the crew from rehab first.");
  if (job != null && job !== "" && !JOB_KEYS.includes(job)) return no(`unknown crew job: ${job}`);
  if (sectorId) {
    const sector = sectorOf(state, sectorId);
    if (!sector) return no("No such sector.");
    if (!job) return no("Assign a job before picking a sector.");
    sectorId = sector.id;
  } else sectorId = null;
  const next = job || null;
  const previous = crew.job;
  crew.job = next;
  crew.jobAt = next ? t : null;
  crew.sector = sectorId;
  if (crew.rit && next) crew.rit = false;
  if (next && sectorId) {
    const sector = sectorOf(state, sectorId);
    if (sector.status === "unassigned" || sector.status === "assigned") sector.status = "working";
    sector.updatedAt = t;
  }
  touch(state, t);
  return ok({ crew, job: next, previous });
}

export function canCrewDo(state, unit, task) {
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  if (crew.checkIn !== "checked-in") return no("That crew is not checked in.");
  if (state.safety.stopWork.active) return no("Work is stopped by the safety officer.");
  if (crew.rehab.state === "in" || crew.rehab.state === "ready") return no("That crew is in rehab.");
  if (!crew.job) return no("That crew has no job assignment.");
  if (!JOBS[crew.job].tasks.includes(task)) {
    return no(`${crew.callsign} is assigned to ${JOBS[crew.job].label} and does not do ${task}.`);
  }
  return ok({ job: crew.job, task });
}

export function crewDoTask(state, unit, task, t = 0) {
  const allowed = canCrewDo(state, unit, task);
  if (!allowed.ok) return allowed;
  const crew = state.crews[unit];
  crew.lastTask = task;
  crew.lastTaskAt = t;
  touch(state, t);
  return ok({ crew, job: crew.job, task });
}

// ---- PAR ----
function beginPar(state, t, { by = null, auto = false } = {}) {
  const crews = checkedInCrews(state);
  if (!crews.length) return no("No crews are checked in.");
  if (state.par.active) return no("A PAR is already under way.");
  state.par.active = true;
  state.par.requestedAt = t;
  state.par.dueAt = t + state.timers.parDueS;
  state.par.completedAt = null;
  state.par.overdue = false;
  state.par.by = by;
  state.par.auto = !!auto;
  state.par.nextAt = t + state.timers.parTimerS;
  for (const c of crews) { c.par = "pending"; c.parAt = null; }
  touch(state, t);
  return ok({ requestedAt: t, dueAt: state.par.dueAt, crews: crews.map((c) => c.callsign) });
}

export function requestPar(state, { by = null, auto = false } = {}, t = 0) {
  return beginPar(state, t, { by, auto });
}

function parIsComplete(state) {
  const crews = checkedInCrews(state);
  return crews.length > 0 && crews.every((c) => c.par === "accounted");
}
function allWithdrawn(state) {
  const crews = checkedInCrews(state);
  return crews.length > 0 && crews.every((c) => c.withdrawnAt != null);
}
function completeEvacuationIfReady(state, t) {
  if (!state.evacuation.active) return false;
  if (!allWithdrawn(state) || !parIsComplete(state)) return false;
  state.evacuation.parCompletedAt = t;
  state.evacuation.completedAt = t;
  state.evacuation.active = false;
  state.evacuation.phase = "complete";
  touch(state, t);
  return true;
}

export function parBack(state, unit, t = 0) {
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  if (crew.checkIn !== "checked-in") return no("That crew is not checked in.");
  if (state.evacuation.active && crew.withdrawnAt == null) return no("Withdraw from the zone before PAR.");
  if (crew.par === "accounted") return no("That crew is already accounted for.");
  crew.par = "accounted";
  crew.parAt = t;
  let completed = false;
  if (state.par.active && parIsComplete(state)) {
    state.par.active = false;
    state.par.completedAt = t;
    state.par.overdue = false;
    state.par.nextAt = t + state.timers.parTimerS;
    completed = true;
  }
  const evacuationComplete = completeEvacuationIfReady(state, t);
  touch(state, t);
  return ok({ crew, completed, evacuationComplete });
}

// ---- Evacuation and withdrawal ----
export function signalEvacuation(state, t = 0) {
  if (state.evacuation.active) return no("The evacuation signal is already sounding.");
  if (!checkedInCrews(state).length) return no("No crews are checked in.");
  state.evacuation.active = true;
  state.evacuation.signaledAt = t;
  state.evacuation.phase = "withdraw";
  state.evacuation.parCompletedAt = null;
  state.evacuation.completedAt = null;
  for (const s of state.sectors) if (s.kind !== "rehab") { s.status = "evacuated"; s.updatedAt = t; }
  for (const c of checkedInCrews(state)) { c.par = "pending"; c.parAt = null; }
  state.par.active = true;
  state.par.requestedAt = t;
  state.par.dueAt = t + state.timers.parDueS;
  state.par.completedAt = null;
  state.par.overdue = false;
  state.par.by = "evacuation";
  state.par.auto = false;
  state.par.nextAt = t + state.timers.parTimerS;
  touch(state, t);
  return ok({ signaledAt: t, dueAt: state.par.dueAt });
}

export function withdrawCrew(state, unit, t = 0) {
  if (!state.evacuation.active) return no("No evacuation signal is active.");
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  if (crew.checkIn !== "checked-in") return no("That crew is not checked in.");
  if (crew.withdrawnAt != null) return no("That crew is already withdrawn.");
  if (state.mayday.active && state.mayday.unit === unit && state.mayday.rescuedAt == null) {
    return no("The Mayday crew must be rescued by the rapid intervention crew.");
  }
  crew.withdrawnAt = t;
  crew.job = null;
  crew.sector = null;
  if (crew.rit) crew.rit = false;
  if (allWithdrawn(state)) state.evacuation.phase = "par";
  touch(state, t);
  return ok({ crew, allWithdrawn: allWithdrawn(state), evacuationComplete: completeEvacuationIfReady(state, t) });
}

// ---- Mayday and rapid intervention ----
export function raiseMayday(state, { unit, location, type } = {}, t = 0) {
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  if (crew.checkIn !== "checked-in") return no("That crew is not checked in.");
  if (state.mayday.active) return no("A Mayday is already active.");
  const where = String(location ?? "").trim();
  if (!where) return no("Give the Mayday location.");
  if (!MAYDAY_TYPES.includes(type)) return no("Pick the Mayday type.");
  state.mayday = {
    ...state.mayday, active: true, alarm: true, at: t, unit, callsign: crew.callsign,
    location: where, type, rit: null, ritCallsign: null, ritAssignedAt: null, ritDispatchedAt: null,
    rescueDueAt: null, rescuedAt: null, clearedAt: null, resolution: null, rescueS: null, clearS: null,
  };
  state.mayday.history.push({ at: t, unit, callsign: crew.callsign, location: where, type });
  crew.par = "missing";
  crew.parAt = t;
  touch(state, t);
  return ok({ mayday: state.mayday });
}

export function assignRit(state, unit, t = 0) {
  if (!state.mayday.active) return no("No active Mayday.");
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  if (crew.checkIn !== "checked-in") return no("Check the rapid intervention crew in first.");
  if (unit === state.mayday.unit) return no("The Mayday crew cannot be its own rapid intervention crew.");
  if (crew.rehab.state === "in" || crew.rehab.state === "ready") return no("Release that crew from rehab first.");
  if (state.mayday.rit && state.mayday.rit !== unit) {
    const old = state.crews[state.mayday.rit];
    if (old) old.rit = false;
  }
  crew.rit = true;
  crew.job = null;
  crew.sector = null;
  state.mayday.rit = unit;
  state.mayday.ritCallsign = crew.callsign;
  state.mayday.ritAssignedAt = t;
  state.mayday.ritDispatchedAt = null;
  state.mayday.rescueDueAt = null;
  touch(state, t);
  return ok({ crew, mayday: state.mayday });
}

export function sendRit(state, t = 0) {
  if (!state.mayday.active) return no("No active Mayday.");
  if (!state.mayday.rit) return no("Assign a rapid intervention crew first.");
  if (state.mayday.ritDispatchedAt != null) return no("The rapid intervention crew is already sent.");
  state.mayday.ritDispatchedAt = t;
  state.mayday.rescueDueAt = t + state.timers.ritRescueS;
  touch(state, t);
  return ok({ mayday: state.mayday, rescueDueAt: state.mayday.rescueDueAt });
}

export function clearMayday(state, t = 0) {
  if (!state.mayday.active) return no("No active Mayday.");
  if (state.mayday.rescuedAt == null) return no("Resolve the Mayday with the rapid intervention crew first.");
  state.mayday.active = false;
  state.mayday.alarm = false;
  state.mayday.clearedAt = t;
  state.mayday.clearS = Math.max(0, t - state.mayday.at);
  touch(state, t);
  return ok({ mayday: state.mayday });
}

// ---- Rehab and safety ----
export function establishRehab(state, t = 0) {
  if (state.rehab.established) return no("The rehab sector is already open.");
  state.rehab.established = true;
  state.rehab.establishedAt = t;
  if (!state.sectors.some((s) => s.id === state.rehab.sectorId)) {
    state.sectors.push({
      id: state.rehab.sectorId, name: "Rehab Sector", kind: "rehab", floor: null,
      leader: null, leaderCallsign: null, status: "working", updatedAt: t,
    });
  }
  touch(state, t);
  return ok({ rehab: state.rehab });
}

export function sendToRehab(state, unit, t = 0) {
  if (!state.rehab.established) return no("Open the rehab sector first.");
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  if (crew.checkIn !== "checked-in") return no("That crew is not checked in.");
  if (crew.rehab.state === "in" || crew.rehab.state === "ready") return no("That crew is already in rehab.");
  if (state.mayday.active && state.mayday.unit === unit) return no("Resolve the Mayday before sending that crew to rehab.");
  crew.job = null;
  crew.sector = null;
  if (crew.rit) crew.rit = false;
  crew.rehab = { state: "in", since: t, readyAt: null, releasedAt: null, cycles: (crew.rehab.cycles ?? 0) + 1 };
  touch(state, t);
  return ok({ crew, rehab: crew.rehab });
}

export function releaseRehab(state, unit, t = 0) {
  const crew = state.crews[unit];
  if (!crew || crew.leftAt) return no("That crew is not on the incident.");
  if (crew.rehab.state !== "in" && crew.rehab.state !== "ready") return no("That crew is not in rehab.");
  crew.rehab = { ...crew.rehab, state: "released", releasedAt: t };
  touch(state, t);
  return ok({ crew });
}

export function setSafetyOfficer(state, crew, t = 0) {
  if (crew && (crew.leftAt || crew.checkIn !== "checked-in")) return no("Check the safety officer in first.");
  state.safety.officer = crew ? officerOf(crew) : null;
  touch(state, t);
  return ok({ officer: state.safety.officer });
}

export function flagHazard(state, text, t = 0, { sector = null } = {}) {
  if (!state.safety.officer) return no("Assign a safety officer first.");
  const note = String(text ?? "").trim();
  if (!note) return no("Describe the hazard.");
  if (sector) {
    const s = sectorOf(state, sector);
    if (!s) return no("No such sector.");
    sector = s.id;
  }
  const hazard = { id: `H${state.safety.nextHazardId++}`, text: note, sector, at: t, by: state.safety.officer.callsign, clearedAt: null };
  state.safety.hazards.push(hazard);
  touch(state, t);
  return ok({ hazard });
}

export function clearHazard(state, id, t = 0) {
  const h = state.safety.hazards.find((x) => x.id === id);
  if (!h) return no("No such hazard.");
  if (h.clearedAt != null) return no("That hazard is already cleared.");
  h.clearedAt = t;
  touch(state, t);
  return ok({ hazard: h });
}

export function stopWork(state, reason, t = 0) {
  if (!state.safety.officer) return no("Assign a safety officer first.");
  const note = String(reason ?? "").trim();
  if (!note) return no("Give the reason for stopping work.");
  if (state.safety.stopWork.active) return no("Work is already stopped.");
  state.safety.stopWork = { active: true, reason: note, at: t, by: state.safety.officer.callsign };
  state.safety.stops.push({ reason: note, at: t, by: state.safety.officer.callsign, resumedAt: null });
  touch(state, t);
  return ok({ stopWork: state.safety.stopWork });
}

export function resumeWork(state, t = 0) {
  if (!state.safety.stopWork.active) return no("Work is not stopped.");
  state.safety.stopWork = { ...state.safety.stopWork, active: false, resumedAt: t };
  const last = state.safety.stops[state.safety.stops.length - 1];
  if (last && last.resumedAt == null) last.resumedAt = t;
  touch(state, t);
  return ok({ stopWork: state.safety.stopWork });
}

// ---- Command and transfer ----
export function takeCommand(state, crew, t = 0) {
  if (state.commander) return no("There is already an incident commander. Transfer command instead.");
  if (!crew || crew.leftAt || crew.checkIn !== "checked-in") return no("Check the officer in first.");
  state.commander = officerOf(crew);
  touch(state, t);
  return ok({ commander: state.commander });
}

export function transferText(state) {
  const from = state.commander;
  const sectors = state.sectors.filter((s) => s.kind !== "rehab").map((s) => `${s.name} ${SECTOR_STATUS_LABELS[s.status]}${s.leaderCallsign ? ` (${s.leaderCallsign})` : ""}`);
  const crews = activeCrews(state).map((c) => {
    if (state.mayday.active && state.mayday.unit === c.unit) return `${c.callsign} Mayday`;
    if (c.rit) return `${c.callsign} rapid intervention`;
    if (c.rehab.state === "in" || c.rehab.state === "ready") return `${c.callsign} rehab`;
    if (c.job) return `${c.callsign} ${JOBS[c.job].label}${c.sector ? ` at ${sectorOf(state, c.sector)?.name ?? c.sector}` : ""}`;
    if (c.checkIn === "staged") return `${c.callsign} staged`;
    return `${c.callsign} checked in`;
  });
  const missing = checkedInCrews(state).filter((c) => c.par !== "accounted").map((c) => c.callsign);
  const bits = [
    `Command transfer from ${from?.callsign ?? "dispatch"} to the incoming commander.`,
    `Sectors: ${sectors.join(", ") || "none"}.`,
    `Crews: ${crews.join(", ") || "none"}.`,
    missing.length ? `PAR: not accounted for ${missing.join(", ")}.` : `PAR: all checked-in crews accounted for.`,
  ];
  if (state.mayday.active) bits.push(`Mayday active: ${state.mayday.callsign}, ${state.mayday.location}, ${state.mayday.type}.`);
  if (state.evacuation.active) bits.push(`Evacuation signal active, phase ${state.evacuation.phase}.`);
  if (state.rehab.established) bits.push(`Rehab is open.`);
  const openHazards = state.safety.hazards.filter((h) => h.clearedAt == null).length;
  if (openHazards) bits.push(`${openHazards} safety hazard${openHazards === 1 ? "" : "s"} open.`);
  if (state.safety.stopWork.active) bits.push(`Work is stopped: ${state.safety.stopWork.reason}.`);
  return bits.join(" ");
}

export function transferCommand(state, crew, t = 0) {
  if (!state.commander) return no("Take command first.");
  if (!crew || crew.leftAt || crew.checkIn !== "checked-in") return no("Check the incoming commander in first.");
  if (crew.unit === state.commander.unit) return no("That officer already has command.");
  if (state.safety.stopWork.active) return no("Work is stopped by the safety officer.");
  const from = { ...state.commander };
  const to = officerOf(crew);
  const text = transferText(state).replace("the incoming commander", to.callsign);
  state.commander = to;
  state.transfers.push({ from, to, at: t, text });
  touch(state, t);
  return ok({ from, to, commander: to, text });
}

// ---- Timers ----
export function stepCommand(state, t) {
  const events = [];
  const crews = checkedInCrews(state);

  // A crew that has spent its rotation in rehab is ready to go back to work.
  if (state.rehab.established) {
    for (const c of crews) {
      if (c.rehab.state === "in" && t - c.rehab.since >= state.rehab.rotationS) {
        c.rehab.state = "ready";
        c.rehab.readyAt = t;
        events.push({ type: "rehabReady", unit: c.unit, callsign: c.callsign });
      }
    }
  }

  // A dispatched rapid intervention crew completes the rescue after its rescue time.
  if (state.mayday.active && state.mayday.ritDispatchedAt != null && state.mayday.rescuedAt == null && t >= state.mayday.rescueDueAt) {
    const m = state.mayday;
    m.rescuedAt = t;
    m.resolution = MAYDAY_RESOLUTIONS[0];
    m.rescueS = Math.max(0, t - m.at);
    const crew = state.crews[m.unit];
    if (crew) {
      crew.par = "accounted";
      crew.parAt = t;
      crew.job = null;
      crew.sector = null;
      if (state.evacuation.active) crew.withdrawnAt = t;
      crew.rehab = { state: "in", since: t, readyAt: null, releasedAt: null, cycles: (crew.rehab.cycles ?? 0) + 1 };
    }
    const evacuationComplete = completeEvacuationIfReady(state, t);
    touch(state, t);
    events.push({
      type: "maydayRescued", unit: m.unit, callsign: m.callsign, at: t, rescueS: m.rescueS,
      resolution: m.resolution, rit: m.ritCallsign, evacuationComplete,
    });
  }

  // PAR requested on its recurring timer when the scene is quiet enough to answer.
  if (!state.par.active && crews.length && t >= state.par.nextAt && !state.mayday.active && !state.evacuation.active) {
    const r = beginPar(state, t, { by: "timer", auto: true });
    if (r.ok) events.push({ type: "parRequested", auto: true, at: t, dueAt: r.dueAt, crews: r.crews });
  }

  // Crews that did not answer by the due time are listed as not accounted for.
  if (state.par.active && !state.par.overdue && t >= state.par.dueAt) {
    state.par.overdue = true;
    const missing = checkedInCrews(state).filter((c) => c.par === "pending");
    for (const c of missing) { c.par = "missing"; c.parAt = t; }
    if (missing.length) {
      touch(state, t);
      events.push({ type: "parOverdue", at: t, units: missing.map((c) => c.unit), callsigns: missing.map((c) => c.callsign) });
    }
  }
  return events;
}

// ---- Board and after-call report ----
function crewRow(state, c) {
  const rehabState = c.rehab?.state ?? "none";
  const sector = c.sector ? sectorOf(state, c.sector) : null;
  const mayday = state.mayday.active && state.mayday.unit === c.unit;
  const activity = mayday ? `Mayday: ${state.mayday.location ?? ""}`
    : c.rit ? "Rapid intervention"
    : rehabState === "in" ? "In rehab"
    : rehabState === "ready" ? "Ready from rehab"
    : c.job ? JOBS[c.job].label
    : c.checkIn === "staged" ? "Staged, waiting to check in"
    : "Checked in, available";
  return {
    unit: c.unit, callsign: c.callsign, names: [...(c.names ?? [])],
    job: c.job ?? null, jobLabel: c.job ? JOBS[c.job].label : null, jobAt: c.jobAt ?? null,
    sector: c.sector ?? null, sectorName: sector?.name ?? null,
    checkIn: c.checkIn, checkInLabel: c.checkIn === "checked-in" ? "On scene" : "Staged",
    stagedAt: c.stagedAt ?? null, checkInAt: c.checkInAt ?? null,
    par: c.par, parAt: c.parAt ?? null,
    rehabState, rehabSince: c.rehab?.since ?? null, rehabReadyAt: c.rehab?.readyAt ?? null,
    rehabReleasedAt: c.rehab?.releasedAt ?? null, rehabCycles: c.rehab?.cycles ?? 0,
    rit: !!c.rit, withdrawnAt: c.withdrawnAt ?? null, mayday, activity,
    lastTask: c.lastTask ?? null, lastTaskAt: c.lastTaskAt ?? null,
  };
}

export function commandBoard(state, now = 0) {
  const active = activeCrews(state);
  const rows = active.map((c) => crewRow(state, c));
  const checkedIn = rows.filter((r) => r.checkIn === "checked-in");
  const staged = rows.filter((r) => r.checkIn === "staged");
  const notAccountedRows = rows.filter((r) => r.par !== "accounted" || r.mayday)
    .map((r) => ({ unit: r.unit, callsign: r.callsign, names: r.names, par: r.par, mayday: r.mayday }));
  const zones = Object.fromEntries(ZONE_KEYS.map((k) => [k, {
    key: k, label: ZONES[k].label, note: ZONES[k].note,
    marked: state.zones[k].marked, markedAt: state.zones[k].markedAt,
  }]));
  const sectors = state.sectors.map((s) => ({ ...s }));
  const rehabMembers = rows.filter((r) => r.rehabState === "in" || r.rehabState === "ready")
    .map((r) => ({ ...r, elapsedS: r.rehabSince != null ? Math.max(0, Math.round(now - r.rehabSince)) : 0 }));
  const report = afterAction(state, now);
  return {
    incidentId: state.incidentId, now, createdAt: state.createdAt, updatedAt: state.updatedAt,
    commander: state.commander ? { ...state.commander } : null,
    zones, sectors,
    crews: rows, onScene: checkedIn, staged,
    notAccounted: notAccountedRows, notAccountedCount: notAccountedRows.length,
    staging: { active: state.staging.active, onScene: checkedIn.length, staged: staged.length, notAccounted: notAccountedRows.length },
    jobs: JOB_KEYS.map((k) => ({
      key: k, label: JOBS[k].label, zone: JOBS[k].zone,
      crews: rows.filter((r) => r.job === k).map((r) => r.callsign),
    })),
    par: {
      ...state.par, accounted: checkedIn.filter((r) => r.par === "accounted").length,
      notAccounted: notAccountedRows, notAccountedCount: notAccountedRows.length,
      pending: checkedIn.filter((r) => r.par === "pending").length,
      missing: checkedIn.filter((r) => r.par === "missing").length,
      timerS: state.timers.parTimerS, dueS: state.timers.parDueS,
    },
    mayday: { ...state.mayday, history: state.mayday.history.map((h) => ({ ...h })) },
    evacuation: { ...state.evacuation },
    rehab: {
      established: state.rehab.established, sectorId: state.rehab.sectorId, rotationS: state.rehab.rotationS,
      establishedAt: state.rehab.establishedAt, members: rehabMembers,
    },
    safety: {
      officer: state.safety.officer ? { ...state.safety.officer } : null,
      hazards: state.safety.hazards.map((h) => ({ ...h, sectorName: h.sector ? sectorOf(state, h.sector)?.name ?? h.sector : null })),
      openHazards: state.safety.hazards.filter((h) => h.clearedAt == null).length,
      stopWork: { ...state.safety.stopWork }, stops: state.safety.stops.map((s) => ({ ...s })),
    },
    transfers: state.transfers.map((x) => ({ ...x, from: { ...x.from }, to: { ...x.to } })),
    transferText: state.commander ? transferText(state) : "",
    report,
  };
}

export function afterAction(state, now = 0) {
  const rows = activeCrews(state).map((c) => crewRow(state, c));
  const checkedIn = rows.filter((r) => r.checkIn === "checked-in");
  const staged = rows.filter((r) => r.checkIn === "staged");
  const notAccounted = checkedIn.filter((r) => r.par !== "accounted" || r.mayday);
  const lines = [];
  lines.push(`Fireground command report for incident ${state.incidentId}.`);
  lines.push(state.commander
    ? `Commander: ${state.commander.callsign}${state.commander.name ? ` (${state.commander.name})` : ""}.`
    : "Commander: not set.");
  lines.push(`Zones marked: ${ZONE_KEYS.map((k) => `${ZONES[k].label} ${state.zones[k].marked ? "yes" : "no"}`).join(", ")}.`);
  const sectors = state.sectors.map((s) => `${s.name} ${SECTOR_STATUS_LABELS[s.status]}${s.leaderCallsign ? ` (${s.leaderCallsign})` : ""}`);
  lines.push(`Sectors (${state.sectors.length}): ${sectors.join(", ")}.`);
  lines.push(`On scene: ${checkedIn.map((r) => r.callsign).join(", ") || "none"}. Staged: ${staged.map((r) => r.callsign).join(", ") || "none"}.`);
  lines.push(`Not accounted for: ${notAccounted.map((r) => r.callsign).join(", ") || "none"}.`);
  const assignments = JOB_KEYS.map((k) => {
    const who = rows.filter((r) => r.job === k).map((r) => r.callsign);
    return `${JOBS[k].label} ${who.length ? who.join(", ") : "unassigned"}`;
  });
  lines.push(`Crew assignments: ${assignments.join("; ")}.`);
  const lastPar = state.par.requestedAt != null
    ? `last requested at ${durText(state.par.requestedAt)}${state.par.completedAt != null ? `, complete at ${durText(state.par.completedAt)}` : state.par.active ? ", still open" : ""}`
    : "none requested";
  lines.push(`PAR: ${lastPar}. Not accounted for: ${notAccounted.map((r) => r.callsign).join(", ") || "none"}.`);

  const m = state.mayday;
  if (m.at != null) {
    lines.push(`Mayday: ${m.callsign ?? m.unit} at ${durText(m.at)}, ${m.location}, ${m.type}.`);
    lines.push(`Rapid intervention crew: ${m.ritCallsign ?? "not assigned"}; ${m.ritDispatchedAt != null ? `sent at ${durText(m.ritDispatchedAt)}` : "not sent"}.`);
    lines.push(m.rescuedAt != null
      ? `Time to rescue: ${durText(m.rescueS ?? (m.rescuedAt - m.at))}. Rescued at ${durText(m.rescuedAt)}. ${m.resolution ?? ""}.`
      : "Time to rescue: not resolved.");
    lines.push(m.clearedAt != null ? `Mayday cleared at ${durText(m.clearedAt)}.` : "Mayday still active.");
  } else {
    lines.push("Mayday: none. Time to rescue: not applicable.");
  }

  const e = state.evacuation;
  lines.push(e.signaledAt != null
    ? `Evacuation: signaled at ${durText(e.signaledAt)}, ${e.completedAt != null ? `complete at ${durText(e.completedAt)}` : `phase ${e.phase}`}. PAR complete: ${e.parCompletedAt != null ? "yes" : "no"}.`
    : "Evacuation: not signaled.");
  const rotated = rows.filter((r) => r.rehabCycles > 0).map((r) => `${r.callsign} (${r.rehabCycles})`);
  lines.push(`Rehab: ${state.rehab.established ? `open at ${durText(state.rehab.establishedAt)}` : "not opened"}; rotation ${durText(state.rehab.rotationS)}; rotations: ${rotated.join(", ") || "none"}.`);
  const openHazards = state.safety.hazards.filter((h) => h.clearedAt == null);
  lines.push(`Safety officer: ${state.safety.officer ? state.safety.officer.callsign : "not assigned"}; hazards flagged ${state.safety.hazards.length}, open ${openHazards.length}; work stops ${state.safety.stops.length}.`);
  if (state.transfers.length) {
    lines.push(`Command transfers: ${state.transfers.length}. Last: ${state.transfers[state.transfers.length - 1].text}`);
  } else lines.push("Command transfers: none.");

  const timeToRescueS = m.at != null && m.rescuedAt != null ? Math.max(0, m.rescuedAt - m.at) : null;
  return {
    incidentId: state.incidentId, generatedAt: now, lines, text: lines.join("\n"),
    timeToRescueS,
    mayday: m.at != null ? {
      unit: m.unit, callsign: m.callsign, at: m.at, location: m.location, type: m.type,
      rit: m.ritCallsign, ritAssignedAt: m.ritAssignedAt, ritDispatchedAt: m.ritDispatchedAt,
      rescuedAt: m.rescuedAt, clearedAt: m.clearedAt, resolution: m.resolution, timeToRescueS,
    } : null,
  };
}
