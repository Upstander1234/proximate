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

- The game focuses only on the fictional city of Northwood. The real-life protocol and scope choices can be removed. Northwood's protocols and scope are based on the real ones, with some creative liberties.
- **Important:** things in the game should have real and realistic dimensions.
- Start in the station: pick the spot from our city map, and let the player explore before the tones drop.
- Test touch and frame rate on real devices (`?3d&onscene` on the web address starts a call already on scene).

## 1. Quick wins

- The sidewalk slab runs under building fronts set back less than 2.5 m.
- The 3D game only shows up with `?3d` on the web address. Decide how a friend gets to it.

## 2. Looks

- The world still looks too empty.
- Photoreal look: every object, the patient body, no placeholders.
- Trees, lamps, parked cars and trim pop in about 150 m ahead. Measure frame rate on a real device first.
- More animations, including CPR and lifts copied from reference video. The free (CC0) clips tried so far only fit walking, sitting and seated talking.
- First person hands and gear without clipping. Long-looking forearms. A large right hand in the kneeling view.
- Posture on screen: the patient does not visibly sit up.
- Patient postures on the wrong furniture.
- The ambulance bay has a canopy but no treatment room behind it: the hospital's bed and staff stand under the canopy, and there is no walkable ED room to wheel the patient into.
- Airway labels mirrored or upside down, bag-mask ribs too regular (old reports, not rechecked).
- 30 outfits that only exist as 2D drawings need 3D versions.
- People at places (staff at counters, crews at stations).

## 3. Playable for a friend

### Feel of a call
- Stretcher handling feels bad. Let the player get the partner to help.
- Choose your partner before the shift.
- Every procedure: your own hands, sounds, no prompts, mistakes matter.
- Stair chair: it is built but not in the call. Needs straps, the two-person carry on the stairs, and a seated patient.
- The caller says nothing about what happened while you drove.
- A patient moved to the floor stays there, and one left on their side is never noticed.
- Pick how you review a call: debrief, debrief with timeline replay, or a story with no score.
- After one call is perfect, vary it: who is in the apartment and what they know.
- An optional first-call tutorial, off by default.

### Phone and iPad
- Lighter models and faster loading.
- Measure frame rate on a real phone and iPad.
- A graphic content option in settings, once the game shows enough blood or vomit for it to change anything.

### Calls and places
- Every case now runs in 3D. Cases without hand staging still need places of their own (outdoor cases happen in the flat, children are shown adult size).
- A care home, so the nursing home transfer call can be staged.
- 3D Medical Education Mode: pick level, scope and protocols, and build your own case.

## 4. Everything else

### Procedures not in 3D yet
- Drugs (draw up and give), IV and IO, fluids.
- Cardiac arrest: AED, pads, shocks, pacing, capnography, ending resuscitation.
- 12-lead.
- Trauma: bleeding control, tourniquet, splint, neck collar, chest seal, needle decompression.
- Advanced airway: intubation, supraglottic airway, surgical airway, CPAP, ventilator.
- Listening to heart and lung sounds (today 3D only writes the finding).
- Refusal paperwork, declaring death, multiple patients, child patients.
- Exposure: cutting and removing clothes, shoes.
- Heart and breath sounds, skin and stroke exams (the biggest unlocks for more calls).
- Child bodies.
- Crew orders, rank and scope of practice as in 2D, and calling medical control.
- Achievements, and settings the 2D game has (call speed, weather, scope editor).

### Radio, handoff and chart
- The patient report is one text box. Add times, mileage, crew and signatures, and a clock the chart can be checked against.
- Radio claims are still judged by keywords. No real local model has been tried on them.
- Handoff scored against what mattered for that patient, not what you happened to gather.
- The team never remarks on a rough bed move (written, but nothing triggers it).

### People and dialogue
- Callers who describe only what they could see, with different skill and panic levels. Dispatch text should not give away the diagnosis.
- Partner repeats orders back, asks "say again?", and challenges a bad call.
- Better local AI dialogue. Never let it invent history or findings.
- A large library of prerecorded voice lines. Check the voices by ear.

