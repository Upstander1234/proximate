# Zero-To-Hero click-test, 2026-12-14

Method: real Chrome on a fresh `vite.nowatch` server (port 5400, empty localStorage). Path: title, Story Mode,
New Story, university path, character creation, two in-game weeks (days 57 to 70) of hub life, jobs, First Aid
course, one Volunteer Rescue shift with one call to debrief, then reload and Continue. State hooks were used only to
read state, to click repeated buttons (Wait/Cook/Sleep), and to set `speed: 8` during the call. No console errors.
"Src" = confirmed in source as well as seen live.

## Blockers / progression

1. **University students can never join Campus PATROL.** Src. `JOBS.patrol` is `paths:["university"]` but runs
   Mon/Wed/Sat 08:00-16:00, which overlaps university classes (Mon-Fri 09:00-12:00), so `applyBlock` always returns
   "Clashes with your university classes". The path's first selling point ("Campus PATROL takes students once they
   hold a First Aid card") is unreachable. `verifyLifeLoop`/`verifyLifeCalls` inject `jobs:["patrol"]` directly
   and never go through `applyBlock`, which is why no suite catches it.
2. **Barback hires an 18-year-old at a bar they cannot enter.** Src. `canVisit("bar")` refuses under 21; the job
   board still offers Barback (`location:"bar"`) with "Apply". Result: guaranteed no-shows, -reputation, fired.
3. **Rideshare/Delivery driver hire with no car** and show "00:00 to 02:00" with no days (log: "Shifts  at 00:00").
4. **Story choice "Sign up for this Saturday ($60)" silently does nothing at $0.** Src. `enrollCourse` returns `g`
   unchanged when `courseBlock` says "Costs $60"; the choice gives ambition +1 and no message.
   The EMS courses panel header also says "Fees you can't cover go on a student loan", which is false for First Aid.
5. **Signing up for First Aid at 07:15 on a Saturday books next Saturday**, though that day's class starts 09:00.
6. **Missed rent is forgiven, only the late fee accrues.** Src (`life.js` ~680: `owed = RENT + rentLate*25`).
   Meanwhile a second system (`content/arcs.js`) shows "Eviction in 7w, owe $600". The two disagree, and there is
   no "pay rent" action: with $9,956 in hand rent stayed late and the chip still said "No cushion".
7. **Random "inheritance" event on day 8 paid +$10,000**, which deletes the whole money game.

## Money / numbers

8. Floating-point money everywhere: HUD "$40.139999999999986", "$145.14", log "+$70.13999999999997".
9. **"Car trouble" event fires for a player who owns no car** (inside a lecture hall) and charged -$300; money was
   clamped at 0 and the rest went on the *student loan* (debt $266 with no log line explaining it).
10. Story choices spend money you don't have for free ("Fall", pumpkin spice -$6 at $0; also went on the loan).
11. "Cook and eat 1 h · -$9" label shows a price when a pantry meal is used (free).
12. "The rent math": "Forty dollars shows up the next morning" arrives instantly.
13. "Straight to rent" choice in "Your first EMS paycheck" does nothing.
14. Early shift start pays full: started 17:19 for an 18:00-23:00 shift, ended 22:19, paid $75.
15. Raw ids in the job board: "Needs a cna", "Needs a deescalation", "Needs a dispatchBasics", "Needs a
    pharmacyTech", "Needs a phlebotomy". In logs/chips: "Neighbor complaints escalate: note." /
    "landlordWarning.", "Complaints: landlordWarning"; hub category tab "Newems"; phone Maps "Current location:
    hospital".

## Time and continuity

16. **The whole opening day has no clock.** Moving day says "By noon", then "You end up at the Corner Diner for
    dinner", all at 07:00 Monday "morning".
17. The cook says Rudy's "wife came in yesterday. He's home" and Rudy is back on his stool "thinner", the same
    morning he arrested. Beatrice: "you were at the diner the other night"; "my show is on at eight" at 13:19.
    Story beats are written days apart but all fire on day one, back to back, at zero time cost.
