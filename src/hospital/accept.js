// accept.js: will this hospital take this patient, now?
//
// Two questions, kept apart on purpose. What does the patient need (needFromCall, from the call
// type, the age and what the crew or caller reported)? And can this hospital meet it at this
// minute (checkAcceptance, from the hospital profile and the live status board)? The answer is
// what lets a receiving department refuse the wrong destination: a major burn at a hospital that
// is not a burn center, a sick newborn at a hospital with no NICU, a child at an adult-only
// hospital, a stroke at a hospital whose CT is down or whose stroke service is closed for the
// night. A patient in cardiac arrest or otherwise dying is never refused: every ED stabilizes
// and transfers (that is why the "stabilize and transfer" advisory exists).
//
// Rules the game follows, and where they come from:
//   - A life threat is taken at any emergency department. Stabilize first, transfer after.
//   - A required specialty goes only where that specialty is offered and open. Burn centers,
//     NICUs and pediatric trauma centers are designated services; a general ED does not become
//     one because it is close (ABA: https://ameriburn.org/quality-care/verification/,
//     AAP neonatal levels: https://publications.aap.org/pediatrics/article/130/3/587/30835/Levels-of-Neonatal-Care).
//   - A behavioral patient is never refused by a general ED: the ED medically clears and can
//     transfer. A freestanding psychiatric hospital takes the patient only when no medical need
//     is reported and a psychiatric bed is free.
//   - A patient with a required specialty is not turned away by whole-department saturation or
//     diversion; specialty patients are the ones a diverting ED still has to take.
//
// Pure functions: no renderer, no DOM, no physiology. every [G] is a game setting.
import { CHILD_UNDER, SERVICE_LABELS, meets } from "./profile.js";

/** [G] A major burn by total body surface area, as the ABA referral criteria commonly put it. */
export const MAJOR_BURN_PERCENT = 10;

/** [G] A chief complaint containing these words is worked with the matching specialty first. */
function tagSet(tags) {
  return new Set([...(tags ?? [])].map((x) => String(x).toLowerCase()));
}

/**
 * What a patient needs from a receiving hospital, from what dispatch or the crew knows:
 *   type      a dispatch incident type key (../../../dispatch/core/types.js) or null
 *   age       years, or null
 *   tags      words from a radio patch (radioReport.js tags) or a call report
 *   reported  reported fields, for example { burnPercent: 20, neonatal: true }
 * Returns { age, child, newborn, lifeThreat, psychiatric, needs: [{ service, tier, required }],
 * preferred: [service], service, tier, required }.
 */
export function needFromCall({ type = null, age = null, tags = [], reported = {} } = {}) {
  const t = tagSet(tags);
  const has = (...xs) => xs.some((x) => t.has(x));
  const years = age != null && Number.isFinite(Number(age)) ? Number(age) : null;
  const child = years != null && years < CHILD_UNDER;
  const newborn = has("neonatal", "newborn") || reported.neonatal === true;
  const lifeThreat = type === "cardiacArrest" || has("arrest", "apneic", "critical");
  const psychiatric = type === "behavioral" || has("psychiatric", "behavioral", "hold", "suicidal");
  const needs = [];
  const add = (service, tier, required) => {
    if (needs.some((n) => n.service === service)) return;
    needs.push({ service, tier, required });
  };

  // Age first: a sick newborn needs a NICU before anything else; any other child needs a
  // pediatric-capable hospital.
  if (newborn) add("neonatal", "nicu", true);
  else if (child) add("pediatric", "pediatric", true);

  // Burn: only a major burn has to go to a burn center; a small one can be seen anywhere.
  const burnPercent = Number(reported.burnPercent ?? reported.burnTbsa ?? 0);
  const majorBurn = has("major burn", "inhalation") || (Number.isFinite(burnPercent) && burnPercent >= MAJOR_BURN_PERCENT);
  if (type === "burn" || has("burn", "burns", "major burn", "inhalation") || majorBurn) {
    add("burn", "burn", majorBurn);
  }
  // Stroke: any stroke-designated hospital for initial care; a thrombectomy candidate needs a
  // center that does thrombectomies (thrombectomy-capable or comprehensive).
  if (type === "stroke" || has("stroke")) {
    add("stroke", has("thrombectomy", "lvo") ? "thrombectomy" : "ready", true);
  }
  if (has("stemi")) add("stemi", "pci", true);
  // Trauma: a trauma center designation. A fall or an assault with no trauma report does not
  // require one.
  if (has("trauma", "major trauma") || type === "trauma" || type === "mvc" || type === "fire") {
    add("trauma", "any", true);
  }
  // Preferred only: never a reason for an emergency department to refuse a patient.
  if (psychiatric) add("psychiatric", "psychiatric", false);
  if (has("obstetric", "labor", "delivery") || reported.obstetric === true) add("obstetric", "obstetric", false);
  if (type === "chestPain" || has("chest pain", "chestpain") || type === "cardiacArrest") add("cardiac", "cath", false);

  const required = needs.filter((n) => n.required);
  const preferred = needs.filter((n) => !n.required).map((n) => n.service);
  const primary = required[0] ?? needs[0] ?? null;
  return {
    age: years, child, newborn, lifeThreat, psychiatric,
    needs, preferred,
    service: primary?.service ?? null, tier: primary?.tier ?? null,
    required: !!primary?.required,
  };
}

