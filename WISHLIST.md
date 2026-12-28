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

- Full call check: fix the automated 3D call test (`tools/browser/verifyCallLoop.mjs`). It is out of date at the stretcher load and reported a missing dose and finding. Cause not confirmed.
- Start in the station: pick the spot from our city map, and let the player explore before the tones drop.
- Shortcut to start a test call already on scene, then test touch and frame rate on real devices.

## 1. Quick wins

- On a narrow phone, the driving status line covers the touch buttons and joystick.
- A landing light switch works the floor above.
- The sidewalk slab runs under building fronts set back less than 2.5 m.
- The 3D game only shows up with `?3d` on the web address. Decide how a friend gets to it.

## 2. Looks

- The world still looks too empty.
- Photoreal look: every object, the patient body, no placeholders.
- Trees, lamps, parked cars and trim pop in about 150 m ahead. Measure frame rate on a real device first.
- More animations, including CPR and lifts copied from reference video. The free (CC0) clips tried so far only fit walking, sitting and seated talking.
- First person hands and gear without clipping. Long-looking forearms. A large right hand in the kneeling view.
- Hair tips are thin and wispy. Fuller fringe. Eye color.
- Posture on screen: the patient does not visibly sit up or roll.
- Patient postures on the wrong furniture, and missing poses (lying on one side, propped in bed, raised leg).
- The ambulance bay has no room: the hospital's bed and staff stand on the open apron, with no canopy or treatment room around them.
- Streaked sky, airway labels mirrored or upside down, bag-mask ribs too regular (old reports, not rechecked).
- 30 outfits that only exist as 2D drawings need 3D versions.
- People at places (staff at counters, crews at stations) and city sound while walking.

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
- Installable web app with its own icon.
- Lighter models and faster loading.
- Hold-to-talk button.
- Measure frame rate on a real phone and iPad.
- Settings for graphics, audio, controls, graphic content and accessibility. Make the game very accessible overall.

### Calls and places
- More calls in 3D: 15 of 188 scenarios play today.
- A care home, so the nursing home transfer call can be staged.
- More hospitals to choose from, with real differences in capability and drive time.
- Dispatch with real stations, units and travel time, and other agencies arriving.
- A 3D menu to pick the scenario, level, scope and protocols, and to build a custom call.
- Pack your own kit bags. Patients pinned or trapped.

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
- Monitor faults: poor waveform, misplaced leads, motion, skin tone.
- Crew orders, rank and scope of practice as in 2D, and calling medical control.
- Achievements, and settings the 2D game has (call speed, weather, scope editor).

### Radio, handoff and chart
- Radio sound: static, squelch, people talking over each other.
- The patient report is one text box. Add times, mileage, crew and signatures, and a clock the chart can be checked against.
- Radio claims are still judged by keywords. No real local model has been tried on them.
- Handoff scored against what mattered for that patient, not what you happened to gather.
- The team never remarks on a rough bed move (written, but nothing triggers it).

### People and dialogue
- Talking to your partner from the cab can still get on-scene offers, like taking vitals on the way over.
- Callers who describe only what they could see, with different skill and panic levels. Dispatch text should not give away the diagnosis.
- Family and bystanders: their own personalities, two who disagree, the ability to fetch things.
- Partner repeats orders back, asks "say again?", and challenges a bad call.
- Better local AI dialogue. Never let it invent history or findings.
- A large library of prerecorded voice lines. Check the voices by ear.

### Scene safety and the crew
- Police when a scene is unsafe.
- More sharps than one syringe, eye protection that does something, follow-up after a needlestick.
- Darkness judged from the light actually on the patient.
- Jolts that restart bleeding or dislodge a tube. Nothing in the game produces a jolt yet.
- The game does not count which crew members have free hands during a move or an exam.
- Which way a patient visibly rolls is reasoned in the code, not yet seen on screen.

### Airway and menu follow-ups
- A real suction recording and a gag sound.
- A reopened menu needs two key presses to close, and reopens to the group, not the exact entry.
- A bag-mask with a bad seal or head position should matter more. Partner technique as a trait.

### Living city (later)
- Many emergency vehicles working background calls, weather, moving crossing gates, trains, freeway interchanges.
- Calls that follow population, time of day and place.
- Fire standby, smoke, hazards, rope and water rescue, mass casualty.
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
- Interpreter and language barrier, more lore and characters.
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
- itch.io upload: the build is about 740 MB in 7,500 files, over itch's web limits of 500 MB and 1,000 files, and the 3D button only shows with `?3d` on the address.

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
