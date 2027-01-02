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
//     minigame      "cpr" | "bp": the hub plays that minigame before the choice is resolved (choiceOutcome below)
//     bridge        lines shown before the minigame opens (default: the choice's reply)
// Dialogue rule: no dashes in anything a player reads.
import { applyEffects, advance, enrollCourse, courseBlock, seasonIndex, dayOfSeason, RENT, cents, OPENING_DAY } from "./life.js";
import { EXTRA_EVENTS } from "./events/index.js";
import { createRelationship, adjustFriendship, adjustRomance, adjustTrust, adjustRespect } from "../relationships.js";
import { moveCompass, holdSecret, guardedLeak, compassView } from "./storyDepth.js";
import { scale } from "./content/difficulty.js";
import { publicUrl } from "../publicUrl.js";

export const CAST = {
  // portrait: a cut-out character picture in public/assets/characters/ (shown while they speak)
  // romance: can be dated (events/romance.js). All 17 portraits: tools/avatar/cast_cutout.py on the art-brief cast pictures, 2026-12-01.
  dana: { name: "Dana Reyes", role: "Paramedic and CPR instructor", gender: "female", portrait: "dana.png" },
  priya: { name: "Priya Anand", role: "PATROL bike EMR", gender: "female", portrait: "priya.png", romance: true },
  marcus: { name: "Marcus Webb", role: "PATROL bike EMR", gender: "male", portrait: "marcus.png", romance: true },
  yolanda: { name: "Yolanda Briggs", role: "EMS instructor", gender: "female", portrait: "yolanda.png" },
  harper: { name: "Harper Nakamura", role: "EMS classmate", gender: "female", portrait: "harper.png", romance: true },
  renee: { name: "Renee Fischer", role: "Captain, County EMS Station 4", gender: "female", portrait: "renee.png" },
  nathan: { name: "Nathan Cole", role: "Crosswind supervisor", gender: "male", portrait: "nathan.png" },
  leo: { name: "Leo Bautista", role: "Crosswind EMT", gender: "male", portrait: "leo.png", romance: true },
  jenna: { name: "Jenna Whitfield", role: "EventMed coordinator", gender: "female", portrait: "jenna.png" },
  sal: { name: "Sal Moreno", role: "Cook at the Corner Diner", gender: "male", portrait: "sal.png" },
  bea: { name: "Beatrice Okafor", role: "Your neighbor, retired ICU nurse", gender: "female", portrait: "bea.png" },
  theo: { name: "Theo Lin", role: "Nursing student", gender: "male", portrait: "theo.png", romance: true },
  gus: { name: "Gus Halvorsen", role: "Chief, Volunteer Rescue", gender: "male", portrait: "gus.png" },
  maya: { name: "Maya Ortiz", role: "911 dispatcher", gender: "female", portrait: "maya.png", romance: true },
  kit: { name: "Kit Ramsey", role: "ED charge nurse", gender: "female", portrait: "kit.png" },
  ames: { name: "Dr. Ames", role: "ED attending", gender: "male", portrait: "ames.png" },
  rook: { name: "Rook", role: "Volunteer Rescue's station dog", gender: "male", portrait: "rook.png" },
};
export const portraitOf = (who) => (CAST[who]?.portrait ? publicUrl(`/assets/characters/${CAST[who].portrait}`) : null);
export const speaker = (who, g) => (who === "you" ? (g.playerFirst || "You") : CAST[who]?.name || "");

const seen = (g, id) => !!g.life.seen?.[id];
/** The player's day number (1 is opening day), whether the save starts at internal day 57 or an older day 1. */
export function storyDay(g) {
  const life = g?.life;
  if (!life) return 1;
  const open = life.openDay ?? OPENING_DAY;
  return life.day >= open ? life.day - open + 1 : life.day;
}
/** The story call clock runs at one game minute per ten real seconds. */
export const STORY_CLOCK_MINUTES_PER_SECOND = 0.1;
export function storyClockAdvance(g, seconds) {
  if (!g?.life || !(seconds > 0)) return g;
  return advance(g, (seconds * STORY_CLOCK_MINUTES_PER_SECOND) / 60, { noDrain: true });
}

