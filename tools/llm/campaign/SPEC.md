# Campaign mode: Ren'Py-style life sim (spec for the local model)

Goal: make Zero-To-Hero's life sim play like a classic Ren'Py life-sim visual novel (genre references: LoSeSB,
The Fixer). Match the GAMEPLAY STRUCTURE only. Never copy names, characters, text, art, places or plot from any
existing game. All content is original and set in Northwood, about EMS. Audience is 18+: suggestive themes, flirting and romance are fine, but no sex scenes or explicit sexual content.

## The gameplay loop to reach
1. A free-roam town map: click a location to travel (costs time). Each location shows who is there right now
   and what you can do.
2. A clock (hour, weekday, season) and a daily schedule: jobs, classes, sleep. Actions cost hours.
3. Stats and needs screen (already in life.js: fitness, knowledge, confidence, ambition, stamina, burnout,
   energy, satiety, mood, money, reputation).
4. Characters have friendship (and optional romance) meters. Talking, gifts and events raise them. Each
   character has a chain of story scenes gated by meter thresholds, time and place.
5. Scenes play as a visual novel: full-screen background, character sprite(s), a name box and dialogue box at the
   bottom, click to advance, choice menus that branch and change stats/flags/meters.
6. A phone: contacts, texts from characters (which can invite you places), and a quest/goal log
   ("hints": what unlocks next for each character and for your career).
7. Save/load slots and a skip-seen-text toggle, like Ren'Py.

## Ren'Py-style script format (.rpy-like, a JS string, parsed at runtime)
```
label dana_coffee_1:
    scene diner_day
    show dana neutral at center
    dana "You're the one who froze at the diner."
    menu:
        "Admit it":
            $ rel.dana.friendship += 3
            you "Yeah. I'm signing up for the course."
            jump dana_coffee_1_end
        "Deny it" if stat.confidence >= 15:
            $ stat.confidence += 1
            dana "Sure you didn't."
    label dana_coffee_1_end:
    hide dana
    return
```
Statements: `label`, `scene <bg>`, `show <char> <expr> [at left|center|right]`, `hide <char>`,
`<who> "text"` (who = cast id or `you`; a bare `"text"` is narration), `menu:` with `"choice" [if <cond>]:`
blocks, `jump <label>`, `call <label>`, `return`, `$ <assignment>` (targets: `stat.X`, `need.X`, `money`,
`rep`, `rel.<id>.friendship|romance`, `flag.<name>`; ops `=`, `+=`, `-=`), `if <cond>:` / `elif` / `else:`.
Conditions: comparisons on those same names, `and`, `or`, `not`, `flag.x`, `seen("label")`.
Indentation is 4 spaces. Player-facing text: American English, no em dashes.

## The day-to-day (2026-12-01): what one in-game day should feel like

Genre mechanics borrowed (never names, text, art or plot): from LoSeSB/The Fixer-style life sims, a clock where every
action costs hours, characters who keep their own schedules around town, job performance that leads to raises or
firing, and stats that decay if neglected. From Degrees of Lewdity, only its NON-sexual survival systems: clothing
with warmth and integrity that tears and needs repair, wet clothes in rain, laundry, hygiene, weekly rent with
escalating consequences, weather by season. Nothing sexual from any source.

A typical weekday, start to finish:
1. 06:00-08:00 wake (alarm or oversleep roll from sleep quality). Morning needs: shower (hygiene), breakfast
   (satiety; cook at home is cheap, cafe costs more), get dressed for today's weather (check the forecast).
2. Daytime block: class, a work shift, or free time. Shifts grade performance; being late, filthy, tired or
   underdressed costs performance.
3. Free hours: travel the town map. Each place has who is there now (NPC schedules), what you can do, and
   occasional random encounters. Errands: groceries, laundromat, tailor, gym, library, thrift/mall.
4. Phone throughout: texts from characters (invites with a time and place, which expire), bill reminders,
   delivery notices, a daily planner of what is due.
5. Evening: social time, study, hobbies, chores. Night: sleep. Sleeping late, caffeine, a noisy home or being
   hungry lowers sleep quality, which feeds tomorrow's energy and oversleep risk.
6. Weekly: rent Sunday night, phone bill monthly, groceries run out, thrift racks change Monday, job reviews.

## Engine conventions for sim modules (out/sim/*.js)
- Plain ES modules, no React, no imports except from "../../../../src/campaign/life.js" or
  "../../../../src/campaign/clothing.js" when needed, or sibling "./x.js" files named in the task.
- Game state `g`: `g.money`, `g.fatigue` (0 rested..100 exhausted), `g.reputation`, `g.stats` (fitness, knowledge,
  confidence, ambition), and `g.life` (day >= 1, hour 0-23.99, location, closet {id:{dirt}}, jobs, flags, log).
  New state a module needs lives under `g.life.<module>` and must default safely when missing (old saves).
- Functions are PURE: take g, return a new g (shallow copies along the changed path). Never mutate input.
- Randomness only through an `rng` argument defaulting to Math.random, so tests can seed it.
- Export tunable numbers as named constants with a comment saying what each means.
- Log lines for the player go to `g.life.log` as `{ day, hour, text }`: American English, no em dashes.
- Each module gets a test file `out/sim/<name>.test.mjs` using node:assert that runs with plain `node`.

## Mechanics studied from the three reference games (2026-12-01, read from their local copies; ideas only)
Never copy names, text, art, data tables or plot. These are the SYSTEM ideas we reuse, described in our own words:
- One daily pipeline at day rollover, in a fixed order: stat decay, quest/goal-log checks, NPC routines for the
  day, new conversation topics, rent, shop restock (set weekdays), small body changes. (The Fixer)
- Stat decay is a daily roll proportional to the stat: higher stats slip more often, with floors so neglect
  stings but never wipes progress; a very low mood/confidence recovers by itself slowly. (The Fixer)
- Perks/conditions are ONE generic data record: per stat an optional min, max, flat add per hour, and separate
  multipliers for gains and for losses, plus an optional duration. "Well rested", "sore", "hungover",
  "caffeinated", "burnt out", "sick" are all just entries. (The Fixer)
- Work time drains hunger and hygiene faster than idle time and tires more; filthy while working costs extra mood.
- Rent goes into a ledger: unpaid weeks accumulate as debt and the rent can rise over time. (The Fixer)
- Locations belong to districts: walking inside a district is cheap, other districts cost a bus ride. Each place
  has opening hours, a population level that drops at night, an optional dress code (uniform at work), and can
  fire an event on arrival. (The Fixer)
- Everything the player can do is a declarative registry entry with conditions; the UI builds the tooltip
  (needs used, stat changes, money, duration) from the data. Long actions can loop hour by hour. (LoSeSB)
- A calendar of appointments with an agenda view and reminders (dates, shifts, classes, deliveries). (LoSeSB)
- Talk topics are conditioned entries limited to once per hour/day, and new ones unlock daily. (LoSeSB, Fixer)
- Needs on small integer scales (energy, hunger, grooming, fun); going to bed fed and in good spirits makes sleep
  shorter and more restoring. (LoSeSB)
- Body temperature is simulated: heat made minus heat lost through clothing warmth, wet clothing insulating less,
  air temperature interpolated through the day, indoor temperature pulled toward about 22 C. The dresser previews
  how a piece changes warmth before you put it on. (Degrees of Lewdity, non-sexual system)
- Clothing integrity is judged as a fraction of the piece's maximum: over 0.9 fine, over 0.5 frayed, over 0.2
  torn, else tattered. Clothing traits change rules, e.g. "heavy" raises fatigue gain. (Degrees of Lewdity)
