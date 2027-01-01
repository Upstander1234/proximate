// thirdPartyHistory.js: a neighbour, coworker or carer on scene who adds history the family did
// not say. It is their own account, kept beside the family's, and it can conflict with it. The
// player chooses who to believe. Nothing here invents a finding or a measurement, and nothing
// writes patient state or condition data. Willingness to talk reads the personality and service
// trust from the existing lives model (people/npcLives.js).
import { mulberry32 } from "../../mapGraph.js";

export const THIRD_PARTY_ROLES = Object.freeze({
  neighbor: { id: "neighbor", label: "neighbor", title: "Neighbor" },
  coworker: { id: "coworker", label: "coworker", title: "Coworker" },
  carer: { id: "carer", label: "carer", title: "Carer" },
});

// Their own accounts. None is a diagnosis, a measurement or a finding on the body.
export const THIRD_PARTY_DETAILS = Object.freeze([
  { id: "forgetful", kinds: ["neighbor", "coworker", "carer"], conflict: "memory" },
  { id: "falls", kinds: ["neighbor", "carer"], conflict: "falls" },
  { id: "stoppedMeds", kinds: ["coworker", "carer"], conflict: "medicines" },
  { id: "drinking", kinds: ["neighbor", "coworker"], conflict: "alcohol" },
]);

// The ordinary family line each account can disagree with. Kept in the module so the player
// sees that two accounts differ, not which one is true.
export const THIRD_PARTY_CONFLICTS = Object.freeze({
  memory: "They said there was nothing wrong with their memory.",
  falls: "They said there had been no falls.",
  medicines: "They said all medicines were being taken.",
  alcohol: "They said there was no drinking.",
});

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, Number.isFinite(x) ? x : lo));

