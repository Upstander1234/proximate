// verifyPartnerTraits.mjs: who the partner is, and the three things about them the call can see.
//
// What this is for. src/call/partner.js built the partner as `{ id, name, level, morale: 90 }` and
// handed that straight to fleet.js's `failChance`, which reads `baseSkill` and `yearsExp` off the
// person and quietly falls back to 65 and 3 when they are missing. They were always missing, so
// every partner in every 3D call was the same median medic: the same fumble odds, the same pace on
// a cuff, the same silence before speaking up. fleet.js has produced exactly those fields from
// `genPersonStats()` since it was written; nothing ever passed them in.
//
// So the checks below are in two halves. The first measures the traits themselves. The second
// builds a real partner through `createPartner` and watches a real order, because a trait that
// never reaches the job timer or the fumble roll is the kind of field this project treats as a
// defect, not a feature.
//
// Four are written to fail if the wiring comes out: the default partner still takes exactly the
// time the task lists and still waits exactly 90 s, the bare old shape still rolls the same fumble
// odds as that default, a green partner's cuff really is slower than a seasoned one's through the
// call state and not just in the helper, and a green partner is still quiet at 100 s where the
// median has already spoken up.
import { DEFAULT_PERSON, PACE_FAST, PACE_SLOW, GAP_KEEN, GAP_AVERAGE, GAP_GREEN,
  practised, taskSecs, volunteerGapS, partnerStats } from "../call/partnerTraits.js";
import { createPartner } from "../call/partner.js";
import { createPartnerTalk } from "../sim3d/call/partnerTalk.js";
import { failChance, effectiveCrewMorale } from "../fleet.js";
import { TASKS } from "../gear.js";

let pass = 0, fail = 0;
const check = (what, ok, note = "") => {
  if (ok) { pass++; console.log(`PASS ${what}`, note); }
  else { fail++; console.log(`FAIL ${what}`, note); }
};
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

const GREEN = { fatigue: 10, morale: 90, baseSkill: 45, yearsExp: 0 };
const MID = { fatigue: 10, morale: 90, baseSkill: 70, yearsExp: 8 };
const SEASONED = { fatigue: 10, morale: 90, baseSkill: 90, yearsExp: 20 };
const CUFF = TASKS.find((t) => t.id === "attachBpCuff");
const PUPILS = TASKS.find((t) => t.id === "assessPupils");

// ---- how practised, from the two fields the fleet model already keeps --------------------------
check("practised stays inside 0 to 1 across the whole draw range",
  [[0, 40], [0, 90], [20, 40], [20, 90], [5, 65]].every(([y, s]) =>
    { const p = practised({ yearsExp: y, baseSkill: s }); return p >= 0 && p <= 1; }));
check("more years is more practised, at the same skill",
  practised({ yearsExp: 0, baseSkill: 65 }) < practised({ yearsExp: 3, baseSkill: 65 })
  && practised({ yearsExp: 3, baseSkill: 65 }) < practised({ yearsExp: 20, baseSkill: 65 }));
check("more skill is more practised, at the same years",
  practised({ yearsExp: 5, baseSkill: 40 }) < practised({ yearsExp: 5, baseSkill: 90 }));
{
  // Years level off, the way fleet.js's own experience term does, rather than running away.
  const a = practised({ yearsExp: 5, baseSkill: 65 }) - practised({ yearsExp: 0, baseSkill: 65 });
  const b = practised({ yearsExp: 20, baseSkill: 65 }) - practised({ yearsExp: 15, baseSkill: 65 });
  check("the first five years count for more than the last five", a > b * 3, `${a.toFixed(3)} vs ${b.toFixed(3)}`);
}
check("missing fields read as the median medic, not as zero",
  near(practised({}), practised(DEFAULT_PERSON)) && near(practised(), practised(DEFAULT_PERSON)),
  practised(DEFAULT_PERSON).toFixed(3));

// ---- pace -------------------------------------------------------------------------------------
check("the median partner takes exactly the time the task lists",
  near(taskSecs(CUFF.dur, DEFAULT_PERSON), CUFF.dur), `${CUFF.dur}s`);
