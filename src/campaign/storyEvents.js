// Story events for the Zero-To-Hero life sim (docs/life_sim_design.md). Every scene is a record: where and when it can
// fire, what it needs, and a short script of lines and choices. Pure data and functions, no React.
//
// Event fields:
//   id, title       unique id and the label shown on its speech bubble
//   where           a location id, an array of them, or "any"
//   interrupt       true: plays as soon as it is due; false: waits as a bubble at its place until opened
//   once            default true; false lets it repeat (with `cooldown` days between)
//   when(g)         extra condition (stats, flags, relationships, time). The engine already checks place and seen.
//   lines           [{ who, text }]  who is a cast id (CAST) or "you" or "" for narration
//   choices         [{ text, reply, effects, flags, rel, enroll, goto }]  none: a single "Continue"
//     effects       life.js applyEffects fields (fatigue, satiety, mood, money, knowledge, confidence, fitness,
//                   ambition, stamina, burnout) plus reputation
//     flags         set on g.life.flags
//     rel           { castId: { friendship, romance, dating } }  meets the character if new
//     enroll        a course id to sign up for (life.js enrollCourse)
//     goto          move to a location as part of the scene
// Dialogue rule: no dashes in anything a player reads.
import { applyEffects, enrollCourse, seasonIndex, dayOfSeason } from "./life.js";
import { EXTRA_EVENTS } from "./events/index.js";
import { createRelationship, adjustFriendship, adjustRomance } from "../relationships.js";

export const CAST = {
  // portrait: a cut-out character picture in public/assets/characters/ (shown while they speak)
  // romance: can be dated (events/romance.js). Portraits that don't exist yet are hidden by LifeHub.
  dana: { name: "Dana Reyes", role: "Paramedic and CPR instructor", gender: "female", portrait: "dana.png" },
  priya: { name: "Priya Anand", role: "PATROL bike EMR", gender: "female", portrait: "priya.png", romance: true },
  marcus: { name: "Marcus Webb", role: "PATROL bike EMR", gender: "male", portrait: "marcus.png", romance: true },
  yolanda: { name: "Yolanda Briggs", role: "EMS instructor", gender: "female", portrait: "yolanda.png" },
  harper: { name: "Harper Nakamura", role: "EMS classmate", gender: "female", portrait: "harper.png", romance: true },
  renee: { name: "Renee Fischer", role: "Captain, County EMS Station 4", gender: "female", portrait: "renee.png" },
  nathan: { name: "Nathan Cole", role: "Crosswind supervisor", gender: "male", portrait: "nathan.png" },
  leo: { name: "Leo Bautista", role: "Crosswind EMT", gender: "male", portrait: "leo.png", romance: true },
  jenna: { name: "Jenna Whitfield", role: "EventMed coordinator", gender: "female", portrait: "jenna.png" },
  sal: { name: "Sal Moreno", role: "Cook at the Corner Diner", gender: "male" },
  bea: { name: "Beatrice Okafor", role: "Your neighbor, retired ICU nurse", gender: "female" },
  theo: { name: "Theo Lin", role: "Nursing student", gender: "male", romance: true },
  gus: { name: "Gus Halvorsen", role: "Chief, Volunteer Rescue", gender: "male" },
  maya: { name: "Maya Ortiz", role: "911 dispatcher", gender: "female", romance: true },
  kit: { name: "Kit Ramsey", role: "ED charge nurse", gender: "female" },
  ames: { name: "Dr. Ames", role: "ED attending", gender: "male" },
  rook: { name: "Rook", role: "Volunteer Rescue's station dog", gender: "male" },
};
export const portraitOf = (who) => (CAST[who]?.portrait ? `/assets/characters/${CAST[who].portrait}` : null);
export const speaker = (who, g) => (who === "you" ? (g.playerFirst || "You") : CAST[who]?.name || "");

const seen = (g, id) => !!g.life.seen?.[id];

