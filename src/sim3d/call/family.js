// family.js: the person who called it in. Pure rules (no Babylon, no DOM), so they can be checked
// in node (scripts/verifyWaking.mjs). Three things:
//
//   1. A changing emotional state, derived from WHAT THEY CAN SEE — the patient's breathing, color
//      and whether he is responding (patientSigns.js, which is itself only engine fields) — and from
//      whether anybody has said anything to them. Not from vitals they cannot read: a layperson in a
//      bathroom doorway does not know a saturation, and nothing here reads one.
//   2. Reactions on the moments that change: he stops breathing, he comes round, he vomits, the
//      color goes out of him. One fragment at a time, with a cooldown, because a frightened person
//      interrupts and then goes quiet, and because a line every frame is noise.
//   3. Interference. Frightened people get in the way and ask the same question again. That is
//      modeled as a distance they want to be at, which the animation reads (peopleAnim.js), plus
//      repeated questions; it is not a scripted cutscene.
//   4. Their questions want an answer. One that the crew could hear and left unanswered brings them
//      in close, however calm the rest of the picture is, until somebody answers or tells them to
//      stand back. The crew answer in their own words and nothing reads the answer for truth.
//
// NO INVENTED FACTS. Nothing in this file states anything about the patient's history, what he took,
// when, or what he has done before. Every one of those comes out of the scenario's own probe text
// through interview.js and nowhere else. The lines here are about what the speaker is feeling and
// what they are watching, which is theirs to say.
//
// WITHHOLDING is in interview.js, not here, because what is withheld is scenario content and the
// decision belongs where the content is read. This file only owns `reassured`, which is what the
// gate opens on.
//
// WHAT THEY ARE FRIGHTENED OF, and why it is not one number. `dying` is the fear that the person on
// the floor is about to die, and only being told that the crew have them answers it. `legal` is the
// fear that saying what happened puts somebody in handcuffs, and only being told that nobody is in
// trouble answers it. Which of the two a person carries is the scenario's (scenario3d.js staging):
// a friend standing over an overdose has both, a daughter watching her father fight for breath has
// only the first.
//
// This was one scalar that any single recognized sentence took straight to 1, which made the
// comment under REASSURE_FAMILY ("both have to be answered") false where it mattered most: "we've
// got him" alone opened the history a friend was holding back out of fear of the police. Each fear
// is now answered on its own and `reassured` is what is left across all of them.

import { TRUSTS } from "../people/memory.js";
import { roleTraits } from "./callerRole.js";
import { createCivilianReactions } from "./civilianReactions.js";

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

// What somebody who remembers the crew says first. About the crew only: nothing about the patient.
export const GREETINGS = {
  friendly: "It's you. Thank God, you were good to me last time.",
  frustrated: "You again. Please talk to me this time.",
  wary: "It's you. Please, be careful this time.",
  familiar: "You've been here before.",
};

// How close they want to be, in metres from the patient. Standing back is about two metres; a
// panicking relative ends up at arm's length over the crew's shoulder. Gameplay settings.
export const STAND_BACK_M = 2.2, CROWD_M = 0.8;
// A frightened person says something, then does not say the next thing for a few seconds. Asking
// the crew the same thing again is slower than reacting to something they just saw, or the doorway
// becomes a stream of talk. Both gameplay settings.
const SPEAK_COOLDOWN_S = 7, ASK_COOLDOWN_S = 45;
// How long a question waits, with the crew in earshot, before it counts as ignored. Long enough to
// finish what your hands are doing and type a line. Gameplay setting.
export const ANSWER_WAIT_S = 20;
// The engine settles in the first seconds of a call (consciousness and rate step once or twice by
// about 7 s on the staged cases), so what they watched starts after that.
const SETTLE_S = 10;
// A breathing change somebody could notice, breaths per minute, so a rate sitting on the edge of
// "slow" is not reported. Gameplay setting.
const NOTICE_RR = 3;
// With nothing to report, how long they must have been waiting before saying so. Gameplay setting.
const RECAP_QUIET_S = 30;
// Panic moves over seconds, not frames.
const PANIC_TAU_S = 4;
// How long after offering to help a trained bystander asks once more if nobody answered them.
// Gameplay setting.
const INSIST_AFTER_S = 30;
// Above this they start asking the crew the same questions. Gameplay setting, placed just under the
// 0.6 a plainly unresponsive patient produces, so somebody watching their friend not wake up does
// eventually speak rather than standing there silently for the whole call.
const ASK_AGAIN_PANIC = 0.55;