18. Topics chain without limit (Sal, Rudy, eggs, pie; Beatrice x3) in one frozen moment.
19. Pie and "eggs are on the house" at 07:00, while "Eat" says "Can't afford it".
20. Day numbering: phone Calendar "Today: Day 57" on day one; Story title card "DAY 70"; chip "Week 10" in the
    player's second week.
21. "Orientation is a crowd of maps..." logs at 07:00 while asleep; "You start looking for a first job" logs on
    day 59 after already holding three jobs; "Your first EMS paycheck" fires for grocery-stocking pay.
22. Monday class was "skipped" (-6 standing) on the first morning with no warning, then Week says "Next class:
    Tuesday at 09:00", and Calendar/Study Desk say "No active course".
23. "Sleep until morning" shows "It is already morning." at 23:41 (and at 13:19) and still works. Sleeping at
    13:19 skips 18 hours.
24. Supervisor text "It's late, but we are short tonight" stamped 07:00; "Tess: Tess: You have been quiet" (name
    doubled; Tess was never met).

## Character creation / opening

25. ZTH is not reachable from "Go on shift" (only Medical Education and Co-op); you must find "Story Mode".
26. Disclaimer shown three times in one session (Go on shift, New save, New Story).
27. A "John Doe" name is prefilled as real values on the Go-on-shift new-save form.
28. Clothes preview: "PATROL uniform", "911 EMT uniform" and "ED tech scrubs" show the same casual polka-dot shirt
    recolored (masculine art). A fresh high-school grad is offered work uniforms at all.
29. Hairstyle list has "High ponytail (glasses optional)" twice; "colours" (British).
30. Self-reflection quiz: 4 different answer patterns land on 15/16/16/17; options map 1:1 to stats in the same
    order every question. "Ambition 17" never appears again; the "+more" chips show "Ambition 50".
31. Setting text contradicts itself: "dorm room, boxes half-unpacked", then "new studio apartment... New city",
    then "a one-bedroom apartment". Title says "One small town" over a big-city skyline.
32. Difficulty screen uses a different visual style and dumps raw multipliers ("150% detection, 200% addiction").
33. The opening cardiac arrest is a text choice, not a played call, in a game whose core is the physiology sim.
    Dana is described "in scrubs, on her knees" while her sprite stands in an EMS uniform.
34. Dana's flyer is slid under your door the same day ("For the one who counted") although she never learned where
    you live. Beatrice "holding a plate of plantains" is drawn holding a mug.
35. Beatrice assumes you can take a manual BP ("Admit you're rusty") before any training; the BP is a text choice,
    not the BP minigame.

## Hub UI

36. The player avatar's head is hidden behind the top HUD bar on every hub screen.
37. NPC sprites overlap the location panel and topic buttons; the narration box covers the activity grid.
38. 21 activity category tabs on day one (Fertility, Misconduct, Romance, Legacy, Property...).
39. Saves screen text is dark-on-bright (unreadable) over the station art; low-contrast modals (EMS courses).
40. "Notification" style chips are noise: "30 residents", "6 local businesses open", "Documentation 0.1",
    "Left on read", "Life satisfaction 50" (static while mood went 77 to 0).
41. HUD-level buttons (Achievements, Settings) stay clickable over a lecture and open on top of it.
42. Phone: store "OPEN" buttons are disabled; Mail and News are "Nothing here yet"; Bank says "No pending bills"
    with rent and tuition due; Study Desk says "Enroll from home" (enrolment is at Look at EMS courses).
43. Em dashes in player-facing text throughout (boot screen, disclaimer button, save label placeholder, quiz
    answers, scene banners, debrief).

## Map / places

44. About 70 of ~90 places use a fallback travel time that changes with where you stand (0.45 h, 0.56 h, 0.06 h
    to everything, including Offshore Platform, Ski Area and Cruise Terminal).
