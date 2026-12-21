# Fixed event, chapter and save bugs

Every bug claimed in docs/bugreports/events.md, docs/bugreports/chapters.md and
docs/bugreports/saves.md was reproduced against the current tree, then fixed.
Each entry states whether it reproduced, whether it was fixed, and the
regression test that now guards it. No save fields were added or changed, so
old saves that lack any field keep working exactly as before.

## events.md

### Season-boundary event windows use the wrong day number
- reproduced: yes
- fixed: yes
- test: verifyLifeLoop.mjs — "finals and commencement windows include the last day of the season", "the finals window's first in-season day is unchanged", "move-in is skipped on the last day of Fall, offered on its first days"
- fix: `pat_finals_stress` and `pat_graduation` (src/campaign/events/patrol.js) and `lib_weekend_crowd` (src/campaign/events/campus.js) now treat day 28 (`day % 28 === 0`, the last day of a 28-day season) as inside their end-of-season windows. `pat_move_in` no longer triggers on day 84, the last day of Fall; its window is now `day % 28 >= 1 && day % 28 < 5`, i.e. the first days of Fall only.

### Six-month relationship event waits 168 days
- reproduced: yes
- fixed: yes
- test: verifyLifeCalls.mjs — "six months is 56 days on a 112-day year: eligible from day 57"; "not eligible before six months have passed"
- fix: `rom_any_anniv` (src/campaign/events/romance.js) now requires 56 days since the first date, not 168. The calendar has 112 days per year, so six months is 56 days and the event is eligible from day 57 after a first date on day 1.

### Diner choice allows spending below zero
- reproduced: yes
- fixed: yes
- test: verifyLifeCalls.mjs — "paying with no cash goes on a payment plan, not negative money"; "having cash still pays the diner bill normally"
- fix: `resolveEvent` (src/campaign/storyEvents.js) now clamps event-choice money at zero: a bill the player cannot cover goes on a payment plan instead of driving cash negative, mirroring `doActivity` in src/campaign/life.js. Paying with cash still works normally when the player has it.

## chapters.md

### Dynamic PATROL partner is referred to as "she"
- reproduced: yes
- fixed: yes
- test: verifyLifeCalls.mjs — "a male partner's label uses his pronoun"; "a female partner's label still uses hers"
- fix: the `askPartner` label in `STATION_INTERLUDE2_LATE_OPTS` (src/campaign/prologue.js) now uses the partner's actual pronoun (`interludePr.subj`) instead of a hardcoded "she", so a male partner reads "why he joined PATROL" and the female wording is preserved for female partners.

## saves.md

### Continuing a life save from Saves opens the station
- reproduced: yes
- fixed: yes
- test: verifyLifeCalls.mjs — "continuing a life save resumes at life, not station"
- fix: the saves Continue handler (src/App.jsx) now resumes a Zero-To-Hero life save (`merged.life`) at the `life` phase — LifeHub, where any started shift still awaits — instead of `station`, which a life save has no use for. Career saves without `life` are unchanged.

### StoryTitle Continue skips settlement for an in-progress life call shift
- reproduced: yes
- fixed: yes
- test: verifyLifeCalls.mjs — "a shiftSummary save stays at shiftSummary so its shift can be settled"
- fix: StoryTitle's Continue (src/App.jsx) now keeps a save whose phase is `shiftSummary` at `shiftSummary` so the player can finish and settle the shift, instead of overriding it to `life`.

## Not reproduced

None — every claimed bug in these three reports reproduced against the current tree and is fixed.