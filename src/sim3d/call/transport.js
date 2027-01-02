// transport.js: what happens after the scene. The phases from loading the patient
// to clearing the hospital, the arrival at the bay, the handoff report and the
// debrief (proposal phase 4). Pure logic: no renderer, no DOM, no physiology.
//
// Two rules hold this file together:
//   - the report can only contain what somebody measured, gave or saw, so nothing
//     here may read a patient or call physio();
//   - the debrief recounts the call, it does not grade it.

import { parseRadioReport, hospitalPrep, prepLabels, bayDelay, radioReadback } from "./radioReport.js";
import { bayStaff, createEdBed } from "./edBay.js";
import { callMoments, clockText, timeSentences, durationText } from "./review.js";
import { negativeLines } from "./negativeFindings.js";
import { createHospitalBoard } from "../../hospital/status.js";
import { createReceiving, planArrival } from "../../hospital/receiving.js";
import { needFromCall, boardAlternatives } from "../../hospital/accept.js";
import { createTraumaAlert, traumaWaitStatus } from "./traumaWait.js";

const PHASES = ["scene", "loading", "transporting", "atHospital", "handoff", "cleared"];

const fmt = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** A building's world position: its node plus its offset, with the map's y sign. */
function placeOf(map, id) {
  const b = (map.buildings ?? []).find((x) => x.id === id);
  if (!b) throw new Error(`no such building on the map: ${id}`);
  const n = map.nodes.find((x) => x.id === b.node);
  if (!n) throw new Error(`building ${id} points at a missing node: ${b.node}`);
  const at = (o) => ({ x: n.x + (o?.dx ?? 0), y: n.y - (o?.dy ?? 0) });
  const p = at(b.offset);
  return { id: b.id, name: b.name, x: p.x, y: p.y,
    // The apron the ambulance stops on. Without one, the building's own position
    // stands in, which for a big hospital is somewhere inside the building.
    bay: b.bay ? at(b.bay) : p,
    designations: b.designations ?? null, capabilities: b.capabilities ?? [] };
}

/**
 * Carry a road route the last stretch into the bay. A route on the road graph ends
 * at a junction node, and a hospital sits off that node by its own offset (60 m at
 * Valley General), so a driver following the route alone stops in the street.
 *
 * The driveway is a curve, not a corner: it leaves along the road's own direction
 * and eases around to the bay, the way a real apron does. A straight line joined at
 * a hard angle made the ambulance swing 10 m wide at the last turn, because no
 * truck with a 7 m body can take a corner that was drawn with none.
 * Takes and returns the polyline shape tripPolyline produces: { pts, len, ... }.
 */
