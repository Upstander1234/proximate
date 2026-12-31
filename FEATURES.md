# Proximate features

What has been built. Everything still to do is in [WISHLIST.md](WISHLIST.md).

"Built" means it is in the code on the `3d-game` branch. Much of the newest 3D work has been checked by
automated tests or still renders, not yet played in a browser or on a phone.

## 3D call
- The three-vehicle pileup shows all three patients. The pinned driver is yours; the back-seat passenger lies on the sidewalk and the second driver stands by the cars. Both are solid and breathe, and can be spoken to, asked about allergies and medicines, and looked over. The second unit takes them.
- On outdoor calls the patient, bystander and other casualties are on top of the sidewalk, not about 15 cm into it (the sidewalk at the call address is built before anyone is placed).

- A shift starts on foot in EMS Station 1, picked from the city map: day room, bunks, the ambulance in the bay, and 90 seconds to look round before the tones drop.
- Type I and Type II ambulances rebuilt to real sizes with the Type III's level of detail: Type I a box module on a hooded pickup chassis with dual rear wheels, Type II a high-roof van with a curb-side slider.
- The Type III's collision box is as long as its model (7.43 m), so its front and rear bumpers no longer poke into walls, cars or people.
- Sign on in the station before a call: your lockers set your certification (EMR to Unlimited) and your department (County EMS or Private EMS), and the ambulance sets your unit (BLS or ALS). Each department has one unit in this bay, so changing either changes both. Patient actions above your certification are greyed out. Medical Education Mode's screen sets the same certification, and both use Northwood EMS's one scope of practice.
- First person looks like body camera footage: a chest-high wide lens, sway from walking, turning and kneeling, auto exposure, grain, compression and a date stamp. Settings turn it off or turn the shake down, and Reduced motion stills it.
- First-person eye height follows your character: Body A's eyes are at 1.54 m and Body B's at 1.65 m, scaled by the height slider, and your body stands on the floor under them.
- Stock your bags at the station's supply shelves: turn on limited supplies, set what you carry and the spares on the truck, and top up from the truck at an open door.
- Co-op for two on a computer, over your own network with `npm run coop-server`: one hosts, the other joins as the partner with a room code. Both see each other walk, open doors and ride in the truck; the host drives and treats the patient. The host sends the guest the call phase and dispatch and arrival times, care records (given, done, devices, doses), patient position, live vitals and new call feed lines (at most every 250 ms, with a 1-second heartbeat); bags, monitor, cot and traffic still do not match.
- One call from dispatch to chart: drive with lights and siren (or let the partner drive), walk in, assess, treat, carry the cot, transport, hand off, debrief.
- Dispatch lines give what the caller saw or was told without naming the diagnosis (2D and 3D). Known conditions come out in the history.
- The 911 caller's role is drawn from the case key and past calls: layperson (80%), first-aid trained (14%), nurse (4%) or off-duty medic (2%). Trained callers start calmer, are steadier watching the crew, offer to help after their recap and ask once more after 30 seconds if ignored (told to stand back, they stop); a nurse or medic gives a counted breathing rate and says "lips are blue" instead of "went gray". These shares are game settings.
- Dispatch's own update lines arrive in the 3D call as "Dispatch update:" notes (first at 70 seconds after arrival by default, 40 to 100 seconds when varied, then 35 seconds apart), plus two authored scene beats; they add no clinical facts.
- Hospital choice uses the city's live status board and what the patient needs: the map and destination picker drop a hospital that cannot take this patient and say why (a pediatric patient at the children's hospital, a major burn at the burn center), and show diversion, high volume and offload. On arrival the receiving desk assigns the activated team, bay, nurse and offload wait from the hospital's live status. If the partner reaches a hospital that refuses or diverts the patient, the call says why and offers accepting hospitals to reroute to. The belongings handover is module API and tests only, not wired into the call.
- 15 scenarios, including overdose, respiratory arrest, panic attack, fainting and a set of transfers.
- The call says the patient stops answering only if the crew had found them awake or seen them wake.
- A furnished walk-up apartment with stairs, doors, searchable cabinets, movable furniture and clues to find.
- The bathroom mirror cabinet swings open onto shelves stocked with what each call says is in it.
- The light switches on the walk-up's stairs and landings work the light for that floor.
- Patient lying or sitting where the call says, in the recovery position when rolled, with gloves, dark rooms and a loose needle that can stick you.
- Police: sent with calls where somebody may hurt the crew, or asked for on the radio; a patrol car pulls up and two officers walk up to the flat. Going in ahead of them on an unsafe scene can interrupt your work.
- On the radio you can also ask for another ambulance or an engine. It drives in and pulls up behind you; at the walk-up its crew of two comes in and stands by in the entry hall.
- Medical control on the radio (X, then Call medical control; paramedics, as in 2D): where the case has a physician's order, accept it, question it or refuse it with a finding of your own. You can also ask for a drug or procedure by name, and the Northwood protocol and scope files decide whether it is a standing order, needs one, or is above your certification.
- Loose needles, lancets and broken glass where the case supports them; eye protection stops vomit reaching your eyes; wash at a tap and report by radio or in the handoff, and the debrief and score show what was done.
- Skin color, cyanosis and capillary refill can be judged only when enough light reaches the patient where they lie; breathing, sounds and touch still come through in the dark.
- Sitting a patient forward sits them up on screen, and you can lay them back down.
- The walk-up has an armchair for the chair calls, and the swollen-leg call sits on the couch with the leg up.