/**
 * `label` is the scenario's own word for this person ("friend", "family member").
 * `pr` is the patient's pronouns (pronouns.js) so the lines are about the right person.
 */
export const FEARS = ["dying", "legal"];

export function createFamily({ label = "bystander", pr = { subj: "he", obj: "him", poss: "his" },
  fears = ["dying"], past = null, role = "layperson", rng = Math.random, traits: person = null } = {}) {
  // Who they are beyond their label (./callerRole.js): a layperson by default, so every existing
  // call and test keeps the behavior it had. A nurse or off-duty medic starts calmer, is steadier
  // while the crew work, gives a counted account of what they watched, and offers to help.
  const traits = roleTraits(role);
  const trust = person?.trust ?? null;
  const trustEms = trust?.ems ?? (typeof trust === "number" ? trust : null);
  // W139: help, panic, interfere or refuse, chosen from the call state and acted out before speech.
  const reactions = createCivilianReactions({ role: traits.id, rng });
  let lastReactionState = {};
  // Somebody carrying no fear at all would read as settled on the first tick, which would open any
  // history their scenario holds back before a word had been said to them. Fall back to the one
  // fear every bystander on these calls has.
  const carried = FEARS.filter((f) => fears.includes(f));
  // What they remember of this crew from other calls (people/memory.js). Somebody who trusts them is
  // not afraid they will bring the police, and starts part of the way settled; somebody who was left
  // unanswered last time runs out of patience sooner.
  const trusts = (past?.trust ?? 0) >= TRUSTS, fedUp = past?.frustration ?? 0;
  const fears0 = Object.fromEntries((carried.length ? carried : ["dying"]).map((f) => [f, (trusts && f === "legal") || (person && (trust?.police ?? 0) >= 0.75 && f === "legal") ? 1 : (past?.trust ?? 0) * 0.5]));
  const vals0 = Object.values(fears0);
  const answerWait = ANSWER_WAIT_S * (1 - 0.5 * fedUp);
  const startPanic = person && Number.isFinite(person.panic)
    ? clamp(person.panic + (trustEms != null ? (0.5 - trustEms) * 0.5 : 0) - (person.familiar ? 0.1 : 0))
    : traits.startPanic;
  const state = {
    panic: startPanic + 0.3 * fedUp, // they called 911 and are standing in the doorway: not calm to start with
    offeredHelp: false,       // a trained bystander has offered to help
    insistedHelp: false,      // and asked once more after nobody answered
    helpOfferedAt: -99,
    fears: fears0,
    trusted: Object.values(fears0).filter((v) => v >= 1).length, // fears answered before the crew said a word
    reassured: vals0.reduce((a, b) => a + b, 0) / vals0.length, // the mean across `fears`: what is left once each has had its answer
    toldToStandBack: false,
    // Null is "have not looked yet", not "no": a reaction fires on a CHANGE, so the first look only
    // sets the baseline. awake and vomits used to start false and 0, which read as "he was not awake
    // and had not been sick" and fired on the first tick for every patient who was already awake or
    // had already vomited when the crew were dispatched. Measured: bowelObstruction handed over
    // "Oh my god. She's awake" at 0.0 s, before the ambulance had moved.
    seen: { breathing: null, awake: null, vomits: null, cyanosis: null },
    lastSpokeAt: -99,
    lastAskedAt: -99,
    askedBack: 0,         // how many times they have asked the crew the same thing
    pending: null,        // the question still waiting on an answer: { waited, ignored }
    answered: 0,
    ignored: 0,           // questions that went past ANSWER_WAIT_S, answered late or never
    // What they have watched since they called, until they have told the crew (recap()).
    watched: { first: null, last: null, stopped: false, woke: false, fit: false, blue: false },
    recapped: false,
    away: false,              // W310: out of the room on an errand, not there to ask or to react
    obeyedOnce: false,        // somebody with very low trust can balk at the first instruction
    radio: { heard: 0, last: null, lastAt: -99, pending: false }, // out-loud radio traffic they heard
  };
  const Subj = pr.subj[0].toUpperCase() + pr.subj.slice(1);
  const Poss = pr.poss[0].toUpperCase() + pr.poss.slice(1);

  /**
   * One tick. `signs` is patientSigns() output; `t` is the call clock in seconds. `canHear` is
   * whether the crew are there to be asked: nothing is asked of a crew that cannot answer, and a
   * question does not go stale while they are out of earshot.
   * @returns {{say:string|null, panic:number, wantDistance:number, interfering:boolean}}
   */
  function update(signs, t, { crewWorking = false, canHear = true, seizing = false, arrest = false, bleeding = false,
    cprActive = false, hasAed = false, aedFetched = false, pressureHeld = false, people = 1, safe = true,
    shielded = false, backedOut = false, policeHere = false } = {}) {
    if (!state.recapped && t >= SETTLE_S) watch(signs, t, seizing);
    const dt = Math.max(0, Math.min(1, t - (state._at ?? t)));
    state._at = t;
    // W310: while the caller is out of the room they see nothing, ask nothing and say nothing.
    if (state.away) return { say: null, panic: state.panic, wantDistance: STAND_BACK_M, interfering: false,
      reaction: null, action: null, actionLine: null, reactionState: null };

    // What they are looking at. A layperson reads three things off a body: is the chest moving, has
    // the color gone, and does he answer.
    const notBreathing = signs.breathing === "none" || signs.breathing === "shallow" || signs.rate === "slow";
    const blue = signs.cyanosis === "mild" || signs.cyanosis === "severe";
    let target;
    if (signs.awake) target = 0.15;
    else if (notBreathing && blue) target = 1;
    else if (notBreathing || blue) target = 0.8;
    // Not awake at all, and not visibly struggling: still the worst thing they have ever seen.
    // Drowsy counts with unresponsive here, because a layperson cannot tell them apart — what they
    // can see is that he will not wake up properly.
    else target = 0.6;
    if (crewWorking) target *= traits.workingRelief; // somebody is doing something, which helps a little
    // W295: with the player between the patient and the room the caller settles; waiting outside
    // gives them room to calm down instead of winding up.
    if (shielded) target *= 0.8;
    if (backedOut) target *= 0.55;
    // A person who does not trust the police is more frightened when officers are at the scene.
    if (policeHere && trust?.police != null) target = clamp(target * (1 + (0.5 - trust.police) * 0.7));
    target = clamp(target - 0.45 * state.reassured);
    // Radio traffic out loud adds to what they are already feeling, up to a small ceiling.
    if (state.radio.heard > 0) target = clamp(target + Math.min(0.25, 0.12 * state.radio.heard));
    state.panic += (target - state.panic) * (1 - Math.exp(-dt / PANIC_TAU_S));

    // The moments. Each fires once, on the change, and only if they have not just spoken.
    let say = null, asks = false;
    const woke = state.seen.awake === false && signs.awake;
    if (woke) state.pending = null;   // whether they will be all right has just answered itself
    const quiet = t - state.lastSpokeAt >= SPEAK_COOLDOWN_S;
    const bre = signs.breathing === "none" ? "none" : "some";
    if (state.seen.breathing !== null && state.seen.breathing !== bre && quiet) {
      say = bre === "none" ? `"${Subj} stopped. ${Subj} stopped breathing, ${pr.subj} was breathing a second ago!"`
        : `"${Subj}'s breathing. Is that ${pr.subj}? Is ${pr.subj} breathing?"`;
      asks = bre !== "none";
    } else if (state.seen.awake === false && signs.awake && quiet) {
      say = `"Oh my god. ${Subj}'s awake. ${Subj}'s awake, look at ${pr.obj}."`;
    } else if (state.seen.vomits !== null && signs.vomits > state.seen.vomits && quiet) {
      say = `"${Subj}'s being sick, ${pr.subj}'s going to choke, do something!"`;
    } else if (state.seen.cyanosis && state.seen.cyanosis !== signs.cyanosis && blue && quiet) {
      say = `"${Subj}'s going gray. Look at ${pr.poss} lips."`;
    } else if (canHear && state.panic > ASK_AGAIN_PANIC && t - state.lastAskedAt >= ASK_COOLDOWN_S && quiet && state.askedBack < 4 && t > 20) {
      // Asking again, which is what frightened people do and what makes them hard to work around.
      // Every one of these is a question or a plea: none of them states a fact about the patient,
      // the crew, or what anybody has done, because none of that is this file's to say.
      state.askedBack += 1;
      state.lastAskedAt = t;
      asks = true;
      say = state.askedBack === 1 ? `"Is ${pr.subj} going to be okay? Just tell me if ${pr.subj}'s going to be okay."`
        : state.askedBack === 2 ? `"What's happening? What are you doing to ${pr.obj}?"`
          : state.askedBack === 3 ? `"How long is this going to take?"`
            : `"Please. Please do something."`;
    }
    // A trained bystander offers to help once the crew are with them and has told them what they
    // watched, and asks once more if nobody answers or gives them anything to do. Being told to
    // stand back ends it. Nothing here says what they may do: the crew decide.
    if (!say && canHear && state.recapped && traits.offer && !state.toldToStandBack && quiet) {
      if (!state.offeredHelp) {
        state.offeredHelp = true;
        state.helpOfferedAt = t;
        say = `"${traits.offer}"`;
      } else if (!state.insistedHelp && t - state.helpOfferedAt >= INSIST_AFTER_S) {
        state.insistedHelp = true;
        say = `"${traits.insist}"`;
      }
    }
    // They heard the crew's radio out loud. They say so once, then watch with that in mind.
    if (!say && canHear && state.radio.pending && quiet) {
      state.radio.pending = false;
      say = `"I can hear your radio. What does that mean?"`;
    }
    // A question left hanging brings them in close. The first time, they also say why.
    if (asks && canHear) state.pending = { waited: 0, ignored: false };
    else if (state.pending && !state.pending.ignored && canHear) {
      state.pending.waited += dt;
      if (state.pending.waited >= answerWait) {
        state.pending.ignored = true;
        state.ignored += 1;
        state.toldToStandBack = false;
        if (!say && quiet && state.ignored === 1) say = `"Hey. I'm talking to you. Please, tell me what's going on."`;
      }
    }
    if (say) state.lastSpokeAt = t;
    state.seen = { breathing: bre, awake: !!state.seen.awake || signs.awake, vomits: signs.vomits, cyanosis: signs.cyanosis };

    // Where they want to be. Panic pulls them in; being told to stand back pushes them out until
    // something new frightens them.
    const heldBack = state.toldToStandBack;
    const crowding = (state.panic > 0.7 || !!state.pending?.ignored) && !heldBack;
    if (state.panic > 0.9) state.toldToStandBack = false;   // a new shock overrides being told
    // W139: the action is chosen from the call state and handed back with the movement. Existing
    // distance behaviour is kept, so a helper in arrest comes in to the chest like anyone crowding
    // in, and somebody told to stand back still goes back.
    lastReactionState = { signs, panic: state.panic, arrest: arrest || signs.breathing === "none", bleeding,
      cprActive, hasAed, aedFetched, pressureHeld, people, safe, toldToStandBack: heldBack,
      shielded, backedOut };
    lastReactionState = { ...lastReactionState, firstAid: person?.firstAid ?? null, riskTolerance: person?.riskTolerance ?? null,
      trust: trust ?? null, familiar: !!person?.familiar, service: "ems" };
    const reaction = reactions.update(lastReactionState, t);
    // A person's own trust and risk tolerance also set how close they stand.
    const keepBack = person
      ? (trustEms != null ? (0.5 - trustEms) * 2.2 : 0) + (person.riskTolerance != null ? (0.5 - person.riskTolerance) * 1.0 : 0) - (person.familiar ? 0.3 : 0)
      : 0;
    let wantDistance = crowding ? CROWD_M : Math.max(1.4, STAND_BACK_M + keepBack);
    if (!heldBack && reaction.reaction === "help" && ["compress", "holdPressure"].includes(reaction.action.kind)) wantDistance = CROWD_M;
    if (!heldBack && reaction.reaction === "interfere" && reaction.urgency >= 2 && ["block", "grabArm", "refuseLeaveRoom"].includes(reaction.action.kind)) wantDistance = CROWD_M;
    return {
      say,
      panic: state.panic,
      wantDistance,
      interfering: crowding,
      reaction: reaction.reaction,
      action: reaction.action,
      actionLine: reaction.line,
      reactionState: reaction,
    };
  }

  // Only what a layperson can see: the chest, whether he answers, shaking, sick, color.
  function watch(signs, t, seizing) {
    const w = state.watched;
    const now = { t, stopped: signs.breathing === "none", rr: signs.rr ?? 0, slow: signs.rate === "slow", fast: signs.rate === "fast", shallow: signs.breathing === "shallow",
      level: signs.awake ? 0 : signs.out ? 2 : 1, confused: signs.cons === "confused", vomits: signs.vomits,
      blue: signs.cyanosis === "mild" || signs.cyanosis === "severe", seizing: !!seizing };
    w.first ??= now;
    if (now.stopped && !w.first.stopped) w.stopped = true;
    if (now.level === 0 && w.last && w.last.level > 0) w.woke = true;
    if (now.seizing) w.fit = true;
    if (now.blue) w.blue = true;
    w.last = now;
  }

  /**
   * What happened while the crew were not there to see it, told once. Built only from what watch()
   * recorded. Null if told already, or if nothing changed and hardly any time has passed (no drive
   * to speak of).
   */
  function recap({ greeting = null } = {}) {
    const { first: a, last: b, stopped, woke, fit, blue } = state.watched;
    if (state.recapped || !a) return null;
    state.recapped = true;
    const hello = greeting ?? (past?.met ? GREETINGS[past.attitude] ?? GREETINGS.familiar : null);
    const out = [];
    if (stopped) out.push(b.stopped ? `${Subj} stopped breathing.` : `${Subj} stopped breathing for a bit, then started again.`);
    else if (a.stopped && !b.stopped) out.push(`${Subj} started breathing again.`);
    else if (traits.detail && ((b.slow && !a.slow) || (b.fast && !a.fast) || (b.shallow && !a.shallow) || Math.abs(a.rr - b.rr) >= NOTICE_RR)) {
      // Somebody who counts respirations for a living says the number they counted and says shallow
      // when the chest is moving but little air is going in. Built only from the signs they saw.
      out.push(b.slow ? `${Subj} is breathing about ${Math.max(1, Math.round(b.rr))} times a minute.`
        : b.fast ? `${Subj} is breathing fast, about ${Math.round(b.rr)} times a minute.`
          : b.shallow ? `${Poss} breathing is shallow.`
            : `${Poss} breathing has settled to about ${Math.round(b.rr)} times a minute.`);
    }
    else if (!a.shallow && b.shallow || !a.slow && b.slow && a.rr - b.rr >= NOTICE_RR) out.push(`${Poss} breathing got really ${b.slow ? "slow" : "shallow"}.`);
    else if (!b.slow && !b.shallow && !b.stopped && (a.shallow || a.slow && b.rr - a.rr >= NOTICE_RR)) out.push(`${Poss} breathing's picked up.`);

    if (woke) out.push(b.level === 0 ? `${Subj} woke up.` : `${Subj} came round for a minute, then went again.`);
    else if (b.level > a.level) out.push(b.level === 2 ? (a.level === 0 ? `${Subj} passed out.` : `I can't wake ${pr.obj} at all now.`)
      : b.confused ? `${Subj} started getting confused.` : `${Subj} got really sleepy.`);
    else if (a.level === 2 && b.level === 1) out.push(`${Subj} stirred a bit.`);

    if (fit) out.push(b.seizing ? (a.seizing ? `${Subj} ${pr.plural ? "haven't" : "hasn't"} stopped shaking.` : `${Subj} started shaking all over.`)
      : a.seizing ? `The shaking stopped.` : `${Subj} had a fit, shaking all over, then it stopped.`);
    if (b.vomits > a.vomits) out.push(`${Subj} threw up.`);
    if (!a.blue && blue) out.push(traits.detail ? `${Poss} lips are blue.` : b.blue ? `${Poss} lips went gray.` : `${Subj} went gray for a bit.`);
    else if (a.blue && !b.blue) out.push(`${Poss} color's come back.`);

    if (!out.length && b.t - a.t < RECAP_QUIET_S && !hello) return null;
    state.lastSpokeAt = b.t;
    if (!out.length && !hello && b.t - a.t >= RECAP_QUIET_S) out.push("Nothing's really changed since I called, not that I can tell.");
    return `"${[hello, ...out].filter(Boolean).join(" ")}"`;
  }

  /**
   * The player said something to them that landed. `answered` is the fears that line speaks to
   * (reassuresFamily), so a sentence about the police does nothing for somebody who is only
   * frightened that their father is dying, and a sentence about the resuscitation does nothing for
   * somebody who thinks they are about to be arrested. Anything that is not a list means all of
   * them, which is what a bare call has always meant.
   */
  function reassure(answered = FEARS, weight = 1) {
    const list = Array.isArray(answered) ? answered : FEARS;
    const was = state.reassured;
    for (const f of list) if (f in state.fears) state.fears[f] = clamp(state.fears[f] + weight);
    const vals = Object.values(state.fears);
    state.reassured = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 1;
    return state.reassured !== was;
  }
  /** The player answered what they asked. False if nothing was waiting on an answer. */
  function answer() {
    if (!state.pending) return false;
    state.pending = null;
    state.answered += 1;
    return true;
  }
  /** The player told them to stand back. Very low trust balks once before obeying. */
  function standBack() {
    if (state.toldToStandBack) return false;
    if (!state.obeyedOnce && trustEms != null && trustEms < 0.25) { state.obeyedOnce = true; return false; }
    state.toldToStandBack = true;
    reactions.getPast();
    return true;
  }
  /** The player talked them round: a refusal or interference resolves instead of blocking care. */
  function talkRound(text = "") {
    const r = reactions.talkRound({ ...lastReactionState, playerTalk: text });
    state.toldToStandBack = false;
    return r;
  }
  /** The player got past them. Taking the patient's side and carrying on always works. */
  function getPast() { return reactions.getPast(); }
  /** They heard radio traffic because the speaker was out loud. Keeps what was said. */
  function hearRadio(text, t = 0) {
    const line = String(text ?? "").trim();
    if (!line) return false;
    state.radio.heard += 1; state.radio.last = line; state.radio.lastAt = t; state.radio.pending = true;
    return true;
  }

  return { update, recap, reassure, answer, standBack, talkRound, getPast, hearRadio, state, label, role: traits.id, roleTitle: traits.title,
    get reaction() { return reactions.current?.reaction ?? null; },
    get action() { return reactions.current?.action ?? null; },
    get reassured() { return state.reassured; },
    get panic() { return state.panic; } };
}

