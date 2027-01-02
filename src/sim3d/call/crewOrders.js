// crewOrders.js: crew rank, command and own-hands scope rules for the 3D call.
//
// The 2D game gives every crew member a certification level and lets anyone who outranks the
// player take no orders; a higher-level provider who arrives takes command. This module brings
// those rules into 3D as pure data and decisions, so the scene and the node checks read one copy.
//
// No physiology, no drug or procedure tables, no DOM. Rank is the certification level in
// scope.js; a role is what the player signed on as (provider or student). A missing crew context
// returns the old allow result, so plain tests and old callers keep their behavior.
import { LEVELS } from "../../scope.js";

/** Certification ranks, lowest to highest. Mirrors scope.js's LEVELS. */
export const RANK_ORDER = Object.freeze(["layperson", "emr", "emt", "aemt", "paramedic", "unlimited"]);

/** Roles a crew member can hold. A student is gated by the student role; a provider by rank. */
export const CREW_ROLES = Object.freeze(["provider", "student", "supervisor"]);

const LEVEL_BY_NAME = Object.freeze(Object.fromEntries(RANK_ORDER.map((id) => [id, LEVELS[id]?.n ?? 0])));

/** Numeric authority of a level id or a member object. Unknown levels are layperson, never NaN. */
export function rankAuthority(memberOrLevel) {
  const level = typeof memberOrLevel === "string" ? memberOrLevel : memberOrLevel?.level;
  return Number.isFinite(LEVEL_BY_NAME[level]) ? LEVEL_BY_NAME[level] : 0;
}

/** The readable rank name. */
export function rankName(memberOrLevel) {
  const level = typeof memberOrLevel === "string" ? memberOrLevel : memberOrLevel?.level;
  return LEVELS[level]?.name ?? LEVELS.layperson.name;
}

/** A member made whole. `order` is the crew list position; `ai` marks a non-player crew member. */
export function crewMember(member, index = 0) {
  if (!member || typeof member !== "object") return null;
  const level = Object.hasOwn(LEVEL_BY_NAME, member.level) ? member.level : "layperson";
  return {
    ...member,
    id: String(member.id ?? `member-${index}`),
    name: String(member.name ?? member.id ?? `member-${index}`),
    level,
    role: CREW_ROLES.includes(member.role) ? member.role : "provider",
    ai: !!member.ai,
    order: Number.isFinite(member.order) ? member.order : index,
  };
}

/**
 * The crew in rank order, highest first. Ties break by the declared crew order and then by id,
 * so the same crew gives the same order no matter how the caller built the array.
 */
export function crewRankOrder(crew = []) {
  return crew
    .map((m, i) => crewMember(m, i))
    .filter(Boolean)
    .sort((a, b) => rankAuthority(b) - rankAuthority(a) || a.order - b.order || a.id.localeCompare(b.id));
}

/** The person in charge: highest rank, then crew order, then id. Null for an empty crew. */
export function commanderOf(crew = []) {
  return crewRankOrder(crew)[0] ?? null;
}

/**
 * An order from `fromId` to `toId`. Only the person in charge may give it, and only when that
 * person holds strictly more rank than the crew member being ordered. With no crew context the
 * old behavior stands: the order is allowed.
 * @returns {{allowed: boolean, reason: string|null, ignored: boolean, readback: string|null,
 *   commanderId: string|null, fromAuthority: number, toAuthority: number}}
 */
export function orderDecision({ crew = null, fromId = null, toId = null } = {}) {
  const empty = { allowed: true, reason: null, ignored: false, readback: null, commanderId: null,
    fromAuthority: 0, toAuthority: 0 };
  if (!Array.isArray(crew) || crew.length < 2 || !fromId || !toId) return empty;
  const list = crew.map((m, i) => crewMember(m, i));
  const from = list.find((m) => m.id === fromId) ?? null;
  const to = list.find((m) => m.id === toId) ?? null;
  const commander = commanderOf(list);
  if (!from || !to) {
    return { ...empty, allowed: false, ignored: true, commanderId: commander?.id ?? null,
      reason: !from ? "That order has no sender on the crew." : "That order has no crew member to take it." };
  }
  const fromAuthority = rankAuthority(from), toAuthority = rankAuthority(to);
  const base = { commanderId: commander.id, fromAuthority, toAuthority };
  if (from.id !== commander.id) {
    return { ...empty, ...base, allowed: false, ignored: true,
      reason: `Only ${commander.name} is in charge of this crew.` };
  }
  if (fromAuthority <= toAuthority) {
    return { ...empty, ...base, allowed: false, ignored: false,
      reason: `${to.name} is the same rank or higher. Order refused.` };
  }
  return { ...empty, ...base, allowed: true, readback: "Copy." };
}