const CORE = [
  // ── The opening ────────────────────────────────────────────────────────
  {
    id: "arrival", title: "Moving day", where: "home", interrupt: true,
    when: (g) => storyDay(g) === 1,
    lines: [
      { who: "", text: "The last box hits the floor of a one-bedroom apartment in Northwood. Your name is on a lease now, and rent is due every Sunday." },
      { who: "", text: "You came here for a fresh start. You don't know anyone yet. You don't have a plan yet either." },
      { who: "you", text: "Okay. First things first." },
    ],
    choices: [
      { text: "Unpack properly", reply: [{ who: "", text: "By noon it looks like someone lives here." }], effects: { mood: 4, fatigue: 6 } },
      { text: "Leave the boxes and go see the town", reply: [{ who: "", text: "The boxes can wait. The town can't." }], effects: { mood: 2, ambition: 0.5 }, flags: { boxesPacked: true } },
    ],
  },
  {
    id: "diner_collapse", title: "The Corner Diner", where: "any", interrupt: true,
    when: (g) => seen(g, "arrival") && (g.life.hour >= 17 || storyDay(g) >= 2),
    lines: [
      { who: "", text: "You end up at the Corner Diner for dinner. Two stools down, a man in a work jacket is laughing with the cook." },
      { who: "", text: "Then he stops laughing. His coffee cup tips over. He slides off the stool and hits the floor, and he does not move." },
      { who: "", text: "Everyone is staring. Someone says call somebody. Your hands won't do anything." },
      { who: "dana", text: "Hey. You. Call 911, put it on speaker, and tell them a man collapsed and isn't breathing. Then count out loud with me." },
      { who: "", text: "The woman who said it is in an EMS uniform, already on her knees, hands locked, pushing hard and fast in the middle of his chest." },
    ],
    choices: [
      { text: "Make the call and count with her",
        reply: [{ who: "", text: "Your voice shakes. You count anyway. Eight minutes later the ambulance crew takes over, and he has a pulse when they wheel him out." },
          { who: "dana", text: "You did good. Most people freeze. You didn't stay frozen." }],
        minigame: "cpr", call911: true,
        // shown before the compressions overlay opens
        bridge: [{ who: "", text: "You make the call, put it on speaker, and count with her. A couple of minutes in, her arms start to shake." },
          { who: "dana", text: "My arms are going. Get down here, hands right where mine are. I'll keep the count. You push." }],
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
    when: (g) => seen(g, "diner_collapse") && g.life.seen.diner_collapse < g.life.day && g.life.hour < 20 && !(g.life.certs || []).includes("firstaid") && !g.life.course,
    lines: [
      { who: "", text: "Somebody slid a flyer under every door on your floor, yours included. FIRST AID AND CPR, EVERY SATURDAY, NORTHWOOD REC CENTER. $60. Instructor: Dana Reyes." },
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
// Story conversations are paced: one per speaker a day and three a day in all, so a week of beats cannot
// all play back to back in one frozen morning.
const MAX_TALKS_PER_DAY = 3;
const speakerOf = (ev) => ev.lines.map((l) => l.who).find((w) => w && w !== "you") || null;
const talksToday = (g) => (g.life.talks?.day === g.life.day ? g.life.talks : { day: g.life.day, count: 0, who: [] });
const paced = (ev, g) => {
  if (ev.chance != null) return true; // ambient moments have their own daily roll
  const t = talksToday(g), who = speakerOf(ev);
  return t.count < MAX_TALKS_PER_DAY && !(who && t.who.includes(who));
};
const atPlace = (ev, loc) => ev.where === "any" || ev.where === loc || (Array.isArray(ev.where) && ev.where.includes(loc));
function eligible(ev, g) {
  const s = g.life.seen?.[ev.id];
  if (s != null && ev.once !== false) return false;
  if (s != null && g.life.day - s < (ev.cooldown || 1)) return false;
  if (ev.chance != null) {
    const freqMult = scale(g, "eventFrequency"); // difficulty: event frequency multiplier
    const adjustedChance = Math.min(1, ev.chance * freqMult); // clamp to 1
    if (roll(ev.id, g.life.day) >= adjustedChance) return false;
  }
  try { return !ev.when || !!ev.when(g); } catch { return false; }
}
const ambientToday = (g) => g.life.ambientDay === g.life.day;
/** The interrupting event due right here and now, if any. */
export const dueInterrupt = (g) => EVENTS.find((ev) => ev.interrupt && atPlace(ev, g.life.location)
  && !(ev.chance != null && ambientToday(g)) && eligible(ev, g)) || null;
/** Waiting events open at this place (speech bubbles). */
export function waitingHere(g) {
  const all = EVENTS.filter((ev) => !ev.interrupt && atPlace(ev, g.life.location) && paced(ev, g) && eligible(ev, g));
  return [...all.filter((e) => e.chance == null), ...all.filter((e) => e.chance != null)].slice(0, MAX_BUBBLES);
}
export const eventById = (id) => EVENTS.find((e) => e.id === id);

const costOf = (ch) => Math.max(0, -(ch?.effects?.money || 0));
const refusal = (g, ch) => (ch.enroll ? courseBlock(g, ch.enroll) : null)
  || (costOf(ch) > (g.money || 0) ? `Costs $${costOf(ch)}` : null);
/** Why a choice cannot be picked right now, or null. An event never blocks all of its choices. */
export function choiceBlock(g, id, choiceIndex) {
  const choices = eventById(id)?.choices || [];
  const why = choices[choiceIndex] ? refusal(g, choices[choiceIndex]) : null;
  return why && choices.some((c) => !refusal(g, c)) ? why : null;
}

// ── Hands-on choices ──────────────────────────────────────────────────────
// "good" compressions: at least one full cycle (30, the adult single-rescuer cycle), and goodDepth >= 0.5 and
// quality >= 0.6. Those two are lenient gameplay values with no clinical anchor: half the pushes deep enough and a
// passable overall score from CprMinigame. Anything else that was actually pressed is "rough"; no data is null.
export function cprGrade(summary) {
  if (!summary || typeof summary !== "object" || !(summary.count > 0)) return null;
  return summary.count >= 30 && (summary.goodDepth ?? 0) >= 0.5 && (summary.quality ?? 0) >= 0.6 ? "good" : "rough";
}

// Beatrice's real pressure, the reading the "Take it carefully" choice already narrates. The hub's stub patient
// for BpMinigame reads it, and her reaction compares the player's marks against it (never quoted back).
export const BEA_BP = { sbp: 148, dbp: 86 };
// within this many mmHg on both numbers she agrees with you (gameplay tolerance, no clinical anchor)
const BEA_AGREE = 10;

const L = (who, text) => ({ who, text });
const CPR_BONUS = { effects: { confidence: 0.5, knowledge: 0.3 }, rel: { dana: { friendship: 2 } } };

/**
 * The reply lines and any extra reward for a choice given a minigame result. `result` is the CprMinigame summary for
 * a "cpr" choice, { sbp, dbp } (success) or { failed: true } for a "bp" choice, or null (skipped, aborted, old
 * callers). With null, or on a choice without a minigame, this is exactly the choice's own reply with no bonus.
 * The bonus is only ever added on top of the choice's base effects.
 */
export function choiceOutcome(id, choiceIndex, result = null) {
  const ch = choiceIndex != null ? eventById(id)?.choices?.[choiceIndex] : null;
  const plain = { reply: ch?.reply || [], bonus: null, grade: null };
  if (!ch?.minigame || result == null) return plain;
  if (ch.minigame === "cpr") {
    const grade = cprGrade(result);
    if (grade === "good") return { grade, bonus: CPR_BONUS, reply: [
      L("", "You push. She counts every one out loud and never has to correct you. Eight minutes later the ambulance crew takes over, and he has a pulse when they wheel him out."),
      L("dana", "Those were real compressions. Most people freeze. You didn't even slow down.") ] };
    if (grade === "rough") return { grade, bonus: null, reply: [
      L("", "You push. She keeps counting and keeps correcting you, deeper, faster, then takes his chest back when your arms give out. Eight minutes later the ambulance crew takes over, and he has a pulse when they wheel him out."),
      L("dana", "You did good. Most people freeze. You didn't stay frozen. The rest is practice.") ] };
    return plain;
  }
  if (ch.minigame === "bp") {
    if (Number.isFinite(result.sbp) && Number.isFinite(result.dbp)) {
      const close = Math.abs(result.sbp - BEA_BP.sbp) <= BEA_AGREE && Math.abs(result.dbp - BEA_BP.dbp) <= BEA_AGREE;
      return { grade: close ? "close" : "off", bonus: null, reply: [
        L("you", `${Math.round(result.sbp)} over ${Math.round(result.dbp)}.`),
        close ? L("bea", "That's about what I'd have gotten. Rusty my foot. The pharmacy wins.")
          : L("bea", "Hm. Not what I'd have heard, but we'll take it. Next time go slower on the valve, dear.")] };
    }
    if (result.failed) return { grade: "failed", bonus: null, reply: [
      L("", "Somewhere under the hiss of the valve you lose the sounds, and you never quite find them again."),
      L("bea", "Again another day, dear. My arm isn't going anywhere.")] };
    return plain;
  }
  return plain;
}

/**
 * Apply a choice (or plain "Continue" when choiceIndex is null) and mark the event seen. Returns a new g.
 * `result` is the hands-on minigame result for a choice that has one (see choiceOutcome); null keeps today's outcome.
 */
export function resolveEvent(g, id, choiceIndex, result = null) {
  const ev = eventById(id); if (!ev) return g;
  const ch = choiceIndex != null ? ev.choices?.[choiceIndex] : null;
  const bonus = ch ? choiceOutcome(id, choiceIndex, result).bonus : null;
  let n = { ...g, life: { ...g.life, seen: { ...(g.life.seen || {}), [id]: g.life.day }, flags: { ...(g.life.flags || {}), ...(ch?.flags || {}) },
    ...(ev.chance != null && ev.interrupt ? { ambientDay: g.life.day } : {}) } };
  // A refused sign-up grants nothing and says why.
  const refused = ch?.enroll ? courseBlock(n, ch.enroll) : null;
  if (refused) return { ...n, life: { ...n.life, log: [...(n.life.log || []), { day: n.life.day, hour: n.life.hour, text: `You could not sign up. ${refused}.` }] } };
  // applyEffects never leaves money negative: a forced bill goes on a payment plan, with a log line.
  if (!ev.interrupt && ev.chance == null) {
    const t = talksToday(g), who = speakerOf(ev);
    n = { ...n, life: { ...n.life, talks: { day: t.day, count: t.count + 1, who: who ? [...t.who, who] : t.who } } };
  }
  if (ch?.effects) n = applyEffects(n, ch.effects, ev.title + ".");
  if (bonus?.effects) n = applyEffects(n, bonus.effects, `${ev.title}: hands on.`);
  if (ch?.compass) n = moveCompass(n, ch.compass);
  if (ch?.secret) n = holdSecret(n, ch.secret, n.life.day);
  if (!n.life.compass || !n.life.compass.axes) n = { ...n, life: { ...n.life, compass: { ...(n.life.compass || {}), ...(!n.life.compass ? { care: 0, honesty: 0, duty: 0 } : {}) } } };
  if (ch?.setAsideRent) {
    const put = Math.min(RENT, n.money || 0);
    n = { ...n, money: cents((n.money || 0) - put), life: { ...n.life, rentFund: cents((n.life.rentFund || 0) + put),
      log: [...(n.life.log || []), { day: n.life.day, hour: n.life.hour, text: `You set $${put} aside for rent.` }] } };
  }
  if (ch?.reputation) n = { ...n, reputation: Math.max(-100, Math.min(100, (n.reputation || 0) + ch.reputation)) };
  const relDelta = ch?.rel || bonus?.rel ? { ...(ch?.rel || {}) } : null;
  for (const [cid, d] of Object.entries(bonus?.rel || {})) relDelta[cid] = { ...(relDelta[cid] || {}), ...d, friendship: (relDelta[cid]?.friendship || 0) + (d.friendship || 0) };
  if (relDelta) {
    const rels = { ...(n.relationships || {}) };
    for (const [cid, d] of Object.entries(relDelta)) {
      let r = rels[cid] || createRelationship({ name: CAST[cid]?.name || cid, role: CAST[cid]?.role || "", gender: CAST[cid]?.gender || "female" });
      if (d.friendship) r = adjustFriendship(r, d.friendship);
      if (d.romance) r = adjustRomance(r, d.romance);
      if (d.trust) r = adjustTrust(r, d.trust);
      if (d.respect) r = adjustRespect(r, d.respect);
      if (d.dating != null) r = { ...r, dating: d.dating };
      rels[cid] = r;
    }
    n = { ...n, relationships: rels };
  }
  if (ch?.enroll) n = enrollCourse(n, ch.enroll);
  // Secrets that have come due, or that this choice makes harder to keep, leak here.
  const leak = guardedLeak(n, ch || {}, n.life.day);
  n = leak.state;
  if (ch?.compass) {
    n = { ...n, life: { ...n.life, log: [...(n.life.log || []), { day: n.life.day, hour: n.life.hour,
      text: `Compass: ${compassView(n).line}` }] } };
  }
  const go = ch?.goto || ev.after?.goto;
  if (go && n.life.location !== go) n = { ...n, life: { ...n.life, location: go } };
  if (ch?.call && ev.scen) n = { ...n, life: { ...n.life, pendingCall: {
    scen: ev.scen, source: "bystander", eventId: ev.id, t: n.life.day * 24 + n.life.hour, loc: n.life.location,
  } } };
  return n;
}
