# Proximate wishlist

Everything still to be done, bugs and features together. Finished work is in [FEATURES.md](FEATURES.md).
When something ships, delete its line here and add it there.

## New ideas (add yours here)

Type anything under this line. It does not need to be tidy.

-
-
-

## Priority order

1. Speed: anything that takes less than a couple of hours goes first.
2. Looks: makes the game look more complete.
3. Playable: a friend can play it and have fun.
4. Everything else.

Every item should also work on a phone or iPad, and stay easy to move to mods or other platforms.
Which list an item sits in is an estimate.

## Already lined up

- **Important:** things in the game should have real and realistic dimensions.
- Test touch and frame rate on real devices (`?onscene` on the web address starts a call already on scene).

## 1. Quick wins


## 2. Looks

- Vehicles, what is left of the realism pass: the Type III cab's fuel and temperature needles stay still (the game has no fuel level or coolant temperature to drive them).
- Body camera look: compare it with the reference footage on a real screen, and measure its frame rate on a real GPU.
- Photoreal look: every object, the patient body, no placeholders.
- Photoreal lighting and materials, next: check the porcelain and car paint gloss on a real screen; measure the new contact shading's frame cost on a real graphics card; in a software test browser the road drew as grass from a low camera behind the ambulance, check that on a real screen.
- Check frame rate on a real computer with the longer reach for trees, lamps and parked cars (render distance 600 m or more).
- More animations: the two-person lift of a patient from the floor onto the cot and the player's own hands on the stair chair. They need reference video (the stair chair carry has it; a supine lift does not).
- Airway labels mirrored or upside down, bag-mask ribs too regular (old reports, not rechecked).

## 3. Playable for a friend

### Feel of a call
- Every procedure: your own hands, sounds, no prompts, mistakes matter. (The procedures already done by hand in 3D now have sounds; a new one brings its own.)
- Stair chair: it is built but not in the call. Needs straps, a seated patient, and a handle at the carrier's hands: at its own tilt rule the top handle is 0.8 m below where the measured carry holds it. The real chair sits about 17 degrees from vertical on a 37 degree flight with its tracks at the lower rear; the model hangs them from the top of the back frame, so the model's tracks and `TRACK_RAKE_DEG` need to change together (docs/design/animation_reference/stair_carry.md). Both rescuers' bodies are done (carrier and foot end).
- After one call is perfect, vary it: who is in the apartment and what they know.

### Phone and iPad
- Lighter models and faster loading.
- Measure frame rate on a real phone and iPad.
- A graphic content option in settings, once the game shows enough blood or vomit for it to change anything.

