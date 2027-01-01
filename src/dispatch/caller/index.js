// caller/: the person on the phone, plugged into the dispatch core.
//   attachCaller(dispatch, { rng }) -> {
//     say(callId, text, t)    anything the dispatcher types or says; returns what is heard at once, or null
//     step(t)                 delayed answers, the caller breaking a silence, lines dropping
//     callBack(callId, t)     ring back a call that ended; returns the new call's id, or null if unanswered
//     update(callId, patch, t) the scene changed (truth.js fields); the caller notices if they can see
//     suggestions(callId)     empty unless hints are asked for: the interview is free text
//     callbacks(t)            callers who hung up, dropped or gave up on hold, waiting for a ring back
//     callBackNext(t)         ring back the next one due in that queue; returns the new call's id, or null
//     revisions(callId)       claims the caller changed their story on, with the old and the new value
//     save()                  plain data; attachCaller(dispatch, { saved }) brings the callers back
//     dispose()
//   }
// Every line goes through dispatch.line() and what the caller claims through dispatch.heard(), so the
// call record, the incident and its timeline only ever hold what was said. The core keeps the calls;
// picking one up puts whichever was live on hold.
import { createCaller } from "./caller.js";
import { RELATIONS, TEMPERAMENTS } from "./profile.js";
import { truthFor, sceneTruth } from "./truth.js";
import { createCallbackQueue } from "./callbacks.js";
import { revisionsIn, revisionNote } from "./revisions.js";
import { addressNote } from "./addressConfirm.js";

export { createCaller } from "./caller.js";
export { truthFor, placeFor } from "./truth.js";
export { createCallbackQueue, CALLBACK } from "./callbacks.js";
export { revisionsIn, revisionNote, isChange } from "./revisions.js";
export { guessMedical, WRONG_NONE_RATE } from "./guess.js";
export { createAddressCheck, addressNote, addressQuestion, ADDRESS_PROMPTS, ADDRESS_KINDS, WRONG_ADDRESS_COST_S } from "./addressConfirm.js";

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
  if (s.caller?.source) profile.source = s.caller.source;
  if (s.caller?.location === "vague") profile.vague = true;
  if (s.caller?.location === "exact") profile.knowsAddress = true;
  if (!s.scen) profile.relation ??= "bystander";
  return createCaller({ truth, seed, id, profile });
}