// WHAT REASSURES THEM. Recognized from the crew's own words, with no prompt that any of it is
// wanted. A frightened friend of somebody who has just overdosed is frightened of two different
// things at once — that he is going to die, and that saying what he took will get one of them
// arrested — so both have to be answered, and these are the lines that answer them. Patterns are a
// gameplay setting, not a parser.
// Each line is tagged with the fear or fears it actually speaks to.
const REASSURE_FAMILY = [
  // Legal exposure. Somebody who believes the police are on their way does not hand over what their
  // friend took, however well the resuscitation in front of them is going.
  [["legal"], /\bno(body|-?one)?\b.{0,24}\b(police|cops?|arrest|trouble|jail)\b/i],
  [["legal"], /\b(you'?re|he'?s|she'?s|they'?re)? ?not\b.{0,20}\b(in trouble|getting arrested|under arrest)\b/i],
  [["legal"], /\bwe'?re not (here )?(to )?(get|call|report)\b/i],
  [["legal"], /\b(it'?s not your fault|you'?re safe)\b/i],
  // That the person on the floor is dying. Only somebody saying the crew have them answers it.
  [["dying"], /\b(we'?ve got|we have) (him|her|them)\b/i],
  [["dying"], /\bwe'?re (going to|gonna) (help|take care of)\b/i],
  // Both at once. Telling somebody that calling was the right thing says in one breath that they
  // are not in trouble for calling and that calling is what is helping, and "take a breath" is what
  // gets said to a panicking person whatever it is they are panicking about.
  [FEARS, /\byou did the right thing\b/i],
  [FEARS, /\b(calling|you called) (us|911) (was|is) (the )?right\b/i],
  [FEARS, /\btake a breath\b/i],
];
/**
 * Which of their fears, if any, this line said something to. An empty list is "nothing landed", so
 * a caller tests its length: every array is truthy.
 */
export function reassuresFamily(text = "") {
  const out = new Set();
  for (const [fears, re] of REASSURE_FAMILY) if (re.test(text)) for (const f of fears) out.add(f);
  return [...out];
}

const STAND_BACK = [/\b(stand|step|move) (back|aside|away|out of the way)\b/i, /\bgive (us|me) (some )?(room|space)\b/i,
  /\b(wait|go) (over there|outside|in the hall)\b/i, /\bi need (you to )?(move|step back)\b/i];
/** Does this line tell them to stand back? */
export function tellsToStandBack(text = "") {
  return STAND_BACK.some((re) => re.test(text));
}

// What a line has to be to count as an answer: something said to them that is not the crew's own
// question or request for information. "What did he take?" leaves theirs hanging, and so does
// telling them to move (that sends them back, which is a different thing).
const LEAD_IN = /^\W*((okay|ok|so|and|hey|sir|ma'?am)\b\W*)*/i;
const CHECK_IN = /[,.]?\s*\b(okay|ok|all right|alright)\s*\?\s*$/i;   // "we've got this, okay?" asks nothing
const ASKING = /\?\s*$|^(what(?! we)|when|where|who|why|how|which|any|tell me|i need to know|(did|does|do|is|are|was|were|has|have|had|can|could|will|would) (he|she|they|it|you|your|his|her|their|there|the|anyone|anybody)\b)\b/i;
/** Does this line answer what they asked? Reassurance always does. Truth is never checked. */
export function answersFamily(text = "") {
  const q = text.trim();
  if (!q) return false;
  if (reassuresFamily(q).length) return true;
  const said = q.replace(LEAD_IN, "").replace(CHECK_IN, "");
  return !ASKING.test(said) && !tellsToStandBack(q);
}