### Calls and places
- Every case now runs in 3D. Children are shown adult size.
- The pileup's back-seat passenger and second driver can be spoken to and looked over, but not treated or moved, and no second ambulance is drawn taking them.
- A real beach call: no road reaches Northwood Beach, so the jellyfish sting happens on a sand lot near the coast.
- The case builder still does not offer `neonatalSepsis`, which needs a newborn (the builder's youngest age is 1).

## 4. Everything else

### Procedures not in 3D yet
- Drugs by hand still to do (aspirin, nitroglycerin spray and intranasal naloxone are done): epinephrine, albuterol nebulizer, oral glucose, then draw up and give, and fluids.
- A pacer rate you can set (the engine only paces at 70).
- 12-lead follow-ups: a chest for women and children.
- Trauma: needle decompression.
- Advanced airway: intubation, supraglottic airway, surgical airway, CPAP, ventilator.
- Multiple patients, child patients.
- Exposure: removing clothes and shoes, and cutting clothes anywhere but over a wound.
- Child bodies.
- Crew orders and rank as in 2D, and scope of practice for your own hands.
- The scope editor from the 2D settings.

### Radio, handoff and chart
- Radio claims are still judged by keywords. No real local model has been tried on them.

### People and dialogue

- Realism left on people: no children or elderly bodies.
- Callers who describe only what they could see, with different skill and panic levels.
- Better local AI dialogue. Never let it invent history or findings.
- Cloud AI: after the next deploy, press Test and read the Worker logs to see which real providers answer and how fast. Thinking is switched off for Z.ai and NVIDIA from their docs; neither has been checked live from here.
- A large library of prerecorded voice lines. Check the voices by ear.

### Scene safety and the crew
- Jolts that restart bleeding or dislodge a tube. Nothing in the game produces a jolt yet.
- Which way a patient visibly rolls is reasoned in the code, not yet seen on screen.

### Airway follow-ups
- A real suction recording and a gag sound.
- A bag-mask with a bad seal or head position should matter more. Partner technique as a trait.

### Living city (later)
- Many emergency vehicles working background calls, freeway interchanges.
- Calls that follow population, time of day and place: built in the dispatch center; calls on a 3D shift are still picked at random.
- A desktop download with higher detail (Mac and Windows).
- Co-op in 3D, what is left: the partner treating the patient; the bags, monitor, cot and patient position moving on both screens; the same traffic for both; a relay online so the hosted site can use it.
- Easy porting: game mods and other platforms.

### Story mode (Zero-To-Hero) in 3D
- Next in opening order: the diner collapse, the flyer and the first aid course as fully staged scenes.
- Story screens as 3D scenes in place of the 2D ones shown over the city.
- Story minigames as 3D (they play on the 2D boxes over the 3D rooms today). Chapter scenes still need staging: people sit, walk and hold what the line says, and their own faces and outfits rather than a draw from their name.
- Room realism, still to do: dress `campus_quad`, `hospital_bay`, `volunteer_rescue`, `station_dusk`, `patrol_station`, `crosswind`, `community_college`, `bikeshop` and `dispatch` with CC0 Poly Haven props (`polyhaven()` in `tools/blender/story_common.py`); model airway adjuncts in Blender and wire them into `airwayAdjuncts.js` (check PR 73 first); a Blender model for the stretcher mattress and straps; optimize the large room GLBs (dealership, apartment, dorm, station office are 14 to 18 MB).
- Some EMS and fire stations have their bay door against the building next door: turn or move them so the bay faces the street.
- The credit union's checking and savings are a separate ledger from the money you spend, so moving or saving there never changes what you can buy.

### Code cleanup
- Move the rest of the 2D game loop out of `App.jsx`, so 3D and 2D share it.
- The walk-up and the generic call house work out the same body placement twice.
- Unused files to check and remove.
- Running two delegated code jobs at once can lose uncommitted changes (`tools/delegate`).

### Still borrowed from the 2D game (needed before 2D can be deleted)
- Story screens with no 3D scene of their own run the 2D game over the city: most minigames, shops, job and course boards and the week and town panels. No flat art of people or places shows there in 3D, but the maps, the blood pressure cuff minigame and the equipment pictures on a 2D call screen are still drawn flat.
- "Full controls" (K) on a picked Medical Education Mode case is the 2D game in a frame, and it owns the patient and steps the physiology.

### Only the 2D game has (open it with `?2d` on the web address)
- Saves for 2D shifts.

### 2D game and classic story mode (being replaced by 3D)

Seen in a click-through on Dec 22 and not fixed:
- The day 1 cardiac arrest has no CPR or 911 step, and the clock stays at 07:00.

Older reports (early to mid December). Many in the same batch are fixed; these were not all rechecked:
- Em dashes are still in the log lines of the physiology engine (src/physio, src/physiology.js) and in src/data/procedures.js.
- Opening arrest, blood pressure and first aid are multiple choice, not hands-on. Long activities finish instantly.
- Ankle call: no leg exam or ice.
- Phone apps mostly say "Nothing here yet". Placeholder art on some screens.
- Injection angle and nebulizer flow are still sliders in disguise.
- Career exams are dice rolls, not calls. The service commitment does nothing. Chapter 4 funding cuts for Chapters 2 and 3 are not built.
- Public transport not linked to travel; travel time uses straight-line distance.
- Pulseless rhythms: the monitor can show a pulse when there is none, and no banner.
- Planned: next-day and same-day delivery, hospital gowns, head and neck clothing locks, footwear types.
- Story ideas: a moral compass, secrets that can leak, callbacks to small early choices, several measures per relationship.
- Relationships: on-shift moments, eight relationships not built, partner morale.
- More lore and characters.
- Northwood protocols: missing drugs.
- Mass casualty with several transport units. Active shooter and rectal foreign body scenarios.
- Co-op: merge changes made at the same time.
- Untested: leaving against advice, abandoning a call, and most of the 188 scenarios.
- Exam text written from live physiology has never been checked.

### Art and tools
- 2D art still missing: several backdrops and most story scenes, character redraws, 17 hairstyles (prompts in `docs/art-brief/ART_BRIEF.md`).
- A cleaner 2D base figure, arm poses that match, a masculine body.
- 2D outfit pipeline: fix torn outlines, compare against the raw picture, rebuild 116 failing outfits.
- Old browser test scripts need running and updating; several 3D ones have never run.

### Physiology (all engine work)

Detail and sources: `docs/physiology-expansion-plan.md`.

Airway pull requests: 38, 44 and 73 are closed without merging (branches kept). The combined build is on branch `3d-airway-combined` and is yours to finish. Claude sessions should not pick it up, because a safety check stopped that work.

Worth keeping from it (on that branch only): a throat that falls shut as consciousness drops, held open by position, your hands, an airway adjunct or the bag (`src/physio/airwayPatency.js`), with snoring that follows it, its checks (`verifyAirwayPatency.mjs`) and its write-up in `docs/design/3d.md`.

Left on it:
- The bag-mask jaw lift from 38.
- The overdose patient reading more awake as gases worsen.
- Bring over the arrest fix and settle its two failing checks.
- Its conflict with 3d-game.

Wrong today:
- CPR produces no blood flow to the heart, whatever the quality.
- Direct pressure or packing on one wound stops the bleeding from every wound, and it stays stopped when the hands come off.
- A delivered shock stays on the patient and converts every later arrest too (2D and 3D).
- A patient in untreated VF still breathes fast and reads an EtCO2 near 100, so the capnograph shows it.
- Hyperventilating a head injury is rewarded.
- The airway never closes again once opened.
- With almost no breathing, CO2 climbs far too fast (noted in the airway pull requests, not rechecked).
- The breathing controller has not settled by 60 seconds, so two tick sizes can disagree (same source).
- An opioid-suppressed patient should not breathe faster as CO2 climbs (same source).
- Lying a pregnant patient flat raises blood pressure instead of lowering it.
- One needle cures a tension pneumothorax forever.
- After a restart of the heart the patient runs "hot" instead of going into shock (recheck).
- Sodium can stick at exactly 100 after death.
- Complete airway obstruction scripts its own slow heart rate.
- A tube in the esophagus only counts as a failed attempt.
- A few unused engine fields.
- The newer drug retuning still needs a full test run.
- Test suites with failures not yet investigated (last full run Dec 21).

To add:
- Airway: cough and swallow, aspiration, tube position, laryngospasm.
- Heart and lungs: breathing rate affecting blood pressure, oxygen reserve in the lungs, collapse around intubation, two-phase bleeding response, trauma triad links, lung congestion.
- Shock as one connected model.
- Everyday calls: brain sugar supply, fainting, fluid loss, after-seizure state, belly pain, attention, injury mechanics.
- Measurements: ketones and DKA, lactate, potassium on the ECG, CO monitor, HbA1c, capnography waveform shapes.
- Deeper structure: lungs in zones, small vessels, heart wall segments, kidney and liver as organs, a smooth level of consciousness.
- Calibration: nitroglycerin dose too strong, sedative and opioid doses, pressors, bleeding split between limbs, weight and age aware drug dosing (`docs/pk_literature_review_brief.md`).
- Pain without a mechanism: testicular torsion and rectal foreign body. No alcohol model.

### Yours to do
- Play one call start to finish: driving, menu, microphone, animation.
- Listen to the voices and say which sound wrong. Record sounds (list in `src/assets/audio/sounds.md`).
- Try the Claude key option with a real key.
- Try it on a weaker computer.
- Optional: more reference videos, avatar images, a gamepad or wheel test.

### Yours to decide
- Should level, scope and protocols stay as menus, or move into the world?
- Story chapters: overlays on the 3D world (fast) or fully staged scenes (slow)?
- Which comes first: stretcher feel, photoreal look, or more call locations and procedures?

### Conditions to add

Rough names only; check the code before building, since some have shipped.

- **Cardiac:** Pacemaker Failure, Pacemaker Syndrome.
- **Electrolyte:** Severe Metabolic Alkalosis, Hypophosphatemia, Hyperphosphatemia, Mixed Acid-Base Disorder.
- **Respiratory:** Smoke Inhalation Injury, Pulmonary Edema (non-cardiogenic), Mucus Plug Airway Obstruction, Tracheostomy Obstruction, Tracheostomy Dislodgement.
- **Toxicology / Poisoning:** Acetaminophen Overdose, Aspirin Toxicity, Methamphetamine Toxicity, Benzodiazepine Overdose, Alcohol Intoxication, Alcohol Withdrawal, Opioid Withdrawal, Caustic Acid Ingestion, Alkali Ingestion, Synthetic Cannabinoid Intoxication, Fentanyl Overdose, Hallucinogen Toxicity, MDMA Toxicity, Inhalant Abuse, Scorpion Envenomation, Spider Envenomation.
- **Shock states:** Hypovolemic Shock, Hemorrhagic Shock, Non-Hemorrhagic Hypovolemic Shock, Burn Shock, Obstructive Shock, Undifferentiated Shock, Mixed Shock, Post-Cardiac Arrest Syndrome.
- **Vascular / Hematology:** Femoral Artery Hemorrhage, Carotid Artery Hemorrhage, Brachial Artery Hemorrhage, Radial Artery Hemorrhage, Anemia, Hemophilia, Disseminated Intravascular Coagulation, Thrombotic Thrombocytopenic Purpura, Epistaxis with Hemorrhage, Upper Extremity DVT, Factor Xa Inhibitor Associated Bleeding, Warfarin Associated Bleeding.
- **Gastrointestinal:** Gastroenteritis, Peritonitis, Peptic Ulcer Disease, Diverticulitis, Constipation / Fecal Impaction, Ischemic Colitis, Acute Hepatitis, Hepatic Encephalopathy, Spontaneous Bacterial Peritonitis, Rectal Bleeding.
- **Renal / Genitourinary:** Urinary Tract Infection, Pyelonephritis, Urosepsis, Acute Urinary Retention, Renal Calculi, Testicular Torsion, Epididymitis, Priapism Acute, Kidney Injury, Dialysis Disequilibrium Syndrome, Hematuria, Paraphimosis, Phimosis.
- **Obstetric / Gynecologic:** Pregnancy-Induced Hypertension, Eclampsia, Premature Rupture of Membranes, Spontaneous Abortion, Breech Presentation, Limb Presentation, Shoulder Dystocia, Umbilical Cord Prolapse, Nuchal Cord, Meconium Aspiration, Supine Hypotensive Syndrome, Dysmenorrhea, Mittelschmerz, Pelvic Inflammatory Disease, Preterm Labor, False Labor, Postpartum Preeclampsia, Retained Products of Conception, Retained Placenta, Vaginal Hemorrhage (Non-Pregnant).
- **Pediatric:** Sudden Infant Death Syndrome (SIDS), Congenital Heart Disease, Pediatric Septic Shock, Pyloric Stenosis, Partial Foreign Body Airway Obstruction, Febrile Infant, Failure to Thrive, Neonatal Hypoglycemia, Pediatric Asthma Exacerbation, Pediatric Anaphylaxis, Pediatric Respiratory Arrest, Pediatric Cardiac Arrest.
- **Infectious disease:** HIV/AIDS, Human Papillomavirus (HPV), Sexually Transmitted Disease (unspecified), Cellulitis, Septic Arthritis, Sepsis (Undifferentiated Source), Neutropenic Fever, Influenza, COVID-19 (Mild), Herpes Zoster, Clostridioides difficile Colitis, Lyme Disease.
- **Psychiatric:** Acute Psychosis, Catatonia, Suicidal Ideation / Suicide Attempt, Acute Agitation, Behavioral Emergency, Acute Mania, Major Depressive Episode, Conversion Disorder, Dissociative Episode.
- **Trauma:** Pelvic Fracture with Hemorrhage, Flail Chest, Pulmonary Contusion, Cardiac Contusion, Commotio Cordis, Traumatic Asphyxia, Rib Fracture, Liver Laceration, Splenic Rupture, Retroperitoneal Hemorrhage, Open Skull Fracture, Basilar Skull Fracture, Concussion, Epidural Hematoma, Subdural Hematoma, High Cervical Spinal Cord Injury, Spinal Shock, Central Cord Syndrome, Anterior Cord Syndrome, Brown-Sequard Syndrome, Neurogenic Hypotension, Traumatic Amputation, Degloving Injury, Compartment Syndrome, Crush Hand Injury, Eye Globe Rupture, Penetrating Neck Trauma, Blast Injury, Open Tibia/Fibula Fracture, Open Humerus Fracture, Facial Trauma with Airway Compromise, Hematoma, Contusion, Avulsion, Epistaxis, Strain, Closed Femur Fracture, Hip Fracture, Shoulder Dislocation, Anterior Shoulder Dislocation, Posterior Shoulder Dislocation, Elbow Dislocation, Patellar Dislocation, Hip Dislocation, Ankle Fracture, Wrist Fracture, Clavicle Fracture, Mandibular Fracture, Nasal Fracture, Dental Avulsion, Burn Inhalation Injury, Chemical Burn, Electrical Burn, Radiation Burn, Corneal Abrasion, Foreign Body in Eye, Traumatic Hyphema, Auricular Hematoma, Nail Bed Injury, Finger Amputation, Hand Crush Injury, Tourniquet Syndrome.
- **Environmental:** Heat Cramps, Heat Exhaustion, Frostbite, Near Lightning Strike, High Altitude Illness, Decompression Sickness, Cold Water Immersion, Near Hanging, Strangulation Injury, Smoke Inhalation, Toxic Gas Exposure, Drowning (Adult), Near Drowning (Adult), Animal Bite, Dog Bite, Human Bite.
- **Chronic:** Neuropathy, Osteoporosis, Chronic Anemia, Peripheral Arterial Disease, Peripheral Neuropathy, Parkinson Disease, Multiple Sclerosis, Amyotrophic Lateral Sclerosis (ALS), Dementia with Behavioral Disturbance.

## World, fire, people and agencies

### World and physics
- Tipping and sliding: tall or top-heavy things fall over, and pushed things slide by their weight and the floor they are on.
- Vehicle weight: the ambulance already sends signs, banners, bins, news boxes and carts flying by their weight. Parked cars and posts still stop it like walls, hitting something costs it no damage or handling, knocked things can be walked through, and there is a brief stutter as each one comes loose.
- Structural damage: buildings, walls, floors, ceilings and roofs can crack, deform, collapse and create debris based on damage and load-bearing structure.
- Vehicles can collide with buildings, other vehicles, pedestrians and objects, with damage affecting vehicle handling and occupant injuries.
- Doors, windows, gates, furniture and other objects should be physically interactable, movable and destructible where appropriate.
- Objects can fall, tip, slide or become projectiles during collisions, explosions and structural failures.
- Water, smoke, fire and hazardous materials should interact with the physical environment rather than being visual effects only.
- Buildings should have interiors that make physical sense, including connected rooms, doors, stairs, windows and accessible entry points.
- Elevators, escalators, automatic doors and other building systems that can affect emergency response.
- Power outages that affect streetlights, traffic signals, building lighting, elevators and medical equipment.
- Weather that changes during a shift, settles on the ground, slows other traffic and affects patient exposure and scene safety (today it is one choice in settings).

### Fire and rescue
- Fire: spread room by room and from building to building (it now climbs floor to floor), wind that changes how it burns, fire crews that put water on it, and fires that break out during normal play.
- Heat exposure and toxic smoke inhalation that affect both patients and responders (smoke already cuts visibility). Physiology work.
- Firefighter PPE and SCBA with realistic air consumption, heat exposure and equipment limitations.
- Search-and-rescue mechanics, including room searches, victim location, evacuation and carrying patients.
- Vehicle extrication with doors, windows, roofs and vehicle structures that can be cut or moved. Includes patients pinned or trapped.
- Technical rescue incidents involving ropes, confined spaces, heights, machinery and unstable structures. Also water rescue, hazards, fire standby and mass casualty.
- Fireground command, staging areas, accountability and crew assignments.

### People and AI
- NPCs other than the caller remember previous interactions with the player too (partners, ED staff, patients seen again, neighbors).
- Civilians should also react by helping, panicking, interfering or refusing assistance (passers-by already watch, film, walk off and jump clear). Family and bystanders have their own personalities, can include two who disagree, and can fetch things.
- NPCs should have individual schedules, jobs, homes, relationships and daily routines.
- Patients should have different personalities, communication abilities, pain tolerance, cooperation and levels of awareness.
- Patients can deteriorate, improve or develop complications while waiting for help, during treatment and during transport.
- Responders should have individual skill levels, experience, fatigue, stress and procedural competence.
- NPCs should be able to make mistakes, misunderstand instructions and communicate incomplete or inaccurate information.

### Dispatch center, still to do

**Next dispatch step:** let the cloud AI or local model help with caller and crew dialogue at the desk, and let crews call for aid and send dispatch more information on their own as things change (today they speak from fixed lines and ask only for a paramedic unit, an engine or police).

Your dispatch roadmap, in your priority order. Only what is not built is listed; the rest is under Dispatch in FEATURES.md. The aim: the dispatcher runs a whole emergency network, with several incidents, calls and radio traffic at once. Keep call-taking, incidents, resources, field operations and records as separate systems under the screen.

1. Core: merge and reopen incidents, spot duplicates, track which dispatcher holds one; automatic aid from neighbors, mutual aid that can be refused; move-ups and standby posts to keep coverage; jurisdictions and cross-boundary dispatch.
2. Crews: ask to confirm an address, report hazards and extra patients, ask for ALS intercepts, special equipment, another transport unit or a new destination, miss or misunderstand a transmission; experienced, green, busy and difficult crews (differences in talk and workflow, not in medical skill).
2. Radio: several channels and switching, agency and mutual aid channels, unit-to-unit traffic, congestion, doubled and cut-off transmissions, dead zones, emergency traffic and Mayday, large-incident channel assignment.
2. Callers: call priority on the lines, a callback queue, third-party and conflicting callers, language barriers, silent calls, wrong patient counts, business names, questions by incident type, scene safety instructions, patients getting worse mid-call during a shift.
2. Units: crew make-up and equipment that limit what a unit can do, fatigue and meal breaks, breakdowns, fuel and maintenance with out-of-service reasons, status that disagrees with the board.
2. Hospitals: status board and diversion.
2. Map: coverage heatmaps for ambulance, engine and ALS, more map layers, accidents, construction and floods closing roads, school, stadium and event traffic, hotspots by neighborhood, hard-to-reach areas.
3. Workstation: resizable panels and layouts, incoming call queue order, incident and unit history and search, hospital and agency panels, drag and drop, make an incident from the map, keyboard shortcuts you can change, radio and alert sounds, notification priorities, dispatcher notes outside an incident, supervisor dashboard, workload meter.
3. Sound: voiced callers, fuller radio audio.
4. Play: shift length and start time, quiet and busy shifts, random major incidents and mass casualty, special events, multi-agency incident command, shift handover, performance grading, post-shift report and audit log, training mode, randomized staffing and fleets, supervisor over several dispatchers, scenario editor, multiplayer dispatch and field, AI crews that treat.

Stations (checked Dec 29):
- No station needs vehicles added for coverage: from a sample of homes, the nearest ambulance is at most about 4 minutes' drive in clear afternoon traffic, the nearest engine about 5. The fire training academy has none, and Fire Stations 51 and 60 have no engine.
- Not dispatchable yet: the air ambulance, the lifeguard rescue boat and the two campus carts (units only drive roads), so the air base and the college first aid post are not on the board.
- Mutual aid units start at EMS Station 4, inside town; they should come from outside.
- With every unit shown, labels overlap on the zoomed-out map.

- Play a desk call in 3D: the dispatcher's crews are all AI, and a 3D call makes its own incident (paged and worked over the radio there). `crews.claim` is the hook; nothing connects the desk to the 3D scene yet.
- A dispatcher and a field crew as two players in co-op.
- Hear it: voiced callers and radio, and talking to the caller instead of typing.
- AI crews assess and transport but do not treat.
- The workstation on a phone or iPad, and a pass on a real graphics card and speakers.

### Emergency response systems
- Shared incident command across EMS, fire and police, with agencies able to request additional resources.
- Mutual aid between neighboring jurisdictions when local resources are unavailable.
- Units should have realistic staffing, equipment, availability, response priorities and station assignments.
- Hospitals should have changing capacity, staffing, specialty availability, diversion status and treatment capabilities. More hospitals to choose from, with real differences in capability and drive time.
- Emergency vehicles should be able to become unavailable due to damage, maintenance, fuel or equipment shortages.
- Dispatch should dynamically prioritize calls based on severity, available resources and location. Real stations, units and travel time, and other agencies arriving.
- Secondary incidents can develop from an existing emergency, such as traffic collisions caused by congestion around an incident.

### EMS realism
- Patient positioning should affect breathing, circulation, comfort and treatment effectiveness.
- Medical equipment should have functional limitations, battery life, consumables, faults and maintenance requirements. Monitor faults: poor waveform, misplaced leads, motion, skin tone.
- Treatment should have realistic delays, preparation steps, contraindications and possible complications.
- Patient movement should account for weight, body mechanics, number of rescuers, available space and obstacles. A move should refuse to count a partner who is busy or elsewhere as a second pair of hands.
- Responders should be able to reassess patients throughout an incident, with findings changing as physiology changes.
- Communication barriers, hearing impairment, language differences and altered mental status should affect assessments and treatment. Includes an interpreter.
- A patient's medical history, medications, allergies and baseline function should influence the presentation and treatment of an emergency.

### Game systems
- A complete equipment inventory system, including restocking, missing supplies, expiration dates and equipment checks. Pack your own kit bags.
- Vehicle inspections and station readiness checks before beginning a shift.
- A persistent world where incidents, relationships, injuries and community events can have consequences across multiple shifts.
- Player reputation should vary between patients, coworkers, supervisors, hospitals and the community.
- Players should be able to observe and learn from other professions before choosing a career path.
- A scenario editor that lets players create incidents using locations, patients, injuries, personnel, equipment and environmental conditions. Covers building a custom call.
- Training scenarios should support instructor observation, playback, performance review and customized evaluation criteria.
- An observer mode allowing someone to watch an entire response without controlling a character.
- A spectator or instructor camera with free movement, replay controls and the ability to inspect events from different perspectives.

### My highest-priority additions
If I were choosing only five to add right now:

1. Structural physics and building destruction, since you're already moving toward structural physics.
2. Fire and smoke simulation, because it connects the environment, fire service, patient physiology and responder safety.
3. NPC behavior and memory, because it makes the city feel inhabited rather than populated by decorative characters.
4. Hospital simulation, because destination choice should have meaningful consequences beyond driving distance.
5. Persistent multi-agency incidents, because this is what could make Proximate feel like a genuinely interconnected emergency-services simulator.

One architectural point I'd make explicit: the world simulation, medical simulation, and agency simulation should share the same underlying incident state. That way, a collapsing building can injure civilians, block roads, trigger fire and police responses, change ambulance access, and affect hospital demand without each system having to fake the others. The shared state is built (`src/incident/`: roads, units, casualties); each new system adds its own file in `src/incident/domains/`.
- Every Zero-To-Hero story screen now has a first-pass 3D room (`tools/blender/story_<id>.py`, `src/sim3d/life/storyScenes.js`). Chapter scenes use them. Still open: add detail and lighting, and shrink the heavy stocked scenes (grocery, library, lecture hall, 1 to 2.6 MB) for mobile. Every 3D asset should use real, realistic dimensions.