45. Duplicates: Corner Diner x2, Valley Market x2 (different times), Apartment vs Off Campus Apartments,
    Counseling Center vs Northwood Counseling Center, Northwood General vs Northwood General Emergency Department,
    Administration Building vs Administration Office, Ski Patrol vs Ski patrol medic jobs.
46. Placeholder place names: "Fast Food Place", "Family Restaurant", "Fine Dining", "Local shop", "Friend's house"
    (no friends yet); "Red Light District Block" in a small college town.
47. Map labels overlap and most markers are unlabeled; "You are here / Unavailable".
48. Job employers not on the map: The Copper Lantern, Camp Pinecrest, Northwood State Park, Northwood Mountain
    Resort.
49. Seasonal/rotation jobs ignore season and rotation: "Summer only", "Winter only" listed in Fall; "two weeks on,
    two weeks off" jobs scheduled Mon-Sun every week.
50. "Wilderness First Responder required" but the gate is EMT; "EMS operations manager" open to any new EMT.
51. Random "Puddle" (bus through a puddle) fires inside the ED; "Fall: first cool morning" fires under "Weather:
    smoke"; "power outage" day but cooking works.

## Needs / balance

52. Mood is a death spiral on a normal routine: 77 to 4 in three days of class, work and three meals; no warning
    until it hits single digits. Satiety reached 2 before the first "running on empty" message.
53. 3-hour activities (Observe in the ED, university class, a 5-hour shift) resolve instantly with no content.

## The call (Volunteer Rescue, "minorSprain")

54. Kit screen says "You're already here. No dispatch, no siren", then the next screen is "RESPONDING · CODE 3"
    with a siren drive; header still "CROSSING THE BAY".
55. Dispatched "to 408 Sycamore Rd, Northwood Heights Fire Co. 2 (HQ)" for a pickup basketball game; night city
    street at 11:17 AM; pickup basketball under "Weather: storm".
56. On scene: "ALONE ON SCENE... As a layperson you hold this scene solo" and a "Call 911? Nobody is coming" modal,
    while "Volly Firefighter Choi" is working the patient beside you and you arrived on a dispatched rig.
57. Four units for an ankle sprain: Squad 6, Squad 8 (two paramedics), Engine 49, Ladder 19, each with its own
    blocking "Take command" modal ("Until control returns, you carry out the order" with no order given).
58. Right leg reads "No visible injury" for a twisted ankle; no inspect/palpate/splint/ice option; "Swap O2
    cylinder (2000 psi left)" offered to a layperson with no oxygen; "Direct pressure" with no wound.
59. Removing a shoe is a random fumble ("Your hands aren't quite there yet"), and that message replaces the leg's
    Overview status.
60. Patient answers "Where exactly does it hurt?", "Can you put weight on it?" and "What's your name?" with
    "Does it matter?" / "I don't know. Can we not do this right now?" (same line twice), for a patient described as
    calm and mildly annoyed.
61. Debrief: "UNIT Medic 12" (you were Volunteer Rescue), faults a layperson for never obtaining EtCO2, glucose and
    a left-arm BP, "BASE NOT CONTACTED", "RIG STATUS... still fully stocked", SpO2 98% listed with no oximeter,
    "It was you handed over care.." (broken sentence), "higher licence", "SURVIVED, BUT UNEARNED" next to "you did
    the part that was yours to do".
62. Shift summary: "100% Correct impression" with impression "NONE DECLARED"; "Perfect Shift" achievement for a
    lucky, zero-findings call; "1 calls run."; a stray "000" rendered between "Back to your day" and "Back to
    saves".
63. The First Aid course teaches CPR, the AED, choking and tourniquets entirely by multiple choice; no hands-on
    skill (manikins are in the background art).

## Worked

Save and Continue after a reload resumed mid-shift correctly. Job-vs-job clash detection, the three-job cap, course
attendance, the First Aid card arriving overnight, night-stocker pay, and the scene's crew BP cuff all behaved.
