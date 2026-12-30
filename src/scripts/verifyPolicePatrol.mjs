// verifyPolicePatrol.mjs: the police patrol call types: catalog, reported fields, outcomes, stream.
// Plain node, pure modules only: gameMap, the dispatch core, the police patrol modules and the
// dispatcher view. Its relative import graph reaches no protected physiology module.
import { gameMap } from "../sim3d/world/maps/gameMap.js";
import { createDispatch } from "../dispatch/core/index.js";
import { INCIDENT_TYPES } from "../dispatch/core/types.js";
import { reportedText, viewOf } from "../dispatch/ui/view.js";
import { PATROL_CALLS, PATROL_CALL_TYPES, PATROL_STREAM_TYPES, POLICE_TYPES, PATROL_FIELD_WORDS, isPoliceOnly, callFields } from "../dispatch/police/patrolTypes.js";
import { attachPatrol, drawPatrolCall, patrolCallsPerHour, MAX_OPEN } from "../dispatch/police/patrol.js";
import { mulberry32 } from "../mapGraph.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => { if (ok) pass++; else { fail++; console.log(`FAIL ${name}${extra ? ` (${extra})` : ""}`); } };
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `${JSON.stringify(a)} !== ${JSON.stringify(b)}`);

const map = gameMap();
const ADDR = map.callAddress;

// 1. The catalog lines up with the CAD types.
for (const type of POLICE_TYPES) {
  const def = INCIDENT_TYPES[type];
  check(`INCIDENT_TYPES has ${type}`, !!def);
  check(`${type} needs police units only`, !!def && Object.keys(def.needs).every((k) => k === "police") && def.needs.police >= 1);
  check(`POLICE_CALLS has ${type}`.replace("POLICE_CALLS", "PATROL_CALLS"), !!PATROL_CALLS[type]);
  check(`${type} is a police-only type`, isPoliceOnly(type));
}
for (const other of ["cardiac", "mvc", "fire", "other", "abdominal"]) check(`${other} is not a police type`, !isPoliceOnly(other));

// 2. Every drawn call keeps its fields, its hidden truth and its outcome list straight.
for (const type of PATROL_STREAM_TYPES) {
  const row = PATROL_CALLS[type];
  check(`${type} has a truth table`, row.truth.length > 0);
  const kinds = new Set(row.truth.map((t) => t.kind));
  if (PATROL_CALL_TYPES.includes(type)) eq(`${type} outcomes cover every truth`, Object.keys(row.outcomes).sort(), [...kinds].sort());
  for (const key of Object.keys(row.outcomes)) {
    const o = row.outcomes[key];
    check(`${type}.${key} outcome has text, disposition and radio`, !!(o.text && o.disposition && o.radio));
  }
  let fieldsOk = true, sampled = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { truth, fields } = callFields(type, mulberry32(seed));
    if (!kinds.has(truth.kind)) fieldsOk = false;
    for (const [k, v] of Object.entries(fields)) {
      sampled++;
      if (!PATROL_FIELD_WORDS[k] || v === undefined || v === null || v === "") fieldsOk = false;
    }
    if (PATROL_CALL_TYPES.includes(type) && !row.outcomes[truth.kind]) fieldsOk = false;
  }
  check(`${type} fields are labeled and non-empty (${sampled} sampled)`, fieldsOk && sampled > 0);
}
check("PATROL_CALL_TYPES are all stream types", PATROL_CALL_TYPES.every((t) => PATROL_STREAM_TYPES.includes(t)));
check("no patrol text uses an em dash", !JSON.stringify(PATROL_CALLS).includes("\u2014"));
check("no patrol text talks about AI", !/\b(AI|ChatGPT|language model)\b/i.test(JSON.stringify(PATROL_CALLS)));

// 3. Drawing calls from the city.
let drawnOk = true;
const seenTypes = new Set();
for (let seed = 1; seed <= 150; seed++) {
  const d = drawPatrolCall(map, mulberry32(seed), { hour: seed % 24, busy: new Set() });
  if (!d) { drawnOk = false; continue; }
  seenTypes.add(d.type);
  if (!PATROL_STREAM_TYPES.includes(d.type) || !PATROL_CALLS[d.type].places.includes(d.tag)) drawnOk = false;
  if (!map.buildings.some((b) => b.id === d.address)) drawnOk = false;
}
check("drawPatrolCall always returns a stream type and a building", drawnOk);
check(`drawPatrolCall draws several types (${seenTypes.size})`, seenTypes.size >= 5);
const forced = drawPatrolCall(map, mulberry32(3), { hour: 21, type: "noise" });
check("drawPatrolCall honours a forced type", forced === null || forced.type === "noise");
check("patrolCallsPerHour peaks at noon, not at 4 am", patrolCallsPerHour(map, 12) > patrolCallsPerHour(map, 4) && patrolCallsPerHour(map, 4) > 0);