/** Why this hospital does not meet a required specialty. A sentence the player can read. */
export function missingReason(profile, service, tier = null) {
  const name = profile?.name ?? "This hospital";
  switch (service) {
    case "burn": return `${name} is not a burn center. A major burn needs a burn center.`;
    case "pediatric": return `${name} does not have a pediatric emergency department. A child needs a hospital that takes children.`;
    case "neonatal": {
      const lv = profile?.services?.neonatal ?? 0;
      return lv > 0
        ? `${name} has only a Level ${lv} neonatal unit. A sick newborn needs a Level III or IV neonatal intensive care unit.`
        : `${name} has no neonatal intensive care unit. A sick newborn needs a Level III or IV NICU.`;
    }
    case "trauma": return `${name} has no trauma center designation.`;
    case "stroke":
      return tier === "thrombectomy"
        ? `${name} is not a thrombectomy-capable stroke center.`
        : `${name} is not a stroke center.`;
    case "stemi": return `${name} has no cath lab and is not a STEMI receiving center.`;
    default: return `${name} does not offer ${SERVICE_LABELS[service] ?? service} care.`;
  }
}

function refuseForService(profile, service, st) {
  const label = SERVICE_LABELS[service] ?? service;
  if (st.code === "hours") {
    return { accept: false, code: "closed-hours", reason: `${label} is not available at ${profile.name} right now: ${st.reason}.`, advisory: null };
  }
  return { accept: false, code: "specialty-diverted", reason: `${label} is diverted at ${profile.name}: ${st.reason}.`, advisory: null };
}

/**
 * Can this hospital take this patient at this minute?
 * profile: hospitalProfile(); status: board.statusOf(id, t) or null; need: needFromCall().
 * Returns { accept, code, reason, advisory }. `reason` is set when refused; `advisory` is what
 * the receiving desk would tell the crew when it accepts (high volume, intercom door, and for a
 * life threat that is stabilized here, what is not available on site).
 */