/**
 * Carry out an AI crew order through the same decision. `follow(id, {readback})` runs only when
 * the order is allowed; `refuse(decision)` runs only when it is refused. A non-commander's order
 * is ignored (refuse is not called unless `onIgnored` is supplied), matching a crew that does not
 * act on an order from someone outside the chain.
 */
export function dispatchOrder({ crew = null, fromId = null, toId = null, taskId = null,
  follow = () => null, refuse = () => null, onIgnored = null } = {}) {
  const decision = orderDecision({ crew, fromId, toId });
  if (decision.allowed) {
    return { ...decision, followed: true, result: follow(taskId, { readback: decision.readback }) };
  }
  if (decision.ignored) {
    return { ...decision, followed: false, result: onIgnored ? onIgnored(decision) : null };
  }
  return { ...decision, followed: false, result: refuse(decision) };
}

/**
 * Why this member's own hands may not do a patient action, or null when they may. Both role and
 * rank apply: a student is blocked until the crew clears them, and a rank below the action's
 * required level is blocked by the scope gate's reason. `scopeRefusal` is the existing scope
 * gate's answer for the action, passed in so this module stays free of drug/procedure data.
 */
export function ownHandsDecision({ member = null, requiredLevel = 0, levelRefusal = null,
  studentRefusal = null, scopeRefusal = null } = {}) {
  if (!member || typeof member !== "object") {
    const reason = scopeRefusal || levelRefusal || null;
    return { allowed: !reason, reason, blockedBy: reason ? "scope" : null };
  }
  if (member.role === "student" && studentRefusal) {
    return { allowed: false, reason: studentRefusal, blockedBy: "role" };
  }
  if (Number.isFinite(requiredLevel) && rankAuthority(member) < requiredLevel) {
    const need = Object.values(LEVELS).find((l) => l.n === requiredLevel)?.name ?? "Higher certification";
    return { allowed: false, reason: `Outside your rank. ${need} and up.`, blockedBy: "rank" };
  }
  const reason = scopeRefusal || levelRefusal || null;
  return { allowed: !reason, reason, blockedBy: reason ? "scope" : null };
}

/** True when the member's role and rank permit their own hands on the patient. */
export const canUseOwnHands = (ctx = {}) => ownHandsDecision(ctx).allowed;

/**
 * Apply a role/rank refusal to a menu tree, down through its children. Existing disabled entries
 * and reasons are kept. When allowed, the list is returned unchanged.
 */
export function gateOwnHands(actions, ctx = {}) {
  if (!Array.isArray(actions)) return actions;
  const decision = ownHandsDecision(ctx);
  if (decision.allowed) return actions;
  const walk = (list) => list.map((a) => ({
    ...a,
    ...(a.children ? { children: (...args) => walk(typeof a.children === "function" ? a.children(...args) : a.children) } : {}),
    disabled: true,
    reason: decision.reason,
  }));
  return walk(actions);
}

/** The player's crew member for the 3D call, from the signed level and the student role. */
export function playerCrewMember({ level = "paramedic", student = false, name = "You" } = {}) {
  return crewMember({ id: "player", name, level, role: student ? "student" : "provider", ai: false, order: 0 });
}

/**
 * A partner's rank for a normal two-person crew: below the player's when the player can lead, or
 * an EMR when the player is a layperson. This keeps the existing play flow (the player leads the
 * crew) while a layperson is outranked by the arriving EMT partner, as in 2D.
 */
export function partnerLevelFor(playerLevel = "paramedic") {
  const n = rankAuthority(playerLevel);
  if (n >= 3) return "emt";
  return "emr";
}
