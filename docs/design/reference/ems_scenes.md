# EMS scene reference study: two real calls

Purpose: behavior, speech, staging and pacing reference for the 3D call mode (`src/sim3d`).
Reference only. No footage, audio or transcript text is in this repo, and none should be added.
Names of patients, family and crew are deliberately left out.

## Sources and method

| Tag | Video (local, outside the repo) | Content |
|---|---|---|
| A | `1a04ey1nYg0`, 36:26 | Family-witnessed cardiac arrest at home, with return of pulse. Body camera plus podcast review. |
| B | `YJGRzPFj_XY`, 21:30 | Conscious patient with a fast ventricular rhythm on top of a water tank tower, cardioverted and lowered by rope. |

* **[F] = seen in frames.** One frame every 10 s (every 3 s around arrival in A). Times are
  video seconds, about +/- 5 s. Anything shorter than the sampling gap can be missed.
* **[T] = from audio**, a local machine transcript (whisper-base.en). It has no speaker labels,
  garbles words and invents repeated loops, so wording below is paraphrased and speaker
  attribution is inferred from content.
* **[H] = the podcast hosts' commentary** (also audio). Their account, not something observed.
* Nobody listened to the audio. Tone of voice, breathlessness and non-speech sounds are **not**
  assessed except where words reveal them.
* Both videos are edited, so video time is not call time.

## 1. How people talk

### 911 caller (spouse, A)
* The dispatcher opens with the address, then "tell me exactly what happened" (A @72-76 [T]).
* The first answer is a short fragment about falling, not a narrative (A @80 [T]).
* "Is he conscious?" has to be asked several times before a clean "no" (A @97-112 [T]).
* Asked for a defibrillator: a flat "I don't have one" (A @114-119 [T]).
* Instructions come one at a time: phone on speaker, patient flat, clear under the head, hand
  position, rate and depth, then "count out loud so I can count with you" (A @124-156 [T]).
* The counting carries on for about a minute, and the caller is told to speak up when it fades
  (A @156-222 [T]).

### Family at the bedside (A)
* "What happened?" gets a correction and then a concrete picture: not on the bed, was putting
  shoes on a small grandchild and fell backward (A @248-253 [T]).
* "Had he been complaining of anything, feeling sick?" The answer starts negative, then adds
  that he had been sick for a while (A @255-269 [T], partly [H] @269).
* The spouse first stands back across the room in a robe while the crew works (A @225-236 [F],
  and again @1090-1110 [F]), is not crowding the patient, and is talked to and updated by one
  crew member (A @1089 [H]).

### Neighbor who called (B)
* Story shape: what I was doing, what I heard, I do not know this man (B @75-98 [T]).

### Conscious patient who is short of breath (B)
* Answers are one to three words: dizzy, out of breath, just this (B @160-170, @226-233 [T]).
* He volunteers a second symptom about his legs when asked how he feels (B @226-230 [T]).
* Chest pain is denied twice, because it is asked twice (B @232, @251-252 [T]).
* He offers reassuring history without being asked: blood pressure is usually fine, had a heart
  scan two years ago (B @330-336 [T]).
* He anticipates the bad news as a question ("that's going to hurt, isn't it?") (B @381 [T]).
* Right after the shock: exclamations that it hurt, and in the same breath that he feels better
  (B @405 [T]). About a minute later he is asked again and says he feels better (B @464-469 [T]).
* At the bottom of the tower he jokes and says he feels wonderful (B @1171-1180 [T]).

## 2. History order and wording

A (arrest, asked of family while others work) [T]:
1. What happened / did you see him fall (@245-248)
2. What he was doing at the time (@249-253)
3. Complaints or sickness beforehand (@255)
4. Medications: a crew member asks to look at them (@1340-1353)
5. Weight estimate, for dosing (@1370)
6. Blood thinner noted (@1467)
7. Height, for ventilator setup (@1724-1733)

The history is spread over the whole call, one item when somebody needs it, not one block.

B (conscious patient) [T]:
1. Greeting, then "are you hurting anywhere?" (@147-160)
2. Confirms the complaint back: "you're just dizzy and out of breath?" (@160-167)
3. A scene safety question inside the history: no harness? (@168)
4. Name (@221), then "how are you feeling?" (@226)
5. Chest pain (@232), sugar read out (@241), chest pain again (@251)
6. Heart problems (@260), then straight to "get the pads"
7. Age, much later (@548)