export function attachCaller(dispatch, { rng = Math.random, saved = null } = {}) {
  const live = new Map(); // call id -> { person, rangAt }
  let adopting = null;    // the person being rung back, who keeps their memory of the first call
  const queue = createCallbackQueue({ saved: saved?.callbacks });
  const story = new Map(saved?.revisions ?? []); // call id -> [{ field, from, to, t, noted }]
  const addressNotes = new Map(saved?.addressNotes ?? []); // call id -> [{ text, t }] held until linked

  // File the revisions that have not been noted on an incident yet. A revision made before the
  // dispatcher opened an incident is held and posted when the call is linked (dispatch.link).
  function fileRevisions(call, incident, t) {
    const fresh = (story.get(call) ?? []).filter((r) => !r.noted);
    if (!incident || !fresh.length) return;
    for (const r of fresh) r.noted = true;
    dispatch.note(incident, revisionNote(fresh), { t });
  }

  // Address confirmations made before the call is linked to an incident wait here, then go on
  // the incident timeline in order when dispatch.link fires.
  function fileAddressNotes(call, incident) {
    const held = addressNotes.get(call) ?? [];
    if (!incident || !held.length) return;
    for (const n of held) dispatch.note(incident, n.text, { t: n.t });
    addressNotes.delete(call);
  }

  // A caller is rebuilt from the same seed by saying to them again everything that was said, so a
  // person is kept as { first: their first call, seed, said: [[method, ...args]], caller }.
  const meet = (first, seed, situation, said = []) => {
    const caller = callerFor(dispatch.map, first, situation, seed);
    for (const [method, ...args] of said) caller[method](...args);
    return { first, seed, said, caller };
  };
  const tell = (person, method, ...args) => { person.said.push([method, ...structuredClone(args)]); return person.caller[method](...args); };

  if (saved) {
    const people = saved.people.map((p) => meet(p.first, p.seed, dispatch.truth(p.first), structuredClone(p.said)));
    for (const [call, i, rangAt] of saved.live) live.set(call, { person: people[i], rangAt });
  }

  function relay(call, out, t) {
    const person = live.get(call)?.person;
    for (const l of out.lines) dispatch.line(call, "caller", l.text, l.t);
    const fields = toRecord(dispatch, person?.caller.truth.at, out.reports);
    if (Object.keys(fields).length) {
      const prior = Object.fromEntries(Object.entries(dispatch.call(call)?.reported ?? {}).map(([k, v]) => [k, v.value]));
      const revs = revisionsIn(prior, fields).map((r) => ({ ...r, t }));
      dispatch.heard(call, fields, t);
      if (revs.length) {
        story.set(call, [...(story.get(call) ?? []), ...revs.map((r) => ({ ...r, noted: false }))]);
        fileRevisions(call, dispatch.call(call)?.incident, t);
      }
    }
    for (const ev of out.events) if (ev.type === "addressCheck") {
      const text = addressNote(ev);
      const incident = dispatch.call(call)?.incident ?? null;
      if (incident) dispatch.note(incident, text, { t });
      else addressNotes.set(call, [...(addressNotes.get(call) ?? []), { text, t }]);
    }
    const over = out.events.find((e) => e.type === "disconnected" || e.type === "ended");
    if (over) {
      // A caller who hung up, dropped or gave up on hold is put in the callback queue; one the
      // dispatcher released, or a prank, is not.
      if (over.type === "disconnected" && !person?.caller.truth.prank) {
        const was = dispatch.call(call);
        queue.add({
          call, phone: person?.caller.profile.callback, incident: was?.incident ?? null,
          priority: was?.incident ? dispatch.incidentById(was.incident)?.priority ?? 3 : 3,
          endedAt: over.t, why: over.why ?? "",
        });
      }
      dispatch.hangUp(call, over.type === "ended" ? "dispatcher" : over.why === "line dropped" ? "lost" : "caller", over.t);
    }
  }

  const off = [
    dispatch.on("dispatch.ring", ({ fact }) => {
      // A police-only call (police/patrol.js) has no medical caller: that module files its fields.
      if (!fact.truth || fact.truth.police) return;
      const seed = `${fact.call}:${Math.floor(rng() * 1e9)}`;
      live.set(fact.call, { person: adopting ?? meet(fact.call, seed, fact.truth), rangAt: fact.t });
    }),
    dispatch.on("dispatch.answer", ({ fact }) => {
      for (const other of dispatch.calls({ open: true })) if (other.id !== fact.call && other.state === "active") dispatch.hold(other.id, fact.t);
      const person = live.get(fact.call)?.person;
      if (!person) return;
      relay(fact.call, tell(person, person.caller.state.status === "hold" ? "resume" : "answer", fact.t), fact.t);
    }),
    dispatch.on("dispatch.hold", ({ fact }) => { const p = live.get(fact.call)?.person; if (p) tell(p, "hold", fact.t); }),
    dispatch.on("dispatch.end", ({ fact }) => { const p = live.get(fact.call)?.person; if (p) tell(p, "release", fact.t); }),
    // A call linked to an incident after the caller already changed their story: file it there.
    dispatch.on("dispatch.link", ({ fact }) => {
      fileRevisions(fact.call, fact.incident, fact.t);
      fileAddressNotes(fact.call, fact.incident);
    }),
    // An incident that is closed has nobody left to ring back.
    dispatch.on("dispatch.close", ({ fact }) => {
      for (const call of dispatch.incidentById(fact.incident)?.calls ?? []) queue.remove(call);
    }),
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

  function say(call, text, t = dispatch.time) {
    const person = live.get(call)?.person;
    if (!person || dispatch.call(call)?.state !== "active") return null;
    dispatch.line(call, "dispatcher", text, t);
    const out = tell(person, "ask", text, t);
    relay(call, out, t);
    return out.lines.map((l) => l.text).join(" ") || null;
  }

  function step(t) {
    for (const [call, { person, rangAt }] of live) {
      const { caller } = person;
      const state = dispatch.call(call)?.state;
      if (!state || state === "ended") continue;
      // Nobody picked up.
      if (state === "ringing") { if (t - rangAt > 45 + caller.profile.patience) dispatch.hangUp(call, "caller", t); continue; }
      const was = caller.state.lastAt, out = caller.tick(t);
      // Most ticks do nothing; only the ones that did are kept.
      if (out.lines.length || out.events.length || caller.state.lastAt !== was) person.said.push(["tick", t]);
      relay(call, out, t);
    }
  }

  function callBack(call, t = dispatch.time) {
    const person = live.get(call)?.person, was = dispatch.call(call);
    if (!person || was?.state !== "ended") return null;
    const out = tell(person, "callBack", t);
    if (!out.events.some((e) => e.type === "answered")) {
      if (out.events.some((e) => e.type === "no_answer")) queue.attempt(call, t, { answered: false });
      return null;
    }
    queue.attempt(call, t, { answered: true });
    adopting = person;
    const id = dispatch.ring(dispatch.truth(call), { t });
    adopting = null;
    dispatch.answer(id, t);
    if (was.incident) dispatch.link(was.incident, id, t);
    relay(id, out, t);
    return id;
  }

  function callBackNext(t = dispatch.time) {
    let next = queue.due(t);
    while (next && next.incident && ["cleared", "closed"].includes(dispatch.incidentById(next.incident)?.status)) {
      queue.remove(next.call);
      next = queue.due(t);
    }
    return next ? callBack(next.call, t) : null;
  }

  return {
    say, step, callBack, callBackNext,
    /** Callers waiting for a ring back, in the order they will be rung. */
    callbacks: (t = dispatch.time) => queue.list(t),
    /** Claims the caller changed their story on, oldest first. */
    revisions: (call) => structuredClone(story.get(call) ?? []),
    update(call, patch, t = dispatch.time) { const p = live.get(call)?.person; if (p) tell(p, "update", patch, t); },
    save() {
      const people = [...new Set([...live.values()].map((x) => x.person))];
      return structuredClone({
        people: people.map(({ first, seed, said }) => ({ first, seed, said })),
        live: [...live].map(([call, x]) => [call, people.indexOf(x.person), x.rangAt]),
        callbacks: queue.save(),
        revisions: [...story],
        addressNotes: [...addressNotes],
      });
    },
    suggestions: (call, { hints = false } = {}) => (hints && live.has(call) ? [...HINTS] : []),
    dispose() { for (const undo of off) undo(); live.clear(); },
  };
}
