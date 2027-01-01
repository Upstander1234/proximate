// radio/: the field crews and what they say. Every unit on the books is played by an AI crew until
// somebody claims it: it takes the page, turns out, drives the city's roads, finds the patient,
// reports, asks where to take them, transports and goes back to quarters. Dispatch only ever hears
// what goes over the air and on the status board (./field.js).
//
// attachCrews(dispatch, opts) -> {
//   say(unitId | "all", text, t)   the dispatcher keys up; the crew answers if it is an AI one
//   welfare(unitId, t)             the dispatcher checks on a quiet crew on a call; recorded on the radio
//   claim(unitId), unclaim(unitId) a person plays this unit: it is paged and updated, never driven
//   crew(unitId)                   that unit's radio and status keys (./field.js), for the person
//   step(t), dispose()
//   save()                         plain data; { saved } in opts puts the crews back to work
// }
// opts: rng; pace multiplies every crew delay (below 1 hurries them); patients(truth) makes the
// patient a crew will find (./findings.js).
//
// [G] every delay below is a game setting.
import { crewRadio } from "./field.js";
import { findingsOf, patientFor } from "./findings.js";
import { readTransmission } from "./replies.js";
import { pageText, updateText, minutes } from "./words.js";
import { handoffText, HANDOFF_S } from "./handoff.js";
import { rolesOf } from "../core/crewRoles.js";
import { fireAt } from "../../incident/domains/fires.js";
import { isPoliceOnly } from "../police/patrolTypes.js";
import { responseModeOf } from "../core/response.js";
import { welfareText } from "../core/timers.js";
import { AI_CREW_STEPS, guardAiCrewAction } from "../../call/aiCrew.js";
import { rollMistake, omitStep } from "../../sim3d/call/npcMistake.js";

const ACK_S = [4, 10], TURNOUT_S = [20, 50], REPLY_S = [3, 6], ON_SCENE_S = [2, 4];
const CONTACT_S = [30, 60], ASSESS_S = [60, 100], SCENE_S = [240, 420];
const DEST_WAIT_S = 45, TURNOVER_S = [300, 480], EMPTY_S = [45, 90], SUPPORT_CLEAR_S = [90, 180], UPDATE_S = 4;

const isAmbulance = (u) => u.kind === "ambALS" || u.kind === "ambBLS" || u.kind === "helicopter";
const HAZARD_POLICE = /violen|weapon|assault|aggress|gun|knife|traffic/i;
const HAZARD_FIRE = /fire|smoke|gas|wire|water|chemical|hazmat|fuel|entrap|extric/i;
const FIRE_S = [600, 900];
const FIRE_POLL_S = 15; // how often a crew at a recorded fire looks to see whether it is still burning
const POLICE_HOLD_S = 30; // [G] how often an officer holding a police-only call checks for its outcome

