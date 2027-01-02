// relationships3d.js: the eight reserved relationship roles that had no person
// in the open week, each with its own state and view, plus the partner's morale
// and the on-shift moments that move it. Pure data and functions, no React.
import { createRelationship, adjustFriendship, friendshipTier, clampFriendship, clampMeasure } from "../relationships.js";

export const RESERVED_RELATIONSHIPS = [
  { id: "radio_crew", name: "Jordan Vale", role: "PATROL radio operator", gender: "female", startFriendship: 6, meet: "Start a PATROL shift" },
  { id: "fire_partner", name: "Alex Torres", role: "Fire partner", gender: "male", startFriendship: 5, meet: "Start a rescue shift" },
  { id: "classmate_emr", name: "Devon Blackwell", role: "EMR classmate", gender: "male", startFriendship: 5, meet: "Sign up for the EMR course" },
  { id: "classmate_emt", name: "Riley Novak", role: "EMT classmate", gender: "female", startFriendship: 5, meet: "Sign up for the EMT course" },
  { id: "ift_partner", name: "Marcus Hale", role: "IFT partner", gender: "male", startFriendship: 6, meet: "Start an IFT shift" },
  { id: "event_coord", name: "Tessa Ward", role: "EventMed coordinator", gender: "female", startFriendship: 6, meet: "Start an EventMed shift" },
  { id: "instructor", name: "Yolanda Briggs", role: "EMS instructor", gender: "female", startFriendship: 7, meet: "Sign up for an EMS course" },
  { id: "shitty_supervisor", name: "Dale Mercer", role: "Shift supervisor", gender: "male", startFriendship: -5, meet: "Work a non-volunteer shift" },
];

const BY_ID = new Map(RESERVED_RELATIONSHIPS.map((r) => [r.id, r]));

const clampMorale = (v) => Math.max(0, Math.min(100, Math.round(Number.isFinite(v) ? v : 60)));

export function relationshipMorale(rel) {
  return clampMorale(rel?.morale ?? 60);
}

function withState(rel, def, day) {
  return { ...rel, role: rel.role || def.role, morale: relationshipMorale(rel), moments: rel.moments || [], metOn: rel.metOn ?? day ?? 1 };
}

/** Create one reserved relationship if the player has not met them yet. */
export function meetReserved(g, id, day = g?.life?.day ?? 1) {
  const def = BY_ID.get(id);
  if (!def) return g;
  const old = g.relationships?.[id];
  if (old?.met) return g;
  const rel = withState(old || createRelationship({ name: def.name, role: def.role, gender: def.gender, startFriendship: def.startFriendship }), def, day);
  return { ...g, relationships: { ...(g.relationships || {}), [id]: rel } };
}

/** Meet the people a job or course puts alongside the player. */
export function meetShiftRelationships(g, { jobId = null, courseId = null } = {}) {
  let n = g;
  if (jobId === "patrol") n = meetReserved(n, "radio_crew");
  if (jobId === "volunteerRescue") n = meetReserved(n, "fire_partner");
  if (jobId === "ift") n = meetReserved(n, "ift_partner");
  if (jobId === "eventMedic") n = meetReserved(n, "event_coord");
  if (jobId && !["patrol", "volunteerRescue", "ift", "eventMedic"].includes(jobId)) n = meetReserved(n, "shitty_supervisor");
  if (courseId === "emr") n = meetReserved(meetReserved(n, "instructor"), "classmate_emr");
  if (courseId === "emt") n = meetReserved(meetReserved(n, "instructor"), "classmate_emt");
  if (courseId && !["firstaid", "emr", "emt"].includes(courseId)) n = meetReserved(n, "instructor");
  if (courseId === "firstaid") n = meetReserved(n, "instructor");
  return n;
}

export function adjustRelationshipMorale(rel, delta) {
  return { ...rel, morale: clampMorale((rel?.morale ?? 60) + (delta || 0)) };
}