const CORE = [
  // ── The opening ────────────────────────────────────────────────────────
  {
    id: "arrival", title: "Moving day", where: "home", interrupt: true,
    when: (g) => g.life.day === 1,
    lines: [
      { who: "", text: "The last box hits the floor of a one-bedroom apartment in Northwood. Your name is on a lease now, and rent is due every Sunday." },
      { who: "", text: "You came here for a fresh start. You don't know anyone yet. You don't have a plan yet either." },
      { who: "you", text: "Okay. First things first." },
    ],
    choices: [
      { text: "Unpack properly", reply: [{ who: "", text: "By noon it looks like someone lives here." }], effects: { mood: 4, fatigue: 6 } },
      { text: "Leave the boxes and go see the town", reply: [{ who: "", text: "The boxes can wait. The town can't." }], effects: { mood: 2, ambition: 0.5 } },
    ],
  },
  {
    id: "diner_collapse", title: "The Corner Diner", where: "any", interrupt: true,
    when: (g) => seen(g, "arrival") && (g.life.hour >= 17 || g.life.day >= 2),
    lines: [
      { who: "", text: "You end up at the Corner Diner for dinner. Two stools down, a man in a work jacket is laughing with the cook." },
      { who: "", text: "Then he stops laughing. His coffee cup tips over. He slides off the stool and hits the floor, and he does not move." },
      { who: "", text: "Everyone is staring. Someone says call somebody. Your hands won't do anything." },
      { who: "dana", text: "Hey. You. Call 911, put it on speaker, and tell them a man collapsed and isn't breathing. Then count out loud with me." },
      { who: "", text: "A woman in scrubs is already on her knees, hands locked, pushing hard and fast in the middle of his chest." },
    ],
    choices: [
      { text: "Make the call and count with her",
        reply: [{ who: "", text: "Your voice shakes. You count anyway. Eight minutes later the ambulance crew takes over, and he has a pulse when they wheel him out." },
          { who: "dana", text: "You did good. Most people freeze. You didn't stay frozen." }],
        effects: { confidence: 1.5, mood: -4, ambition: 1 }, rel: { dana: { friendship: 8 } }, flags: { calledAtDiner: true } },
      { text: "You can't move. Someone else calls",
        reply: [{ who: "", text: "A busboy makes the call. You stand by the counter the whole time, useless, until the ambulance crew takes over. He has a pulse when they wheel him out." },
          { who: "dana", text: "Hey. That happens to almost everyone the first time. It doesn't have to happen the second time." }],
        effects: { mood: -10, ambition: 2 }, rel: { dana: { friendship: 3 } }, flags: { frozeAtDiner: true } },
    ],
    after: { goto: "diner" },
  },
  {
    id: "flyer", title: "A flyer on your door", where: "home", interrupt: false,
    when: (g) => seen(g, "diner_collapse") && g.life.hour < 20 && !(g.life.certs || []).includes("firstaid") && !g.life.course,
    lines: [
      { who: "", text: "Someone slid a flyer under your door. FIRST AID AND CPR, EVERY SATURDAY, NORTHWOOD REC CENTER. $60. Instructor: Dana Reyes." },
      { who: "", text: "It's the woman from the diner. There's a handwritten note in the corner: For the one who counted. D." },
    ],
    choices: [
      { text: "Sign up for this Saturday ($60)", enroll: "firstaid", effects: { ambition: 1 } },
      { text: "Stick it on the fridge for now" },
    ],
  },
  {
    id: "firstaid_card", title: "Dana has a minute", where: "gym", interrupt: false,
    when: (g) => (g.life.certs || []).includes("firstaid"),
    lines: [
      { who: "dana", text: "Look at you. Card and everything. How does it feel?" },
      { who: "dana", text: "Here's the thing nobody tells you. The card is the floor, not the ceiling. If you want to keep doing this, go use it." },
      { who: "dana", text: "Campus PATROL takes students with a card. Volunteer Rescue takes anyone who shows up on weekends. And if you catch the bug, the college runs EMR and EMT every season." },
    ],
    choices: [
      { text: "Why do you teach this?", reply: [{ who: "dana", text: "Because I've done CPR on too many people whose family stood there and watched. I'd rather they knew how." }], rel: { dana: { friendship: 6 } } },
      { text: "Where would you start, if you were me?", reply: [{ who: "dana", text: "Volunteer Rescue. Weekends, real calls, people who'll teach you. Then decide." }], rel: { dana: { friendship: 4 } }, effects: { knowledge: 0.5 } },
      { text: "Thanks. I'll think about it", rel: { dana: { friendship: 2 } } },
    ],
  },

  // ── Burnout ────────────────────────────────────────────────────────────
  {
    id: "burnout_warning", title: "Running on fumes", where: "home", interrupt: false, once: false, cooldown: 14,
    when: (g) => (g.life.burnout || 0) >= 60,
    lines: [
      { who: "", text: "You sit on the edge of the bed with one boot on for ten minutes before you notice. Everything feels heavy." },
      { who: "", text: "You can't remember the last full day you had that was yours." },
    ],
    choices: [
      { text: "Promise yourself a real day off", reply: [{ who: "", text: "You put it on the calendar in pen." }], effects: { mood: 4, burnout: -4 } },
      { text: "Call someone and actually talk", reply: [{ who: "", text: "It helps more than you expected." }], effects: { mood: 8, burnout: -6 } },
      { text: "Shake it off. There's work to do", effects: { confidence: 0.5, burnout: 2 } },
    ],
  },
  {
    id: "burnout_crisis", title: "Something has to give", where: "any", interrupt: true, once: false, cooldown: 21,
    when: (g) => (g.life.burnout || 0) >= 85,
    lines: [
      { who: "", text: "Halfway through an ordinary afternoon your chest gets tight and your eyes sting and you cannot make yourself keep going." },
      { who: "", text: "This isn't tired. This is something else." },
    ],
    choices: [
      { text: "Take a week to recover (call out of work)", reply: [{ who: "", text: "You make the calls. Nobody is thrilled. You sleep for most of two days." }],
        effects: { burnout: -45, mood: 12, money: -50 }, reputation: -4, flags: { tookLeave: true } },
      { text: "Push through it", reply: [{ who: "", text: "You splash water on your face and keep going. Something in you keeps score." }],
        effects: { burnout: 5, mood: -12, stamina: -5, confidence: -1 } },
    ],
  },

  // ── Seasons ────────────────────────────────────────────────────────────
  {
    id: "first_heatwave", title: "Heat advisory", where: "home", interrupt: false,
    when: (g) => seasonIndex(g.life.day) === 1 && dayOfSeason(g.life.day) >= 3,
    lines: [
      { who: "", text: "The radio says 104 tomorrow. Cooling centers are opening at the library and the Rec Center." },
      { who: "", text: "Anyone working outside this week is going to see heat cases." },
    ],
    choices: [{ text: "Note it", effects: { knowledge: 0.3 } }],
  },
  {
    id: "first_snow", title: "First snow", where: "any", interrupt: false,
    when: (g) => seasonIndex(g.life.day) === 3,
    lines: [{ who: "", text: "It snows overnight. The whole town is quiet and white, and every ambulance in the county is about to be very busy." }],
    choices: [{ text: "Watch it for a minute", effects: { mood: 6, burnout: -2 } }],
  },
];