export function attachCrews(dispatch, { rng = Math.random, pace = 1, patients = patientFor, saved = null, mistakeRng = null } = {}) {
  const mRng = mistakeRng ?? rng;
  const crews = new Map(); // unit id -> what that crew is doing
  const calls = new Map(); // incident id -> { patient, made, madeAt, arrivedAt, taken, updates }
  const queue = [];        // what is due: { at, seq, job, args, unit, gen } (names, so it can be saved)
  let now = dispatch.time, seq = saved?.seq ?? 0;

  const between = ([a, b]) => a + rng() * (b - a);
  const later = (s, job, ...args) => queue.push({ at: now + s * pace, seq: ++seq, job, args });
  const crewOf = (id) => {
    let c = crews.get(id);
    if (!c) crews.set(id, (c = { id, radio: crewRadio(dispatch, id), gen: 0, stage: "idle", claimed: false, incident: null, address: null, hospital: null, found: null, told: {}, lastSaid: null, busy: false }));
    return c;
  };
  /** Do a job (see jobs) after s seconds, unless the crew has been re-tasked in the meantime. */
  const then = (c, s, job, ...args) => queue.push({ at: now + s * pace, seq: ++seq, job, args, unit: c.id, gen: c.gen });
  /** The crew's own status keys must not look to us like the dispatcher releasing them. */
  const own = (c, fn) => { c.busy = true; try { fn(); } finally { c.busy = false; } };
  const callOf = (id) => {
    let x = calls.get(id);
    if (!x) calls.set(id, (x = { patient: null, made: false, taken: false, updates: null }));
    return x;
  };
  function patientOn(id) {
    const x = callOf(id);
    if (!x.made) { x.made = true; x.madeAt = now; x.patient = patients(dispatch.truth(id)); }
    return x.patient;
  }
  /** The patient is found: from here their case's events run. */
  function reach(x, rt) { x.arrivedAt ??= now; rt?.arrive(); }
  const inc = (id) => dispatch.incidentById(id);
  const onCall = (id) => dispatch.units().filter((u) => u.incident === id);
  const place = (id) => dispatch.placeOf(id)?.name ?? "the address";

  /** The reported values as one crew has had them read out, to tell news from a repeat. */
  const heardOn = (call) => Object.fromEntries(Object.entries(call.reported).map(([k, v]) => [k, JSON.stringify(v.value)]));

  // ---- Paging ----
  function page(unitId) {
    const c = crewOf(unitId), view = dispatch.unit(unitId), call = inc(view.incident);
    if (!call) return;
    c.gen++;
    c.stage = "paged"; c.incident = call.id; c.address = call.address; c.hospital = null; c.found = null;
    c.told = heardOn(call);
    dispatch.radio({ from: "dispatch", to: unitId, kind: "page", incident: call.id, text: pageText(view.callsign, call, dispatch.placeOf(call.address)?.name) });
    patientOn(call.id);
    if (c.claimed) return;
    dispatch.stop(unitId);
    then(c, between(ACK_S), "ack");
  }

  function ack(c) {
    own(c, () => c.radio.copy(`Copy, priority ${inc(c.incident).priority}.`));
    then(c, between(TURNOUT_S), "respond");
  }

  function respond(c) {
    const call = inc(c.incident);
    if (!call) return;
    c.address = call.address;
    if (!c.address) { c.stage = "waiting"; own(c, () => c.radio.say("We need an address before we can roll.")); return; }
    const trip = dispatch.drive(c.id, c.address, { code3: responseModeOf(call) === "lights" });
    if (!trip) {
      c.stage = "waiting";
      const air = dispatch.unit(c.id).air;
      own(c, () => c.radio.say(air ? `Unable to launch, ${air.reasons.join(", ")}.` : "The road is closed, we cannot get through."));
      return;
    }
    c.stage = "responding";
    own(c, () => c.radio.enroute(trip.etaS));
  }

  // ---- At the address ----
  function arrived(c) {
    c.stage = "onscene";
    own(c, () => c.radio.onScene());
    const call = inc(c.incident), truth = dispatch.truth(c.incident), view = dispatch.unit(c.id);
    if (truth?.at && truth.at !== c.address) {
      c.stage = "searching";
      then(c, between(EMPTY_S), "nobody");
      return;
    }
    if (!isAmbulance(view)) return support(c);
    const x = callOf(c.incident);
    if (x.taken) return then(c, between(EMPTY_S), "goClear", "Patient already transported. Clear and returning.");
    if (!patientOn(c.incident)) {
      // At a fire an ambulance stands by for whoever comes out.
      const fire = call.type === "fire";
      return then(c, between(fire ? FIRE_S : EMPTY_S), "goClear", fire ? "No patients from the fire. Clear and returning." : "No patient found. Clear and returning.");
    }
    then(c, between(CONTACT_S), "contact");
  }

  function contact(c) {
    const x = callOf(c.incident);
    c.stage = "contact";
    reach(x, x.patient);
    own(c, () => c.radio.contact());
    then(c, between(ASSESS_S), "assess");
  }

  function assess(c) {
    guardAiCrewAction("assess");
    report(c);
    backup(c);
    then(c, between(SCENE_S), "decide");
  }

  function report(c, { repeat = false } = {}) {
    guardAiCrewAction("report");
    const rt = callOf(c.incident).patient;
    if (!rt) return;
    c.found = findingsOf(rt, dispatch.unit(c.id));
    let text = c.found.text;
    // W144: another unit can leave a step out of a report. The first report is filed once; asking
    // again gives the full report and names the correction. It never invents a reading or a fact.
    if (!c.reportChecked) {
      c.reportChecked = true;
      const mis = rollMistake({ role: "otherUnit", panic: 0, mood: "steady", near: false, hearing: 1,
        running: false, languageMismatch: 0 }, mRng);
      if (mis?.kind === "omitStep") {
        const steps = text.replace(/\.$/, "").split(", ");
        const picked = omitStep(steps, mRng);
        if (picked.omitted) {
          c.reportMistake = { kind: "omitStep", omitted: picked.omitted, fixed: false };
          c.omittedText = `${picked.kept.join(", ")}.`;
        }
      }
    }
    if (c.reportMistake && !c.reportMistake.fixed) {
      if (repeat) { c.reportMistake.fixed = true; text = `Correction, ${c.found.text}`; }
      else text = c.omittedText;
    }
    c.lastSaid = text;
    own(c, () => c.radio.report(text, c.found.info));
  }

  /** What an ambulance crew asks for once they have seen the patient. */
  function backup(c) {
    guardAiCrewAction("request");
    const others = onCall(c.incident), view = dispatch.unit(c.id);
    if (c.found?.critical && view.level !== "ALS" && !others.some((u) => u.kind === "ambALS")) own(c, () => c.radio.request("als", "the patient is critical"));
    if (c.found?.arrest && !others.some((u) => u.kind === "engine" || u.kind === "truck")) own(c, () => c.radio.request("engine", "cardiac arrest, we need hands"));
  }

  /** Engines, police and the supervisor: hold the scene, and call for what is missing. */
  function support(c) { guardAiCrewAction("wait"); then(c, between(CONTACT_S), "hold"); }

  function hold(c) {
    const view = dispatch.unit(c.id), call = inc(c.incident);
    c.stage = "holding";
    // A police-only call (dispatch/police/) is worked by the police modules. The officer holds the
    // scene until the outcome is on the record, then clears; there is no patient to look for.
    if (view.agency === "police" && isPoliceOnly(call.type)) {
      if (call.status === "closed" || call.reported.outcome) then(c, between(SUPPORT_CLEAR_S), "goClear");
      else then(c, POLICE_HOLD_S, "hold");
      return;
    }
    const others = onCall(c.incident), x = callOf(c.incident);
    const coming = x.taken || others.some(isAmbulance);
    const rt = patientOn(c.incident);
    if (rt && !coming && view.agency !== "police") {
      reach(x, rt);
      report(c);
    }
    if (rt && !coming) own(c, () => c.radio.request("als", "we have a patient and no ambulance assigned"));
    const hazards = (dispatch.truth(c.incident)?.hazards ?? []).join(" ");
    if (HAZARD_POLICE.test(hazards) && view.agency !== "police" && !others.some((u) => u.agency === "police")) own(c, () => c.radio.request("police", "the scene is not safe"));
    if (HAZARD_FIRE.test(hazards) && view.agency !== "fire" && !others.some((u) => u.agency === "fire")) own(c, () => c.radio.request("engine", "there is a hazard here"));
    // Nothing to hold the scene for: an ambulance has already left, or there was never a patient.
    // At a fire in the shared incident state (fires.js) the crew stays until the fire is out; a
    // fire that exists only as a report gets the fixed wait.
    if (call.type === "fire") {
      if (firesAt(call.address).length) then(c, between([FIRE_POLL_S, FIRE_POLL_S + 10]), "fireWatch");
      else then(c, between(FIRE_S), "goClear");
    } else if (x.taken || !rt) then(c, between(SUPPORT_CLEAR_S), "goClear");
  }

  /** Every fire recorded at an address, if the incident state has any. */
  const firesAt = (address) => Object.values(dispatch.incident.read("fire").byId).filter((f) => f.at === address);

  /** Holding at a fire: stay while it burns and go clear once it is out. A fire the fireground has
   * water on is out only when fires.js says so (fire.out); a fire with no water on it may also
   * have simply burned out. */
  function fireWatch(c) {
    if (c.stage !== "holding") return;
    const fires = firesAt(c.address);
    const out = (f) => f.out || (!f.water && fireAt(f, now).floors.length === 0);
    if (!fires.length || fires.every(out)) { goClear(c, "Fire is out. Clear and returning."); return; }
    then(c, FIRE_POLL_S, "fireWatch");
  }

  /** The scene is worked: stay, go, or ask where. */
  function decide(c) {
    const x = callOf(c.incident), rt = x.patient;
    if (x.taken) return goClear(c, "Patient already transported. Clear and returning.");
    if (rt?.refusal?.refusing) return goClear(c, "Patient is refusing transport. Clear and returning.");
    report(c);
    const set = inc(c.incident).destination;
    if (set) return transport(c, set);
    c.stage = "asking";
    own(c, () => c.radio.askDestination());
    then(c, DEST_WAIT_S, "noAnswer");
  }

  /** With nothing from dispatch: the nearest hospital equipped for what the crew found. */
  function pickHospital(c) {
    const call = inc(c.incident), sc = callOf(c.incident).patient?.scenario;
    const child = sc?.age != null && sc.age < 15;
    const need = child ? "pediatric"
      : call.type === "trauma" || call.type === "mvc" || sc?.cat === "trauma" ? "trauma"
      : call.type === "stroke" ? "stroke"
      : call.type === "chestPain" || call.type === "cardiacArrest" ? "cardiac"
      : call.type === "behavioral" ? "psychiatric" : null;
    const all = dispatch.hospitals().filter((h) => (child || !h.designations?.pediatricOnly) && (need === "psychiatric" || !h.capabilities.includes("psychiatric")));
    const fit = need ? all.filter((h) => h.capabilities.includes(need)) : all;
    const ranked = (fit.length ? fit : all).map((h) => ({ h, s: dispatch.eta(c.id, h.id) })).filter((r) => r.s != null).sort((a, b) => a.s - b.s);
    return (ranked[0]?.h ?? dispatch.hospitals()[0]).id;
  }

  function transport(c, hospital) {
    guardAiCrewAction("transport");
    const x = callOf(c.incident);
    x.taken = true;
    c.hospital = hospital; c.stage = "transporting";
    own(c, () => c.radio.transporting(hospital));
    dispatch.drive(c.id, hospital, { code3: c.found?.critical ?? true });
    release(c.incident);
  }

  /** Whoever is only holding the scene has nothing left to hold, unless it is still burning. */
  function release(id) {
    if (inc(id)?.type === "fire") return;
    for (const o of crews.values()) if (o.incident === id && o.stage === "holding") then(o, between(SUPPORT_CLEAR_S), "leave");
  }

  // ---- Going home ----
  function home(c) {
    c.stage = "returning"; c.hospital = null;
    dispatch.drive(c.id, dispatch.unit(c.id).home, { code3: false });
  }
  function goClear(c, text) {
    const id = c.incident;
    const ambulance = isAmbulance(dispatch.unit(c.id));
    own(c, () => c.radio.clear(text));
    home(c);
    // The last ambulance leaving ends what the others were there for.
    if (ambulance && !onCall(id).some(isAmbulance)) release(id);
  }
  /** Dispatch took the unit off the call, or closed it. */
  function cancelled(c) {
    // Nobody is put out of the back of a moving ambulance.
    if (c.stage === "transporting") { own(c, () => c.radio.say("We have a patient aboard, continuing to the hospital.")); return; }
    c.gen++;
    dispatch.stop(c.id);
    c.stage = "returning";
    // A police-only call the police modules closed (outcome filed) sends the officer home without
    // the cancelled line: the outcome was the last word on that call.
    const closed = dispatch.incidentById(c.incident);
    if (closed?.disposition && isPoliceOnly(closed.type)) { home(c); return; }
    then(c, between(REPLY_S), "turnBack");
  }

  // ---- What we hear ----
  const offStatus = dispatch.on("unit.status", (e) => {
    const { id, status } = e.fact;
    if (status === "dispatched") return page(id);
    const c = crews.get(id);
    if (!c || c.busy || c.claimed || c.stage === "idle" || c.stage === "returning") return;
    if (status === "clear" || status === "available" || status === "unavailable") cancelled(c);
  });

  const offArrive = dispatch.onArrive(({ unit, to }) => {
    const c = crews.get(unit);
    if (!c || c.claimed) return;
    if (c.stage === "responding" && to === c.address) then(c, between(ON_SCENE_S), "arrived");
    else if (c.stage === "transporting" && to === c.hospital) {
      c.stage = "atHospital";
      own(c, () => c.radio.atHospital(c.hospital));
      // The transport ends in a handoff: the crew reports the patient to the receiving team
      // before the turnover wait, then clears.
      then(c, between(HANDOFF_S), "handoff");
    } else if (c.stage === "returning" && to === dispatch.unit(unit).home) {
      c.stage = "idle";
      // Not if they have been given another call on the way back.
      const status = dispatch.unit(unit).status;
      if (status === "clear") own(c, () => c.radio.available());
      else if (status === "unavailable") dispatch.status(unit, status, { at: to }); // in quarters, still off the board
    }
  });

  const offDestination = dispatch.on("dispatch.destination", (e) => {
    for (const c of crews.values()) {
      if (c.claimed || c.incident !== e.fact.incident || c.busy) continue;
      if (c.stage === "asking") then(c, between(REPLY_S), "told");
      else if (c.stage === "transporting" && c.hospital !== e.fact.hospital) then(c, between(REPLY_S), "diverted");
    }
  });

  /** News on a call after its units were paged: read it to them once, after the taker stops typing. */
  const offReport = dispatch.on("dispatch.report", (e) => {
    const { incident, fields, from } = e.fact;
    if (from !== "caller" && from !== "dispatcher") return;
    const x = callOf(incident);
    const fresh = !x.updates;
    x.updates = { ...x.updates, ...fields };
    if (fresh) later(UPDATE_S, "update", incident);
  });
  function update(id) {
    const x = callOf(id), fields = x.updates, call = inc(id);
    x.updates = null;
    if (!call || !fields) return;
    for (const u of onCall(id)) {
      const c = crews.get(u.id);
      if (!c || c.incident !== id || !["dispatched", "enroute", "onscene", "patientContact"].includes(u.status)) continue;
      const news = Object.fromEntries(Object.entries(fields).filter(([k]) => c.told[k] !== JSON.stringify(call.reported[k]?.value)));
      c.told = heardOn(call);
      const text = updateText(u.callsign, call, news, dispatch.placeOf(call.address)?.name);
      if (text) dispatch.radio({ from: "dispatch", to: u.id, kind: "info", incident: id, text });
      const moved = call.address && call.address !== c.address;
      if (moved && !c.claimed && (c.stage === "responding" || c.stage === "searching" || c.stage === "waiting")) {
        c.gen++;
        then(c, between(REPLY_S), "reroute");
      }
    }
  }

  // ---- The dispatcher on the air ----
  function answer(c, text) {
    const view = dispatch.unit(c.id), heard = readTransmission(text, dispatch.hospitals());
    const where = () => {
      if (c.stage === "responding") return `En route to ${place(c.address)}.`;
      if (c.stage === "transporting") return `En route to ${place(c.hospital)}.`;
      if (c.stage === "atHospital") return `At ${place(c.hospital)}.`;
      if (c.stage === "returning") return `Returning to ${place(view.home)}.`;
      if (c.stage === "idle") return `In quarters at ${place(view.home)}.`;
      if (c.stage === "paged") return "Getting to the truck.";
      return `At ${place(c.address)}.`;
    };
    const eta = () => {
      const trip = dispatch.tripOf(c.id);
      return trip ? `${where()} ${minutes(trip.etaS)} out.` : where();
    };
    const say = (t) => { c.lastSaid = t; own(c, () => c.radio.say(t)); };
    const withPatient = ["contact", "asking", "transporting"].includes(c.stage);
    if (heard.ask === "none") return;
    if (heard.ask === "repeat") return say(c.lastSaid ?? "Nothing further.");
    if (heard.ask === "eta" || heard.ask === "location") return say(eta());
    if (heard.ask === "status") return say(withPatient && c.found ? `${where()} ${c.found.text}` : eta());
    if (heard.ask === "patient") return withPatient ? report(c, { repeat: true }) : say("We are not with a patient.");
    if (heard.ask === "destination") {
      if (!c.incident || !withPatient) return say("Copy.");
      // The crew answers by going: recording it turns them (see dispatch.destination above).
      say(`Copy, ${place(heard.hospital)}.`);
      dispatch.destination(c.incident, heard.hospital);
      return;
    }
    if (heard.ask === "cancel") {
      if (c.stage === "transporting") return say("Negative, we have a patient aboard.");
      if (view.incident) return dispatch.unassign(view.incident, c.id); // cancelled() answers
    }
    say("Copy.");
  }

  function say(unitId, text, t = now) {
    const words = String(text ?? "").trim();
    if (!words) return;
    const c = unitId === "all" ? null : crewOf(unitId);
    const incident = c ? dispatch.unit(unitId).incident ?? c.incident : null;
    dispatch.radio({ from: "dispatch", to: unitId, unit: c ? unitId : null, kind: "info", text: words, incident }, t);
    if (c && !c.claimed) later(between(REPLY_S), "answer", unitId, words);
  }

  /** Check on a quiet crew on a call: a recorded welfare radio call; an AI crew answers its status. */
  function welfare(unitId, t = now) {
    const view = dispatch.unit(unitId), c = unitId === "all" ? null : crewOf(unitId);
    if (!view?.incident) return false;
    dispatch.radio({ from: "dispatch", to: unitId, unit: c ? unitId : null, kind: "welfare", text: welfareText(view.callsign), incident: view.incident }, t);
    if (c && !c.claimed) later(between(REPLY_S), "answer", unitId, "status");
    return true;
  }

  // Every AI crew step is checked against the guard; a treatment verb added to this list throws.
  for (const step of AI_CREW_STEPS) guardAiCrewAction(step);

  // ---- What is due ----
  /** At the hospital door: the patient, as the crew last found them, and who is handing over. */
  function handoff(c) {
    guardAiCrewAction("handoff");
    if (c.stage !== "atHospital") return;
    const roles = rolesOf(dispatch.unit(c.id));
    own(c, () => c.radio.handoff(c.hospital, handoffText({ place: place(c.hospital), found: c.found, roles })));
    then(c, between(TURNOVER_S), "goClear");
  }

  const jobs = {
    ack, respond, arrived, contact, assess, decide, hold, fireWatch, goClear, update, handoff,
    nobody: (c) => own(c, () => c.radio.say("Nobody here needs us. Can you confirm the address?")),
    noAnswer: (c) => { if (c.stage === "asking") transport(c, pickHospital(c)); },
    leave: (c) => { if (c.stage === "holding") goClear(c); },
    turnBack: (c) => { own(c, () => c.radio.copy("Copy, cancelled. Returning.")); home(c); },
    told: (c) => { if (c.stage === "asking") transport(c, inc(c.incident).destination); },
    diverted: (c) => { const to = inc(c.incident).destination; if (c.stage === "transporting" && c.hospital !== to) transport(c, to); },
    reroute: (c) => { own(c, () => c.radio.copy("Copy, new address.")); respond(c); },
    answer: (unitId, words) => { const c = crewOf(unitId); if (!c.claimed) answer(c, words); },
  };
  function run({ job, args, unit, gen }) {
    if (!unit) return jobs[job](...args);
    const c = crewOf(unit);
    if (c.gen === gen && !c.claimed) jobs[job](c, ...args);
  }

  // ---- Saving ----
  /** A saved patient, brought up to the present by living the same stretch of time again. */
  function revive(id, x) {
    const rt = patients(dispatch.truth(id));
    const live = (s) => { for (let left = s; rt && left > 0; left -= 1) rt.update(Math.min(1, left)); };
    live((x.arrivedAt ?? now) - x.madeAt);
    if (x.arrivedAt != null) { rt?.arrive(); live(now - x.arrivedAt); }
    return rt;
  }
  if (saved) {
    queue.push(...structuredClone(saved.queue));
    for (const [id, x] of saved.calls) calls.set(id, { ...structuredClone(x), patient: x.alive ? revive(id, x) : null });
    for (const k of saved.crews) crews.set(k.id, { ...structuredClone(k), radio: crewRadio(dispatch, k.id, k.incident), busy: false });
  }
  const save = () => structuredClone({
    seq, queue,
    crews: [...crews.values()].map(({ radio: _radio, busy: _busy, ...c }) => c),
    calls: [...calls].map(([id, { patient, ...x }]) => [id, { ...x, alive: !!patient }]),
  });

  function step(t) {
    const dt = Math.max(0, t - now);
    now = Math.max(now, t);
    // Each patient lives on while their call is open, whether or not anybody has reached them.
    for (const [id, x] of calls) {
      if (!x.patient || !dt) continue;
      const status = inc(id)?.status;
      // Once they are through the hospital's doors there is nobody left for a crew to look at.
      if (status === "cleared" || status === "closed" || status === "atHospital") x.patient = null;
      else x.patient.update(dt);
    }
    for (;;) {
      queue.sort((a, b) => a.at - b.at || a.seq - b.seq);
      if (!queue.length || queue[0].at > now) break;
      run(queue.shift());
    }
  }

  return {
    say, welfare, step, save,
    claim(unitId) { const c = crewOf(unitId); c.claimed = true; c.gen++; c.incident = dispatch.unit(unitId).incident; dispatch.stop(unitId); },
    unclaim(unitId) { const c = crewOf(unitId); c.claimed = false; c.gen++; c.stage = "idle"; },
    crew: (unitId) => crewOf(unitId).radio,
    dispose() { offStatus(); offArrive(); offDestination(); offReport(); queue.length = 0; crews.clear(); calls.clear(); },
  };
}