function hashText(text) {
  let h = 2166136261 >>> 0;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
const seeded = (key) => mulberry32(hashText(key));

/** Whether a third party is on scene, and which role fits this call. Deterministic per call. */
export function thirdPartyPlan({ key = "", place = null, seed = 7 } = {}) {
  const role = place === "clinic" || place === "careHome" ? "carer"
    : ["store", "restaurant", "office"].includes(place) ? "coworker" : "neighbor";
  const roll = seeded(`${seed}:${key}:${place}:third`)();
  const present = roll < 0.65 || key === "od" || key === "fall";
  return present ? { role, label: THIRD_PARTY_ROLES[role].label } : null;
}

/** How willing this person is to talk, from personality and trust (people/npcLives.js traitsFor). */
export function willingnessFor(traits = {}, role = "neighbor") {
  const t = traits?.trust;
  const trust = typeof t === "number" ? t : (t?.ems ?? 0.5);
  const obey = traits?.obey ?? 0.6;
  const familiar = traits?.familiar ? 0.1 : 0;
  const calm = traits?.panic != null ? 0.1 - clamp(traits.panic) * 0.1 : 0;
  const roleLift = role === "carer" ? 0.08 : 0;
  return clamp(0.15 + clamp(trust) * 0.45 + clamp(obey) * 0.25 + familiar + roleLift + calm);
}
export const TALK_MIN_WILLINGNESS = 0.45;

/** The details this person can add, in a fixed seeded order. */
export function detailsFor({ role = "neighbor", callKey = "", seed = 7 } = {}) {
  const rng = seeded(`${seed}:${callKey}:${role}:history`);
  const pool = THIRD_PARTY_DETAILS.filter((d) => d.kinds.includes(role));
  const out = [];
  while (pool.length && out.length < 2) out.push(...pool.splice(Math.floor(rng() * pool.length) % pool.length, 1));
  return out.map((d) => d.id);
}

/** One account in the third party's own words, using the patient's pronouns. */
export function detailLine(id, pr = { subj: "they", obj: "them", poss: "their", plural: true }) {
  const S = cap(pr.subj ?? "they"), o = pr.obj ?? "them", p = pr.poss ?? "their";
  const has = pr.plural ? "have" : "has";
  if (id === "forgetful") return `${S} ${has} been forgetful for weeks. I have had to remind ${o} about ${p} pills.`;
  if (id === "falls") return `${S} ${has} fallen twice this month. I helped ${o} up both times.`;
  if (id === "stoppedMeds") return `${S} stopped taking ${p} water pill. The bottle ${pr.plural ? "have" : "has"} been full for weeks.`;
  if (id === "drinking") return `${S} ${has} been drinking again. I smelled it on ${o} earlier.`;
  return "";
}

/**
 * createThirdPartyHistory({ role, traits, callKey, seed, pr, now })
 * ask() gives one detail at a time. A guarded or low-trust person first declines; a gentle
 * second ask (soften) can open them. The account is kept apart from the family's. believe()
 * records which account the player chooses without changing any patient fact.
 */
export function createThirdPartyHistory({ role = "neighbor", traits = {}, callKey = "", seed = 7,
  pr = { subj: "they", obj: "them", poss: "their", plural: true }, now = () => 0 } = {}) {
  const roleCfg = THIRD_PARTY_ROLES[role] ?? THIRD_PARTY_ROLES.neighbor;
  const details = detailsFor({ role: roleCfg.id, callKey, seed });
  const willingness = willingnessFor(traits, roleCfg.id);
  const state = { told: [], asked: 0, refused: 0, softened: false, belief: null, log: [] };
  const push = (kind, text, extra = {}) => {
    const entry = { t: now(), kind, text, ...extra };
    state.log.push(entry);
    return entry;
  };

  function soften() {
    state.softened = true;
    push("soften", "You tell them you only want to help.");
    return { ok: true, line: "All right. I only want to help too." };
  }

  function ask() {
    state.asked += 1;
    const next = details.find((id) => !state.told.includes(id));
    if (!next) {
      const line = "That is all I know.";
      push("done", line);
      return { ok: false, why: "done", line };
    }
    const effective = clamp(willingness + (state.softened ? 0.2 : 0));
    if (effective < TALK_MIN_WILLINGNESS) {
      state.refused += 1;
      const line = "I don't know if I should say anything. I don't want to get anyone in trouble.";
      push("refused", line, { willingness: effective });
      return { ok: false, why: "willingness", line, willingness: effective };
    }
    state.told.push(next);
    const detail = THIRD_PARTY_DETAILS.find((d) => d.id === next);
    const line = detailLine(next, pr);
    const conflictLine = THIRD_PARTY_CONFLICTS[detail.conflict] ?? null;
    const entry = push("account", line, { detail: next, conflict: detail.conflict, conflictLine });
    return { ok: true, role: roleCfg.id, detail: { ...detail }, line, conflict: detail.conflict, conflictLine, log: entry };
  }

  /** The player chooses whose account to believe. This only records the choice. */
  function believe(side, detailId = state.told.at(-1) ?? null) {
    if (side !== "family" && side !== "thirdParty") return { ok: false, why: "unknown side" };
    if (!detailId) return { ok: false, why: "nothing to weigh" };
    state.belief = { side, detailId, at: now() };
    push("belief", side === "thirdParty" ? `You take the ${roleCfg.label}'s account.` : "You keep the family's account.", { side, detailId });
    return { ok: true, belief: state.belief };
  }

  return { ask, soften, believe, state,
    role: roleCfg.id, label: roleCfg.label, details: [...details], willingness,
    get told() { return [...state.told]; },
    get refused() { return state.refused > 0; },
    get softened() { return state.softened; },
    get pendingConflict() { const last = state.told.at(-1); return last && state.belief?.detailId !== last ? last : null; },
    get lastDetail() { return state.told.at(-1) ?? null; },
    get belief() { return state.belief; } };
}

/** Player-facing third-party account lines for the fact guard. */
export const THIRD_PARTY_LINES = Object.freeze([
  "She has been forgetful for weeks. I have had to remind her about her pills.",
  "He has fallen twice this month. I helped him up both times.",
  "She stopped taking her water pill. The bottle has been full for weeks.",
  "He has been drinking again. I smelled it on him earlier.",
  "I don't know if I should say anything. I don't want to get anyone in trouble.",
  "They said there had been no falls.",
]);
