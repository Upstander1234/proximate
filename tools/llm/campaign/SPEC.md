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
