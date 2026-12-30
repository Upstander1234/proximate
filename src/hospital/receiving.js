// receiving.js: what happens at the receiving hospital's doors, as rules with no renderer.
//
// The profile says what the hospital can take, the status board says how busy it is, and
// accept.js says yes or no. Once the answer is yes, this file runs the receiving desk for that
// one arrival: does the specialty team get activated, which bay and which nurse take the patient,
// how long the patient stays on our cot (offload delay), where the belongings go, and when the
// crew is released. Nothing here reads a patient or the engine, and nothing here scores the call.
//
// Anchors and settings:
//   - Offload delay is the ambulance patient offload interval (status.js): time from arrival to
//     the patient being transferred to an emergency department bed.
//   - Activation times: published trauma programs commonly aim for the full team at the bedside
//     within 15 minutes; every time below is marked [G] because it is a game setting, not a
//     measured figure. https://www.facs.org/quality-programs/trauma/verification/
//   - Valuables go to the receiving nurse and are signed for; other property stays with the
//     patient. Which items count as valuables is a game setting [G].
import { checkAcceptance } from "./accept.js";

/** [G] Team activation response times, seconds from arrival at the bay. */
export const ACTIVATION = {
  trauma: { label: "Trauma team", teamS: 900, limitedS: 600 },
  stroke: { label: "Stroke team", teamS: 600 },
  stemi: { label: "Cath lab team", teamS: 600 },
  neonatal: { label: "Neonatal team", teamS: 600 },
};

/** [G] A pool of receiving nurse names, drawn deterministically so a save replays the same way. */
export const NURSE_NAMES = [
  "Dana", "Marcus", "Priya", "Elena", "Theo", "Maya", "Owen", "Rosa", "Sam", "Nadia", "Ken", "Iris",
];

/** [G] Property the receiving nurse secures and signs for. Everything else stays with the patient. */
export const VALUABLES = /\b(phone|wallet|purse|cash|money|keys?|jewel(?:le)?ry|ring|watch|credit card|bank card|debit card|licen[cs]e|passport|documents?)\b/i;

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const rand01 = (...parts) => hash32(parts.join("|")) / 4294967296;

function nurseName(hospitalId, t) {
  return NURSE_NAMES[Math.floor(rand01(hospitalId ?? "hospital", "nurse", Math.floor(t / 60)) * NURSE_NAMES.length)];
}

/**
 * The receiving desk for one arrival at one hospital.
 *   profile  hospitalProfile() of the destination
 *   status   board.statusOf(id, arrivalT), or null for a hospital with nothing to report
 *   need     needFromCall() for this patient, or null for "nothing known yet"
 *   arrivalT sim time the crew calls arrive()
 */
