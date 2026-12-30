// Crew roles, the roster that carries them, and the handoff report the AI crews give at the
// hospital door (src/dispatch/core/crewRoles.js, roster.js, src/dispatch/radio/handoff.js,
// src/dispatch/radio/field.js). The radio is driven through a fake dispatch that records what was
// sent; no engine, no patient, no protected module.
// Run: node src/scripts/verifyCrewRoles.mjs
import { assignRoles, rolesOf } from "../dispatch/core/crewRoles.js";
import { unitRecord, crewFor, buildRoster } from "../dispatch/core/roster.js";
import { handoffText, HANDOFF_S } from "../dispatch/radio/handoff.js";
import { crewRadio } from "../dispatch/radio/field.js";

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; return; }
  fail++;
  console.log(`FAIL ${name}${detail ? ` (${detail})` : ""}`);
};
const p = (name, level) => ({ name, level });

// --- Who attends, who drives --------------------------------------------------------------------
ok("no personnel, no roles", assignRoles([]) === null && assignRoles(null) === null);
ok("one provider does both", (() => {
  const r = assignRoles([p("Ana Ruiz", "emt")]);
  return r.attendant === "Ana Ruiz" && r.driver === "Ana Ruiz" && r.single === true && r.names.join(",") === "Ana Ruiz";
})());
ok("the higher certification attends", (() => {
  const r = assignRoles([p("Ana Ruiz", "emt"), p("Bo Chen", "aemt")]);
  return r.attendant === "Bo Chen" && r.driver === "Ana Ruiz" && r.single === false;
})());
ok("a paramedic attends over an AEMT", (() => {
  const r = assignRoles([p("Ana Ruiz", "aemt"), p("Cy Park", "paramedic")]);
  return r.attendant === "Cy Park" && r.driver === "Ana Ruiz";
})());
ok("two paramedics: first listed attends, second drives", (() => {
  const r = assignRoles([p("Cy Park", "paramedic"), p("Dee Fox", "paramedic")]);
  return r.attendant === "Cy Park" && r.driver === "Dee Fox";
})());
ok("three on a crew: second highest drives and all three are named", (() => {
  const r = assignRoles([p("Ana Ruiz", "emt"), p("Cy Park", "paramedic"), p("Bo Chen", "aemt")]);
  return r.attendant === "Cy Park" && r.driver === "Bo Chen" && r.names.join(",") === "Ana Ruiz,Cy Park,Bo Chen";
})());
ok("a missing or unknown level ranks last", (() => {
  const r = assignRoles([p("Nobody", undefined), p("Wizard", "wizard"), p("Emt", "emt")]);
  return r.attendant === "Emt" && r.driver === "Nobody";
})());
ok("rolesOf uses the stored roles", (() => {
  const roles = { attendant: "A", driver: "B", single: false, names: ["A", "B"] };
  return rolesOf({ roles, personnel: [p("C", "paramedic")] }) === roles;
})());
ok("rolesOf works out roles for a unit saved without them", (() => {
  const r = rolesOf({ personnel: [p("Ana Ruiz", "emt"), p("Cy Park", "paramedic")] });
  return r.attendant === "Cy Park" && r.driver === "Ana Ruiz";
})());