check("and so does a partner with no traits at all", near(taskSecs(CUFF.dur), CUFF.dur));
check("green is slower, seasoned is quicker",
  taskSecs(CUFF.dur, GREEN) > CUFF.dur && taskSecs(CUFF.dur, MID) < CUFF.dur
  && taskSecs(CUFF.dur, SEASONED) < taskSecs(CUFF.dur, MID),
  [GREEN, DEFAULT_PERSON, MID, SEASONED].map((p) => taskSecs(CUFF.dur, p).toFixed(1)).join(" -> "));
check("nobody is quicker than the fast end or slower than the slow one",
  [GREEN, MID, SEASONED, { yearsExp: 0, baseSkill: 0 }, { yearsExp: 60, baseSkill: 100 }]
    .every((p) => { const s = taskSecs(100, p); return s >= 100 * PACE_FAST - 1e-9 && s <= 100 * PACE_SLOW + 1e-9; }));
check("a longer task scales, it does not get a flat bonus",
  near(taskSecs(50, SEASONED) / 50, taskSecs(10, SEASONED) / 10));

// ---- how soon they speak up ---------------------------------------------------------------------
check("the median waits exactly the 90 s this used to be for everybody",
  near(volunteerGapS(DEFAULT_PERSON), GAP_AVERAGE) && near(volunteerGapS(), GAP_AVERAGE));
check("green waits longer, seasoned speaks up sooner",
  volunteerGapS(GREEN) > GAP_AVERAGE && volunteerGapS(MID) < GAP_AVERAGE
  && volunteerGapS(SEASONED) < volunteerGapS(MID),
  [GREEN, DEFAULT_PERSON, MID, SEASONED].map((p) => Math.round(volunteerGapS(p))).join(" -> "));
check("the quiet stays between the keen and the green ends",
  [GREEN, MID, SEASONED, { yearsExp: 0, baseSkill: 0 }, { yearsExp: 60, baseSkill: 100 }]
    .every((p) => { const g = volunteerGapS(p); return g >= GAP_KEEN - 1e-9 && g <= GAP_GREEN + 1e-9; }));