export function createReceiving({ profile, status = null, need = null, arrivalT = 0 } = {}) {
  const state = {
    phase: "incoming", check: null, activation: null, bay: null, nurse: null,
    arrivalAt: arrivalT, doorWaitS: 0, bedWaitS: 0, nurseWaitS: 0, offloadS: 0, bedAt: arrivalT,
    reportAt: null, offCotAt: null, releasedAt: null, belongings: [], receipt: [],
  };

  /** The doors open. Refuses or accepts; on acceptance assigns the team, the bay and the nurse. */
  function arrive(t = state.arrivalAt) {
    if (state.phase !== "incoming") return { accepted: state.phase !== "refused", check: state.check };
    state.arrivalAt = t;
    const check = checkAcceptance(profile, status, need);
    state.check = check;
    if (!check.accept) { state.phase = "refused"; return { accepted: false, check }; }
    state.phase = "accepted";

    const ed = status?.ed ?? null;
    const doorWait = status?.door?.waitS ?? 0;
    const req = (need?.needs ?? []).filter((x) => x.required);
    const actService = req.map((x) => x.service)
      .find((s) => ACTIVATION[s] && (status?.services?.[s]?.ok ?? true)) ?? null;
    if (actService) {
      const a = ACTIVATION[actService];
      const limited = actService === "trauma" && (profile?.traumaLevel === 3 || profile?.traumaLevel === 4);
      const teamS = limited ? a.limitedS : a.teamS;
      state.activation = { service: actService, label: a.label, teamS, at: t + doorWait, readyAt: t + doorWait + teamS };
    }

    // A resuscitation bay for a life threat or an activated trauma or neonatal patient; then any
    // free emergency bed; with neither, the patient stays on our cot in the hallway.
    const free = ed ? ed.free : 1;
    const resusFree = ed ? ed.resusFree : 1;
    const resusWanted = !!need?.lifeThreat || actService === "trauma" || actService === "neonatal";
    if (resusWanted && resusFree > 0) {
      const total = Math.max(1, ed?.resusTotal ?? 1);
      state.bay = { kind: "resus", label: `Resus ${1 + Math.floor(rand01(profile?.id, "resus", t) * total)}` };
      state.bedWaitS = 0;
    } else if (free > 0) {
      const total = Math.max(1, ed?.beds ?? 1);
      state.bay = { kind: "acute", label: `Bed ${1 + Math.floor(rand01(profile?.id, "bed", t) * total)}` };
      state.bedWaitS = 0;
    } else {
      state.bay = { kind: "hallway", label: "the hallway" };
      state.bedWaitS = Math.max(60, status?.offloadS ?? 1800);
    }

    const nurseFree = ed ? ed.nurseFree : 1;
    state.nurseWaitS = nurseFree > 0 ? 0 : Math.max(60, status?.offloadS ?? 600);
    state.doorWaitS = doorWait;
    state.offloadS = doorWait + Math.max(state.bedWaitS, state.nurseWaitS);
    state.bedAt = t + state.offloadS;
    state.nurse = { name: nurseName(profile?.id, t), at: t + doorWait + state.nurseWaitS };
    return { accepted: true, check, activation: state.activation, bay: state.bay, nurse: state.nurse, doorWaitS: doorWait, offloadS: state.offloadS };
  }

  /** Is an emergency department bed and a nurse free for this patient yet? */
  function bedReady(t) {
    return state.phase !== "incoming" && state.phase !== "refused" && t >= state.bedAt;
  }

  /** The report is given. It can be given before a bed is free; the patient is still on our cot. */
  function giveReport(t) {
    if (state.phase === "incoming" || state.phase === "refused") return false;
    state.reportAt = t;
    if (state.phase === "accepted") state.phase = "handedOff";
    return true;
  }

  /** The patient is off our cot and on the emergency department bed. Refused until the bed is ready. */
  function patientOffCot(t) {
    if (state.phase !== "accepted" && state.phase !== "handedOff") return false;
    if (t < state.bedAt) return false;
    state.offCotAt = t;
    return true;
  }

  /**
   * Belongings handed to the receiving nurse: valuables are secured and signed for by name,
   * everything else goes with the patient. Items may be strings or { item }. Returns the receipt
   * ({ count, valuables, personal, receipt, belongings }) or null when nobody is receiving.
   */
  function handoverBelongings(items = [], t = state.arrivalAt) {
    if (state.phase === "incoming" || state.phase === "refused") return null;
    const list = Array.isArray(items) ? items : [];
    const by = state.nurse?.name ?? "the nurse";
    const fresh = [];
    for (const raw of list) {
      const label = String(typeof raw === "string" ? raw : raw?.item ?? "").trim();
      if (!label) continue;
      if (state.belongings.some((b) => b.item.toLowerCase() === label.toLowerCase())) continue;
      const valuable = VALUABLES.test(label);
      fresh.push({ item: label, kind: valuable ? "valuable" : "personal", with: valuable ? "nurse" : "patient", secured: valuable, by: valuable ? by : null, at: t });
    }
    state.belongings.push(...fresh);
    const valuables = fresh.filter((b) => b.kind === "valuable").map((b) => b.item);
    const personal = fresh.filter((b) => b.kind !== "valuable").map((b) => b.item);
    const receipt = [];
    if (valuables.length) receipt.push(`Valuables secured by ${by}: ${valuables.join(", ")}.`);
    if (personal.length) receipt.push(`Goes with the patient: ${personal.join(", ")}.`);
    state.receipt = receipt;
    return { count: fresh.length, valuables, personal, receipt, belongings: state.belongings.map((b) => ({ ...b })) };
  }

  /** When the crew is clear to leave: report given and patient off our cot. */
  function crewRelease(t) {
    if (state.phase === "incoming") return { ok: false, why: "Not at the hospital yet." };
    if (state.phase === "refused") return { ok: false, why: "The hospital refused the patient." };
    if (state.releasedAt != null) return { ok: false, why: "Already clear." };
    if (state.reportAt == null) return { ok: false, why: "The report has not been given." };
    if (state.offCotAt == null) return { ok: false, why: "The patient is still on our cot." };
    state.releasedAt = t;
    state.phase = "released";
    return { ok: true, turnoverS: t - state.arrivalAt, belongings: state.belongings.length };
  }

  /** What is done and what is not, for a checklist a screen can draw. */
  function checklist() {
    return {
      report: state.reportAt != null,
      patientOff: state.offCotAt != null,
      belongings: state.belongings.length ? true : null,
      released: state.releasedAt != null,
    };
  }

  function times() {
    return {
      offloadS: state.offloadS,
      bedWaitS: state.bedWaitS,
      nurseWaitS: state.nurseWaitS,
      doorWaitS: state.doorWaitS,
      teamS: state.activation?.teamS ?? null,
      turnoverS: state.releasedAt != null ? state.releasedAt - state.arrivalAt : null,
    };
  }

  return { state, arrive, bedReady, giveReport, patientOffCot, handoverBelongings, crewRelease, checklist, times };
}

/**
 * What the bay looks like when the doors open, as plain data the transport applies.
 *   desk       createReceiving() for this arrival
 *   patchWaitS what the radio patch already bought (radioReport.js bayDelay)
 *   arrivalT   sim time of arrival
 *   alternatives other hospitals that would accept this patient (boardAlternatives)
 * Returns { accepted: false, refusal, alternatives } or
 * { accepted: true, waitS, notes, receiving } where waitS is how long until the team, bed and
 * nurse are all there (so the patient may stay on our cot that long) and notes are the log lines.
 */
export function planArrival({ desk, patchWaitS = 0, arrivalT = 0, alternatives = [] } = {}) {
  const got = desk.arrive(arrivalT);
  if (!got.accepted) return { accepted: false, refusal: got.check, alternatives };
  const actWait = got.activation ? Math.max(0, got.activation.readyAt - arrivalT) : 0;
  const waitS = Math.max(patchWaitS, desk.state.offloadS, actWait);
  const notes = [];
  if (got.activation) notes.push(`${got.activation.label} activated, about ${Math.max(1, Math.round(actWait / 60))} min out.`);
  if (got.bay.kind === "hallway") {
    notes.push(`No bed is free: the patient stays on our cot, about ${Math.max(1, Math.round(desk.state.offloadS / 60))} min.`);
  } else {
    notes.push(`Room: ${got.bay.label}. Nurse: ${got.nurse.name}.`);
  }
  if (got.check.advisory) notes.push(got.check.advisory);
  return {
    accepted: true, waitS, notes,
    receiving: {
      bay: got.bay.label, bayKind: got.bay.kind, nurse: got.nurse.name,
      activation: got.activation?.label ?? null, activationS: got.activation?.teamS ?? null,
      offloadS: desk.state.offloadS,
    },
  };
}
