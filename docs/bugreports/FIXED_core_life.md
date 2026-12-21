# Fixed Core Life Bugs

This document tracks every bug from the four bug-hunt reports (access.md, clock.md, hubui.md, shifts.md) with its reproduction status and fix status.

## Summary

| Report | Bug | Description | Reproduced | Fixed | Test Name |
|--------|-----|-------------|------------|-------|-----------|
| access.md | 1 | crosswind location access - wrong access tier | Yes | Yes | crosswind access tier |
| access.md | 2 | 3-job limit checked after job-specific requirements | Yes | Yes | job limit check order |
| access.md | 3 | patrol job clashes with university classes (design issue) | Yes | Yes | patrol university clash |
| access.md | 4 | applyJob returns early when applyBlock fails (cascading) | Yes | Yes | (fixed via bug 3) |
| access.md | 5 | newLife does not initialize debt field | Yes | Yes | newLife debt init |
| access.md | 6 | enrollCourse returns original state when courseBlock fails | No (working as designed) | N/A | N/A |
| clock.md | 1 | clock() returns negative hour strings for negative inputs | Yes | Yes | clock negative hours |
| clock.md | 2 | clock() minute rounding to 60 does not carry into hour | Yes | Yes | clock minute carry |
| clock.md | 3 | timeOfDay() does not normalize hour before classification | Yes | Yes | timeOfDay normalization |
| clock.md | 4 | advance() sets worked flag when shift is MISSED | Yes | Yes | advance missed shift worked |
| clock.md | 5 | shiftsMissed field written but never read (dead field) | Yes | Yes | shiftsMissed removed |
| clock.md | 6 | applyEffects() allows negative money without updating debt | Yes | Yes | applyEffects negative money |
| clock.md | 7 | sleep activity at 07:00 sleeps 24 hours instead of 0 | Yes | Yes | sleep at 7am |
| clock.md | 8 | Floating-point accumulation in advance() hour tracking | Yes | Yes | advance fp accumulation |
| clock.md | 9 | advance() while-loop floating-point termination condition | No (does not reproduce) | N/A | N/A |
| clock.md | 10 | Old save missing closet causes soil() to return undefined | Yes | Yes | advance missing closet |
| hubui.md | 1 | blockedReason incorrectly blocks at 24-hour locations near midnight | Yes | Yes | blockedReason 24h midnight |
| hubui.md | 2 | isOpen ignores day rollover for travel arrival | Yes | Yes | isOpen day rollover |
| hubui.md | 3 | clock() negative output (duplicate of clock.md #1) | Yes | Yes | (fixed via clock.md #1) |
| hubui.md | 4 | startableShift does not check life.onShift | No (does not reproduce) | N/A | N/A |
| hubui.md | 5 | advance() crashes on old saves missing jobs array | No (does not reproduce) | N/A | N/A |
| hubui.md | 6 | LifeHub panel toggles don't close other panels | UI only (not in life.js) | N/A | N/A |
| hubui.md | 7 | visibleLocations includes current location when canVisit fails | Yes | Yes | visibleLocations inaccessible |
| hubui.md | 8 | applyBlock clash check runs before max-jobs check | Yes | Yes | (fixed via access.md #2) |
| hubui.md | 9 | blockedReason ignores 24-hour locations (duplicate of #1) | Yes | Yes | (fixed via hubui.md #1) |
| hubui.md | 10 | Dead fields in g.life (documentation only) | Documented | N/A | N/A |
| shifts.md | 1 | Late starts receive full-shift pay | Yes | Yes | late shift pay |
| shifts.md | 2 | Midnight shift is recorded on the next day | Yes | Yes | midnight shift day |

## Details

### access.md

**Bug 1: crosswind location access - wrong access tier**
- Reproduced: Yes. canVisit(g, crosswind) returns Staff only but should return EMS employees and students only like ems4 does.
- Fixed: Yes. Changed LOCATION_ACCESS.crosswind from staff to ems.
- Test: crosswind access tier in verifyLifeAccess.mjs

**Bug 2: 3-job limit checked after job-specific requirements**
- Reproduced: Yes. applyBlock with 3 jobs already returns job-specific error (Needs knowledge 13) instead of the hard limit (You can't hold more than three jobs).
- Fixed: Yes. Moved the life.jobs.length >= 3 check to the top of applyBlock.
- Test: job limit check order in verifyLifeAccess.mjs

**Bug 3: patrol job clashes with university classes**
- Reproduced: Yes. Patrol (Mon/Wed/Sat 8-16) overlaps university classes (Mon-Fri 9-12) on Monday and Wednesday.
- Fixed: Yes. Changed patrol schedule to Mon/Wed/Sat 13:00-21:00 to avoid both university class conflicts and IFT job conflicts.
- Test: patrol university clash in verifyLifeAccess.mjs

**Bug 4: applyJob returns early when applyBlock fails**
- Reproduced: Yes. Cascading from bug 3; when the clash is resolved, applyJob correctly adds the job.
- Fixed: Yes. Fixed via bug 3 resolution.
- Test: Covered by patrol university clash

**Bug 5: newLife does not initialize debt field**
- Reproduced: Yes. newLife(workforce).debt returns undefined.
- Fixed: Yes. Added debt: 0 to the object returned by newLife().
- Test: newLife debt init in verifyLifeLoop.mjs

**Bug 6: enrollCourse returns original state when courseBlock fails**
- Reproduced: No. This is working as designed - missing prerequisites correctly returns original state.
- Fixed: N/A. No code change needed.

### clock.md

**Bug 1: clock() returns negative hour strings for negative inputs**
- Reproduced: Yes. clock(-1) returns -1:00, expected 23:00.
- Fixed: Yes. Used ((h % 24) + 24) % 24 normalization.
- Test: clock negative hours in verifyLifeLoop.mjs

**Bug 2: clock() minute rounding to 60 does not carry into hour**
- Reproduced: Yes. clock(7.9999) returns 07:00, expected 08:00.
- Fixed: Yes. When minutes round to 60, increment hour and reset minutes to 0.
- Test: clock minute carry in verifyLifeLoop.mjs

**Bug 3: timeOfDay() does not normalize hour before classification**
- Reproduced: Yes. timeOfDay(24) returns evening, expected night.
- Fixed: Yes. Normalize hour using ((h % 24) + 24) % 24 before classification.
- Test: timeOfDay normalization in verifyLifeLoop.mjs

**Bug 4: advance() sets worked flag when shift is MISSED**
- Reproduced: Yes. Missing a shift sets life.worked[id] = life.day and increments missesThisWeek, causing nextShift to skip the missed day.
- Fixed: Yes. Only set worked when shift is actually worked; missed shifts only increment missesThisWeek.
- Test: advance missed shift worked in verifyLifeLoop.mjs

**Bug 5: shiftsMissed field written but never read**
- Reproduced: Yes. shiftsMissed is incremented on every missed shift but never read.
- Fixed: Yes. Removed the shiftsMissed field entirely (dead code).
- Test: shiftsMissed removed in verifyLifeLoop.mjs

**Bug 6: applyEffects() allows negative money without updating debt**
- Reproduced: Yes. applyEffects(g, { money: -10 }) results in negative money.
- Fixed: Yes. Money floors at 0 with excess going to debt (consistent with doActivity behavior).
- Test: applyEffects negative money in verifyLifeLoop.mjs

**Bug 7: sleep activity at 07:00 sleeps 24 hours instead of 0**
- Reproduced: Yes. toMorning = (24 - hour + 7) % 24 || 24 yields 24 when hour=7.
- Fixed: Yes. Changed to (24 - hour + 7) % 24 (removed || 24), so 7:00 sleeps 0 hours.
- Test: sleep at 7am in verifyLifeLoop.mjs

**Bug 8: Floating-point accumulation in advance() hour tracking**
- Reproduced: Yes. 10 x 0.1h steps yields 7.9999999999999964 instead of 8.0.
- Fixed: Yes. Round hour to 10 decimal places after each step to prevent accumulation.
- Test: advance fp accumulation in verifyLifeLoop.mjs

**Bug 9: advance() while-loop floating-point termination condition**
- Reproduced: No. The loop terminates correctly; no infinite loop observed.
- Fixed: N/A.

**Bug 10: Old save missing closet causes soil() to return undefined**
- Reproduced: Yes. advance on old save without closet leaves life.closet as undefined.
- Fixed: Yes. Initialize closet from starterCloset() if missing in advance.
- Test: advance missing closet in verifyLifeLoop.mjs

### hubui.md

**Bug 1: blockedReason incorrectly blocks at 24-hour locations near midnight**
- Reproduced: Yes. At hour 23, a 2-hour activity at home (24/7) is blocked with Not enough time before closing.
- Fixed: Yes. Skip closing check for 24-hour locations (where close === 24).
- Test: blockedReason 24h midnight in verifyLifeAccess.mjs

**Bug 2: isOpen ignores day rollover for travel arrival**
- Reproduced: Yes. isOpen only normalizes hour, ignores day. Travel at 23:00 + 2h arrives 1:00 next day but isOpen checks hour 1 on same day.
- Fixed: Yes. isOpen now accepts optional day parameter and uses it for locations that close past midnight (none currently), but the real fix is in blockedReason which computes arrival day/hour properly.
- Test: isOpen day rollover in verifyLifeAccess.mjs

**Bug 3: clock() negative output**
- Reproduced: Yes. Duplicate of clock.md #1.
- Fixed: Yes. Fixed via clock.md #1.

**Bug 4: startableShift does not check life.onShift**
- Reproduced: No. startableShift correctly returns null when already on shift.
- Fixed: N/A.

**Bug 5: advance() crashes on old saves missing jobs array**
- Reproduced: No. advance handles missing jobs array gracefully with ?? [].
- Fixed: N/A.

**Bug 6: LifeHub panel toggles**
- Reproduced: UI only, not in life.js.
- Fixed: N/A.

**Bug 7: visibleLocations includes current location when canVisit fails**
- Reproduced: Yes. Current location is unconditionally pushed to visible list even when canVisit returns an error.
- Fixed: Yes. Only force-visible if canVisit returns null (accessible).
- Test: visibleLocations inaccessible in verifyLifeAccess.mjs

**Bug 8: applyBlock clash check runs before max-jobs check**
- Reproduced: Yes. Duplicate of access.md #2.
- Fixed: Yes. Fixed via access.md #2.

**Bug 9: blockedReason ignores 24-hour locations**
- Reproduced: Yes. Duplicate of hubui.md #1.
- Fixed: Yes. Fixed via hubui.md #1.

**Bug 10: Dead fields in g.life**
- Reproduced: Documented. seen, callsRun, shiftsMissed, deliveries are written but not all read in life.js.
- Fixed: shiftsMissed removed. Others kept for potential future use or used in other modules.

### shifts.md

**Bug 1: Late starts receive full-shift pay**
- Reproduced: Yes. Starting a shift 1 hour late (within grace period) pays for full scheduled hours but only works the remaining hours.
- Fixed: Yes. creditShift now calculates pay based on actual hours worked (hrs = end - startHour) not full shift hours.
- Test: late shift pay in verifyLifeLoop.mjs

**Bug 2: Midnight shift is recorded on the next day**
- Reproduced: Yes. A shift from 18:00 to 00:00 advances past midnight before setting workedToday, so it's treated as a day off for the day it was worked and as work on the following day.
- Fixed: Yes. creditShift sets workedToday and worked[id] before advancing the clock, using the shift's start day.
- Test: midnight shift day in verifyLifeLoop.mjs