Wording is plain and closed. Questions are often the crew member's guess offered for yes or no.

## 3. Crew roles, positions, and the room

### Arrival (A, body camera clock 08:09)
* Fire engine about 08:07, ambulance and supervisor about 08:08, call at 08:01 (title cards,
  A @110-120 [F]).
* Within seconds there are four to five people kneeling or bending around the patient, who is
  on the floor in a narrow space between a dresser and a display cabinet (A @225-260 [F]).
* Positions: one at the chest, one or two at the head, others along the sides at hips and arms
  (A @300-320, @530-590 [F]). The supervisor mostly stands, a step back (A @370 [F]).
* The patient is stripped to the waist and a sheet or towels are under him (A @280-340 [F]).
* A small dog wanders through the scene (A @246 [F]), toys lie by the cabinet (A @225-260 [F]).

### Kit and monitor
* A: monitor on the floor beside the patient, screen toward the person running it, picked up
  and repositioned by hand (A @610, @750-760 [F]). A second (fire) monitor joins (A @616 [H]).
* A: bags are opened on the floor at the edge of the working circle, within arm's reach
  (A @350-370 [F]). By 18 minutes in, several open bags and torn wrappers cover the floor
  (A @1100 [F]).
* A: the bed is used as a clean work surface for the infusion pump and supplies
  (A @1250-1350 [F]).
* A: fluid bags are held up by a standing person (A @1160-1180 [F]).
* A: the cot is in the room by about 25 minutes of video, parked a few meters off, not beside
  the patient, while work on the floor continues (A @1460-1490, @1830-1850 [F]).
* B: monitor on the deck by the patient's head and side, leads and wrappers all around it
  (B @440-560 [F]). It had to be roped up because it would not fit through the ladder cage
  (B @190-193 [T], @995-1001 [H]).
* B: orange bags set out in a row on the grass at the base (B @940-1040 [F]).

### Talking between crew (A unless noted) [T]
* Count down before stopping: "in three, two, one, pulse check", then "no flow" (@600-603).
* "Keep going until I say otherwise" (@573, @597).
* Precharge is announced, then "clear" (@313, @353, @762-763).
* "What's our timer at?" answered with a time (@664-672).
* Ask by name for a task or a swap: "can you take this from me?", "do me a favor, go outside
  and get..." (@650-653, @1739-1743).
* Coaching with praise: a little deeper, good job (@442-450).
* Cross-check before mixing a drug: "someone double check me", reading out amount and bag
  (@992-997).
* "Quiet for a second" when somebody needs to hear (@1643).
* Running status without being asked: end-tidal value (@441, @1712), "I've got flow" (@923),
  "these breaths are his own" (@1797-1815).
* B: explaining to the patient before acting: your heart is in a bad rhythm, that is why you
  feel dizzy, we have to shock it, it will hurt for a second (@365-382). Then an apology.
* B: keeping him oriented by name, ask it, repeat it, say what happens next, "you're buckled
  in, you're not going anywhere" (@914-932).

## 4. What partners do unprompted

* Go out to the truck for more equipment, more than once (A @422-437 [H], @1063 [H]).
* Get a second line early, which mattered later (A @1540 [H]).
* Fill the drip chamber before laying the bag down (A @1383 [H]).
* Label the mixed bag with a marker (A @1480-1500 [F]).
* Set up the airway kit while others are still on compressions (A @392-416 [H]).
* Hand off compressions and ventilation without the sequence stopping (A @768 [T]).
* B: stand so their bodies shade the patient (B @343-356 [H]).
* B: supervisor says the primary medic is busy and should not be called away (B @483-494 [H]).
* B: rope team takes over packaging while the medic stays on patient care (B @205-218,
  @763-780 [H]).

## 5. Pacing

* A: the crew resuscitates and then stabilizes on the floor for a long time before moving. The
  patient is still on the floor about 37 minutes after arrival by the body camera clock (08:09
  to 08:46) (A @1620 [F]). The hosts say moving an unstable patient is when they arrest again
  (A @1210-1228 [H]).
* A: intense bursts (rhythm check, shock) separated by two-minute stretches of steady work.
* A: after the pulse returns the scene gets quieter and more methodical: manual blood pressure,
  drips, pump, sedation, ventilator, 12-lead, then packaging (A @977-1900 [T]/[F]).