export function extendToBay(poly, x, y, { step = 4, stopShort = 8 } = {}) {
  const pts = poly.pts.map((p) => ({ ...p }));
  const from = pts[pts.length - 1];
  const prev = pts[pts.length - 2] ?? from;
  const span = Math.hypot(x - from.x, y - from.y);
  const gap = span - stopShort;
  if (!(gap > step)) return { ...poly, pts };

  // End point, pulled `stopShort` back along the approach.
  const ex = from.x + ((x - from.x) / span) * gap, ey = from.y + ((y - from.y) / span) * gap;
  // Control point: out along the road's own heading, so the curve starts straight.
  const dl = Math.hypot(from.x - prev.x, from.y - prev.y) || 1;
  const hx = (from.x - prev.x) / dl, hy = (from.y - prev.y) / dl;
  const reach = Math.min(0.6 * gap, 25);
  const cx = from.x + hx * reach, cy = from.y + hy * reach;

  const at = (t) => ({
    x: (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * cx + t * t * ex,
    y: (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * cy + t * t * ey,
  });
  let s = from.s, px = from.x, py = from.y;
  const steps = Math.max(2, Math.ceil(gap / step) * 2);
  for (let i = 1; i <= steps; i++) {
    const p = at(i / steps);
    s += Math.hypot(p.x - px, p.y - py);
    pts.push({ x: p.x, y: p.y, s });
    px = p.x; py = p.y;
  }
  return { ...poly, pts, len: s };
}

export function createTransport({ map, hospitalId = "slice-hospital", bayRadius = 25, log = [], now = () => 0, board = null, need = null, startHour = 14 } = {}) {
  let hospital = placeOf(map, hospitalId);
  // The live city carries a hospital status board (hospital/status.js) even when nobody hands one
  // in: the same board dispatch runs, from the same clock. The slice map keeps the plain bay
  // unless a board is passed, so the slice and its checks stay exactly as they were.
  const live = board ?? (map?.id && map.id !== "slice" ? createHospitalBoard(map, { startHour }) : null);
  const state = {
    phase: "scene", loadedAt: null, departedAt: null, arrivedAt: null,
    handoffAt: null, clearedAt: null, patientAboard: false,
    // The patch to the receiving hospital, and what it got them: when the team is assembled and
    // what they have in the bay. Both come from the player's own words (radioReport.js).
    radioAt: null, teamReadyAt: null, prep: [], readback: "",
    // The patient is on the bed rather than on our cot. Set by the scene when the move
    // finishes (edBay.js), and the crew cannot clear before it.
    onBedAt: null,
    // The receiving desk's answer at the doors (hospital/receiving.js): the room and nurse that
    // took the patient, the team activated, or the refusal and where to go instead. Plain data.
    receiving: null, refusal: null, refusedAt: null, alternatives: [],
    // A trauma alert called from the scene (call/traumaWait.js): the team gathers, waits for the
    // patient, and stands down after a long wait.
    traumaAlert: null,
  };
  let report = null;
  let radio = null;
  let bay = null;
  let desk = null;
  // The scene's own cot-to-bed move (edBay.js), once the scene has one to give. Until the bay has a
  // bed in it that the player can actually push the cot up to, clearing cannot wait on a move that
  // nothing in the world can perform, so the rule below only bites once this is attached.
  let bedTransfer = null;
  const note = (t, text) => { log.push({ t: t ?? now(), text }); };
  const at = (phase) => state.phase === phase;
  /** What this patient needs from a receiving hospital, if the caller did not already say. */
  function needNow() {
    if (need) return need;
    return needFromCall({ tags: radio?.tags ?? [], age: radio?.age ?? null });
  }

  /**
   * The receiving desk's side of the arrival (hospital/receiving.js): does this hospital take the
   * patient, and if so which room, which nurse and how long until a bed is free. Runs only when a
   * status board is attached (always on the live city map).
   */
  function canCallTraumaAlertNow(t) {
    if (!at("scene") && !at("loading")) return false;
    if (!state.traumaAlert) return true;
    return traumaWaitStatus(state.traumaAlert, t)?.state === "stoodDown";
  }
  function arriveAtHospital(t, patchWaitS) {
    if (!live) return;
    const profile = live.profileOf(hospital.id);
    if (!profile) return;
    const status = live.statusOf(hospital.id, t);
    const wanted = needNow();
    desk = createReceiving({ profile, status, need: wanted, arrivalT: t });
    const plan = planArrival({ desk, patchWaitS, arrivalT: t, alternatives: boardAlternatives(live, wanted, hospital.id, t) });
    if (!plan.accepted) {
      // Refusing the wrong destination: the patient stays with us and the crew goes elsewhere.
      state.phase = "diverted"; state.arrivedAt = null; state.refusedAt = t;
      state.refusal = { code: plan.refusal.code, reason: plan.refusal.reason };
      state.alternatives = plan.alternatives;
      state.teamReadyAt = null; state.prep = []; state.receiving = null;
      bay = null; desk = null;
      note(t, `${hospital.name}: ${plan.refusal.reason}`);
      note(t, plan.alternatives.length
        ? `Divert to: ${plan.alternatives.map((x) => x.name).join(", ")}.`
        : "No other hospital is accepting. Take the nearest emergency department.");
      return;
    }
    state.teamReadyAt = t + plan.waitS;
    state.receiving = { ...plan.receiving, teamReadyAt: state.teamReadyAt };
    bay.staff = bayStaff(state.prep, plan.waitS <= 0);
    for (const line of plan.notes) note(t, line);
  }

  return {
    state, phases: PHASES,
    /** The hospital the patient is being taken to; changes when the crew diverts. */
    get hospital() { return hospital; },
    /** The receiving desk for the arrival (hospital/receiving.js), or null. */
    get receiving() { return desk; },
    get report() { return report; },
    /** The radio report as parsed, or null if none was given. */
    get radio() { return radio; },
    /** The receiving bay: its bed and whoever is in it. Null until the ambulance arrives. */
    get bay() { return bay; },

    /**
     * The scene hands over the move it built from the bay's bed and our cot. Attaching it is what
     * makes the patient's being on our cot stop the crew clearing: the rule and the thing that
     * satisfies it arrive together, rather than the rule stranding a player in a bay with no bed.
     */
    attachBedTransfer(tr) { bedTransfer = tr ?? null; return !!bedTransfer; },
    get bedTransfer() { return bedTransfer; },

    /**
     * Take the patient to another hospital instead: after a refusal at the doors or while still
     * rolling. Returns false when there is no status board, the call is not under way, or the
     * destination is not a hospital on the map or is where we already are.
     */
    divertTo(id, t = now()) {
      if (!live) return false;
      if (!at("diverted") && !at("transporting")) return false;
      if (!id || id === hospital.id) return false;
      const b = (map.buildings ?? []).find((x) => x.id === id);
      if (!b || b.type !== "hospital") return false;
      let next;
      try { next = placeOf(map, id); } catch { return false; }
      hospital = next;
      state.phase = "transporting"; state.arrivedAt = null; state.refusedAt = null; state.refusal = null;
      state.teamReadyAt = null; state.prep = []; state.receiving = null; state.alternatives = [];
      state.traumaAlert = null;
      bay = null; desk = null;
      note(t, `Diverted to ${next.name}.`);
      return true;
    },

    /** Put back a saved transport state (a resumed 3D call): phase/times, hospital and radio. */
    restore(saved) {
      if (!saved) return;
      if (saved.hospitalId) { try { const h = placeOf(map, saved.hospitalId); if (h) hospital = h; } catch { /* keep the current hospital */ } }
      radio = saved.radio ? JSON.parse(JSON.stringify(saved.radio)) : null;
      report = saved.report ? JSON.parse(JSON.stringify(saved.report)) : null;
      desk = null; bay = null;
      for (const k of Object.keys(state)) delete state[k];
      Object.assign(state, JSON.parse(JSON.stringify(saved.state ?? {})));
    },

    /**
     * Call a trauma alert to the destination while still on scene. Returns the alert, or null when
     * the call is not on scene or a team is already gathering or waiting. After a stand-down a
     * fresh alert can be called.
     */
    callTraumaAlert(t = now()) {
      if (!canCallTraumaAlertNow(t)) return null;
      const profile = live?.profileOf(hospital.id) ?? null;
      const traumaLevel = profile?.traumaLevel ?? hospital.designations?.traumaLevel ?? null;
      const alert = createTraumaAlert({ calledAt: t, hospitalName: hospital.name, traumaLevel });
      state.traumaAlert = alert;
      note(t, `${alert.label} alerted at ${hospital.name}.`);
      return alert;
    },

    /** True when a trauma alert can be called now (on scene, and no active or standing team). */
    canCallTraumaAlert(t = now()) { return canCallTraumaAlertNow(t); },

    /** The receiving trauma team's status while the crew is still on scene, or null. */
    traumaWait(t = now()) {
      if (!state.traumaAlert || (!at("scene") && !at("loading"))) return null;
      return traumaWaitStatus(state.traumaAlert, t);
    },

    loadPatient(t) {
      if (!at("scene")) return false;
      state.phase = "loading"; state.patientAboard = true; state.loadedAt = t;
      note(t, "Patient loaded.");
      return true;
    },

    depart(t) {
      if (!at("loading")) return false;
      state.phase = "transporting"; state.departedAt = t;
      note(t, `Transporting to ${hospital.name}.`);
      return true;
    },

    /** amb is { x, y, vx, vy }: x and y are the Babylon x and z the map maps onto. */
    update(dt, t, amb) {
      if (!amb) return;
      const speed = Math.hypot(amb.vx ?? 0, amb.vy ?? 0);
      // Whoever drives, the transport starts when the loaded truck pulls away.
      // [G] 2 m/s is a walking-pace roll, more than the truck settles on its springs.
      if (at("loading") && speed > 2) this.depart(t);
      if (!at("transporting")) return;
      const d = Math.hypot(amb.x - hospital.bay.x, amb.y - hospital.bay.y);
      if (d < bayRadius && speed < 0.5) {
        state.phase = "atHospital"; state.arrivedAt = t;
        // What the patch bought: the department has had however long it had to get ready, so the
        // bay is either standing by or still being put together when the doors open.
        const wait = bayDelay(radio);
        state.teamReadyAt = t + wait;
        state.prep = hospitalPrep(radio);
        // A bay that was told we were coming has the bed down with its rails dropped and a
        // slide board on it; one that was told nothing has the bed wherever the last patient
        // left it. That is the patch reaching the move itself and not only the clock.
        bay = { bed: createEdBed({ prepared: radio != null }), staff: bayStaff(state.prep, wait <= 0) };
        note(t, `At the bay at ${hospital.name}. Transport ${fmt(t - state.departedAt)}.`);
        const have = prepLabels(state.prep);
        note(t, have.length
          ? `Waiting for you: ${have.join(", ")}.${wait > 0 ? ` The team is still gathering, ${wait} s out.` : ""}`
          : "Nobody is expecting you. A nurse looks up as the doors open.");
        arriveAtHospital(t, wait);
      }
    },

    /**
     * The patch to the hospital, typed by the player while the truck is rolling. It may be given
     * again: the last one stands, as a second patch does on the radio. Nothing is composed for them
     * and the report's only effect is through what it actually says.
     */
    radioIn(t, text) {
      if (!at("transporting")) return false;
      const parsed = parseRadioReport(text);
      if (parsed.empty) return false;          // keying the mic and saying nothing is not a report
      radio = parsed; state.radioAt = t;
      note(t, `Patched to ${hospital.name}.`);
      // Said back at once. Only words the vocabulary holds reach the line, so it is safe in the
      // log, which is drawn as markup.
      state.readback = radioReadback(parsed);
      note(t, `${hospital.name}: "${state.readback}"`);
      return true;
    },

    /**
     * Whoever is in the bay right now. The team that a patch bought is not standing there
     * the second the doors open; it gathers, and until it has, fewer hands take hold.
     */
    staffNow(t) {
      if (!bay) return [];
      bay.staff = bayStaff(state.prep, state.teamReadyAt == null || t >= state.teamReadyAt);
      return bay.staff;
    },

    /** The move onto the bed finished. Called by the scene, which owns the cot and the bay. */
    patientToBed(t) {
      if (!state.patientAboard) return false;
      state.patientAboard = false; state.onBedAt = t;
      desk?.patientOffCot(t);
      note(t, "Patient moved onto the bed.");
      return true;
    },

    /**
     * `asked` is what the receiving team says back, already worked out by whoever has the record
     * (call/edStaffTalk.js bayQuestions, through transportUi). It is noted and nothing more: this
     * file does not know the vocabulary and should not learn it.
     */
    giveHandoff(t, text, asked = []) {
      if (!at("atHospital")) return false;
      state.phase = "handoff"; state.handoffAt = t; report = text ?? null;
      desk?.giveReport(t);
      const waited = state.teamReadyAt != null && t < state.teamReadyAt;
      note(t, waited
        ? "You give the report to the one nurse who is there. The rest of the team arrives as you finish."
        : "Handoff given to the receiving team.");
      for (const line of asked ?? []) note(t, line);
      return true;
    },

    /**
     * What the team says a moment after taking the patient, once somebody has read the report
     * rather than only matched words in it (call/radioGrade.js judgeReportGaps). Kept apart from
     * the handoff itself so pressing the button never waits on a model.
     */
    sayAtBay(t, lines = []) {
      if (!at("handoff") && !at("clear")) return false;
      for (const line of lines ?? []) note(t, line);
      return (lines ?? []).length > 0;
    },

    /**
     * The player's answer to one thing the team asked, in their own words. Blank means it was
     * left unanswered, which is noted too: the team heard nothing.
     */
    answerAtBay(t, text = "") {
      if (!at("handoff")) return false;
      const said = String(text ?? "").trim();
      // The run log is drawn as markup (sceneUi.js), so the player's words are escaped here.
      const esc = said.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      note(t, said ? `YOU: "${esc}"` : "No answer.");
      return true;
    },

    /**
     * The call ends where it is: a signed refusal or a pronounced death, so nobody is transported.
     * Only before the wheels roll.
     */
    closeOnScene(t, disposition) {
      if (!at("scene") && !at("loading")) return false;
      state.phase = "cleared"; state.clearedAt = t; state.disposition = disposition ?? null;
      state.traumaAlert = null;
      note(t, "Clear of the scene.");
      return true;
    },

    clear(t) {
      if (!at("handoff")) return false;
      // You cannot leave with the patient. This is the one rule in this file that stops the
      // player rather than costing them, because driving off with somebody still strapped to
      // our cot is not a worse handoff, it is a different call.
      if (bedTransfer && state.patientAboard) { note(t, "The patient is still on our cot."); return false; }
      state.phase = "cleared"; state.clearedAt = t;
      desk?.crewRelease(t);
      note(t, "Clear of the hospital.");
      return true;
    },

    times() {
      const d = (a, b) => (a == null || b == null ? null : b - a);
      return {
        // Patient aboard to wheels rolling. Not the whole time on scene: the
        // call's own clock holds that, and the debrief prints these names.
        "loaded to rolling": d(state.loadedAt, state.departedAt),
        transport: d(state.departedAt, state.arrivedAt),
        atBay: d(state.arrivedAt, state.handoffAt),
        // How long the patient waited on the team, which is what a patch buys or costs.
        "team waiting": state.teamReadyAt == null ? null : Math.max(0, state.teamReadyAt - state.arrivedAt),
        "bay to bed": d(state.arrivedAt, state.onBedAt),
        // How long a bed took to free up at the doors, when the hospital desk gave a wait.
        "offload wait": desk ? desk.state.offloadS : null,
        // Arrival at the doors to clear of the hospital: offload delay plus the turn round.
        turnover: d(state.arrivedAt, state.clearedAt),
        total: d(state.loadedAt, state.clearedAt),
      };
    },
  };
}

/**
 * The handoff report. It is built from the observation record, the doses and the
 * player's own findings, and from nothing else: there is deliberately no way in
 * here to reach the patient or the engine, because a report can only say what
 * somebody actually found.
 */
export function buildHandoff({ observed = {}, doses = [], findings = [], hospital = null, age = null, sex = null, chiefComplaint = "" } = {}) {
  const lines = [];
  const who = age != null && sex ? `${age} year old ${sex}` : "Adult patient";
  lines.push(chiefComplaint ? `${who}, ${chiefComplaint}.` : `${who}.`);

  const latest = new Map();
  for (const f of [...findings].sort((a, b) => (a.t ?? 0) - (b.t ?? 0))) latest.set(f.what, f);
  for (const f of [...latest.values()].reverse()) lines.push(`Findings: ${f.text}`);

  const keys = Object.keys(observed);
  if (!keys.length) lines.push("Vitals: none measured.");
  else {
    lines.push("Vitals:");
    for (const k of keys) {
      const o = observed[k];
      lines.push(`  ${k} ${o.value}, taken ${Math.round(o.ageSec)} s ago${o.stale ? " STALE" : ""}`);
    }
  }

  if (!doses.length) lines.push("Treatment: none given.");
  else {
    lines.push("Treatment:");
    // label where the caller gave one (transportUi.js keeps the record's own id alongside it).
    for (const d of doses) lines.push(`  ${d.label ?? d.id}${d.amount != null ? ` ${d.amount} mg` : ""} at ${fmt(d.t ?? 0)}`);
  }

  if (hospital?.name) {
    const lvl = hospital.designations?.traumaLevel;
    lines.push(`Receiving: ${hospital.name}${lvl ? `, trauma level ${lvl}` : ""}.`);
  }
  return { lines, text: lines.join("\n") };
}

/**
 * The debrief: what happened, in order, with the call's own clock, in sentences
 * (review.js). It reports and does not judge; any scoring belongs somewhere the
 * player can argue with it.
 */
export function buildDebrief({ events = [], times = {}, handoff = null, pr, also = [], exposures = [] } = {}) {
  const counts = { attach: 0, dose: 0, finding: 0, refusal: 0 };
  for (const e of events) if (counts[e.kind] !== undefined) counts[e.kind] += 1;

  const lines = callMoments(events, { pr, also }).map((m) => `${clockText(m.t)}  ${m.text}`);
  const after = timeSentences(times);
  // What was checked and came back clear, kept apart from the positive findings above.
  const clearChecks = negativeLines(events);
  if (clearChecks.length) after.push(`Checked, nothing found: ${clearChecks.join("; ")}.`);
  // A6: a refusal is the call's own outcome, so it is recounted here with the capacity assessment
  // that stood at the time, not left as one line among the others. Still only a recount: nothing
  // here says whether refusing was right, the same rule the rest of this file follows.
  const refusals = events.filter((e) => e.kind === "refusal");
  const last = refusals[refusals.length - 1];
  if (last) {
    after.push(`${pr?.Subj ?? "The patient"} ${/agrees/.test(last.id ?? "") ? "agreed to go" : "refused care"} at ${clockText(last.t ?? 0)}.`);
    after.push(last.capacity
      ? "Capacity: awake, not sedated, oxygenated, able to engage."
      : `Capacity: not established (${(last.blockers ?? []).join("; ") || "unknown"}).`);
    if (refusals.length > 1) after.push(`Changed ${refusals.length - 1} time${refusals.length > 2 ? "s" : ""} after that.`);
  }
  // What got through to the crew, and what they did about it (call/scenePpe.js).
  const NAME = { needlestick: "Needlestick", cut: "Cut on glass", splash: "Splash to the eyes" };
  for (const x of exposures) {
    after.push(`${NAME[x.what] ?? "Exposure"} at ${clockText(x.at ?? 0)}. ${
      x.washedAt == null ? "Not washed" : `Washed ${durationText(x.washedAt - x.at)} later`}. ${
      x.reportedAt == null ? "Not reported" : `Reported ${durationText(x.reportedAt - x.at)} later`}.`);
  }
  const rough = events.filter((e) => e.kind === "ride").length; // the drive (call/roughRide.js)
  if (rough) after.push(`Hard moments on the drive with the patient aboard: ${rough}.`);
  after.push(handoff ? "Handoff given." : "No handoff recorded.");
  lines.push(...after);
  return { lines, text: lines.join("\n"), counts };
}