export const EVENTS = [...CORE, ...EXTRA_EVENTS];

// ── Engine ───────────────────────────────────────────────────────────────
// Ambient events carry a `chance`: a deterministic roll per event per day (no Math.random in render), so the
// same day always shows the same events. At most one ambient interruption a day, and at most MAX_BUBBLES
// waiting bubbles at a place, story (chance-less) events first.
const MAX_BUBBLES = 2;
function roll(id, day) {
  let h = 2166136261 ^ day;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}
const atPlace = (ev, loc) => ev.where === "any" || ev.where === loc || (Array.isArray(ev.where) && ev.where.includes(loc));
function eligible(ev, g) {
  const s = g.life.seen?.[ev.id];
  if (s != null && ev.once !== false) return false;
  if (s != null && g.life.day - s < (ev.cooldown || 1)) return false;
  if (ev.chance != null && roll(ev.id, g.life.day) >= ev.chance) return false;
  try { return !ev.when || !!ev.when(g); } catch { return false; }
}
const ambientToday = (g) => g.life.ambientDay === g.life.day;
/** The interrupting event due right here and now, if any. */
export const dueInterrupt = (g) => EVENTS.find((ev) => ev.interrupt && atPlace(ev, g.life.location)
  && !(ev.chance != null && ambientToday(g)) && eligible(ev, g)) || null;
/** Waiting events open at this place (speech bubbles). */
export function waitingHere(g) {
  const all = EVENTS.filter((ev) => !ev.interrupt && atPlace(ev, g.life.location) && eligible(ev, g));
  return [...all.filter((e) => e.chance == null), ...all.filter((e) => e.chance != null)].slice(0, MAX_BUBBLES);
}
export const eventById = (id) => EVENTS.find((e) => e.id === id);

/** Apply a choice (or plain "Continue" when choiceIndex is null) and mark the event seen. Returns a new g. */
export function resolveEvent(g, id, choiceIndex) {
  const ev = eventById(id); if (!ev) return g;
  const ch = choiceIndex != null ? ev.choices?.[choiceIndex] : null;
  let n = { ...g, life: { ...g.life, seen: { ...(g.life.seen || {}), [id]: g.life.day }, flags: { ...(g.life.flags || {}), ...(ch?.flags || {}) },
    ...(ev.chance != null && ev.interrupt ? { ambientDay: g.life.day } : {}) } };
  if (ch?.effects) n = applyEffects(n, ch.effects, ev.title + ".");
  if (ch?.reputation) n = { ...n, reputation: Math.max(-100, Math.min(100, (n.reputation || 0) + ch.reputation)) };
  if (ch?.rel) {
    const rels = { ...(n.relationships || {}) };
    for (const [cid, d] of Object.entries(ch.rel)) {
      let r = rels[cid] || createRelationship({ name: CAST[cid]?.name || cid, role: CAST[cid]?.role || "", gender: CAST[cid]?.gender || "female" });
      if (d.friendship) r = adjustFriendship(r, d.friendship);
      if (d.romance) r = adjustRomance(r, d.romance);
      if (d.dating != null) r = { ...r, dating: d.dating };
      rels[cid] = r;
    }
    n = { ...n, relationships: rels };
  }
  if (ch?.enroll) n = enrollCourse(n, ch.enroll);
  const go = ch?.goto || ev.after?.goto;
  if (go && n.life.location !== go) n = { ...n, life: { ...n.life, location: go } };
  return n;
}