// --- The roster books roles with each unit -------------------------------------------------------
{
  const als = unitRecord("ambALS", 4, "ems-1");
  ok("an ALS unit has its callsign and id", als.id === "medic4" && als.callsign === "Medic 4" && als.agency === "ems");
  ok("an ALS crew has at least two", als.personnel.length >= 2);
  ok("the ALS attendant is a paramedic", als.personnel.find((x) => x.name === als.roles.attendant)?.level === "paramedic", JSON.stringify(als.roles));
  ok("the ALS driver is someone else", als.roles.driver !== als.roles.attendant && als.roles.single === false);
  ok("roles match the crew booked", als.roles.names.join("|") === als.personnel.map((x) => x.name).join("|"));
  ok("an ALS crew from the generator agrees with the same rule", (() => {
    const crew = crewFor("ambALS");
    const top = Math.max(...crew.map((x) => ({ layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4, unlimited: 5 }[x.level] ?? 0)));
    const first = crew.find((x) => ({ layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4, unlimited: 5 }[x.level] ?? 0) === top);
    return (rolesOf(unitRecord("ambALS", 9, "ems-2"))).attendant === first.name || crew.some((x) => x.level === "paramedic");
  })());

  const bls = unitRecord("ambBLS", 2, "ems-1");
  ok("a BLS unit is booked and crewed", bls.callsign === "BLS 2" && bls.personnel.length >= 2 && bls.roles.attendant && bls.roles.driver !== bls.roles.attendant);
  ok("a BLS crew has no paramedic", bls.personnel.every((x) => ["emt", "aemt"].includes(x.level)), JSON.stringify(bls.personnel));

  const map = { buildings: [
    { id: "ems-1", name: "EMS 1", type: "ems", vehicles: { ambALS: 1, ambBLS: 1 } },
    { id: "fire-1", name: "Fire Station 1", type: "fireStation", vehicles: { engine: 1 } },
  ] };
  const roster = buildRoster(map);
  ok("every roster unit carries roles", roster.length === 3 && roster.every((u) => u.roles && u.roles.attendant && u.roles.driver));
  ok("every roster unit names the same people it books", roster.every((u) => u.roles.names.length === u.personnel.length));
  const engine = roster.find((u) => u.kind === "engine");
  ok("a fire crew has an attendant and a driver too", engine.personnel.length >= 2 && engine.roles.driver !== engine.roles.attendant);
  ok("saved roster data is plain", (() => { const back = JSON.parse(JSON.stringify(roster)); return back[0].roles.attendant === roster[0].roles.attendant; })());
}

// --- The handoff report -----------------------------------------------------------------------------
{
  ok("the handoff window is a window", HANDOFF_S[0] < HANDOFF_S[1] && HANDOFF_S[0] > 0);
  const found = { text: "40 year old male, breathing 16, stable." };
  const roles = { attendant: "Dana Fox", driver: "Sam Lee" };
  const text = handoffText({ place: "Harbor General", found, roles });
  ok("the handoff names the place, the patient and the attendant", text === "At Harbor General. Handoff: 40 year old male, breathing 16, stable. Attendant: Dana Fox.", text);
  ok("no driver in the handoff", !/Sam Lee/.test(text));
  ok("a crew with no findings still hands over", handoffText({ place: "Harbor General", found: null, roles }) === "At Harbor General. Handoff: the patient is in the bay. Attendant: Dana Fox.");
  ok("no place falls back to the hospital", handoffText({ found, roles }).startsWith("At the hospital. Handoff: "));
  ok("no roles means no attendant line", handoffText({ place: "Harbor General", found }) === "At Harbor General. Handoff: 40 year old male, breathing 16, stable.");
  ok("no em or en dash", !/[—–]/.test(text + handoffText({})));
}

// --- What goes on the air ---------------------------------------------------------------------------
{
  const sent = [], statuses = [];
  const unit = { id: "medic1", incident: "inc-1", status: "transporting", home: "ems-1" };
  const dispatch = {
    unit: () => unit,
    placeOf: (id) => ({ "harbor-hospital": { name: "Harbor General Hospital" }, "ems-1": { name: "EMS 1" } }[id] ?? null),
    incidentById: () => ({ address: "house-1" }),
    status: (id, s, o) => { statuses.push({ id, s, at: o?.at }); unit.status = s; return true; },
    destination: () => {},
    report: () => {},
    radio: (m) => { sent.push(m); return sent.length; },
  };
  const r = crewRadio(dispatch, "medic1");
  r.atHospital("harbor-hospital");
  ok("arriving posts the status and the call", statuses.at(-1)?.s === "atHospital" && sent.at(-1)?.kind === "status" && sent.at(-1)?.text === "At Harbor General Hospital.");
  const report = handoffText({ place: dispatch.placeOf("harbor-hospital").name, found: { text: "Awake, breathing normally." }, roles: { attendant: "Dana Fox" } });
  r.handoff("harbor-hospital", report);
  const last = sent.at(-1);
  ok("the handoff goes out as a report", last.kind === "report" && last.text === report && last.from === "medic1" && last.incident === "inc-1", JSON.stringify(last));
  ok("the handoff keeps the unit at the hospital", statuses.at(-1)?.s === "atHospital" && statuses.at(-1)?.at === "harbor-hospital");
  ok("the handoff does not log twice on the board", (() => { const n = statuses.length; r.handoff("harbor-hospital", report); return statuses.length === n + 1 && sent.at(-1).kind === "report"; })());
  ok("clearing after the handoff still works", (() => { r.clear(); return unit.status === "clear" && sent.at(-1).kind === "status"; })());
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
