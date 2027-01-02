// callRadio.js: the dispatch radio for the crew a person plays on a 3D call. The call's own incident
// gets the dispatch record: the page, what the crew sends and what dispatch says back. The dispatcher
// here is the game. It knows what the scenario's dispatch lines said and what comes over the air,
// nothing else. No Babylon and no DOM; ./radioPanel.js draws it.
//
// createCallRadio({ map, incident, scen, scenario, address, state, scene, startHour, police, backup, medcon, onLine }) ->
// null when the map has no such unit, else
// { options(), send(id), say(text), step(t), log(), incidentId, dispose() }
//   state()   -> { call: "available"|"enroute"|"onScene", transport: the transport's phase }
//   police    the call's police response (../../sim3d/call/police.js), or null
//   backup    { ambulance, engine } from ../../sim3d/call/backup.js, or none
//   medcon    medical control (../../sim3d/call/medicalControl.js), or null. While it is on the
//             line, what is sent and said goes to the physician and not to dispatch.
//   scene     optional () => the held scene evidence for radio claims (sim3d/call/radioScene.js)
//   onLine    hears every line dispatch puts on the air, to speak and show it
import { createDispatch } from "../core/index.js";
import { attachCrews } from "./index.js";
import { readRadioClaims } from "./claimCheck.js";
import { clockHM } from "../../sim3d/call/callClock.js";
import { callerNotePlan } from "../../sim3d/call/callNotes.js";

const REPLY_S = [2, 4], COPY_NAG_S = 45, STATUS_CHECK_S = 480; // [G]

/**
 * The reported fields a crew's own words carry: a claim counts when it names the thing it is about
 * and the scene state supports it (claimCheck.js, through the W073 fact guard). No keyword tags.
 */
export function reportedIn(text, scene = null) {
  return readRadioClaims(text, scene);
}