### Scene safety and the crew
- Police when a scene is unsafe.
- More sharps than one syringe, eye protection that does something, follow-up after a needlestick.
- Darkness judged from the light actually on the patient.
- Jolts that restart bleeding or dislodge a tube. Nothing in the game produces a jolt yet.
- Which way a patient visibly rolls is reasoned in the code, not yet seen on screen.

### Airway and menu follow-ups
- A real suction recording and a gag sound.
- A reopened menu needs two key presses to close, and reopens to the group, not the exact entry.
- A bag-mask with a bad seal or head position should matter more. Partner technique as a trait.

### Living city (later)
- Many emergency vehicles working background calls, moving crossing gates, trains, freeway interchanges.
- Calls that follow population, time of day and place.
- A desktop download with higher detail (Mac and Windows), controller support.
- Co-op multiplayer in 3D.
- Easy porting: game mods and other platforms.

### Story mode (Zero-To-Hero) in 3D
- Phone, shops, car dealer, garage and bank screens.
- Chapters, story scenes and story minigames. Every campaign dialogue line is still a placeholder (102 in the code).
- Home should follow the player's housing.
- Patrol calls placed where Chapter 1 puts them.

### Code cleanup
- Move the rest of the 2D game loop out of `App.jsx`, so 3D and 2D share it.
- The walk-up and the generic call house work out the same body placement twice.
- A walk-up placed against a neighbor could get its street door into that wall. One Tokyo lane fails the building-frontage check.
- Unused files to check and remove.
- Running two delegated code jobs at once can lose uncommitted changes (`tools/delegate`).

### 2D game and classic story mode (being replaced by 3D)

Seen in a click-through on Dec 22 and not fixed:
- Story progress is lost on reload after hub actions.
- The day 1 cardiac arrest has no CPR or 911 step, and the clock stays at 07:00.
- Every transport destination can end up at the same hospital.
- The crew gave a sedating drug with no order.
- Call screen buttons move as the crew panel grows.
- Phone size clips the title, boot screen and question bank tabs. Some grey text is hard to read.
- "Eat" shows $12 and charges $8.40 on Easy. Money shows one decimal.
- "Submit a Medicdle" reads like a typo and Medicdle is never explained.
- Intro captions are hard to read, sprites overlap dialogue boxes, map labels overlap.

Older reports (early to mid December). Many in the same batch are fixed; these were not all rechecked:
- "Take command" popup on every unit arrival (still in the code).
- Em dashes in player-facing text.
- Opening arrest, blood pressure and first aid are multiple choice, not hands-on. Long activities finish instantly.
- Ankle call: no leg exam, splint or ice. Debrief shows SpO2 with no oximeter.
- Near-duplicate and placeholder place names.
- Phone apps mostly say "Nothing here yet". Placeholder art on some screens.
- Injection angle and nebulizer flow are still sliders in disguise.
- The AI download badge overlaps other things, and the gear-up button moves.
- Career exams are dice rolls, not calls. The service commitment does nothing. Chapter 4 funding cuts for Chapters 2 and 3 are not built.
- Public transport not linked to travel; travel time uses straight-line distance.
- Pulseless rhythms: the monitor can show a pulse when there is none, and no banner.
- Planned: next-day and same-day delivery, hospital gowns, head and neck clothing locks, footwear types.
- Alcohol dependence should count 24-hour periods, not calendar days.
- Small clothing and conduct code cleanups (dress over outer layer, unused random number in the drug test).
- Story ideas: a moral compass, secrets that can leak, callbacks to small early choices, several measures per relationship.
- Relationships: on-shift moments, eight relationships not built, partner morale.
- More lore and characters.
- Protocols: baseline monitoring rules for LA County and San Diego; missing drugs.
- Mass casualty with several transport units. Active shooter and rectal foreign body scenarios.
- Co-op: merge changes made at the same time.
- Untested: declare death, leaving against advice, abandoning a call, and most of the 188 scenarios.
- Exam text written from live physiology has never been checked.

### Art and tools
- 2D art still missing: several backdrops and most story scenes, character redraws, 17 hairstyles (prompts in `docs/art-brief/ART_BRIEF.md`).
- A cleaner 2D base figure, arm poses that match, a masculine body.
- 2D outfit pipeline: fix torn outlines, compare against the raw picture, rebuild 116 failing outfits.
- Old browser test scripts need running and updating; several 3D ones have never run.