### Hands-on care
- Your own forearms come up from the bottom of the view at adult size, the cuffs cover the glove's edge, and the kneeling close-ups sit at a working distance.
- Gloves, rouse, look, pupils, head tilt and jaw thrust.
- Bag-mask with a held seal and a second rescuer. Over-bagging fills the stomach.
- Suction, airway adjuncts (with lubricating the nasal one), oxygen with a spare cylinder and the one in the ambulance.
- Intranasal naloxone by hand with interaction circles, in any order: open or shut the carton, take out either of its two sprays, peel the foil (a sealed card holds its sprayer in), bring the nozzle to either nostril or miss, and press the plunger at any time it is out. A spray fired anywhere else is wasted.
- Manual blood pressure and fingerstick glucose by hand.
- Epinephrine auto-injector by hand with interaction circles: pull the blue cap, turn it either way up, jab it into the outer thigh or put a thumb on the orange end, in any order. Cap on or wrong end down it does not fire, a thumb on the end takes the dose, and pulling out early gives part of it.
- Nitroglycerin spray by hand with interaction circles on the canister: take the cap off or put it back, press the button, carry, tip and turn it, in any order. It sprays wherever it points: unprimed it gives part of a dose, tipped over nothing, and a shut mouth gets none. The call review says if you had no blood pressure or had not asked about erectile dysfunction drugs.
- Aspirin by hand with interaction circles on the drug box's bottles: twist a cap off or put it back, carry and tip a bottle, carry the handful or one tablet to the mouth, in any order. Tablets poured beside your palm are spilled, someone not awake does not swallow, and telling them to chew counts before or after. Wrong bottles, too few tablets and tablets swallowed whole go on the record.
- Bleeding control by hand on the wounds you can see: hold firm pressure without letting up, or pack a deep limb wound with gauze and then hold it. Blood wells and pools until the bleeding is controlled.
- A windlass tourniquet by hand on a bleeding limb: wrap it between the wound and the body, pull the strap, wind the rod in circles and let go with it in its clip. A slack strap or the wrong place does not stop the bleeding.
- A neck collar by hand: draw the chin support out to fit the neck, click to slide it round, then pull the strap. The wrong size or a strap too tight shows on the patient. Your partner can be told to hold the head, and the head moves if nobody does.
- A vented chest seal by hand: wipe the wound dry with gauze, then press the seal over the hole and let go as the chest falls. On wet skin it slides, and laid on a breath in it traps air and comes away.
- Trauma shears by hand on an adult: push the blades up the cloth over a covered chest, belly, arm or leg wound, and it opens round the wound only, the rest of the clothing left on.
- Splinting a deformed limb or a sprained ankle by hand: lay the padded splint so it reaches past the injury both ways, then tie it snugly above and below. A tie pulled too tight turns the skin below it pale.
- IV lines by hand on either arm or leg: pick the catheter gauge, tie the band, swab, stick, thread and flush, with blown veins, rolled veins, arterial sticks and infiltration.
- IO needles by hand at the shin, shoulder or breastbone: find the bone, drill until it gives, lift the driver off and flush.
- Skin, head to toe and breath sound findings, including the back of the chest.
- Heart and lung sounds through the stethoscope on the 3D call: every lung field and four heart spots, at the patient's own heart and breathing rate.
- Skin exam you can see on the patient: blue lips and nail beds, pale or flushed skin, sweat.
- Face, arm and speech stroke check done by the patient in front of you: a crooked smile, a drifting arm, slurred words.
- A monitor for ECG, oxygen saturation and cuff pressure.
- Cardiac arrest on the monitor: defib pads (two placements), an AED that analyzes and charges, a manual defibrillator with energy, charge and shock keys, synchronized cardioversion, a pacer you dial up until it captures, capnography, and calling "Clear!".
- Chest compressions of your own: you kneel over the chest and push with Space (the hold is the depth, the presses are the rate, and you tire). Your partner, once told to compress, keeps going until told to stop: off the chest for an analysis, a charged AED or "Clear!", back on by themselves after the shock or "no shock advised". Either of you can take over from the other.
- A 12-lead with your own hands: ten stickers placed by mouse or finger, ribs found by feel, and a printed tracing that records from wherever you put them (swapped or misplaced wires show). Swapped limb wires also show on the monitor's own trace: upside down, smaller or flat. Send the printout to the receiving hospital from the monitor and a physician reads it back over the radio; crossed limb wires or missing chest stickers get it sent back.
- Extrication equipment on the ambulance: a scoop stretcher that splits into two halves, slides under a patient and latches; a long backboard; head blocks with a forehead strap that go on only on a board or a scoop; a pouch of chest, hip and leg straps counted on each device; a vacuum mattress that is soft with its valve open and rigid once the air is drawn out; and a KED vest with a collar and its own straps, put on a seated patient. Only one support device goes on a patient at a time, and a device on a patient blocks rolling, sitting up, walking and transfer until it is removed. Lifting follows the device: the scoop and the vacuum mattress take two people, and the board takes two hands and a partner at the head end. Each device has a weight and can be set down, picked up and carried like the bags and the monitor. They are listed in the supply shelves, bag panel and station readiness board, and the call review notes each use with its time. Checked by node scripts (`verifyExtrication`, `verifyExtricationPanel`) only; not played in a browser.
- Look inside a bag: on a shift the interaction ring on a bag offers "Open the bag". It lists the bag's gear and, with limited supplies on, each counted supply with how many are in the bag and spares on the truck, or "None left", or "Not carried at your certification". The panel is read only; Escape closes it. The trauma bag counts chest seal, collar and splint too.
- Reassess: after any check, the patient ring offers Reassess with a "Recheck" entry for each check already done (responsiveness, AVPU, pupils, skin and lips, breathing, carotid pulse, each breath and heart sound). A repeat finding is filed with the earlier result and the call review notes "No change" or what changed. Pure logic tested; not run in a browser.
- In first person your hands stay on the cot's frame or side rail however it is turned, with no crossed arms; facing a wall, putting on gloves stays this side of it; a bag or the monitor set down at the cot goes beside it, not inside it.
- You cannot walk through the cot, or through a kit bag or the monitor on the floor; walking on into a bag or the monitor steps over it, so neither can block a doorway. Your hands show when you pick either up or set it down.