// ---- the draw -----------------------------------------------------------------------------------
{
  // The same shape and the same ranges as fleet.js's own genPersonStats, off a passed rng so a
  // check and a replay can pin the same person.
  let bad = null, seeded = true;
  const mk = (seed) => { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  for (let i = 0; i < 4000; i++) {
    const q = partnerStats();
    if (!(q.fatigue >= 0 && q.fatigue <= 20 && q.morale >= 80 && q.morale <= 100
      && q.baseSkill >= 40 && q.baseSkill <= 90 && q.yearsExp >= 0 && q.yearsExp <= 20)) { bad = q; break; }
  }
  check("every drawn partner is inside the fleet model's own ranges", !bad, bad ? JSON.stringify(bad) : "");
  check("the same seed draws the same person",
    JSON.stringify(partnerStats(mk(5))) === JSON.stringify(partnerStats(mk(5)))
    && JSON.stringify(partnerStats(mk(5))) !== JSON.stringify(partnerStats(mk(6))));
  for (let i = 0; i < 40 && seeded; i++) {
    const q = partnerStats(mk(i));
    if (!(q.baseSkill >= 40 && q.baseSkill <= 90)) seeded = false;
  }
  check("a seeded stream draws inside those ranges too", seeded);
  let green = 0, steady = 0, seasoned = 0;
  for (let i = 0; i < 4000; i++) { const p = practised(partnerStats());
    if (p < 0.3) green++; else if (p < 0.7) steady++; else seasoned++; }
  check("the crew is a real mix, not all one kind",
    green > 200 && seasoned > 200 && steady > green && steady > seasoned,
    `${(green / 40).toFixed(0)}% green, ${(steady / 40).toFixed(0)}% steady, ${(seasoned / 40).toFixed(0)}% seasoned`);
}

// ---- the fumble roll: the finding this item rests on ---------------------------------------------
{
  const bare = { id: "partner", name: "Sam", level: "emt", morale: 90 };  // what partner.js built before
  check("the old bare partner rolled the median's odds, which is why nobody differed",
    near(failChance(bare, CUFF.lvl), failChance(DEFAULT_PERSON, CUFF.lvl)),
    `${(failChance(bare, CUFF.lvl) * 100).toFixed(2)}%`);
  check("a green partner now fumbles measurably more than a seasoned one",
    failChance(GREEN, CUFF.lvl) > failChance(SEASONED, CUFF.lvl) * 5,
    [GREEN, DEFAULT_PERSON, MID, SEASONED]
      .map((p) => `${(failChance(p, CUFF.lvl) * 100).toFixed(2)}%`).join(" -> "));
  check("the crew-morale wrapper keeps the two fields failChance needs",
    effectiveCrewMorale(GREEN, 50).baseSkill === GREEN.baseSkill
    && effectiveCrewMorale(GREEN, 50).yearsExp === GREEN.yearsExp);
}

// ---- a real partner, a real order -----------------------------------------------------------------
{
  const mk = (person) => { const state = { doses: [], devices: {}, vitals: {} };
    return { state, p: createPartner({ state, person, rng: () => 0.99 }) }; };
  const dur = (person) => { const { state, p } = mk(person); p.order("assessPupils"); return state.cBusy.partner.dur; };
  check("with no person the job timer is exactly the task's own seconds",
    near(dur(undefined), PUPILS.dur), `${PUPILS.dur}s`);
  check("a green partner's job really takes longer on the call state",
    dur(GREEN) > dur(undefined) && dur(SEASONED) < dur(undefined),
    [GREEN, undefined, SEASONED].map((p) => dur(p).toFixed(2)).join(" -> "));
  const { state, p } = mk(GREEN);
  check("the person reaches the crew the rest of the game reads",
    state.crew[0].baseSkill === GREEN.baseSkill && state.crew[0].yearsExp === GREEN.yearsExp);
  check("and the partner hands out the same object, not a copy that can drift",
    p.person === state.crew[0]);
  {
    // Through the real tick, not the helper. It stops short of the finish, because finishing a task
    // runs crewTask.js, which wants a whole scenario behind the state; what is under test here is
    // the timer the traits move, and that is `job.left` counting down at hands-on speed.
    const after = (person, secs) => { const { p: q } = mk(person);
      q.order("assessPupils"); for (let t = 0; t < secs - 1e-9; t += 0.25) q.tick(0.25, true);
      return q.job.left; };
    check("after 8 s of hands-on the seasoned one is nearly done and the green one is not",
      after(SEASONED, 8) < 0.5 && after(GREEN, 8) > 4,
      [GREEN, undefined, SEASONED].map((x) => `${after(x, 8).toFixed(2)}s left`).join(" | "));
    check("the time left plus the time worked is the whole job",
      near(after(GREEN, 8) + 8, taskSecs(PUPILS.dur, GREEN), 1e-6));
    {
      const { p: q } = mk(GREEN);
      q.order("assessPupils");
      const before = q.job.left;
      q.tick(1e6, false);
      check("and none of it runs with their hands off the patient",
        q.job !== null && near(q.job.left, before), `${before.toFixed(2)}s`);
    }
  }
}

// ---- and the quiet, through the real talk ----------------------------------------------------------
{
  const talkFor = (person) => {
    const state = { t: 0, onSceneAt: 0 };
    const partner = { name: "Sam", job: null, person, cancel() { this.job = null; } };
    const talk = createPartnerTalk({ partner, state, observed: () => ({}),
      order: (id) => { partner.job = { id }; return { say: `SAM: "Doing ${id}."` }; } });
    talk.tick();
    return (t) => { state.t = t; return talk.tick().length > 0; };
  };
  const green = talkFor(GREEN), median = talkFor(DEFAULT_PERSON), keen = talkFor(SEASONED);
  check("the median speaks up just after 90 s, as it always did", !median(89) && median(91));
  check("a green partner is still quiet there", !green(100), `waits ${Math.round(volunteerGapS(GREEN))}s`);
  check("and does speak up once their own quiet is up", green(Math.ceil(volunteerGapS(GREEN)) + 1));
  check("a seasoned one has already offered by then", keen(Math.ceil(volunteerGapS(SEASONED)) + 1));
  check("a partner with no person at all falls back to the old 90 s",
    !talkFor(undefined)(89) && talkFor(undefined)(91));
}

console.log(`\n${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
