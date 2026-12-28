// caller/: the person on the phone, plugged into the dispatch core.
//   attachCaller(dispatch, { rng }) -> {
//     say(callId, text, t)    anything the dispatcher types or says; returns what is heard at once, or null
//     step(t)                 delayed answers, the caller breaking a silence, lines dropping
//     callBack(callId, t)     ring back a call that ended; returns the new call's id, or null if unanswered
//     update(callId, patch, t) the scene changed (truth.js fields); the caller notices if they can see
//     suggestions(callId)     empty unless hints are asked for: the interview is free text
//     dispose()
//   }
// Every line goes through dispatch.line() and what the caller claims through dispatch.heard(), so the
// call record, the incident and its timeline only ever hold what was said. The core keeps the calls;
// picking one up puts whichever was live on hold.
import { createCaller } from "./caller.js";
import { RELATIONS, TEMPERAMENTS } from "./profile.js";
import { truthFor, sceneTruth } from "./truth.js";

export { createCaller } from "./caller.js";
export { truthFor, placeFor } from "./truth.js";

// What a call taker would file this as from the caller's own account (core/types.js INCIDENT_TYPES).
const TYPE_OF = {
  collision: "mvc", assault: "assault", fall: "fall", drown: "breathing", crush: "trauma", choking: "choking", seizure: "seizure",
  allergy: "allergic", poison: "overdose", overdose: "overdose", stroke: "stroke", chest: "chestPain", heart: "chestPain",
  breathing: "breathing", bleeding: "trauma", faint: "unconscious", behavior: "behavioral", unresponsive: "unconscious", fire: "fire",
};

const HINTS = ["What is the address of the emergency?", "Tell me exactly what happened.", "Is the patient awake?", "Is the patient breathing normally?"];

const plainName = (name) => String(name).replace(/\s*\(.*\)\s*$/, "").toLowerCase();

// The generator's names (../generate/situation.js) for people and manners this folder calls otherwise.
const RELATION_AS = { spouse: "husband", parent: "mother", "home aide": "aide", caregiver: "aide", employee: "staff", bartender: "staff" };
const PERSONA_AS = { uncooperative: "hostile" };
const HAZARD_AS = { hazmat: "chemical" };

/** A building for the words a caller used, or null: a wrong house number can be nobody's house. */
function buildingFor(dispatch, text, truly) {
  const want = text.toLowerCase();
  if (truly && plainName(dispatch.placeOf(truly).name) === want) return truly;
  return dispatch.findAddress(text, 50).find((p) => plainName(p.name) === want)?.id ?? null;
}

/** The claims in the field names the incident record uses. */
function toRecord(dispatch, at, reports) {
  const f = {};
  for (const { field, value } of reports) {
    if (field === "location") { const id = value.id ?? buildingFor(dispatch, value.text, at); if (id) f.address = id; }
    else if (field === "complaint") { f.complaint = value.text; f.type = TYPE_OF[value.kind] ?? "sick"; }
    else if (field === "patientCount") f.patients = value;
    else if (field === "conscious") f.conscious = value ? "yes" : "no";
    else if (field === "hazard") { f.sceneSafe = value === "none" ? "yes" : "no"; if (value !== "none") f.hazards = value === "assailant" ? "violence" : value; }
    else if (field === "instruction") f[`told ${value.value}`] = value.accepted ? "doing it" : "not done";
    else f[field] = value;
  }
  return f;
}

/** The generator's situation (core/dispatch.js) as a caller. */
function callerFor(map, id, situation, seed) {
  const s = situation;
  const truth = s.scen ? truthFor(s.scen, { map, at: s.at, seed }) : sceneTruth(s.type, { map, at: s.at });
  if (s.patient?.age != null) truth.age = s.patient.age;
  if (s.patient?.sex) truth.sex = s.patient.sex;
  if (s.patient?.name) truth.name = s.patient.name;
  if (s.patients != null) truth.patients = s.patients;
  if (s.hazards?.length) truth.hazard = HAZARD_AS[s.hazards[0]] ?? s.hazards[0];
  // A call in the road has no door number: the caller names the streets.
  if (s.landmark && truth.place) truth.place.road = s.landmark;
  const profile = {};
  const said = s.caller?.relation?.toLowerCase();
  const relation = RELATION_AS[said] ?? said;
  if (relation && RELATIONS[relation]) profile.relation = relation;
  const persona = PERSONA_AS[s.caller?.persona] ?? s.caller?.persona;
  if (TEMPERAMENTS[persona]) profile.temperament = persona;
  if (s.caller?.name) profile.name = s.caller.name;
  if (s.caller?.phone) profile.callback = s.caller.phone;
  if (s.caller?.location === "vague") profile.vague = true;
  if (s.caller?.location === "exact") profile.knowsAddress = true;
  if (!s.scen) profile.relation ??= "bystander";
  return createCaller({ truth, seed, id, profile });
}

