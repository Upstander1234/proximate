# Zero-To-Hero: EMS life sim design

Supersedes the chapter structure in `zth_campaign_design.md`. That document is now a parts bin: its cast,
money tables, exam formulas, funding-cut incident, advocate system and supervisor subplot can be reused as story
events, but nothing in it is a required sequence any more.

## What the game is

An open-ended life sim with an EMS focus, in the spirit of LoSeSb and The Fixer. There is no ending. You arrive in
Northwood with no training, and how far you climb (and what else you do with your life) is up to you.

- **Time:** hours, days, 7-day weeks, 28-day seasons (Spring, Summer, Fall, Winter), years. Day 1 is Monday,
  Spring, Year 1.
- **Places:** the town (`LOCATIONS` in `src/campaign/life.js`). Activities, jobs, classes and story events happen at places.
- **Needs (fast):** energy (100 minus fatigue), satiety, mood. Drain by the hour.
- **Stats (slow):** fitness, knowledge, confidence, ambition, with diminishing returns.
- **Stamina (slow, new):** how much work you can take. Higher stamina means work tires you less. Built by running and
  lifting; worn down by burnout.
- **Burnout (slow, new):** builds from shifts, hard calls, long runs without a day off, and working while miserable.
  It drags on mood, learning and stamina. It comes down with days off, time with friends or a partner, and rest.
  High burnout triggers story events, up to a crisis where you must choose to take leave or push on.
- **Money:** weekly rent, tuition and course fees, wages, student loans.
- **Reputation:** with employers; gates the better jobs.

## The climb (education)

You start as a layperson. Courses are paid appointments like jobs. Miss too many and you fail. Each ends in an exam
scored from knowledge, attendance and luck.

| Course | Where | When | Cost | Gives | Needs |
|---|---|---|---|---|---|
| First Aid and CPR | Rec Center | any Saturday, 9:00 to 17:00 | $60 | First Aid card | nothing |
| EMR course | Community College | one season, Tue/Thu 18:00 to 21:00 | $450 | EMR | First Aid card |
| EMT course | Community College | one season, Mon/Wed 18:00 to 22:00 + Sat clinical | $1,100 | EMT | First Aid card |
| AEMT course | Community College | one season, Tue/Thu 18:00 to 22:00 | $1,400 | AEMT | EMT, 20 calls run |
| Paramedic program | Northwood General | two seasons, Mon/Wed/Fri 8:00 to 16:00 | $6,000 | Paramedic | EMT, a year of work, reputation 15 |

You can skip EMR and go straight to EMT if you can afford it. Terms start on the first Monday of each season; sign
up any time before that. Jobs gate on certification: first aid opens the volunteer posts and PATROL.

## Story events

Every scene is a record: where and when it can fire, what it needs (flags, stats, relationships, season, level),
whether it repeats, and a short script of lines and choices whose effects change stats, money, relationships and
flags. The game checks for due events when you arrive somewhere, finish something, or wake up.

- **Interrupt events** play at once (the opening, a crisis).
- **Waiting events** show as a speech bubble at their place until you open them or they expire.

Three layers:

1. **Career beats:** the first aid course, your first volunteer shift, the first patient you lose, exams, job offers,
   the advocate who backs your paramedic application.
2. **People:** each recurring character has a chain of scenes unlocked by friendship (and romance), with choices.
3. **Town and seasons:** heat waves, the first snow, the concert season at the arena, holidays, a mass-casualty
   incident.

Calls feed the story: outcomes from the physiology sim (a death, a save, a frequent flyer) can queue events.

## Romance

Optional. A relationship carries friendship and, if you pursue it, romance. Dating someone has ongoing effects that
depend on who they are and how it is going, for example a training partner who lifts your stamina and fitness, a
nurse who helps you study, a chaotic partner who brightens your mood but adds burnout. Neglect, fights and breakups
are events too. Effects live in a per-character table so each partner feels different.

## Opening

You just moved to Northwood. On your first evening, someone collapses at the Corner Diner and you don't know what to
do; a stranger starts CPR. The next morning a flyer for the Saturday First Aid and CPR course is on your door. From
there the week is yours.

## Build order

1. Calendar, stamina, burnout, courses, event engine, the opening. (this batch)
2. Event scene UI in the hub; a first wave of career and town events.
3. The cast and their friendship chains; romance and partner effects.
4. Call-outcome events; seasonal call pools (heat in summer, cold in winter).