/** Add a moment to one relationship's own record and move its morale/friendship. */
export function applyRelationshipMoment(g, id, { friendship = 0, morale = 0, moment = null, day = null } = {}) {
  const old = g.relationships?.[id] || BY_ID.get(id) && createRelationship({ name: BY_ID.get(id).name, role: BY_ID.get(id).role, gender: BY_ID.get(id).gender, startFriendship: BY_ID.get(id).startFriendship });
  if (!old) return g;
  let rel = withState(old, BY_ID.get(id) || { role: old.role }, day ?? g.life?.day ?? 1);
  if (friendship) rel = adjustFriendship(rel, friendship);
  if (morale) rel = adjustRelationshipMorale(rel, morale);
  if (moment) rel = { ...rel, lastMoment: moment, moments: [...(rel.moments || []), { id: moment, day: day ?? g.life?.day ?? 1 }] };
  return { ...g, relationships: { ...(g.relationships || {}), [id]: rel } };
}

/** Current partner morale, 0 to 100. */
export const partnerMoraleOf = (g) => clampMorale(g?.life?.partnerMorale ?? 60);

export function adjustPartnerMorale(g, delta) {
  return { ...g, life: { ...g.life, partnerMorale: clampMorale(partnerMoraleOf(g) + (delta || 0)) } };
}

export function partnerMoraleLabel(value) {
  const v = clampMorale(value);
  return v >= 75 ? "Good" : v >= 45 ? "Steady" : v >= 25 ? "Low" : "Strained";
}

/** The eight reserved relationships plus every other person met so far, for the People view. */
export function peopleView(g) {
  const rels = g?.relationships || {};
  const rows = RESERVED_RELATIONSHIPS.map((def) => {
    const rel = rels[def.id];
    return {
      id: def.id, name: rel?.name || def.name, role: rel?.role || def.role, met: !!rel?.met, reserved: true,
      friendship: rel?.friendship ?? 0, tier: friendshipTier(rel?.friendship ?? 0), morale: relationshipMorale(rel),
      trust: clampMeasure(rel?.trust), respect: clampMeasure(rel?.respect), romance: rel?.romance ?? 0,
      lastMoment: rel?.lastMoment || null, meet: def.meet,
    };
  });
  const reserved = new Set(rows.map((r) => r.id));
  const others = Object.entries(rels).filter(([id, rel]) => !reserved.has(id) && rel?.met).map(([id, rel]) => ({
    id, name: rel.name || id, role: rel.role || "Contact", met: true, reserved: false,
    friendship: rel.friendship ?? 0, tier: friendshipTier(rel.friendship ?? 0), morale: relationshipMorale(rel),
    trust: clampMeasure(rel.trust), respect: clampMeasure(rel.respect), romance: rel.romance ?? 0,
    lastMoment: rel.lastMoment || null, meet: null,
  }));
  return [...rows, ...others];
}

const JOB_PARTNER = {
  patrol: "radio_crew", volunteerRescue: "fire_partner", ift: "ift_partner", eventMedic: "event_coord",
};
const partnerOfShift = (g, shift) => {
  const id = JOB_PARTNER[shift?.jobId];
  const rel = id ? g.relationships?.[id] : null;
  return { id: id || "shitty_supervisor", name: rel?.name || BY_ID.get(id || "shitty_supervisor")?.name || "your partner" };
};

/** The on-shift moment due now, or null. One moment per shift, after its first quarter. */
export function dueShiftMoment(g) {
  const shift = g?.life?.onShift;
  if (!shift || shift.momentDone || g.life.pendingCall || g.life.activitySession) return null;
  const hours = jobHours(shift);
  const now = (g.life.day ?? 1) * 24 + (g.life.hour ?? 0);
  const start = shift.end - hours;
  if (now < start + Math.max(0.25, Math.min(1.5, hours * 0.25))) return null;
  const partner = partnerOfShift(g, shift);
  const choice = (g.life.day + (shift.jobId?.length || 0)) % SHIFT_MOMENTS.length;
  const m = SHIFT_MOMENTS[choice];
  return {
    id: m.id, title: m.title,
    lines: m.lines(partner.name),
    choices: m.choices.map((c) => ({ text: c.text, reply: [{ who: "", text: c.reply(partner.name) }] })),
    partnerId: partner.id, shiftJobId: shift.jobId,
  };
}