* B: the clinical part is short. The rescue is long: litter rigging (B @570-600 [F]), patient
  helps move himself onto it (B @610-620 [F]), rope checks (B @640-900 [F]), lowering
  (B @1030-1100 [F]), board and cot (B @1110-1160 [F]), then reassessment in the ambulance
  with BP cuff and leads (B @1170-1185 [F]).
* B: rope work is slow call-and-response: stop, got it, good, ready, send it (B @890-913 [T]).

## 6. Sounds (from words only)

* Phone-guided counting in one voice before arrival (A @156-222 [T]).
* Spoken countdowns, "clear", short acknowledgments ("copy", "got it") (A, B [T]).
* A monitor alarm that kept sounding and was misread as an apnea alarm; the hosts say it was a
  false carbon monoxide reading from the pulse oximeter (A @1179-1195 [H]).
* Radio traffic about who is coming up and who goes down (B @483-521 [T]/[H]).
* Body camera view shows gloved hands constantly in the near field (A, B [F]).

## 7. Changes for the 3D game, in priority order (no procedure minigames)

Checked against the current code by search only, not by playing it.

1. **Speech that matches the patient's state.** Make short answers, symptom-first wording and
   breathlessness a property of the reply (length and pauses driven by physiology, read one
   way, as the dialogue layer already does). Cap a distressed patient at a few words. Cover
   "explain what you are about to do" with a fearful or accepting answer, and "how do you feel
   now?" after treatment with a change the patient can report.
2. **A bystander with their own behavior.** Today `interview.js` only answers. Add: speaks first
   with one fragment when the crew walks in, stands back, may correct the crew's assumption,
   gives the witnessed activity, then adds the prior illness only when asked about it.
   Some questions should need asking twice when the speaker is upset. Fetching the medication
   list or bottles should be something they can be asked to do. The voice is currently always
   male for bystanders (`talkVoice.js`).
3. **Partner acts and reports without being ordered.** Today `call/partner.js` offers five
   ordered tasks. Add opt-out defaults by scene type: bring the monitor in, kneel on the other
   side, attach monitoring, open the bag, go back to the truck when asked, and say short status
   lines only for things they actually measured. No coaching lines (no hand-holding rule).
4. **Spoken, closed-loop crew talk.** Give the partner a voice (orders currently end as text
   notes): acknowledge on receipt, report on completion, answer "what's our timer?" and
   "what's the pressure?" from real call state, cross-check a drug dose when asked.
5. **A physical monitor.** I found no monitor model in `src/sim3d`. It should be carried as its
   own item, set on the floor at the patient's side, readable only from a viewing angle, with
   leads trailing, and able to alarm (including false alarms from the existing measurement
   biases).
6. **More than one thing to carry, and a floor that fills up.** A second bag (airway/oxygen),
   bags that open where set down, wrappers accumulating, a bed or table usable as a surface,
   and a standing person holding the fluid bag.
7. **Scene staging.** Fixed kneel slots at head, chest, hips and feet so player and partner
   never stack; cramped furniture that can be moved; a pet, toys and other household clutter.
8. **Cot and departure pacing.** The cot should not have to come in at the start. Make
   stabilizing on scene viable and moving an unstable patient risky through physiology (not a
   scripted penalty). Partner fetches the cot when asked.
9. **Extra responders.** A first-responder crew that arrives slightly earlier or later, takes a
   role on request, and lets the player send someone to the truck.
10. **Sound.** Monitor tones and alarms, velcro, wrappers, radio chatter, the caller still
    counting on speakerphone as the crew walks in, a dog. These need their own recordings or
    synthesis, never audio from these videos.
11. **Arrival update from dispatch.** Caller-sourced lines on the way in ("unresponsive,
    compressions in progress"), in place of tones plus MDT text only.
12. **Longer term, access problems** (heights, stairs, confined space) where getting equipment
    in and the patient out is the call. B is a good single scenario template.

## Limits of this study

Two calls from one agency, both unusual (one high-performance arrest, one rope rescue), both
chosen for publication because they went well. Neither shows the drive to the hospital or the
handoff, and A's crew composition (engine crew plus supervisor) is larger than the game's two.
