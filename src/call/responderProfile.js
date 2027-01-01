// responderProfile.js: the rest of who a responder is beside skill, years and fatigue: stress,
// procedural competence, certifications, specialties and friendship with the player. The existing
// partnerTraits.js and fleet.js still own pace and base fumble odds; this module layers the extra
// traits on top only when they are present, so the median partner and every old test stay exact.
// Pure data and arithmetic. No renderer, no patient engine.
import { mulberry32 } from "../mapGraph.js";

export const RESPONDER_CERTIFICATIONS = Object.freeze(["BLS", "ALS", "PALS", "ITLS", "ACLS"]);
export const RESPONDER_SPECIALTIES = Object.freeze(["cardiac", "trauma", "airway", "medical", "pediatric"]);

export const TASK_SPECIALTY = Object.freeze({
  cpr: "cardiac", leads: "cardiac", applyPads: "cardiac",
  bvm: "airway", o2: "airway",
  cspine: "trauma", tq: "trauma", pressure: "trauma",
  glucoseCheck: "medical", vitals: "medical", attachBpCuff: "medical",
  attachPulseOx: "medical", assessPupils: "medical", attachThermo: "medical",
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const hashText = (text) => {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
};
const ri = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));

export const taskSpecialty = (taskId) => TASK_SPECIALTY[taskId] ?? "medical";

/** Add the extra responder traits without touching the old four fields. Deterministic from seed. */
export function withResponderTraits(person = {}, { seed = 0, name = "" } = {}) {
  const rng = mulberry32(hashText(`${seed}:${name}:responder`));
  const stress = ri(rng, 0, 35) / 100;
  const procedural = ri(rng, 30, 95) / 100;
  const certs = [...RESPONDER_CERTIFICATIONS].sort(() => 0).filter((_, i) => (i + Math.floor(rng() * 5)) % 5 < 2);
  const certifications = certs.length ? certs.slice(0, 1 + (rng() < 0.5 ? 1 : 0)) : ["BLS"];
  const specialties = [RESPONDER_SPECIALTIES[Math.floor(rng() * RESPONDER_SPECIALTIES.length)]];
  if (rng() < 0.45) {
    const second = RESPONDER_SPECIALTIES[Math.floor(rng() * RESPONDER_SPECIALTIES.length)];
    if (second !== specialties[0]) specialties.push(second);
  }
  return { ...person, stress, procedural, certifications, specialties };
}

/**
 * Profile for one responder. Extra traits are active only when at least one of them is present;
 * otherwise every multiplier is exactly 1 and the old lines are returned unchanged.
 */
export function responderProfileFor(person = {}, { backup = 0.5 } = {}) {
  const active = [person.stress, person.procedural, person.certifications, person.specialties]
    .some((v) => v != null);
  const base = {
    active,
    fatigue: person.fatigue ?? 10,
    morale: person.morale ?? 90,
    baseSkill: person.baseSkill ?? 65,
    yearsExp: person.yearsExp ?? 3,
    stress: clamp(person.stress ?? 0, 0, 1),
    procedural: clamp(person.procedural ?? 0.5, 0, 1),
    certifications: Array.isArray(person.certifications) ? [...person.certifications] : [],
    specialties: Array.isArray(person.specialties) ? [...person.specialties] : [],
    friendship: clamp(Number.isFinite(person.friendship) ? person.friendship : (Number(backup) - 0.5) * 2, -1, 1),
  };
  const match = (taskId) => base.specialties.includes(taskSpecialty(taskId));

  const paceMult = (taskId = "") => {
    if (!active) return 1;
    const tired = Math.max(0, base.fatigue - 10) / 10;
    const strained = Math.max(0, 90 - base.morale) / 10;
    let m = 1 + tired * 0.18 + base.stress * 0.18 + strained * 0.08;
    m -= Math.max(0, base.procedural - 0.5) * 0.2;
    if (match(taskId)) m -= 0.08;
    m -= Math.max(0, base.baseSkill - 65) / 100 * 0.12;
    m -= Math.max(0, base.friendship) * 0.03;
    return clamp(m, 0.7, 1.45);
  };
  const errorMult = (taskId = "") => {
    if (!active) return 1;
    let m = 1 + Math.max(0, base.fatigue - 10) * 0.025 + base.stress * 0.35
      + Math.max(0, 90 - base.morale) * 0.015;
    m -= Math.max(0, base.procedural - 0.5) * 0.35;
    if (match(taskId)) m -= 0.2;
    if (base.certifications.includes("ALS")) m -= 0.04;
    return clamp(m, 0.45, 2);
  };
  const readback = (taskId, text) => {
    if (!active) return text;
    if (base.stress >= 0.65) return '"Give me a second. Okay, copying."';
    if (base.fatigue >= 16) return '"Okay. Moving."';
    if (match(taskId) && base.procedural >= 0.65) return '"Copy. Familiar one."';
    return text;
  };
  const errorLine = () => {
    if (!active) return "That didn't go right.";
    if (base.stress >= 0.65) return "That didn't go right. I'm rattled.";
    if (base.fatigue >= 16) return "That didn't go right. My hands are tired.";
    if (base.morale <= 84) return "That didn't go right. Not my day.";
    return "That didn't go right.";
  };
  const pairLine = () => {
    if (!active) return null;
    if (base.friendship >= 0.5) return "I've got your back.";
    if (base.friendship <= -0.3) return "I'll do my part.";
    return null;
  };
  return { ...base, paceMult, errorMult, readback, errorLine, pairLine,
    hasCertification: (id) => base.certifications.includes(id),
    hasSpecialty: (id) => base.specialties.includes(id) };
}