export function createCallRadio({ map, incident, scen, scenario, address, state, scene = null, startHour = 14, police = null, backup = {}, medcon = null, traumaAlert = null, unit = "medic1", rng = Math.random, onLine = () => {} }) {
  const dispatch = createDispatch({ map, incident });
  if (!dispatch.unit(unit)) return null;
  // The other units are the desk's business; on a call only this crew is on the air.
  const crews = attachCrews(dispatch, { rng, patients: () => null });
  crews.claim(unit);
  const me = crews.crew(unit);
  const callsign = dispatch.unit(unit).callsign;
  const replies = [], sent = new Set();
  const notePlan = callerNotePlan(scenario);
  let id = null, callId = null, noteIndex = 0, now = 0, pagedAt = null, arrivedAt = null, nagged = false, checked = false;

  const offRadio = dispatch.on("dispatch.radio", (e) => { if (e.fact.from === "dispatch") onLine(e.fact.text); });
  const dispatcher = (text) => dispatch.radio({ from: "dispatch", to: unit, kind: "info", incident: id, text });
  const answer = (text) => replies.push({ at: now + REPLY_S[0] + rng() * (REPLY_S[1] - REPLY_S[0]), text: `${callsign}, ${text}` });
  const stamp = () => clockHM(startHour, now);

  function recordDueNotes(t) {
    if (!callId) return;
    const elapsed = t - (pagedAt ?? t);
    while (noteIndex < notePlan.length && notePlan[noteIndex].at <= elapsed + 1e-9) {
      dispatch.line(callId, "caller", notePlan[noteIndex].text, t);
      noteIndex += 1;
    }
  }

  function page() {
    // The dispatch lines, not the scenario's title or type: the crew has not seen the patient.
    const lines = (scenario?.dispatch ?? []).join(" ").replace(/\s*\u2014\s*/g, ", ");
    const at = dispatch.ring({ at: address, scen, caller: {} }, { t: now });
    callId = at;
    dispatch.answer(at, now);
    dispatch.heard(at, { address }, now);
    id = dispatch.create(at, { type: "other", priority: 2 }, now);
    dispatch.hangUp(at, "dispatcher", now);
    dispatch.assign(id, unit, now);
    dispatch.send(id, now);
    if (lines) { dispatcher(`${callsign}, caller reports: ${lines}`); dispatch.note(id, lines, { t: now }); }
    me.incident();
    pagedAt = now;
    recordDueNotes(now);
  }

  const phase = () => state();
  const onScene = () => phase().call === "onScene" && ["scene", "loading"].includes(phase().transport);
  const withPatient = () => onScene() || phase().transport === "transporting";

  /** What this crew can key up and say right now: [{ id, label }]. */
  function options() {
    if (!id) return [];
    if (medcon?.open) return medcon.options();
    const p = phase(), out = [];
    const add = (oid, label) => { if (!sent.has(oid)) out.push({ id: oid, label }); };
    if (p.call === "enroute") add("copy", "Copy, responding");
    if (onScene()) {
      if (!sent.has("contact")) add("onscene", "On scene");
      add("contact", "Patient contact");
      // A stood-down team can be alerted again, so availability, not the sent set, decides this.
      if (traumaAlert?.available?.()) out.push({ id: "traumaAlert", label: "Trauma alert" });
    }
    if (p.transport === "transporting") add("transporting", "Transporting");
    if (p.transport === "atHospital" || p.transport === "handoff") add("atHospital", "At hospital");
    if (p.transport === "cleared") add("clear", "Clear and returning");
    if (police && police.state.phase === "none" && p.call !== "available" && p.transport !== "cleared") out.push({ id: "police", label: "Request police" });
    if (p.call !== "available" && p.transport !== "cleared") {
      for (const b of Object.values(backup)) if (b.state.phase === "none") out.push({ id: b.kind, label: b.spec.label });
    }
    if (medcon?.available() && withPatient()) out.push({ id: "medcon", label: "Call medical control" });
    return out;
  }

  function send(oid) {
    if (!options().some((o) => o.id === oid)) return false;
    if (oid === "medcon") return medcon.call(now);
    if (oid.startsWith("mc_")) return medcon.send(oid, now);
    if (oid === "traumaAlert") {
      if (!traumaAlert?.call?.(now)) return false;
      sent.add(oid);
      me.say("Trauma alert.");
      answer(`copy, trauma alert at ${stamp()}.`);
      return true;
    }
    if (oid !== "police") sent.add(oid);
    const hospital = dispatch.incidentById(id)?.destination;
    if (oid === "copy") { me.enroute(); answer(`copy, responding at ${stamp()}.`); }
    else if (oid === "onscene") { me.onScene(); answer(`copy, on scene at ${stamp()}.`); }
    else if (oid === "contact") { me.contact(); answer(`copy, patient contact at ${stamp()}.`); }
    else if (oid === "transporting") {
      const to = dispatch.incident.read("unit").byId[unit]?.at ?? hospital;
      if (to) me.transporting(to); else me.say("Transporting.");
      answer(`copy, transporting at ${stamp()}.`);
    } else if (oid === "atHospital") {
      me.say("At the hospital.");
      answer(`copy, at the hospital at ${stamp()}.`);
    } else if (oid === "clear") {
      me.clear();
      answer(`copy, clear at ${stamp()}.`);
    } else if (oid === "police") {
      me.request("police");
      police.request(now); // says dispatch's answer itself
    } else if (backup[oid]) {
      me.request(backup[oid].spec.need);
      backup[oid].request(now);
    }
    return true;
  }

  /** The crew's own words, typed or spoken. A status or request said outright is one; anything else is a report. */
  function say(text) {
    const words = String(text ?? "").trim();
    if (!id || !words) return false;
    if (medcon?.open) return medcon.say(words, now);
    const has = (oid) => options().some((o) => o.id === oid);
    const q = words.toLowerCase();
    // Police, another ambulance, an engine: any of them asked for in the same breath.
    const asks = /\b(request(ing)?|need|send|get)\b/.test(q);
    const wanted = asks ? [
      /\b(police|pd|law enforcement)\b/.test(q) && "police",
      /\b(another|second|additional|one more|backup) (ambulance|medic|unit|bus|rig)\b|\b(request(ing)?|send)\b[^.]*\bambulance\b/.test(q) && "ambulance",
      /\b(request(ing)?|need|send|get)\b[^.]*\b(engine|fire truck|fire department)\b/.test(q) && "engine",
    ].filter((k) => k && has(k)) : [];
    if (wanted.length) return wanted.map(send).every(Boolean);
    if (/\bpatient contact\b/.test(q) && has("contact")) return send("contact");
    if (/\bon.?scene\b/.test(q) && q.length < 40 && has("onscene")) return send("onscene");
    if (/^(copy|responding|en ?route|show us)\b/.test(q) && q.length < 40) return has("copy") ? send("copy") : (me.copy(words), true);
    if (/\b(clear|available)\b/.test(q) && q.length < 40 && has("clear")) return send("clear");
    me.report(words, reportedIn(words, scene?.() ?? null));
    answer("copy your report.");
    return true;
  }

  function step(t) {
    now = t;
    dispatch.step(t);
    crews.step(t);
    const p = phase();
    if (!id && p.call !== "available") page();
    if (!id) return;
    recordDueNotes(t);
    if (p.call === "onScene") arrivedAt ??= t;
    if (medcon?.open && !withPatient()) medcon.close();
    while (replies.length && replies[0].at <= t) dispatcher(replies.shift().text);
    if (!nagged && p.call === "enroute" && !sent.has("copy") && t - pagedAt > COPY_NAG_S) { nagged = true; dispatcher(`${callsign}, dispatch. Did you copy?`); }
    const reported = dispatch.radioLog(id).some((r) => r.from === unit && r.kind === "report");
    if (!checked && !reported && onScene() && t - arrivedAt > STATUS_CHECK_S) { checked = true; dispatcher(`${callsign}, status check.`); }
  }

  return {
    options, send, say, step,
    get incidentId() { return id; },
    /** Who is on the other end: "medcon" or "dispatch". */
    get line() { return medcon?.open ? "medcon" : "dispatch"; },
    /** The caller's words so far, from the incident's dispatch record. */
    callerNotes: () => (callId ? (dispatch.call(callId)?.lines ?? []).filter((l) => l.who === "caller").map((l) => l.text) : []),
    /** The incident's radio traffic, oldest first: [{ t, who, text }]. */
    log: () => (id ? [
      ...dispatch.radioLog(id).map((r) => ({ t: r.t, who: r.from === "dispatch" ? "Dispatch" : callsign, text: r.text })),
      ...(medcon?.log() ?? []),
    ].sort((a, b) => a.t - b.t) : []),
    dispose() { offRadio(); crews.dispose(); },
  };
}