### People
- An IV fluid line on the ambulance: three fluid bags (500 mL and 1 L of 0.9% sodium chloride, 1 L of lactated Ringer's), IV tubing with a drip chamber and a roller clamp, and a pressure infuser bag. The player spikes a bag, squeezes and releases the drip chamber, primes the line and clears the bubbles, hangs the bag at least a meter above the patient, attaches the line, opens the roller clamp, and sets the drip by counting drops in 15 seconds (the rate and the mL an hour follow from the drip factor). The pressure bag is squeezed only on a running line with the roller clamp open, and deflated through its valve. Wrong order or a missing step is refused with a plain message and changes nothing. Taking the line down puts every part back to its clean state. The bags, tubing and pressure bag are listed in the supply shelves, bag panel and station readiness board, and the call review records each step with its time. The workstation panel opens from the self ring. Checked by node scripts (`verifyFluids`, `verifyFluidsPanel`) only; not played in a browser.
- Adult bodies (player, patients, crews and passers-by) have eyelashes at real length; a closed eye shows them lying over the lower lid. Added by `tools/blender/lashes.py`. Checked in headless renders only.
- Your own character and the story cast have the same realistic face and natural body shape as everyone else, with hair that leaves the face clear (no bangs).
- Everyone in 3D has a realistic body and face: partner, police, hospital and shop staff, bank staff, dispatchers, bystanders and passers-by, with varied faces, builds, skin tones, hair and clothes. Patients differ in skin tone and hair.
- People at places: a clerk behind the counter in every shop (sometimes with a customer), a triage nurse and another nurse in each general hospital, and crews in every EMS and fire station (on the couch, at the kitchen, at the gear lockers). Shops are an open floor with a counter and stocked shelves, and staff look up when you come close. The same people are at these places in Story Mode's walking city; the player's own home stays empty of strangers, also after moving. In Story Mode, the grocery, diner, coffee shop, bank and the other places in office and storefront buildings have a counter with someone behind it (the retail ones with stocked shelves), and the campus PATROL Station has a crew room with three crew.
- A partner with their own traits who drives, takes orders, plans, looks before offering and can do compressions.
- The partner's offers follow the Northwood protocol file in its order, from what has been measured, felt or seen (compressions once a pulse check finds none, repeat vitals when due). The Northwood scope file sets which jobs they may do. They wait for your yes.
- Your partner speaks up once if you pick compressions on someone with a felt pulse or breathing well and unchecked, or naloxone with no pulse, on someone breathing well, or before anyone has given breaths. You can still go ahead.
- Your partner can put the monitor leads on, take a temperature and put the defib pads on, offered in the protocol's order or when you ask. Leads and pads need the monitor beside the patient.
- Your partner can give oxygen: a non-rebreather at 15 liters from your own cylinder, with the airway bag at the patient, offered on a low sat reading or when you ask. You can take it off as your own.
- The person who called remembers you the next time you take that call: one who trusts you says so, starts calmer and is not afraid you will bring the police, and one you left unanswered is quicker to crowd you. Settings, Game, "People remember you" turns it off.
- Passers-by react: at an on-scene call some stop to watch, some film it on their phones and some walk off. Drive past one too fast and they jump back, shout if the siren is off and give the truck room; with "People remember you" on, the town stays wary until a patient reaches hospital.
- Passers-by gather: watchers and filmers who can see the scene but are farther than stopping distance walk along their own sidewalk toward the nearest point to the scene, then stop and watch or film. They never enter the keep-clear area, and when the scene clears they walk on.
- Choose your partner on the 3D start menu before a Medical Education call: Sam, Mateo or Ama, who differ in experience, pace, how soon they speak up and looks. The choice is remembered.
- Talk to your partner from the cab seat; they gesture while they answer.
- The partner says each order back aloud, including ones picked from the menu, asks "Say again?" when they cannot place what you said, and holds off when told not to do something.
- From the cab the partner offers nothing for the patient, and a plan made there starts once they are with the patient.
- A family member who gives history, has fears, asks questions and crowds you if ignored.
- When you reach them, the family member tells you what they saw change while you drove (breathing, waking or passing out, shaking, being sick, color), or that nothing has that they can tell.
- History by typing or voice, scripted first with an optional AI model that never adds clinical facts.
- Optional cloud AI for what people say (Settings, Talking with people, off until picked). The owner's provider keys stay in the Cloudflare Worker (`worker/`), which takes turns between providers, skips one that is down or slow, and asks the next one too when an answer is late. If none answers, a backup model the player chose to download answers, otherwise the script. Test: `src/scripts/verifyCloudTalk.mjs`.
- The procedures you do by hand on a 3D call make their own sounds: compressions, tourniquet, chest seal, shears, collar, pressure and packing, splint, IV, IO, finger stick and 12-lead stickers (synthesized, no recordings).
- Voice commands on the 3D call with hold to talk: order your partner by name ("Sam, check a sugar"), or say what your own hands should do ("give naloxone") and then "confirm" or "deny" (Y or N).
- Hands-free voice commands, off by default (Settings, Controls): the same commands off an open microphone, in browsers with speech recognition.
- A radio report the hospital reads back and grades, receiving team questions you answer, and a written chart audited against what happened.
- The bedside handoff is scored against what mattered for that patient, whether or not you found it. The debrief lists what the team heard and never heard, and the shift score uses it.
- The patient care report carries the dispatch times and odometer readings, and you add patient contact time, crew, your signature and the hospital's receiving signature. They are audited with the narrative. Check the time on your watch.
- Declaring death: feel for a carotid pulse; when there is none, record the death (time off your watch, what you found, your signature). It is audited after filing, and pronouncing someone with a pulse is scored as the failure it is.
- Refusal of care: when a patient refuses, a form to fill in (orientation, risks explained, patient, witness and crew signatures). It is audited after filing against what was actually asked and true at the signature, and the call ends on scene with no transport.
- A shift score with a grade after each call.
- Medical Education shifts check each call against core and optional objectives (impression, full vitals, handoff, radio patch and chart scores, no exposure, plus scenario rules) and show met, missed, failed or not applicable between calls. Missed or failed objectives become written learning points (up to 4 on a call); the end of a shift lists up to 3 that recur, or says every objective was met.
- 14 written cases vary who else is there, which room, which history paragraphs the caller holds back, and when dispatch updates arrive; nothing clinical varies. A 7-character case code (`?case=ABC-DEFG`, with a check character) pins the case and its variation; it is not shown or entered in any UI and does not pin patient name, body, place, time or weather.
- Training Cases in the study platform: three guided cases (overdose, foreign body airway obstruction, anaphylaxis), each with objectives, tutorial prompts that say where each step comes from, and a 3-question self-check with feedback. Marked as study material, not a certification course or medical advice.
- Pick how you review a call: a debrief in plain sentences, a timeline replay that steps through the call with the readings you had at each moment, or a story with no score (on the review screen, or Settings, Game, Call review).
- The debrief and shift review report oxygen saturation only when an oximeter read it (2D and 3D). It still counts toward stability.
- While somebody is being moved or examined, the short hands list also shows your partner's current task when your own hands are free (for example "You: free / Sam: full set of vitals").

### Menu and controls
- Achievements in 3D: calls and shifts unlock them, a message says so, and the start menu has an Achievements screen. Medical Education Mode counts per browser; a story also keeps its own. EMS Station 1 has an awards board in the day room with a plate for each one earned.
- Story saves can be exported to a file and imported from the Story Mode screen.
- A new Zero-To-Hero story starts in your own bedroom the week after graduation: you sit down at the desk, pick up the university letter, the community college catalog or the now hiring flyer, read it and choose.
- Zero-To-Hero's character screen is in 3D: you stand in your bedroom among the moving boxes, enter a name and pronouns, and change body, height, shape, skin, hair and eyes on yourself, with a face view and turn around. The city uses that body without asking again.
- The four questions about yourself, the stats they add up to and the difficulty choice are in 3D too, in the same bedroom, with the camera turning to what each is about. A new story is 3D from its first screen to moving day.
- Zero-To-Hero in 3D shows no flat art of people or places: the week screen stands you in the place's 3D room, whoever is talking stands there in 3D, and no picture of your own character is drawn over it.
- Zero-To-Hero careers have rank ladders for five jobs (PATROL, volunteer rescue, IFT, 911 EMT and 911 paramedic), four ranks each. Finished shifts add 2 career points (cap 60); promotion at the end of a shift adds 2 reputation, and senior and top ranks add a 5% and 10% pay step. Senior rank unlocks the field training officer course and teaching a CPR class at the Rec Center; top rank unlocks precepting a new member at your own station. Old saves read as the first rank.
- Weather in settings (clear, rain, fog, snow, heat, ice): the sky and light change, fog shortens the view, rain and snow fall outdoors, rain can be heard, the truck grips less on a wet, snowy or icy road and a partner at the wheel drives slower.
- Weather changes during a shift (Settings, on by default): spells of clear, rain, fog, snow, heat or ice last 3 to 7 minutes of game time, with a caption when it changes (snow and ice only in cool hours). The road settles wet over about 45 seconds, snow over about 90 and ice over about 60, then dries over about 4 minutes or melts over about 10; heat dries about twice as fast. Civilian traffic slows for less grip. Picking a weather in settings resets the spell to it. The road looks the same; only grip is modeled.
- Call speed in settings (0.5x to 4x): how fast the patient changes. Walking and driving keep their own pace.
- A game controller on desktop does the whole 3D game: walk, look, drive (right trigger gas, left trigger brake and reverse), the interaction menu, close-up hand work, pause and the 3D menus. Typing and the 2D controls panel still need the mouse and keyboard. The pause menu lists the buttons once a controller is connected. Checked with a simulated controller, not yet a real one.
- Hold-key interaction menu grouped by task, which returns after each action with that entry marked. A tap of the key puts it away; holding it takes the next one.
- Mouse turns you, Option or Alt looks around freely. Looking down or back shows your body, never your own head from inside.
- In a hands-on close-up the mouse or finger works your hands and leaves your body still.
- Keyboard presses stay inside the game (hold Q for the menu, full screen in the pause menu).
- Holding Q on a patient puts a dot on each body part (head, mouth and airway, neck, chest, belly, arms, legs). Point at a dot for only what is done there; talking, gloves, moving them, the paperwork and your partner sit in a row underneath. A controller steps through the dots head to toe; touch gets the same parts as a list. Checked headless, not on a real screen.
- Walking keys held while you get out of the cab keep you walking, the truck holds still while you get in or out, and a door is not shut on whoever is standing in it.
- Keys no longer stick after a close-up, the report box or switching windows (walking, free look, cuff, bag, talk), H works only the cuff bulb while a cuff is on (the radio is then on your own menu), and holding C changes the driving view once.
- Pause menu, settings, minimap, captions, start menu.
- Settings in the start and pause menus: graphics quality, field of view, brightness, volumes, look sensitivity, inverted look, tap to hurry, a left-handed touch layout, touch button size, captions, text size, high contrast, reduced motion and reset.
- Leave in the pause menu asks before it leaves.
- Keys in the pause menu lists the walking, driving and radio keys (with a keyboard), including P to skip the wait for the call to come in.
- The character screen's Start button stays fixed at the top of the side panel while the choices scroll below it, in wide and portrait layouts. Not browser-viewed.
- Loading screens name the stage (study platform, Dispatch Center, building the call, preparing your character), show a bar that moves with time to 99% and never claims to be finished, the seconds waited, and after 15 seconds a note that the first load is longest. Screen readers hear only the stage and the slow note, with high-contrast and reduced-motion styles. Not browser-viewed.
- Story Mode saves and Scope of practice are their own lazy pages, so the start menu does not load the campaign, drug or scope lists until one is opened.
- Graphics quality lowers itself when the frame rate stays under 28 fps for two 3-second windows in a row (high to medium to low). It never raises, waits 8 seconds between steps, ignores frames longer than 250 ms, and a new choice in settings starts it over and stays the ceiling. The rule is unit-tested; the one rebuild hitch is not measured on a GPU.
- Career and roster on the start menu: pick a saved story to see day, money, reputation, level, calls run, rank and next-rank requirements, duties and qualifications unlocked, jobs not yet joined, rank names, and the three AI partners with your pick marked. Not browser-viewed.
- The call board shows the picked or loaded call's title under "Next call:" (up to three lines); "drawn at random" stays only for an unnamed next call. Not browser-viewed.
- The station readiness board on the day room wall of EMS Station 1 shows your certification, unit, department and each tracked supply (in bags, spares on the truck, not carried), with READY, top up or restock; it says "Not counted for this shift" when limited supplies is off.
- To get the ambulance ready, the truck in EMS Station 1 starts a shift at 20% fuel until you check it and fill it at the truck ("Check the truck before the shift", "Fuel the truck"). The walk-around checks fuel (at least a quarter), four tires, lights, siren, oxygen and required supplies. Fuel and tire damage carry to the next call.
- Rough driving with a patient aboard: the cab growls when you brake or corner too hard, your partner speaks up, and the call review lists each hard moment and counts them.
- Jot pad during a call (N, or "Notes" on your own menu): each line starts with the clock time, and your notes show beside the radio patch, the handover, the bay's questions and the chart.
- Keying a radio takes a free hand: not during compressions, on the mask and bag, holding the head, rolling or moving the patient, holding the cot or in the middle of a close-up job.
- "Copy bug report" in the pause menu copies and shows the last error, the call or place, the device, the settings and what just happened, to paste into a message. Nothing is sent anywhere.
- Z hides or shows everything on screen but the 3D view, for clean screenshots and clips. The pause menu still shows. Keyboard only.
- An optional first-call tutorial (Settings, off by default, keyboard only): one card naming the keys that work where you are, and it switches itself off after a finished call.
- The receiving bay shows the hospital's stretcher (rails and height follow the radio patch) beside where the cot comes off, with the nurse, technician and physician from the report standing round it in scrubs and a white coat.
- A patient can be staged propped up in bed or lying on their left or right side (the recovery position). Symptomatic bradycardia starts propped, testicular torsion on the left side; a side lie starts drained and rolled, and a patient laid on the floor from the bed is flat on their back again.
- Your partner remarks on a patient you rolled and left on their side, one who stops breathing while on a side, and one still on the floor (sooner when the cot is beside them).
- While somebody is being moved or examined, a short list shows whether you and your partner have a hand free.
- Hair: fuller fringe that covers the forehead, and blunter, fuller tips on every style (all 26 hair models rebuilt from `tools/blender/hair_texture.py` and `hair_groom.py`), with no pale blocks of shine on the wide fringe locks.
- The 3D character screen has an eye color picker (six colors). The iris is recolored in the texture, so the white of the eye and the pupil stay as they are.
- A patient can lie in bed with a leg raised on pillows (deep vein thrombosis now starts that way, in the bedroom). A patient who is rolled onto a side now visibly rolls in the walk-up flat, and one who starts on a side starts rolled. Awake patients lying in bed no longer sink their legs into the mattress when they sit up a little.
- The ambulance bay is at the curb in front of the trauma center's ambulance doors, under a canopy. The partner pulls up there.
- A walkable resuscitation room (9 by 7 m) stands just inside the automatic ambulance doors, with a headwall, exam light, counter and sink, crash cart, shelving and the hospital's bed and staff. You wheel the cot in, move the patient across and then give your report.
- In the resuscitation room, standing by the hospital's bed offers raise, lower, rails and "Slide the patient across". The slide follows the bed's own rules (brake, rails, height gap, staff with free hands), and the crew cannot clear while the patient is still on your cot. Once across, the patient lies on the hospital's bed. A move the team had to strain through gets a remark from them.
- The Zero-To-Hero corner diner story screen has a modeled 3D room (windows onto the street, red booths, counter with display cases, stools), ready for the story frame to plug in through `storyScene("diner")`. Its booth and window bench seats are a real 0.46 m high.
- Building fires with smoke: a fire grows with its fuel and windows, climbs floor to floor and can be put out with water. Flames show at the windows, a smoke column leans with the wind, smoke indoors cuts how far you can see, and burned windows stay black. Add `&fire` to a `?3d` address to start one near you (`&fire=<building id>` picks the building).

## Testing

- `?onscene` on the web address starts a 3D call already on scene, in the flat with the bags out (`&onscene=<call>` picks the call).
- Medical Education Mode in 3D: pick any written case (grouped by body system, with search and random), or go on shift. Cases not staged by hand are placed in the flat from their own description. A picked case has the 2D controls over the 3D view (the Full controls button, or K) on the same patient, at the level you choose.
- Medical Education Mode search matches title, id, condition key, scenario key and body system, splits camelCase keys into words, prefix-matches every query word, and treats OD and overdose as the same. "overdose" finds the overdose cases; a search with no matches says so.
- The call board on the day room wall of EMS Station 1 (Medical Education Mode): build a case from any conditions, age and gender as in the 2D builder, or draw a random, medical or trauma call, or a healthy test patient. On shift, the tones wait until you pick there. Checked in a headless browser only.
- The case builder (call board and 2D) offers every condition it can run, grouped, each with a name and a dispatch line: 191 of 192. The 3D call board sets the burned area of a thermal burn (the 2D builder uses 30%).
- A built thermal burn shows on the 3D patient: red, blistered skin and scorched clothes over as much of the body as the case says, by the rule of nines (right arm first, then chest, left arm, face, belly, legs, back). Checked in a headless browser only.
- A built thermal burn is reported by the 3D exam: looking at the patient names the burned places, each body part in the detailed exam has a look at the skin, and the skin check reports a burned face. The back is reported only once it can be seen. Checked in a headless run only.
- The Zero-To-Hero coffee shop story screen has a modeled 3D room (counter with espresso machine, grinders and brewers, menu boards, bar tables, chairs).
- The Zero-To-Hero grocery story screen has a modeled 3D room (two aisle gondolas with stocked shelves, end shelving, a basket).
- The Zero-To-Hero library story screen has a modeled 3D room (window wall, bookcases, lamp-lit study tables with chairs, computer desks).
- The Zero-To-Hero apartment story screen has a modeled 3D room (queen bed, desk, kitchenette, round dining table, window with curtains).
- The Zero-To-Hero park story screen has a modeled 3D room (riverside path with rail, benches, trees, lamp post, footbridge and a skyline).
- The Zero-To-Hero bar story screen has a modeled 3D room (back shelves with bottles, bar with stools and foot rail, pendant lamps, high tables).
- The Zero-To-Hero bikeshop story screen has a modeled 3D room (workbenches, helmet shelves, hung bikes, repair stand and platform bikes).
- The Zero-To-Hero dispatch story screen has a modeled 3D room (console desks with monitors, task chairs, wall map displays, back desk).
- The Zero-To-Hero hospital story screen has a modeled 3D room (curtained bays, hand rail, parked stretcher, nurses station with window).
- The Zero-To-Hero hospital_bay story screen has a modeled 3D room (covered bay with two ambulances, cots, glass wall, posts and doors).
- The Zero-To-Hero lecture_hall story screen has a modeled 3D room (tiered rows of desks and seats, windows, stage with screen, lectern and projector).
- The Zero-To-Hero dorm_room story screen has a modeled 3D room (platform bed, window with sill, desk and chair, moving boxes).
- The Zero-To-Hero rec_center story screen has a modeled 3D room (treadmills, power rack, track lane, glass CPR classroom with manikins).
- The Zero-To-Hero arena story screen has a modeled 3D room (concourse with doors, stage opening, red-cross signs, cot, counter and supply bins).
- The Zero-To-Hero mall story screen has a modeled 3D room (glass shopfronts with mannequins and clothes rails, skylights, bench, planters, entrance doors).
- The Zero-To-Hero dealership story screen has a modeled 3D room (glass wall showroom with a street sedan and crossover, sales desk, counter and balloons).
- The Zero-To-Hero thrift story screen has a modeled 3D room (clothes rails, folded stacks, window, counter with register and a leaning mirror).
- The Zero-To-Hero station_office story screen has a modeled 3D room (desk with monitors, file cabinets, whiteboard, window onto the ambulance bay, clock and corkboard).
- The Zero-To-Hero station_breakroom story screen has a modeled 3D room (locker, sofa, round table with chairs, kitchen counter with microwave, TV, window and door).
- The Zero-To-Hero station_training story screen has a modeled 3D room (window wall, folding tables and chairs, CPR manikins on mats, whiteboard, bag shelves, AED cart).
- The Zero-To-Hero patrol_station story screen has a modeled 3D room (sofa and coffee table, blank whiteboard, radio chargers, steel shelving with jump bags and AED, counter, desk).
- The Zero-To-Hero ems_station story screen has a modeled 3D room (two backed-in ambulances, roof trusses, lockers, tool chest, gear shelf, day room doorway).
- The Zero-To-Hero crosswind story screen has a modeled 3D room (lot with parked transfer vans, office building, wash canopy, trees).
- The Zero-To-Hero campus_quad_night story screen has a modeled 3D room (brick halls with windows glowing at night, lawns, paths, trees, benches, lamp posts).
- The Zero-To-Hero community_college story screen has a modeled 3D room (window wall, rows of student desks and chairs, whiteboard, teaching desk, anatomy manikin).
- The Zero-To-Hero volunteer_rescue story screen has a modeled 3D room (two-bay station and wing with glowing open bays, vans, flagpole, lamp post, trees).
- The Zero-To-Hero station_dusk story screen has a modeled 3D room (three-bay flat-roofed station with a glowing open bay, parked ambulance, wet street, lamp post and trees).

- The site opens straight into the 3D game, with the question bank and sign-in on its menu. The old 2D game and its menus are gone; `?2d` opens the same 3D menu.
- The Zero-To-Hero arrived_street story screen has a modeled 3D room (two-story house with porch and gable roof, curb-side ambulance van, cot on the lawn, trees and fence).
- The Zero-To-Hero response_windshield story screen has a modeled 3D room (ambulance cab (dash, wheel, pillars, headliner) looking down a 12 m avenue with traffic, lamps, trees and the lead ambulance).
- The Zero-To-Hero campus_map story screen has a modeled 3D room (aerial campus diorama: two-story brick halls, quad lawn, student center, dorm, two parking lots with marked stalls and cars, cross street).
- The Zero-To-Hero town_map story screen has a modeled 3D room (aerial town diorama: 12 m street grid with 70 x 55 m blocks, mid-rise brick and cream buildings, stadium, pond, training center with ambulance, trees and cars).
- The apartment story room is dressed with CC0 Poly Haven furniture (bedside table and lamp, dining table and chairs, shelves, plant), credited on the credits screen.
- The dorm room story scene is dressed with CC0 Poly Haven models (office desk, lamp, stool, plant, moving boxes).
- The library story scene has real school chairs and arm desk lamps from Poly Haven (CC0); `polyhaven()` now shares repeated models so they cost little.
- The coffee shop story scene has Poly Haven (CC0) pedestal tables, wooden chairs and a potted plant at real size.
- The bar story scene has Poly Haven (CC0) bar stools at the counter and high tables.
- The diner story scene has Poly Haven (CC0) counter stools.
- The ED hallway story scene has a Poly Haven (CC0) wheelchair and first aid box at real size.
- The station breakroom story scene has a Poly Haven (CC0) sofa, table, chairs and television at real size.
- The portable monitor/defibrillator has a modeled case (Blender: rounded body, rubber bumpers, handle, knob, keys, pouch) in the 3D call; the screen and cables are unchanged.
- Thrift store: CC0 register, radio, armchair, rocking chair and basket
- Station office: CC0 plants, kettle, chair and steel shelf
- Station training room: CC0 plastic chairs at the tables
- EMS station bay: CC0 tool cart, toolbox, extinguisher, first aid box and day room armchair
- The rec center story scene has modeled gym equipment at real size: treadmills with consoles and rails, a power rack with a loaded barbell, a dumbbell rack, a bench, kettlebells and mats (`tools/blender/gym_kit.py`).
- The lecture hall story scene has modeled auditorium seats with headrests, armrests and standards.
- The grocery story scene has modeled products on the shelves (cans, bottles, jars, boxes, cartons, bags), price rails, a shopping cart and an aisle sign.
- The mall story scene has modeled mannequins in the shop window, Poly Haven (CC0) benches and planter boxes.
- The arena first-aid post has modeled stage lighting, speaker stacks, crowd barriers, stanchions, sign stands and an AED cabinet.
- Dealership: CC0 waiting area and plants

## 3D world

- Starting a call hangs the page much less: the lighting effects are set up once, not again for each of the call's cameras, model pictures decode in the background, and the city is built a piece at a time.
- One shared incident state for the world, medical and agency sides (`src/incident/`): closed roads, every agency's units and the casualties bound for each hospital. The 3D call records its unit and patient there, and its GPS and a driving partner go round closed roads. Building fires and police traffic control close roads; background street traffic does not route around closures yet.
- Closed roads show barricade rows between the curbs with orange and white rails, amber reflectors, flashing lamps and ROAD CLOSED boards facing traffic. A building fire closes both ways of the street it fronts while it burns and releases it when out; the 3D call's own route goes around the closed edges.
- The ambulance burns fuel as it drives (low-fuel light at 15%, engine stops when empty) and a wheel that hits a kerb above a crawl speed damages the tire and suspension, losing grip and adding drag and side pull; the call says which wheel hit. Cot, patient, attendant and bags change the truck's weight, so it is slower off the line and leans more in turns. The tank and tyres carry over to the next call.
- A city of about 100 square kilometers with districts, roads, bridges, rail, rivers, parks and hospitals.
- Bags and the monitor have weight: set down, they drop the last bit and rest on the floor or the stairs, fall if what held them is moved, and can be stacked. The stretcher stays on the ground under its wheels and drops off a curb.
- What your hands are finished with no longer vanishes: peeled gloves, the naloxone carton, the fired spray, swabs, test strips and empty wrappers fall and stay where they land, on foot (the hospital's bay included) and on the floor of the ambulance. Used needles and lancets go into a sharps container set down beside you, or into the wall container in the ambulance. None of it blocks walking.
- Street things give way: an ambulance that drives into a sidewalk sign, banner, bin, news box or vendor cart knocks it off its spot, and it tumbles and lies where it lands. A bag or the monitor in the road is knocked by the ambulance or by traffic.
- One scale everywhere: one unit is one meter. House kitchens and bathrooms, camp tents and the hospital's ambulance bay canopy stand at real sizes.
- Numbered street names with correct endings (1st, 2nd, 3rd, 11th).
- Places and city streets have their own names: no near-duplicate places (one market, one cafe of each name), no generic ones like "Bistro" or "Home Town", and no bare "Lane" or "Larch Street 1" streets.
- Every building can be walked into. Detailed fronts for each kind of building. A walk-up between neighbors turns its street door to open ground, never into the wall next door.
- Doors at real sizes: station apparatus bays stand open under a 4.1 m door, the hospital ambulance entrance is a pair of 2.4 m glass sliding doors, and hinged doors have lever handles.
- Furniture in your own home is solid: you walk round the sofa, bed, table and counters, not through them. That includes the furniture built into the studio and dorm rooms (bed, desk, kitchen counter, chairs, moving boxes).
- Sidewalks stop at building walls, and the player steps up onto curbs.
- Passers-by stay out of buildings: they step toward the curb to get by one close to the street, or turn round.
- Traffic, passers-by, parked cars, street furniture and traffic lights.
- Street vehicles modeled at real size: a sedan, SUV, minivan, pickup, small hatchback, compact crossover, Northwood patrol car, pumper and aerial ladder truck. A walk-around heavy rescue truck, a tandem-axle water tender, a walk-in hazmat unit and brush trucks are modeled too, as are the 6x6 airport crash tender and the beach lifeguard pickup. Fire stations have their engine, ladder, rescue truck, hazmat unit, water tender and brush trucks parked outside, the airfield station its two crash tenders and the lifeguard headquarters its two trucks, police stations their patrol cars. The patrol car has an interior seen through its windows: dash, steering wheel, computer, front seats, prisoner partition and molded rear bench.
- Trees with bark trunks, limbs and leafy crowns: several broadleaf shapes, pines in yards and parks, palms along some Los Angeles streets, and leafy shrubs.
- Sidewalks are poured concrete squares with tooled joints.
- Street lamps have tapered posts with curved arms, and utility poles are weathered wood with braced crossarms.
- Windows mirror the sky, many with blinds or curtains, and towers are glazed from the lobby up.
- Trains run on the rail lines: commuter trains that stop at the stations, a railcar on the Shinmachi branch and long freights to the yards, more at rush hour and few at night. Level crossings flash, ring and lower their arms well before a train; traffic queues and never stops on the tracks, your partner waits at the wheel, a train is solid, and driving through a lowered arm snaps it off. Bells, horns and train noise are synthesized.
- On a computer at 600 m render distance or more, trees, lamps and parked cars appear about 280 m out (trim 240 m, signs 220 m), so they no longer pop in close ahead.
- Painted street lines follow the lanes the cars drive in, end at stop lines, carry on across bridge ends, and stay on top of the road across the whole city.
- Faster frames at the default graphics: shadows are drawn only for what can fall in view of each shadow map (about nine tenths fewer shadow draw calls, same picture).
- Lots behind the sidewalk are fenced by district (picket fences, hedges, low walls, iron railings, chain link), and works yards hold pallets, drums, dumpsters, containers, transformers and barriers, all at real sizes, with every doorway left clear.
- Curb details: speed limit, 2 hour parking and no parking signs, manhole covers, storm drain grates, equipment cabinets, bollards, and bike racks with bikes, at real sizes and placed by district.
- Drivable ambulances, a stretcher that can be picked up and set down, and a stair chair model (not yet in the call).
- The Type III ambulance outside has real detail: compartment doors, chrome and diamond plate, rear chevrons, "NORTHWOOD EMS" lettering, and warning lamps that flash in their own colors.
- The Type III cab's controls move: the tachometer follows the engine, the gas, brake and parking pedals follow your driving, the column shifter and gear marker show P, R or D, and the siren and light buttons sit pressed in while on.
- The Type III cab is a real cab: a dash with its dials, fleet radio and heater knobs, glove box, data terminal with keyboard, column shifter and pedals, bolstered seats with belts, door panels, overhead switches, and a pass-through with exam gloves and charged portables. The steering wheel and speedometer move as you drive.
- Its patient box has a stocked cabinet run behind clear sliding doors, a three-place squad bench with belts, a wall of oxygen outlets and suction, grab rails, a sharps box, an extinguisher and a floor you can see.
- Pushing the stretcher: it comes round at the pace of the person holding it, stops at walls and the ambulance with its whole frame, slides along them, can always be pulled back, and is slower with a patient on it.
- Ask your partner to take the other end of the stretcher (menu, or just say so). They walk round to it, hold on while you push, pull and turn, and the two of you move it faster. They let go for another job.
- Sound of rooms, streets and footsteps, lighting by time of day.
- Lighting on a computer (medium and high graphics): sun shadows show clearly outdoors, surfaces shade softly where they meet, every room lamp now lights its room (only two ever did), and the sky dims with the hour.
- The city makes noise around you: cars a block away, horns, birds in the day and crickets at night, talk near shops, dogs, clanks in the industrial blocks, wind, and now and then a far-off siren. What you hear depends on the district and the hour, and it is quieter indoors and in the cab. All synthesized, and the engine and street volume setting controls it.
- The radio sounds like a radio: the page and the hospital's reply come with static and squelch, other units break in now and then, and sometimes two key over each other. All synthesized.
- Glazed porcelain toilets, tubs and sinks, glossy car and ambulance paint with matte tires, wood grain and cloth weave on the furniture.
- Partly cloudy daytime sky from a photograph, with smooth haze at the horizon (no smeared reflection).
- Photoreal first pass, people built from open (CC0) assets, player body and hair customization with many outfits, including doctor coats, nurse scrubs, flight suit, hi-vis jacket, wildland firefighter, chef whites, work shirt, police uniform, parkas, raincoats, leather jacket, dresses, ao dai, sports wear and scrubs with hijab.
- Walking, sitting and talking animations. Compressions: the partner kneels close, arms locked, trunk rocking over them, about 110 a minute and 5.5 cm, measured from a reference video. The player's own body in the third-person view breathes and shifts its weight when they stand still, and eases out of the walk instead of snapping. The partner fetching the monitor carries it by its handle in their right hand (the arm hangs straight to it and does not swing; before, the handle hung 10 cm below the hand and the arm swung through the case). The partner standing by is no longer a statue: hands clasped low, breathing 19 a minute, a slow shift of weight, turning to face you, looking at you and gesturing when they speak (measured from a reference video). A person carrying a stair chair down a flight: feet landing on the treads at 45 steps a minute, arms nearly straight to the handle; and the rescuer at the foot end, bent over, facing the chair and backing down the flight (the bodies only; the chair is not in the call yet). Police officers who have walked to their place, and passers-by who stop to watch, breathe and shift their weight with the arms at their sides (each starts at its own point in the cycle) instead of freezing; shop, hospital and station staff already did.
- Visiting Northwood Credit Union on foot in the story, or choosing to visit it from the week screen, opens a 3D lobby with a cash machine, teller and loan desk. Each screen shows your money, savings and loans, and the bank's actions are done there (click a station or press 1, 2 or 3).
- Cedar Court Care Home, a one-story nursing home in the city (lobby, day room, nurses' station, corridor with handrails, resident rooms). The nursing home transfer call now happens there, with the patient in a wheelchair and an aide with them.
- A school basketball court in the city: a painted half court with a hoop and fence, bleachers, and a paved yard with park benches along the school wall. Six calls now happen there: the sprained ankle, the chest pain on the bleachers, the bee sting, the sucking chest wound, and Chapter 1's two frequent flyers, one of them pacing until you reach him.
- Six calls happen on a real sidewalk in front of an apartment building: three sitting on the curb (one in a foil blanket behind race barriers), one down on the pavement, one against a picket fence, one curled up beside a stalled pickup.
- A front porch on a two-story house in the city (415 Larch Street: deck, steps you can walk up, railings, posts, roof, front door). The prank call, the PACs call and the copperhead bite now happen there: the first two patients stand on the porch, the third sits on the steps holding his leg.
- The road, fall, water and beach calls now happen outside. On a city street: the three crashes with cars, a motorcycle or a bicycle stopped in the parking lane, the two assaults, the pedestrian struck while pregnant, and the fall from a roof with its ladder still up. In a yard with a pool: the drowning and the diving injury. On a sand lot near the coast: the jellyfish sting.
- Larkspur Grill, a one-story restaurant in the city (dining room with tables, booths and a bar, host stand, kitchen at the back). Three calls happen there: the two choking calls (a diner on the floor beside a chair she knocked over, or still clutching her throat at her table) and the man who passed out at the bar, on a barstool with the bartender behind him.
- Tidewater Insurance, a one-story office in the city (reception, desk clusters, a break room with a kitchenette and vending machine, a meeting room). Three calls happen there, each with a coworker: the man vomiting blood on a break room chair with a basin at his feet, and the week-long cough and the jerking hand at their desks.

## Phone and iPad

- Touch controls: stick, drag to look, buttons and a list menu.
- A hold-to-talk button on phones and iPads when somebody is close enough to hear.
- Lighter graphics settings on touch devices.
- The driving status line stays clear of the touch controls at any text size.
- Installs to a phone or iPad home screen as an app with its own icon (needs a connection to play).
- A build finds its models, pictures and sounds when hosted in a subfolder.

## Story mode in 3D

- The diner collapse CPR is played in 3D in the story: the man on the floor of the modeled diner, your hands on his chest, Dana across from you. Mouse or Space. The first aid course's hands-on check is in 3D too: a manikin on the floor among the library tables, Dana teaching.
- Every Zero-To-Hero chapter line is written (chapters 2 to 10), replacing the placeholders.
- Chapter scenes are in 3D: the dialogue plays in the place's modeled room (classroom, patrol station, station office, dorm, quad and the rest), with the people who speak standing in it, in uniform at work. Whoever is talking moves and the others turn toward them.
- Every story location has a place in the city.
- Northwood Motors and Riverside Cycles are 3D rooms: click a car or bike to look it over, then buy, finance or sell it there.
- The showroom and garage show the hatchback, used sedan and new compact as the realistic street models at real size.
- The garage is a 3D room at your apartment: your own car and bike stand in it, and a board on the wall shows the license, passes, parking tickets and car loan.
- PATROL calls happen at student houses by University Hill, a different one from page to page, and the county crew takes over even when a tree or parked car holds their truck short.
- Jobs, courses, travel, home, wardrobe and paged shifts that run as 3D calls.
- The heat stroke collapse on the quad is a 3D scene: you are a passer-by with a phone, who can call 911 and drag him under the team canopy until PATROL takes over.
- Every story call is played in 3D, chapter shifts included, at the certification the story has earned. Leaving one from the pause menu in a chapter shift does not count it.
- One save for the whole story, and a written review after a shift.
- The phone is a 3D handset held in your hand over the city, with the same apps and save as before. P opens it; P or Esc puts it away.
- A screen with a 3D version (wardrobe, clothes shops, phone, bank, dealers, garage) shows in 3D when opened from inside "Week and town" too.
- The job board and the course board are 3D corkboards: a printed sheet for every job or course, click one to read it, then apply, quit or sign up.
- Most story minigames open over the 3D city on the same save (the 2D screens for now).
- Story screens at the diner, coffee shop, grocery and library show a modeled 3D room behind them.
- A new story can start at the opening chapters from the 3D menu, and a story saved partway through them continues there.
- Getting dressed and clothes shopping are 3D: your own body in the bedroom, the thrift store or the mall, clothes on rails that you click to put on or try on, then buy. Shopping online keeps the same room with its order list.
- The clothes hanging in the bedroom and shops are modeled garments at real size on hangers: collars, sleeves, open jackets, pleated skirts and trousers with legs. The racks in the thrift store and mall rooms match.
- The wardrobe's accessories and legwear show on the 3D body, fitted to it at real sizes: glasses, goggles, hair clips, the patrol cap, earrings, necklaces, scarf, lanyard, stethoscope, whistle, bracelets, watch, belts, fanny pack, navel ring, tights, fishnets, thigh highs, garter and bike shorts. Clothes cover them as they would, shop try-on shows them, and on shift only glasses, studs and the watch stay on.
- The 3D bikini sits close to the body with clean edges and nothing from the underlayer showing through.
- Your home is in the building of your story's housing: the one bedroom apartment from the opening, then a studio, dorm room, rented room, friend's couch or your parents' house after a move.
- The one bedroom apartment is furnished: curtains on the street windows, a fitted kitchen with a kettle, pot, dishes and small appliances, bathroom things, lamps and ceiling lights. You can watch TV from the sofa and read your textbook at the table. On moving day the boxes are still packed; leave them and they stay until you unpack them.

## 2D game

- On a phone, the question bank tabs fit the screen, each new screen opens at the top, and grey text is readable.
- Go on shift: medical simulation with 188 scenarios, scope of practice, protocols, crew orders, arriving units, hands-on procedure minigames, transport and debrief.
- Northwood's own protocols and scope of practice, merged from the national guidelines and two county sets, one file each to edit (`src/protocols/northwood.js`, `src/scopes/northwood.js`). Players can still save custom scopes.
- Custom scenario builder, monitor alarms, indication checks on procedures, a crash screen.
- Story intro text and scene titles read over bright art. On a phone, story characters stay below the top bar, the town map stays visible with the place list under it, and campus map names do not collide.
- The local AI download badge scrolls away with the top of the page instead of floating over it.
- Story mode (Zero-To-Hero): an open week in Northwood with school paths, jobs, courses and certifications, rent and money, transport, a phone, a town map and 27 content packs (dating, family, health, business, travel and more).
- Story mode buttons show what an activity really costs on your difficulty, "Can't afford it" goes by that same price, and money always reads with two decimals.
- Transport destinations: the community option goes to the nearest general ED, specialty options go to the most capable center, and the debrief no longer faults you when two options lead to the same hospital.
- Story progress in the open week is saved as it happens, so a reload keeps it.
- The unit screen shows once, when an arriving unit first takes command from you. Later arrivals are log lines.
- The crew never gives a sedating drug (midazolam, ketamine, olanzapine, fentanyl, morphine) without your order. They say they would, then wait, and take that go-ahead even if they outrank you.
- Call screen panel buttons stay in place while crew work; the crew working list sits under the open panel.
- The campus library scene's narration agrees with itself when your partner has no name ("they approach").
- Putting on a dress takes off the coat or jacket too, and you can put it back on over the dress.
- Alcohol dependence counts separate 24-hour periods with a drink, so one night that runs past midnight counts once.
- The button on the gear-up screen stays where it is as you make your picks.

## Physiology engine

- A closed loop heart, lungs, kidneys, metabolism, clotting, temperature, brain and pregnancy model with two-compartment drug handling.
- 192 conditions. Vital signs come from the mechanisms, not from scripts.
- Death is graded: reversible arrest, permanent death and neurological outcome, including potassium rise after arrest.
- A read-only debug console in the browser.

## Study platform

- EMT-B practice questions with spaced repetition, adaptive exams, lectures, daily challenge, Medicdle and question submissions.
- Medicdle is explained in one line where players first meet it, and its contribution tab reads "Submit a Case".

## Search and link previews

- The front page has a title, description, canonical address, sitemap, structured data and a link preview image (`public/social-card.png`). The first-visit screen names the game and says what it is, so a search engine reads more than the notice.

## Dispatch
- One incident record for the whole job (`src/dispatch/core/`, `src/incident/domains/dispatch.js`): numbers, priorities, statuses, a unit roster read off every station on the map that has vehicles that drive (72 units at 35 stations, including heavy rescue, hazmat, brush, tender, airfield crash, lifeguard and campus response), assignment, road travel, radio log and a timeline built from what actually happened. What is reported is kept apart from what is really going on. Test: `src/scripts/verifyDispatch.mjs`.
- AI crews (`src/dispatch/radio/`) take the page, turn out, drive, report what they see and measure, ask for help or a hospital, transport, clear and return, and answer the dispatcher's radio. Test: `src/scripts/verifyDispatchRadio.mjs`.
- A dispatch shift saves itself in the browser (every few seconds, on Leave and when the tab closes) and the Dispatch Center offers Resume shift or New shift. Calls, callers, crews, trips and incidents carry on where they were, and it comes back paused. Test: `src/scripts/verifyDispatchSave.mjs`.
- One call played through the workstation from ring to cleared by `tools/browser/verifyDispatchSlice.mjs`. A caller still on the line hangs up when the crew walks in.
- The 911 caller (`src/dispatch/caller/`): typed free-text interview with a caller who has a relation to the patient and a temperament, gives up only what is asked, can misread breathing, guess an age or give a wrong house number, may need asking twice, can hang up and be rung back, and notices the patient getting worse. What they claim lands on the call and the incident. Test: `src/scripts/verifyDispatchCaller.mjs`.
- Calls that come out of the city (`src/dispatch/generate/`): the district, call type and address follow population, hour, weather and what each building is used for, at a city-sized call rate. Every written case can be raised.
- City calls ring into the dispatch center with a patient, a caller (who they are, how well they talk, how well they know where they are), a phone location fix, second callers on road crashes and calls for world fires, up to six lines at once. Test: `src/scripts/verifyDispatchCalls.mjs`.
- Resource recommendations follow what has been reported (not breathing, violence, traffic, trapped, several patients) and say what to add as news comes in. Units are ranked by arrival time, capability and what the rest of town loses; a shortage is named, with a BLS stopgap, units that can be turned round and mutual aid. The dispatcher can send anything. Test: `src/scripts/verifyDispatchResources.mjs`.
- A recommendation lists the hospitals by drive time, those equipped for the report first (trauma, stroke, cardiac, children).
- The shift has a time of day and weather (`createDispatch({ startHour, weather })`): rush hour, rain and fog slow every drive and ETA, less for lights and siren.
- Dispatch Center on the start menu (`src/dispatch/ui/`): a 3D room with a video wall and your console, and a workstation with the phone lines and interview, CAD incident list, record and timeline, unit recommendations and assignment, a live map of the city and its units, the unit roster and the radio. F2 answers, F4 holds, F8 saves the incident, F9 sends the units, Esc looks around the room. Test: `src/scripts/verifyDispatchUi.mjs`.
- Click a unit on the roster to take it out of service or put it back. A unit on a call stays in service until it is taken off; one on its way home finishes the drive and is not sent anywhere until it is put back.
- AI crews for every unit (`src/dispatch/radio/`): they copy the page, turn out, drive the roads, report what they find, ask for help or a destination, transport and return, and answer the dispatcher on the radio. Test: `src/scripts/verifyDispatchRadio.mjs`.
- Dispatch radio on a 3D call (X, or "Radio dispatch" on your own ring): the page is spoken, you send status, typed or held-to-talk reports and police requests, and all of it is filed with the incident. Browser check: `tools/browser/verifyDispatchRadio3d.mjs`.
- Mutual aid units drive in from the county line nearest the incident and go back there.
- Fireground water: an engine, ladder, brush or airport crash truck on scene at a recorded fire commits to attack on arrival, stretches its attack line and flows from its tank 30 seconds later (engine 500 gal, 1.75-inch at 150 gpm then 2.5-inch at 250 gpm, 150 s to charge a hydrant; ladder 300 gal at 150 gpm, 120 s; brush 200 gal, 1-inch at 50 gpm, 90 s; crash truck 1000 gal, roof turret and bumper line at 250 gpm each, 90 s). With the nearest kerb hydrant within 120 m the supply charges and a second line opens 20 seconds later while the fire burns; without one the truck fights from its tank and reports when dry. Water goes into the shared fire, and AI fire crews stay until the fire is out. Automatic, not a workstation control.
- Police traffic control: at a collision, a fire or a call reporting a road hazard (traffic, road, crash, debris, wire, fuel, gas, hazmat, spill), an on-scene officer closes the street block in front of the address both ways after 25 to 45 seconds. A closure is refused if it would cut off any station or county line that could have reached the address, or if nothing could get in. The block opens when the last police unit clears or the incident closes, and later dispatch routes go around it. Automatic.
- Special apparatus roles: engine, ladder, rescue, brush, water tender, hazmat and airport crash truck each have seats, capacities and a job list; the rescue boat and campus carts have no role. On scene, the workstation incident panel gives the player pump engage and off, stretch line (30 s), open and shut line, connect hydrant (charge time by kind; tender 90 s), raise and lower aerial (ladder only, 45 s to 70 degrees), don suit (30 s), air on and off, and enter or leave the hot zone. Rules enforce a stretched line and a running pump, no water from a dry tank without a charged supply, a tender's single 250 gpm dump line, and a 30-minute air supply that ends the entry when it runs out. A manual pump action takes over the unit's water from the automatic fire attack. Manual actions are player workstation controls; AI crews do not use them.
- Station inspections and pump tests: the roster shows a checklist per apparatus role (tires, fluids, lights, radio plus role items) and a pump test for pumping units (pressure 150 plus or minus 15 psi, flow at or above rated, at least 10 minutes, leak at most 20 ml/min). A failed check takes the unit out of service and says why on the radio; passing puts it back. Checks are accepted only at the unit's home station, not on a call. With no records the unit is still available; once any record exists, every required check must pass.
- Air ambulance: one helicopter at the air base, with a pilot and two medical crew, is on the dispatch roster. It flies point to point at 58 m/s (closed roads do not stop it), burns fuel (520 L tank, 270 L/h) and adds 100-hour maintenance time; low fuel (90 L reserve) or 100 hours puts it out of service at base, where the roster has Refuel and Service. Weather limits are ceiling 1000 ft, visibility 2 mi and wind 25 kt: clear and rain fly, fog and snow do not, and the crew says why on the radio. A landing zone needs one side of at least 30 m, picked from 60 m parks and plazas; the incident panel can pick, prepare, light (ground lights 19:00 to 07:00), secure and talk down in three radio calls to "Cleared to land." The 3D call view does not show the helicopter, and AI air crews do not wait for a cleared landing zone.
- Callbacks: callers who hang up, drop or give up on hold are queued by priority and longest wait; the Dispatch Center header shows "Call back next (N)". Missed calls retry after 25 then 50 seconds, up to 3 attempts, and are dropped after 30 minutes; callbacks relink to the incident.
- Caller revisions: when a caller's new claim contradicts an earlier one on a story field (breathing, consciousness, bleeding, pain and the other fields; not address or contact details), a note is filed on the incident: "Caller changed their account: breathing was normal, now not breathing."
- Caller guess: a friend, neighbor or coworker caller says "none known" for history, medicines or allergies when the patient has them in 30% of calls; the record keeps the claim, not the truth.
- Crew roles on the roster: the most certified provider is attendant (care, report, hospital handoff) and the next drives; ties go to the first listed; one provider does both; an aircraft pilot flies and the senior provider attends care.
- AI crews at the hospital send a radio handoff after 20 to 45 seconds, built from their findings and attendant name ("At Harbor. Handoff: <findings>. Attendant: <name>."), file it as a report, then turn over and clear.
- Police patrol calls: welfare check, suspicious activity, noise, domestic, missing person, alarm, theft, public assistance, crowd, traffic stop, pedestrian stop and pursuit are police-only CAD types with no medical caller. They ring from the city at 1.5 times the medical call rate (at most 8 open); a unit on scene files an outcome after a per-type delay, radios it and closes the incident; crews hold the call until then.
- Officer stops and public order: free patrol units start traffic or pedestrian stops on their own every 4 to 8 minutes (at most 2 at once), announce, approach, run records (registration, license, warrants, stolen vehicle) and warn, cite or arrest; a fleeing driver hands off to the pursuit policy. Missing-person calls get a search area (400/600/1200/3000 m by who is missing, 6 or 8 sectors) that on-scene officers sweep. Crowd calls grow by 2 every 30 seconds up to 60 until a police line holds them (1 officer per 12 calm or tense, 8 hostile, at least 2); a line sets in 45 seconds and disperses the crowd in 90, and too few officers for 150 seconds turns the crowd hostile. The pursuit policy allows serious offenses only, has a 60-second supervisor approval window (auto-approved after 20 to 40 seconds unless answered), and reviews every 10 seconds against 85 mph, 30 over the limit, 25 mph in school zones or with people on foot, wrong-way, heavy traffic, fog or snow, 5 minutes and 5 km; it ends with the vehicle stopped (55%) or lost. Starting a stop and supervisor approve, deny or terminate are module API only; there are no UI buttons yet.
- Hospital status and diversion: each city hospital has a capability profile (trauma level, stroke tier, cath lab, burn, pediatric, NICU, psychiatric, obstetric, ICU/OR/CT/blood/lab/helipad), staffed ED capacity, hours, ambulance-door intercom hours and a diversion policy. The live board counts free beds, boarding, resus bays, nurses (night 18% leaner), psychiatric beds and outages, redrawn every 15 sim minutes with 90-minute outages, and gives offload wait against a 30-minute target. Only standard-policy EDs divert, when they have no beds or resus and load is at least 0.96. Acceptance derives need from call type, age, tags and reported fields, refuses the wrong specialty or a freestanding psychiatric hospital for medical need, and never refuses a life threat. Recommendations mark hospitals that cannot take the patient, and the incident panel shows diversion, high volume and offload; the receiving desk assigns the activated team, bay, nurse and crew release on arrival.
- Major incident desk (from the Dispatch Center header): declare a mass casualty incident, START-tag casualties (walking is Minor; not breathing opens the airway once, Immediate if breathing, Expectant if not; over 30 breaths, no radial pulse or refill over 2 seconds, or not following commands is Immediate; else Delayed), retag, place them in collection, treatment or transport areas, record missing people and reunification, assign the eight command roles (single or unified), stage ambulances, load by tag priority (Immediate, Delayed, Minor, Expectant; Expectant is held back) and spread patients across capable hospitals under a 4-patient capacity at the lowest load and shortest ETA, demobilize and read the after-action report. Objectives cover collection point within 10 minutes, triage, command, priority order, two hospitals from four casualties, all accounted for and missing-person reports. It saves and resumes with the shift, tested to 150 casualties. The desk uses direct tag buttons, not the START question flow, and field triage and automatic loading in the 3D scene are not built.

## Repo

- `npm run build` compresses the models it copies into the build (`tools/compressModels.mjs`: meshopt geometry, WebP textures), 702 MB to about 300 MB. The files in `public/models` stay as authored. `PROXIMATE_RAW_MODELS=1` skips it.

- Player-facing text outside the physiology engine uses plain punctuation instead of em dashes.
- Stray files removed from the top of the repo (old `CLAUDE.md` backup, one-off scripts, lint output, `temp/`).
- The full 3D call check (`tools/browser/verifyCallLoop.mjs`) passes from dispatch to the filed care report, and the partner steers correctly on a slow or fast-forwarded frame.
