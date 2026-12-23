// partnerTraits.js: who the partner actually is, and the three things about them the call can see.
// No renderer and no Babylon, so src/scripts/verifyPartnerTraits.mjs measures all of it under node.
//
// What was wrong before. call/partner.js built the partner as `{ id, name, level, morale: 90 }` and
// handed that to fleet.js's `failChance`, which reads `baseSkill` and `yearsExp` off the person and
// falls back to 65 and 3 when they are missing. They were always missing, so every partner in every
// 3D call was the same median medic: the same fumble odds, the same pace, the same silence before
// speaking up. The 2D game has had `genPersonStats()` since fleet.js was written, producing exactly
// the fields `failChance` wants. Nothing passed them in.
//
// So the traits here are not a new system laid over the old one. They are the fleet model's own
// fields, finally reaching the one place that already reads them, plus two levers that nothing read
// before: how long a job takes in these hands, and how long this partner waits before offering
// something unasked.
//
// Numbers:
//   [A] PACE_FAST / PACE_SLOW. No published figure maps years on the job to seconds on a blood
//       pressure cuff, and it would be a narrow figure if it existed. The direction is not in
//       doubt (practice makes a routine psychomotor task quicker and steadier) and the spread is
//       deliberately small: a cuff takes about as long for anybody, and the difference is motions
//       not wasted and attempts not repeated, not a different procedure.
//   [A] GAP_KEEN / GAP_GREEN, the quiet before the partner offers something nobody asked for. 90 s
//       was the one number partnerTalk.js used for everyone; it is kept as what an average partner
//       does, and the ends are set either side of it.

/** The person fleet.js's own failChance falls back to: skill 65, three years. Today's partner. */
export const DEFAULT_PERSON = Object.freeze({ fatigue: 10, morale: 90, baseSkill: 65, yearsExp: 3 });

/** [A] A job in the best hands, and in the greenest, as a share of the task's own listed time. */
export const PACE_FAST = 0.8, PACE_SLOW = 1.3;
/** [A] Seconds of quiet before an unasked offer: keen, average, green. 90 is partnerTalk's own. */
export const GAP_KEEN = 45, GAP_AVERAGE = 90, GAP_GREEN = 180;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * How practised this partner is, 0 to 1, from the two fields the fleet model already keeps. Years
 * count for more than the skill rating early and level off, which is the shape fleet.js's own
 * `failChance` already gives experience; this reuses that shape rather than inventing a second one.
 */
export function practised(person = DEFAULT_PERSON) {
  const yrs = person.yearsExp ?? DEFAULT_PERSON.yearsExp;
  const skill = person.baseSkill ?? DEFAULT_PERSON.baseSkill;
  const byYears = 1 - Math.exp(-yrs / 6);          // about 0.39 at 3 years, 0.81 at 10, 0.96 at 20
  const bySkill = clamp((skill - 40) / 50, 0, 1);  // the 40 to 90 range genPersonStats draws in
  return clamp(byYears * 0.6 + bySkill * 0.4, 0, 1);
}

/**
 * How long a task takes in these hands, from the seconds the task itself lists (gear.js). Pinned so
 * the median partner the game had before this takes exactly the listed time: anything else would
 * move every call that has already been calibrated against it.
 */
export function taskSecs(dur, person = DEFAULT_PERSON) {
  const p = practised(person), mid = practised(DEFAULT_PERSON);
  const at = (k) => (k <= mid ? PACE_SLOW + (1 - PACE_SLOW) * (k / mid)
    : 1 + (PACE_FAST - 1) * ((k - mid) / (1 - mid)));
  return dur * at(p);
}

/** Seconds of quiet this partner leaves before offering something nobody asked for. */
export function volunteerGapS(person = DEFAULT_PERSON) {
  const p = practised(person), mid = practised(DEFAULT_PERSON);
  return p <= mid ? GAP_GREEN + (GAP_AVERAGE - GAP_GREEN) * (p / mid)
    : GAP_AVERAGE + (GAP_KEEN - GAP_AVERAGE) * ((p - mid) / (1 - mid));
}

/**
 * A partner drawn for one call, in the same shape and the same ranges as fleet.js's own
 * `genPersonStats`, but off a passed rng so a check and a replay can pin the same person.
 */
export function partnerStats(rng = Math.random) {
  const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
  return { fatigue: ri(0, 20), morale: ri(80, 100), baseSkill: ri(40, 90),
    yearsExp: rng() < 0.6 ? ri(0, 5) : ri(6, 20) };
}
