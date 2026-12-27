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

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

// How close they want to be, in metres from the patient. Standing back is about two metres; a
// panicking relative ends up at arm's length over the crew's shoulder. Gameplay settings.
export const STAND_BACK_M = 2.2, CROWD_M = 0.8;
// A frightened person says something, then does not say the next thing for a few seconds. Asking
// the crew the same thing again is slower than reacting to something they just saw, or the doorway
// becomes a stream of talk. Both gameplay settings.
const SPEAK_COOLDOWN_S = 7, ASK_COOLDOWN_S = 45;
// Panic moves over seconds, not frames.
const PANIC_TAU_S = 4;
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
  fears = ["dying"] } = {}) {
  // Somebody carrying no fear at all would read as settled on the first tick, which would open any
  // history their scenario holds back before a word had been said to them. Fall back to the one
  // fear every bystander on these calls has.
  const carried = FEARS.filter((f) => fears.includes(f));
  const state = {
    panic: 0.55,          // they called 911 and are standing in the doorway: not calm to start with
    fears: Object.fromEntries((carried.length ? carried : ["dying"]).map((f) => [f, 0])),
    reassured: 0,         // the mean across `fears`: what is left once each has had its answer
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
  };
  const Subj = pr.subj[0].toUpperCase() + pr.subj.slice(1);

  /**
   * One tick. `signs` is patientSigns() output; `t` is the call clock in seconds.
   * @returns {{say:string|null, panic:number, wantDistance:number, interfering:boolean}}
   */
  function update(signs, t, { crewWorking = false } = {}) {
    const dt = Math.max(0, Math.min(1, t - (state._at ?? t)));
    state._at = t;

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
    if (crewWorking) target *= 0.85;            // somebody is doing something, which helps a little
    target = clamp(target - 0.45 * state.reassured);
    state.panic += (target - state.panic) * (1 - Math.exp(-dt / PANIC_TAU_S));

    // The moments. Each fires once, on the change, and only if they have not just spoken.
    let say = null;
    const quiet = t - state.lastSpokeAt >= SPEAK_COOLDOWN_S;
    const bre = signs.breathing === "none" ? "none" : "some";
    if (state.seen.breathing !== null && state.seen.breathing !== bre && quiet) {
      say = bre === "none" ? `"${Subj} stopped. ${Subj} stopped breathing, ${pr.subj} was breathing a second ago!"`
        : `"${Subj}'s breathing. Is that ${pr.subj}? Is ${pr.subj} breathing?"`;
    } else if (state.seen.awake === false && signs.awake && quiet) {
      say = `"Oh my god. ${Subj}'s awake. ${Subj}'s awake, look at ${pr.obj}."`;
    } else if (state.seen.vomits !== null && signs.vomits > state.seen.vomits && quiet) {
      say = `"${Subj}'s being sick, ${pr.subj}'s going to choke, do something!"`;
    } else if (state.seen.cyanosis && state.seen.cyanosis !== signs.cyanosis && blue && quiet) {
      say = `"${Subj}'s going gray. Look at ${pr.poss} lips."`;
    } else if (state.panic > ASK_AGAIN_PANIC && t - state.lastAskedAt >= ASK_COOLDOWN_S && quiet && state.askedBack < 4 && t > 20) {
      // Asking again, which is what frightened people do and what makes them hard to work around.
      // Every one of these is a question or a plea: none of them states a fact about the patient,
      // the crew, or what anybody has done, because none of that is this file's to say.
      state.askedBack += 1;
      state.lastAskedAt = t;
      say = state.askedBack === 1 ? `"Is ${pr.subj} going to be okay? Just tell me if ${pr.subj}'s going to be okay."`
        : state.askedBack === 2 ? `"What's happening? What are you doing to ${pr.obj}?"`
          : state.askedBack === 3 ? `"How long is this going to take?"`
            : `"Please. Please do something."`;
    }
    if (say) state.lastSpokeAt = t;
    state.seen = { breathing: bre, awake: !!state.seen.awake || signs.awake, vomits: signs.vomits, cyanosis: signs.cyanosis };

    // Where they want to be. Panic pulls them in; being told to stand back pushes them out until
    // something new frightens them.
    const crowding = state.panic > 0.7 && !state.toldToStandBack;
    if (state.panic > 0.9) state.toldToStandBack = false;   // a new shock overrides being told
    return {
      say,
      panic: state.panic,
      wantDistance: crowding ? CROWD_M : STAND_BACK_M,
      interfering: crowding,
    };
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
  /** The player told them to stand back. */
  function standBack() {
    if (state.toldToStandBack) return false;
    state.toldToStandBack = true;
    return true;
  }

  return { update, reassure, standBack, state, label,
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