export function attachCaller(dispatch, { rng = Math.random } = {}) {
  const live = new Map(); // call id -> { caller, rangAt }
  let adopting = null;    // the caller being rung back, who keeps their memory of the first call

  function relay(call, out, t) {
    for (const l of out.lines) dispatch.line(call, "caller", l.text, l.t);
    const fields = toRecord(dispatch, live.get(call)?.caller.truth.at, out.reports);
    if (Object.keys(fields).length) dispatch.heard(call, fields, t);
    const over = out.events.find((e) => e.type === "disconnected" || e.type === "ended");
    if (over) dispatch.hangUp(call, over.type === "ended" ? "dispatcher" : over.why === "line dropped" ? "lost" : "caller", over.t);
  }

  const off = [
    dispatch.on("dispatch.ring", ({ fact }) => {
      if (!fact.truth) return;
      const seed = `${fact.call}:${Math.floor(rng() * 1e9)}`;
      live.set(fact.call, { caller: adopting ?? callerFor(dispatch.map, fact.call, fact.truth, seed), rangAt: fact.t });
    }),
    dispatch.on("dispatch.answer", ({ fact }) => {
      for (const other of dispatch.calls({ open: true })) if (other.id !== fact.call && other.state === "active") dispatch.hold(other.id, fact.t);
      const caller = live.get(fact.call)?.caller;
      if (!caller) return;
      relay(fact.call, caller.state.status === "hold" ? caller.resume(fact.t) : caller.answer(fact.t), fact.t);
    }),
    dispatch.on("dispatch.hold", ({ fact }) => live.get(fact.call)?.caller.hold(fact.t)),
    dispatch.on("dispatch.end", ({ fact }) => live.get(fact.call)?.caller.release(fact.t)),
    // A caller waiting at the address sees the first crew walk in, says so and hangs up.
    dispatch.on("dispatch.unitStatus", ({ fact }) => {
      if (fact.status !== "onscene") return;
      const incident = dispatch.incidentById(fact.incident);
      for (const id of incident.calls) {
        const state = dispatch.call(id)?.state;
        if ((state !== "active" && state !== "held") || dispatch.truth(id)?.at !== incident.address) continue;
        dispatch.line(id, "caller", "They're here. Thank you.", fact.t);
        dispatch.hangUp(id, "caller", fact.t);
      }
    }),
  ];

  return {
    say(call, text, t = dispatch.time) {
      const caller = live.get(call)?.caller;
      if (!caller || dispatch.call(call)?.state !== "active") return null;
      dispatch.line(call, "dispatcher", text, t);
      const out = caller.ask(text, t);
      relay(call, out, t);
      return out.lines.map((l) => l.text).join(" ") || null;
    },

    step(t) {
      for (const [call, { caller, rangAt }] of live) {
        const state = dispatch.call(call)?.state;
        if (!state || state === "ended") continue;
        // Nobody picked up.
        if (state === "ringing") { if (t - rangAt > 45 + caller.profile.patience) dispatch.hangUp(call, "caller", t); continue; }
        relay(call, caller.tick(t), t);
      }
    },

    callBack(call, t = dispatch.time) {
      const caller = live.get(call)?.caller, was = dispatch.call(call);
      if (!caller || was?.state !== "ended") return null;
      const out = caller.callBack(t);
      if (!out.events.some((e) => e.type === "answered")) return null;
      adopting = caller;
      const id = dispatch.ring(dispatch.truth(call), { t });
      adopting = null;
      dispatch.answer(id, t);
      if (was.incident) dispatch.link(was.incident, id, t);
      relay(id, out, t);
      return id;
    },

    update(call, patch, t = dispatch.time) { live.get(call)?.caller.update(patch, t); },
    suggestions: (call, { hints = false } = {}) => (hints && live.has(call) ? [...HINTS] : []),
    dispose() { for (const undo of off) undo(); live.clear(); },
  };
}