// Jobs carry their own hours; the shift only keeps the end, so the mirror table
// is read from the campaign's own JOBS when available. Kept tiny and pure here.
let jobHoursLookup = null;
export function setJobHoursLookup(fn) { jobHoursLookup = fn; }
function jobHours(shift) {
  const h = jobHoursLookup?.(shift.jobId);
  return Number.isFinite(h) ? h : 8;
}

const SHIFT_MOMENTS = [
  {
    id: "shift_quiet_minute", title: "A quiet minute",
    lines: (name) => [
      { who: "", text: `${name} sets the kit down and leans against the rig. "You went quiet after that last call."` },
      { who: "", text: "There is a few minutes before the next page." },
    ],
    choices: [
      { text: "Ask how they are holding up", reply: (name) => `${name} lets out a breath and tells you the truth.`, friendship: 2, morale: 6 },
      { text: "Check the kit together", reply: () => "You square the bags away side by side. It helps more than a speech.", friendship: 1, morale: 4 },
      { text: "Stay quiet and finish your notes", reply: (name) => `${name} finishes their coffee alone.`, friendship: -1, morale: -4 },
    ],
  },
  {
    id: "shift_coffee_run", title: "The coffee run",
    lines: (name) => [
      { who: "", text: `${name} holds up an empty cup. "If we get a minute, I am buying. What do you take?"` },
    ],
    choices: [
      { text: "Go with them and talk", reply: (name) => `You walk to the machine and come back knowing ${name} a little better.`, friendship: 2, morale: 5 },
      { text: "Hand them cash for two", reply: () => "They come back with both cups and a nod.", friendship: 1, morale: 3 },
      { text: "Skip it and check the truck", reply: (name) => `${name} drinks the machine coffee alone.`, friendship: -1, morale: -3 },
    ],
  },
  {
    id: "shift_after_hard_call", title: "After a hard one",
    lines: (name) => [
      { who: "", text: `${name} sits on the bumper with their radio in their lap. "That one is going to sit with me. You okay?"` },
    ],
    choices: [
      { text: "Tell them what is on your mind", reply: () => "You both say the hard part out loud. It loosens its grip a little.", friendship: 3, morale: 7 },
      { text: "Ask if they want to talk about it", reply: (name) => `${name} talks for a minute. You listen.`, friendship: 2, morale: 5 },
      { text: "Say you are fine and walk away", reply: () => "Your partner stays on the bumper alone.", friendship: -2, morale: -6 },
    ],
  },
];

/** Resolve a choice from the on-shift moment: move partner morale and the partner relationship. */
export function resolveShiftMoment(g, momentId, choiceIndex) {
  const m = SHIFT_MOMENTS.find((x) => x.id === momentId);
  const c = m?.choices?.[choiceIndex];
  const shift = g?.life?.onShift;
  if (!m || !c || !shift) return g;
  const partner = partnerOfShift(g, shift);
  let n = { ...g, life: { ...g.life, onShift: { ...shift, momentDone: true, momentId } } };
  n = adjustPartnerMorale(n, c.morale || 0);
  n = applyRelationshipMoment(n, partner.id, { friendship: c.friendship || 0, morale: c.morale || 0, moment: m.id });
  n = { ...n, life: { ...n.life, log: [...(n.life.log || []), { day: n.life.day, hour: n.life.hour,
    text: `On shift: ${m.title.toLowerCase()} with ${partner.name}.` }] } };
  return n;
}

export const relationshipSlot = (id) => BY_ID.get(id) || null;
export { clampFriendship };