### Physiology (all engine work)

Detail and sources: `docs/physiology-expansion-plan.md`.

Airway pull requests: 38 and 44 are closed (branches kept). 73 is a held draft and yours to finish. Claude sessions should not pick it up, because a safety check stopped that work. Left on it:
- The bag-mask jaw lift from 38.
- The overdose patient reading more awake as gases worsen.
- Bring over the arrest fix and settle its two failing checks.
- Its conflict with 3d-game.

Wrong today:
- CPR produces no blood flow to the heart, whatever the quality.
- Hyperventilating a head injury is rewarded.
- The airway never closes again once opened.
- Lying a pregnant patient flat raises blood pressure instead of lowering it.
- One needle cures a tension pneumothorax forever.
- After a restart of the heart the patient runs "hot" instead of going into shock (recheck).
- Sodium can stick at exactly 100 after death.
- Complete airway obstruction scripts its own slow heart rate.
- A tube in the esophagus only counts as a failed attempt.
- A few unused engine fields, and two out-of-date notes in the LA County protocol.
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
- When should the home page button open 3D?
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
- Structural damage: buildings, walls, floors, ceilings and roofs can crack, deform, collapse and create debris based on damage and load-bearing structure.
- Vehicles can collide with buildings, other vehicles, pedestrians and objects, with damage affecting vehicle handling and occupant injuries.
- Doors, windows, gates, furniture and other objects should be physically interactable, movable and destructible where appropriate.
- Objects can fall, tip, slide or become projectiles during collisions, explosions and structural failures.
- Water, smoke, fire and hazardous materials should interact with the physical environment rather than being visual effects only.
- Buildings should have interiors that make physical sense, including connected rooms, doors, stairs, windows and accessible entry points.
- Elevators, escalators, automatic doors and other building systems that can affect emergency response.
- Power outages that affect streetlights, traffic signals, building lighting, elevators and medical equipment.
- Dynamic weather affecting vehicle handling, visibility, patient exposure and scene safety.

### Fire and rescue
- Fire propagation through connected rooms and buildings, influenced by fuel, ventilation, wind and suppression.
- Smoke accumulation, visibility reduction, heat exposure and toxic inhalation that affect both patients and responders.
- Firefighter PPE and SCBA with realistic air consumption, heat exposure and equipment limitations.
- Search-and-rescue mechanics, including room searches, victim location, evacuation and carrying patients.
- Vehicle extrication with doors, windows, roofs and vehicle structures that can be cut or moved. Includes patients pinned or trapped.
- Technical rescue incidents involving ropes, confined spaces, heights, machinery and unstable structures. Also water rescue, hazards, fire standby and mass casualty.
- Fireground command, staging areas, accountability and crew assignments.

### People and AI
- NPCs remember previous interactions with the player and can develop trust, fear, frustration or familiarity.
- Civilians should react to emergencies naturally, including helping, panicking, fleeing, filming, interfering or refusing assistance. Family and bystanders have their own personalities, can include two who disagree, and can fetch things.
- NPCs should have individual schedules, jobs, homes, relationships and daily routines.
- Patients should have different personalities, communication abilities, pain tolerance, cooperation and levels of awareness.
- Patients can deteriorate, improve or develop complications while waiting for help, during treatment and during transport.
- Responders should have individual skill levels, experience, fatigue, stress and procedural competence.
- NPCs should be able to make mistakes, misunderstand instructions and communicate incomplete or inaccurate information.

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
- Patient movement should account for weight, body mechanics, number of rescuers, available space and obstacles. Count which crew members have free hands during a move or an exam.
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

One architectural point I'd make explicit: the world simulation, medical simulation, and agency simulation should share the same underlying incident state. That way, a collapsing building can injure civilians, block roads, trigger fire and police responses, change ambulance access, and affect hospital demand without each system having to fake the others.
- The other 31 Zero-To-Hero story screens (`public/assets/backgrounds/life/`) still need a modeled 3D room each, one per PR with `tools/blender/story_<id>.py` and a line in `src/sim3d/life/storyScenes.js`. The diner and coffee shop are done. All of them, and every other 3D asset, should use real, realistic dimensions.
