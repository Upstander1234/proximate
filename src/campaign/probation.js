// probation.js: skill sign-offs for a new crew member on probation. Pure rules (no React, no
// physiology), shared by the call action ring, the shift close, the career screen and the Node
// check. A first-rank "probationary" crew member may not do a skill alone until it is signed off
// after doing it correctly with a partner or supervisor watching.
//
// State lives in g.life.probation as { [jobId]: { [skillId]: { day, hour } } }. Old saves have no
// record and read as all skills still blocked while the member holds the probationary rank.

import { TRACKS, isTrackJob, rankIndexOf } from "./career.js";

/** The skills that need a witnessed sign-off. [A] task list for the opening weeks. */
export const PROBATION_SKILLS = [
  { id: "meds", name: "Medication administration", actions: ["aspirin", "nitro", "epiAuto", "narcan"] },
  { id: "oxygen", name: "Oxygen delivery", actions: ["oxygen"] },
  { id: "airway", name: "Airway adjuncts and suction", actions: ["adjunct", "suction"] },
  { id: "glucose", name: "Glucose administration", actions: ["gluc"] },
];

const SKILL_BY_ID = Object.fromEntries(PROBATION_SKILLS.map((s) => [s.id, s]));
const SKILL_BY_ACTION = Object.fromEntries(PROBATION_SKILLS.flatMap((s) => s.actions.map((a) => [a, s.id])));

export const probationSkill = (id) => SKILL_BY_ID[id] || null;

/** The skill an action id belongs to, or null when it is not a gated task. */
export const probationSkillForAction = (actionId) => SKILL_BY_ACTION[actionId] || null;

/** Whether this job's first rank is a probationary rank. */
export function probationRank(jobId) {
  if (!isTrackJob(jobId)) return false;
  return TRACKS[jobId].ranks[0]?.id === "probationary";
}

/** Whether the member is currently on probation at a job. */
export function onProbation(g, jobId) {
  return !!probationRank(jobId) && rankIndexOf(g, jobId) === 0;
}

function recordOf(g, jobId) {
  return g?.life?.probation?.[jobId] || {};
}

/**
 * The probation view for one job: each skill and whether it is signed off or still blocked.
 * Sign-offs stay on record after promotion, but nothing is blocked once the probationary rank is passed.
 */
export function probationState(g, jobId) {
  const active = onProbation(g, jobId);
  const record = recordOf(g, jobId);
  const skills = PROBATION_SKILLS.map((s) => {
    const signed = record[s.id] || null;
    return { id: s.id, name: s.name, signed: !!signed, signedAt: signed,
      blocked: active && !signed };
  });
  return { jobId, active, skills,
    blocked: skills.filter((s) => s.blocked).map((s) => s.id),
    signed: skills.filter((s) => s.signed).map((s) => s.id) };
}

/** True when this call has a partner or supervisor present to witness the work. */
export const probationWitnessPresent = ({ partner = false, supervisor = false, patrol = false } = {}) =>
  !!supervisor || (!patrol && !!partner);

/** A reason line for a blocked task, or null when the skill is allowed. */
export function probationBlock(state, skillId) {
  if (!state?.active || !state.blocked?.includes(skillId)) return null;
  const skill = SKILL_BY_ID[skillId];
  return `On probation: ${skill?.name || "this skill"} needs a sign-off. Do it with your partner or a supervisor watching.`;
}

/** Gate a list of ring actions. A disabled entry loses its children so it cannot open. */
export function gateProbationActions(list, state, { witness = false } = {}) {
  if (!Array.isArray(list) || !state?.active || witness) return list;
  const wrap = (a) => {
    const skillId = probationSkillForAction(a.id);
    const why = a.disabled ? null : probationBlock(state, skillId);
    if (!why) return a;
    return { ...a, children: undefined, disabled: true, reason: why };
  };
  return list.map(wrap);
}

/** Which skills were demonstrated correctly in a call's events. */
export function probationDoneSkills(events = []) {
  const done = new Set();
  for (const e of events || []) {
    if (!e) continue;
    if (e.kind === "dose" && !e.early && !e.part) {
      const aspirin = e.id === "aspirin" || (e.id === "tablets" && /aspirin/i.test(String(e.name || "")));
      if (aspirin || e.id === "nitro" || e.id === "epiAuto" || e.id === "naloxone_in") done.add("meds");
    } else if (e.kind === "attach" && (e.id === "o2nc" || e.id === "o2mask" || e.id === "o2nrb") && Number(e.flowLpm) > 0) {
      done.add("oxygen");
    } else if (e.kind === "procedure") {
      if ((e.id === "opa" || e.id === "npa") && e.seated !== false && e.opens !== false && !e.fault) done.add("airway");
      if (e.id === "suction" && !e.fault && Number(e.cleared) > 0 && !e.tooDeep) done.add("airway");
      if (e.id === "gluc" && !e.error) done.add("glucose");
    }
  }
  return [...done];
}

/** Record sign-offs for skills done correctly in front of a witness. Returns { g, newly }. */
export function signOffProbation(g, jobId, done = [], { witness = false, day = null, hour = null } = {}) {
  if (!witness || !onProbation(g, jobId)) return { g, newly: [] };
  const state = probationState(g, jobId);
  const fresh = (done || []).filter((id) => state.blocked.includes(id));
  if (!fresh.length) return { g, newly: [] };
  const life = g.life || {};
  const all = { ...(life.probation || {}) };
  const record = { ...(all[jobId] || {}) };
  const at = { day: day ?? life.day, hour: hour ?? life.hour };
  for (const id of fresh) record[id] = at;
  all[jobId] = record;
  const lines = fresh.map((id) => `Signed off: ${SKILL_BY_ID[id].name}.`);
  const log = [...(life.log || []), ...lines.map((text) => ({ day: at.day, hour: at.hour, text }))];
  return { g: { ...g, life: { ...life, probation: all, log } }, newly: fresh };
}

/** Plain lines for the shift review and the career card: what is signed off and what is still blocked. */
export function probationSummaryLines(state) {
  if (!state) return [];
  const names = (ids) => ids.map((id) => SKILL_BY_ID[id]?.name).filter(Boolean).join(", ");
  if (!state.active && !state.signed.length) return [];
  const lines = [];
  if (state.signed.length) lines.push(`Probation sign-offs: ${names(state.signed)}.`);
  if (state.blocked.length) lines.push(`Still blocked on probation: ${names(state.blocked)}.`);
  if (state.active && !state.blocked.length) lines.push("Probation tasks are all signed off.");
  return lines;
}