// 4. Every patrol call type rings, files its fields, and resolves once an officer is on scene.
const d = createDispatch({ map });
const patrol = attachPatrol(d, { rng: mulberry32(101), pace: 0 });
const units = d.units().filter((u) => u.agency === "police");
check("police units exist", units.length >= PATROL_CALL_TYPES.length);
for (let i = 0; i < PATROL_CALL_TYPES.length; i++) {
  const type = PATROL_CALL_TYPES[i], unit = units[i];
  const id = patrol.spawn(60, type, ADDR);
  const inc = id && d.incidentById(id);
  check(`${type} spawns an incident`, !!inc && inc.type === type);
  if (!inc) continue;
  check(`${type} incident priority and patients`, inc.priority === INCIDENT_TYPES[type].priority && inc.reported.patients?.value === 0);
  const fieldKeys = Object.keys(inc.reported).filter((k) => !["address", "type", "priority", "patients"].includes(k));
  check(`${type} files its own reported fields`, fieldKeys.length >= 2 && fieldKeys.every((k) => !!PATROL_FIELD_WORDS[k]), fieldKeys.join(","));
  check(`${type} fields read in words`, fieldKeys.every((k) => reportedText(d, k, inc.reported[k].value)[0] === PATROL_FIELD_WORDS[k]));
  const callId = inc.calls[0];
  const truth = d.truth(callId);
  check(`${type} rings as a police call with no patient`, truth?.police?.type === type && truth?.patients === 0);
  check(`${type} status before a unit arrives`, patrol.status(id)?.resolved === false && patrol.status(id).unit === null);
  check(`${type} assign`, !!d.assign(id, unit.id, 61));
  d.status(unit.id, "enroute", { at: ADDR, t: 62 });
  d.status(unit.id, "onscene", { t: 63 });
  const st = patrol.status(id);
  check(`${type} officer on scene starts the outcome clock`, st?.unit === unit.id && st.dueAt > 63);
  for (let t = 63; t <= (st.dueAt ?? 63) + 2; t++) patrol.step(t);
  const after = patrol.status(id), closed = d.incidentById(id);
  const expect = PATROL_CALLS[type].outcomes[truth?.police?.truth?.kind];
  check(`${type} resolves to the expected outcome`, after?.resolved === true && after.outcome === expect?.text && closed.disposition === expect?.disposition && closed.reported.outcome?.value === expect?.text);
  check(`${type} says the outcome on the radio`, d.radioLog(id).some((r) => r.from === unit.id && r.text === expect?.radio));
  check(`${type} closes and clears the unit`, closed.status === "closed" && !d.unit(unit.id).incident && ["clear", "available"].includes(d.unit(unit.id).status));
}
check("patrol.status is null for an unknown incident", patrol.status("NW-9999") === null);

// 5. The stream, the open cap, the view and save/restore.
const d2 = createDispatch({ map });
const p2 = attachPatrol(d2, { rng: mulberry32(202), pace: 3, firstAtS: 10 });
let maxOpen = 0;
for (let t = 0; t <= 6 * 3600; t += 10) {
  p2.step(t);
  const open = d2.incidents({ open: true }).filter((i) => POLICE_TYPES.has(i.type)).length;
  if (open > maxOpen) maxOpen = open;
}
const incs = d2.incidents();
check(`the stream fills to MAX_OPEN and stops (${incs.length})`, incs.length === MAX_OPEN && maxOpen === MAX_OPEN);
check("the stream rings only police types", incs.every((i) => POLICE_TYPES.has(i.type)));
check("stream calls carry the hidden police truth", incs.every((i) => d2.truth(i.calls[0])?.police?.type === i.type));
const view = viewOf(d2);
check("viewOf labels every police incident type", view.incidents.every((i) => i.typeLabel === INCIDENT_TYPES[i.type].label && i.typeLabel !== "Type not set"));
const snap = JSON.parse(JSON.stringify(p2.save()));
const d3 = createDispatch({ map });
const p3 = attachPatrol(d3, { rng: mulberry32(303), pace: 3, saved: snap });
eq("save/restore keeps nextAt", p3.save().nextAt, snap.nextAt);
eq("save/restore keeps calls", p3.save().calls.length, snap.calls.length);
check("restored patrol does not re-ring saved calls", d3.incidents().length === 0);
p3.dispose(); p2.dispose(); patrol.dispose();

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