export function checkAcceptance(profile, status, need) {
  if (!profile) return { accept: false, code: "unknown", reason: "No such hospital.", advisory: null };
  const n = need ?? needFromCall({});
  const req = (n.needs ?? []).filter((x) => x.required);
  const svcStatus = (s) => status?.services?.[s] ?? null;
  const minutes = (s) => Math.max(1, Math.round((s ?? 0) / 60));
  const advisories = () => {
    const out = [];
    const d = status?.diversion;
    if (d?.level === "saturation") {
      out.push(`${profile.name} is at high volume${d.reasons?.length ? ` (${d.reasons.join(", ")})` : ""}: expect about ${minutes(status?.offloadS)} minutes for a bed.`);
    }
    if (status?.door?.waitS > 0) out.push(`${profile.name} has its ambulance door on an intercom at this hour.`);
    return out;
  };
  const done = (code, advisory = null) => ({ accept: true, code, reason: null, advisory: advisory || null });

  // 1. A freestanding psychiatric hospital has no emergency department. Medical needs come first:
  //    the patient has to be cleared at a general ED before a psychiatric admission.
  if (profile.kind === "psychiatric") {
    // Any medical service, required or only preferred (a chest pain, a possible STEMI), means
    // the patient needs an emergency department first.
    const medical = n.lifeThreat || req.some((x) => x.service !== "psychiatric")
      || (n.preferred ?? []).some((s) => s !== "psychiatric");
    if (medical) {
      return { accept: false, code: "medical-clearance",
        reason: `${profile.name} is a psychiatric hospital and does not take medically unstable patients. They need medical clearance at an emergency department first.`,
        advisory: null };
    }
    const st = svcStatus("psychiatric");
    if (st && !st.ok) return refuseForService(profile, "psychiatric", st);
    return done("accepted", advisories().join(" "));
  }

  // 2. A children's hospital does not take adults.
  if (profile.services?.pediatricOnly && !n.child) {
    return { accept: false, code: "adults-not-seen", reason: `${profile.name} is a children's hospital and does not take adults.`, advisory: null };
  }

  // 3. A life threat is never refused: stabilize, then transfer if the specialty is not here.
  if (n.lifeThreat) {
    const missing = req.map((x) => {
      if (!meets(profile, x.service, x.tier)) return missingReason(profile, x.service, x.tier);
      const st = svcStatus(x.service);
      return st && !st.ok ? `${SERVICE_LABELS[x.service]} is not available here right now (${st.reason}).` : null;
    }).find(Boolean);
    return done("life-threat-stabilize", missing ? `Stabilize and transfer: ${missing}` : null);
  }

  // 4. The destination has to offer what the patient needs, and have it open right now.
  for (const x of req) {
    if (!meets(profile, x.service, x.tier)) {
      return { accept: false, code: "no-capability", reason: missingReason(profile, x.service, x.tier), advisory: null };
    }
    const st = svcStatus(x.service);
    if (st && !st.ok) return refuseForService(profile, x.service, st);
  }

  // 5. Whole-department status. A patient with a required specialty was already accepted above:
  //    saturation and diversion do not turn away specialty patients.
  if (req.length) return done("accepted-specialty", advisories().join(" "));
  const d = status?.diversion;
  if (d?.level === "divert") {
    return { accept: false, code: "diverted",
      reason: `${profile.name} is on diversion${d.reasons?.length ? `: ${d.reasons.join(", ")}` : ""}.`, advisory: null };
  }
  return done("accepted", advisories().join(" "));
}

/** A sentence for the patient need: "Trauma", "Stroke", "Burn center and Pediatric", or "no specialty need". */
export function describeNeed(need) {
  const req = (need?.needs ?? []).filter((x) => x.required);
  if (req.length) return req.map((x) => SERVICE_LABELS[x.service] ?? x.service).join(" and ");
  const pref = need?.preferred ?? [];
  return pref.length ? `prefers ${pref.map((s) => SERVICE_LABELS[s] ?? s).join(", ")}` : "no specialty need";
}

/**
 * Every hospital checked against the same need: [{ id, name, accept, code, reason, advisory }].
 * `hospitals` is [{ profile, status }]. The caller decides the order (dispatch sorts by ETA).
 */
export function acceptingDestinations(hospitals, need) {
  return (hospitals ?? []).filter((x) => x?.profile).map(({ profile, status }) => {
    const check = checkAcceptance(profile, status, need);
    return { id: profile.id, name: profile.name, accept: check.accept, code: check.code, reason: check.reason, advisory: check.advisory };
  });
}

/**
 * Where a crew refused at `excludeId` can go instead, from a status board (createHospitalBoard):
 * the hospitals that would accept the same patient right now, best first (specialty ranked, then
 * by the board's order). Returns at most `limit` entries of { id, name }.
 */
export function boardAlternatives(board, need, excludeId, t = 0, limit = 4) {
  const profiles = board?.profiles?.() ?? [];
  const out = [];
  for (const profile of profiles) {
    if (profile.id === excludeId) continue;
    const check = checkAcceptance(profile, board.statusOf(profile.id, t), need);
    if (check.accept) out.push({ id: profile.id, name: profile.name });
  }
  return out.slice(0, limit);
}
