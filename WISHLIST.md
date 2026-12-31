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

## Newest priority: make the first call work

Noted Dec 29 and not built or fixed. The problems below were reported on Dec 29 and have not
been rechecked since.

- A start menu button for the first call, so a player knows it is close to finished, with everything else labelled WIP.
- A full replay of the first call through to the chart, noting every problem.

Controls:
- Aiming slightly off the patient, holding Q offers only the bags.
- Closing that menu does not recapture the mouse.
- Releasing Q on nothing leaves the menu open.
- Walking and driving can stutter.
- "Partner drive to the hospital" shows before there is a patient.
- No on screen hint to click to look, or how to answer dispatch.

Menus:
- Loading takes about 40 seconds, and dispatch waits another 90.

Looks:
- About 36 frames per second at the station.
- Stretched trash bins look like white pillars in the front hall.
- Grass shows through the hall floor.
- Kit bags are plain boxes.
- The speed readout can show "-0 mph".
- The address says "(large home)".

## First: finish the move to 3D

Ahead of everything but the first call: every 2D element is replaced by 3D and then removed. What is still
2D is listed under "Still borrowed from the 2D game" below.

## Second: multiplayer

High priority, right after the move to 3D. Today two people on the same network can walk, open
doors and ride together, and the host drives and treats (`npm run coop-server`). What it takes,
in this order:

- A relay online, so two people can play from the hosted site with a room code (likely in your Cloudflare Worker).
- The partner can treat the patient, with one patient shared by both.
- The bags, monitor, cot and traffic match on both screens (patient position, care state, vitals and the call feed now do).
- Talking to each other: voices fade with distance and walls, like proximity chat in Lethal Company.
- A dispatcher and a field crew as two players in co-op.
- A player dispatcher who assigns real players, tracks them, takes their reports, calls mutual aid, names hospitals and sends alerts; several dispatchers and a supervisor.
- Several players per crew and several crews, fire, police and rescue seats, supervisors, commanders and field training officers, shared patient, gear, vehicles, traffic, incident, dispatch and radio.
- Instructor, student and observer roles, group exercises, recording and grading, private and public servers, persistent worlds.

## Already lined up

- **Important:** things in the game should have real and realistic dimensions.
- Test touch and frame rate on real devices (`?onscene` on the web address starts a call already on scene).

## 1. Quick wins

- CPR readout on the monitor once the pads are on, as on a real defibrillator: depth and rate, an optional metronome, and the time your hands were off the chest in the call review.
- Rough driving with a patient aboard, what is left: the monitor trace shakes and a blood pressure reading can fail.
- Key times in the call review (first breath, naloxone, first shock, 12-lead, scene time), each beside a target from the Northwood protocol file.
- Optional extras on a call that the review notices, like soft objectives in Ready or Not: bringing the medicine bottles, locking up, finding someone to look after a child or a pet.

## 2. Looks

- Vehicles, what is left of the realism pass: the Type III cab's fuel and temperature needles stay still (the game now has a fuel level, but the needle is not wired to it, and it has no coolant temperature).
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
- After one call is perfect, vary it further: scene variation now varies who else is there, which room, withheld history and update timing for 14 written cases; varying the patient and what they know clinically is still left.
- Save a 3D call in progress and resume it after a reload (dispatch shifts already do).
- A skills room: practice one hands-on procedure outside a call.
- A daily call that is the same for everyone, with a score to compare. Send a friend your grade and key times.
- Call notes on the cab computer that fill in as the caller says more while you drive, like the tablet briefing in Ready or Not.
- Prop or wedge doors so the cot gets through.

### Phone and iPad
- Lighter models and faster loading. Models are compressed at build time; storing geometry as integers would roughly halve them again (144 MB in a trial) but changes node transforms and vertex types that the outfit, burn, hair and shears code rely on. WebP textures download smaller but use the same graphics memory.
- Measure frame rate on a real phone and iPad.
- A graphic content option in settings, once the game shows enough blood or vomit for it to change anything.

### Calls and places
- Calls happen dynamically, and almost every one is unique.
- Every case now runs in 3D. Children are shown adult size.
- The pileup's back-seat passenger and second driver can be spoken to and looked over, but not treated or moved, and no second ambulance is drawn taking them.
- A real beach call: no road reaches Northwood Beach, so the jellyfish sting happens on a sand lot near the coast.
- The case builder still does not offer `neonatalSepsis`, which needs a newborn (the builder's youngest age is 1).
- Choking cannot be cleared in 3D (no back blows, thrusts or Magill forceps), so shifts do not draw the two choking calls at Larkspur Grill; Medical Education Mode runs them.

## 4. Everything else

### Procedures not in 3D yet
- Drugs by hand still to do (aspirin, nitroglycerin spray, the epinephrine auto-injector and intranasal naloxone are done): drawn-up epinephrine, albuterol nebulizer, oral glucose, then draw up and give, and fluids.
- Oral glucose by hand, on hold until choking is modeled. The plan: interaction circles, any order, no prompts.
  - Cap: twist it off or back on. Capped, nothing comes out.
  - Tube: squeeze it from the bottom, a little or all of it.
  - Mouth: put it in the cheek or on the tongue, or miss.
  - Patient: alert, they swallow it. Unresponsive, it sits there with no dose.
  - A second tube is ready if their sugar stays low.
  - One 15 g tube, only for someone who can swallow. Without engine work only a whole tube can count.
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
- Callers who describe only what they could see, with different skill and panic levels (caller roles now give a layperson, first-aid trained caller, nurse or off-duty medic with different calm and detail; full skill and panic levels are still left).
- How you say it counts: shouting or staying calm on the microphone changes how the patient and family respond.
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
- Easy porting: game mods and other platforms.

### Story mode (Zero-To-Hero) in 3D
- Chapter 1's calls in 3D have none of the old coaching cards or the more senior crew's scripted takeover line.
- The player walks from place to place instead of being teleported.
- Next in opening order: the diner collapse, the flyer and the first aid course as fully staged scenes.
- The heat stroke collapse: PATROL is only announced in text, nobody walks up; the drag moves the body without animating your hands or the patient.
- Story screens as 3D scenes in place of the 2D ones shown over the city.
- Story minigames as 3D (they play on the 2D boxes over the 3D rooms today). Chapter scenes still need staging: people sit, walk and hold what the line says, and their own faces and outfits rather than a draw from their name.
- Room realism, still to do: dress `campus_quad`, `hospital_bay`, `volunteer_rescue`, `station_dusk`, `patrol_station`, `crosswind`, `community_college`, `bikeshop` and `dispatch` with CC0 Poly Haven props (`polyhaven()` in `tools/blender/story_common.py`); model airway adjuncts in Blender and wire them into `airwayAdjuncts.js` (check PR 73 first); a Blender model for the stretcher mattress and straps; optimize the large room GLBs (dealership, apartment, dorm, station office are 14 to 18 MB).
- Some EMS and fire stations have their bay door against the building next door: turn or move them so the bay faces the street.
- The credit union's checking and savings are a separate ledger from the money you spend, so moving or saving there never changes what you can buy.

### Code cleanup
- Remove the third person view (later, when there is a chance).
- Move the rest of the 2D game loop out of `App.jsx`, so 3D and 2D share it.
- The walk-up and the generic call house work out the same body placement twice.
- Unused files to check and remove.
- Running two delegated code jobs at once can lose uncommitted changes (`tools/delegate`).

### Still borrowed from the 2D game (needed before 2D can be deleted)
- Story screens with no 3D scene of their own run the 2D game over the city: most minigames, the store, the week and town panels and the hub itself. No flat art of people or places shows there in 3D, but the maps, the blood pressure cuff minigame and the equipment pictures on a 2D call screen are still drawn flat.
- "Full controls" (K) on a picked Medical Education Mode case is the 2D game in a frame, and it owns the patient and steps the physiology.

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

### Open source and ready-made pieces (checked Dec 29, nothing added yet)

- Walking routes: `@babylonjs/addons` navigation (Apache 2.0) over `recast-navigation` (MIT, about 340 KB of WebAssembly). Would replace hand-written routes (`people/policeRoute.js`) as more call locations are built.
- Not worth adding: Rapier (Havok is already in), SUMO (traffic already uses its own car-following model; SUMO is EPL 2.0 and runs outside the browser), Valhalla and OSRM (built for real map data, Northwood is fictional), MapLibre (same reason), FDS and CFAST (too heavy to run live; the fire model already uses published figures), Colyseus (look again when dispatcher and field multiplayer starts).
- Ideas only: Resgrid (Apache 2.0) for unit, roster and mutual aid records. CrowdCAD (AGPL 3.0) and TicketsCAD (GPL 2.0): never copy their code.

### Physiology (all engine work)

Open to work on, later: after the move to 3D, multiplayer and the items in lists 1 to 3.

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

- Vehicles have crumple zones.

### World and physics
- Tipping and sliding: tall or top-heavy things fall over, and pushed things slide by their weight and the floor they are on.
- Vehicle weight: the ambulance already sends signs, banners, bins, news boxes and carts flying by their weight. Parked cars and posts still stop it like walls, hitting something costs it no damage or handling, knocked things can be walked through, and there is a brief stutter as each one comes loose.
- Structural damage: buildings, walls, floors, ceilings and roofs can crack, deform, collapse and create debris based on damage and load-bearing structure.
- Vehicles can collide with buildings, other vehicles, pedestrians and objects, with damage affecting vehicle handling and occupant injuries.
- Doors, windows, gates, furniture and other objects should be physically interactable, movable and destructible where appropriate.
- Objects can fall, tip, slide or become projectiles during collisions, explosions and structural failures.
- Water, smoke, fire and hazardous materials should interact with the physical environment rather than being visual effects only. Includes spills (chemical, fuel, biological), radiation, oxygen-poor and explosive air, hazardous dust, contaminated floodwater and falling debris.
- Buildings should have interiors that make physical sense, including connected rooms, doors, stairs, windows and accessible entry points.
- Elevators, escalators, automatic doors and other building systems that can affect emergency response. Also fire alarms, sprinklers, standpipes, smoke detectors, fire doors, emergency lighting and exits, ventilation and HVAC faults, gas and water leaks, locked or blocked ways, occupancy, access control, building emergency plans and security staff.
- Power outages that affect streetlights, traffic signals, building lighting, elevators and medical equipment. Also water, gas, sewer and phone failures, water main breaks, downed lines and poles, bridge and road collapse, hospital generators, repair and utility crews.
- Weather that affects patient exposure and scene safety (weather now changes during a shift, road grip settles, and traffic slows). Also floods, snow and ice build-up on the ground, strong wind, extreme heat and cold, lightning, dust storms, and the calls, fires, rescues, flight limits, outages and damage each brings.

### Fire and rescue
- Fire: spread room by room and from building to building (it now climbs floor to floor), wind that changes how it burns, and fires that break out during normal play. Kinds of fire: commercial, high-rise, warehouse, industrial, vehicle and electric vehicle, aircraft, rail, ship, wildland and interface, kitchen, chimney, attic, basement, tunnel and landfill.
- Heat exposure and toxic smoke inhalation that affect both patients and responders (smoke already cuts visibility). Physiology work.
- Firefighter PPE and SCBA with realistic air consumption, heat exposure and equipment limitations. Includes wildland gear, cylinder swaps, low-air and PASS alarms, thermal camera, radios and accountability tags, lights, halligan, axes, saws, forcible entry and hose tools, extinguishers.
- Search-and-rescue mechanics, including room searches, victim location, evacuation and carrying patients.
- Vehicle extrication with doors, windows, roofs and vehicle structures that can be cut or moved. Includes patients pinned or trapped. Includes stabilizing, chocks and cribbing, spreaders, cutters, rams and battery tools, glass, dash and pedals, rollovers, several trapped, electric and hybrid hazards, fuel leaks and fire, packaging, buses and trucks.
- Technical rescue incidents involving ropes, confined spaces, heights, machinery and unstable structures. Also water rescue, hazards, fire standby and mass casualty. Kinds: high and low angle, trench, collapse, machinery, elevator, escalator, tower, crane, mine, tunnel, cave, ice, flood, swiftwater, boat, shore, cliff, mountain and wilderness search with dogs. Gear: tripod, winches, rope and haul systems, harnesses, baskets, gas monitors, listening devices and search cameras, air supply, shoring and struts, lifting bags.
- Fireground command, staging areas, accountability and crew assignments. Includes hot, warm and cold zones, sectors, attack, search, vent, exposure and water supply crews, check-ins, evacuation and withdrawal signals, Mayday and rapid intervention, rehab, safety officer, command transfer and status boards.

### People and AI
- NPCs other than the caller remember previous interactions with the player too (partners, ED staff, patients seen again, neighbors).
- Civilians should also react by helping, panicking, interfering or refusing assistance (passers-by already watch, film, walk off and jump clear). Family and bystanders have their own personalities, can include two who disagree, and can fetch things. Also doing CPR and first aid, fetching AEDs, moving patients, refusing to leave, arguing, directing or blocking vehicles, creating hazards, becoming casualties and reporting what they saw, rightly or wrongly.
- NPCs should have individual schedules, jobs, homes, relationships and daily routines. Also personalities, first-aid knowledge, risk tolerance, trust in each service and responder, and recognizing familiar responders.
- Patients should have different personalities, communication abilities, pain tolerance, cooperation and levels of awareness.
- Patients can deteriorate, improve or develop complications while waiting for help, during treatment and during transport.
- Responders should have individual skill levels, experience, fatigue, stress and procedural competence. Also certifications and specialties, morale, friendships and disagreements, injury and illness, and mistakes.
- NPCs should be able to make mistakes, misunderstand instructions and communicate incomplete or inaccurate information.

### Dispatch center, still to do

**Next dispatch step:** let the cloud AI or local model help with caller and crew dialogue at the desk, and let crews call for aid and send dispatch more information on their own as things change (today they speak from fixed lines and ask only for a paramedic unit, an engine or police).

Your dispatch roadmap, in your priority order. Only what is not built is listed; the rest is under Dispatch in FEATURES.md. The aim: the dispatcher runs a whole emergency network, with several incidents, calls and radio traffic at once. Keep call-taking, incidents, resources, field operations and records as separate systems under the screen.

1. Core: merge and reopen incidents, spot duplicates, track which dispatcher holds one; automatic aid from neighbors, mutual aid that can be refused; move-ups and standby posts to keep coverage; jurisdictions and cross-boundary dispatch. Also pre-alerts, staging areas and incident sectors, and a backup dispatch center to move to.
2. Crews: ask to confirm an address, report hazards and extra patients, ask for ALS intercepts, special equipment, another transport unit or a new destination, miss or misunderstand a transmission; experienced, green, busy and difficult crews (differences in talk and workflow, not in medical skill). Units that never acknowledge or drop out mid-response.
2. Radio: several channels and switching, agency and mutual aid channels, unit-to-unit traffic, congestion, doubled and cut-off transmissions, dead zones, emergency traffic and Mayday, large-incident channel assignment. Also hospital and air medical channels, patches between agencies, emergency button, required acknowledgments, wrong unit numbers, interference, portable batteries, repeaters and outages, phonetic alphabet, recording and playback.
2. Callers: call priority on the lines, third-party and conflicting callers, language barriers, silent calls, wrong patient counts, business names, questions by incident type, scene safety instructions, patients getting worse mid-call during a shift (vomiting or a slipping tourniquet that you talk the caller through). Text-to-911 callers who can only type. Also callers who move, cannot speak or refuse to answer, false alarms, cancellations and calls that turn out to be something else, caller records and repeat callers, how much more to believe a caller (a friend, neighbor or coworker can now wrongly say no history, medicines or allergies).
2. Units: crew make-up and equipment that limit what a unit can do, fatigue and meal breaks, breakdowns, fuel and maintenance with out-of-service reasons (the air ambulance now has fuel, maintenance and weather reasons), status that disagrees with the board.
2. Map: coverage heatmaps for ambulance, engine and ALS, more map layers, accidents, construction and floods closing roads, school, stadium and event traffic, hotspots by neighborhood, hard-to-reach areas.
3. Workstation: resizable panels and layouts, incoming call queue order, incident and unit history and search, hospital and agency panels, drag and drop, make an incident from the map, keyboard shortcuts you can change, radio and alert sounds, notification priorities, dispatcher notes outside an incident, supervisor dashboard, workload meter. Reports: response times, calls by district and hour, unit use, missed and abandoned calls, shortages. Overlays for weather, hazards, closures, traffic and incident density.
3. Sound: voiced callers, fuller radio audio.
4. Play: shift length and start time, quiet and busy shifts, random major incidents and mass casualty, special events, multi-agency incident command, shift handover, performance grading (each call on its record, units and speed, and judgment), post-shift report and audit log, randomized staffing and fleets, supervisor over several dispatchers, scenario editor, multiplayer dispatch and field, AI crews that treat. Dispatcher fatigue and mistakes.

Stations (checked Dec 29):
- No station needs vehicles added for coverage: from a sample of homes, the nearest ambulance is at most about 4 minutes' drive in clear afternoon traffic, the nearest engine about 5. The fire training academy has none, and Fire Stations 51 and 60 have no engine.
- Not dispatchable yet: the lifeguard rescue boat and the two campus carts (units only drive roads), so the college first aid post is not on the board. The air ambulance now flies point to point from the air base.
- With every unit shown, labels overlap on the zoomed-out map.

- Play a desk call in 3D: the dispatcher's crews are all AI, and a 3D call makes its own incident (paged and worked over the radio there). `crews.claim` is the hook; nothing connects the desk to the 3D scene yet.
- Hear it: voiced callers and radio, and talking to the caller instead of typing.
- AI crews assess and transport but do not treat.
- The workstation on a phone or iPad, and a pass on a real graphics card and speakers.

### Emergency response systems
- Shared incident command across EMS, fire and police, with agencies able to request additional resources.
- Mutual aid between neighboring jurisdictions when local resources are unavailable.
- Units should have realistic staffing, equipment, availability, response priorities and station assignments.
- Hospitals should have changing capacity, staffing, specialty availability, diversion status and treatment capabilities. More hospitals to choose from, with real differences in capability and drive time. Includes beds and treatment spaces, staff and specialty teams (trauma, stroke, STEMI, pediatric, neonatal), OR, ICU, blood, imaging and lab, closures, boarding, ambulance offload delays, transfers and critical care transport. Receiving: activation requests, nurse and bay assignment, refusing the wrong destination, belongings, crew release. Differences in burn, neonatal and psychiatric care, hours, ambulance doors, helipads and diversion rules. (Live capacity, specialty acceptance, diversion, the receiving desk and crew release are built in dispatch and the 3D call; more hospitals, transfers and critical care transport, and wiring belongings into the call are still left.)
- Emergency vehicles should be able to become unavailable due to damage, maintenance, fuel or equipment shortages. Includes defect reports, fuel and refueling, service schedules, tires, breakdowns, battery, alternator and overheating, collision damage, cleaning and decontamination, spare rigs and towing. (Fuel burn, tire damage and the station walk-around and refuel are built; the rest is still left.)
- Dispatch should dynamically prioritize calls based on severity, available resources and location. Real stations, units and travel time, and other agencies arriving.
- Secondary incidents can develop from an existing emergency, such as traffic collisions caused by congestion around an incident.

### EMS realism
- Patient positioning should affect breathing, circulation, comfort and treatment effectiveness.
- Medical equipment should have functional limitations, battery life, consumables, faults and maintenance requirements. Monitor faults: poor waveform, misplaced leads, motion, skin tone.
- Treatment should have realistic delays, preparation steps, contraindications and possible complications.
- Patient movement should account for weight, body mechanics, number of rescuers, available space and obstacles. A move should refuse to count a partner who is busy or elsewhere as a second pair of hands. Includes two and four person lifts and carries, tight spaces, narrow doors, furniture, stairs, elevators, rough ground, snow, sand and mud, spinal precautions, attached equipment, fatigue, choosing the device, and getting patients out of cars, water, heights and damaged buildings.
- Communication barriers, hearing impairment, language differences and altered mental status should affect assessments and treatment. Includes an interpreter.
- A patient's medical history, medications, allergies and baseline function should influence the presentation and treatment of an emergency.

### Game systems
- A complete equipment inventory system, including restocking, missing supplies, expiration dates and equipment checks. Pack your own kit bags. Kits per person, vehicle and station, with inspection, calibration, faults, damage, loss, cleaning, recalls, compatibility, borrowing, buying and delivery. Station supply orders and storage.
- Station readiness checks: the truck walk-around and fuel fill before a shift, and the EMS Station 1 readiness board, are built. Still left: bay and locker assignments, station cleaning, repairs and day room activities.
- A persistent world where incidents, relationships, injuries and community events can have consequences across multiple shifts. Closed roads and damage that stay until repaired, injuries and fatigue that carry over, staff leaving or transferring, changing hospital load and call volume, neighborhoods recovering, news coverage, investigations, commendations and discipline, a kept response history.
- Player reputation should vary between patients, coworkers, supervisors, hospitals and the community.
- Players should be able to observe and learn from other professions before choosing a career path.
- Case challenges: a short curated set of cases on one complaint, such as chest pain.
- A scenario editor that lets players create incidents using locations, patients, injuries, personnel, equipment and environmental conditions. Covers building a custom call. Also bystanders, witnesses, vehicles, responders, weather, time, traffic, closures, fire, caller lines, escalation, objectives, hospitals and endings, with sharing, import and export, ratings, difficulty and random variations.
- Training scenarios should support instructor observation, playback, performance review and customized evaluation criteria. Also instructor voice and live control of patients, incidents and resources, skill, crew, dispatch, command, radio and paperwork assessments, grading criteria, history, repeats, comparisons and certificates.
- An observer mode allowing someone to watch an entire response without controlling a character.
- A spectator or instructor camera with free movement, replay controls and the ability to inspect events from different perspectives. Start with watching your own call back as body camera footage beside the review timeline, jumping to a moment and saving a clip. Later, see through each responder's body camera. Replay covers first and third person and the desk, unit movement, radio, patient state, equipment use, marked decisions, mistakes and delays, comments, export and sharing.

### My highest-priority additions
If I were choosing only five to add right now:

1. Structural physics and building destruction, since you're already moving toward structural physics.
2. Fire and smoke simulation, because it connects the environment, fire service, patient physiology and responder safety.
3. NPC behavior and memory, because it makes the city feel inhabited rather than populated by decorative characters.
4. Hospital simulation, because destination choice should have meaningful consequences beyond driving distance (live capacity, acceptance and diversion are built; the rest is still open).
5. Persistent multi-agency incidents, because this is what could make Proximate feel like a genuinely interconnected emergency-services simulator.

One architectural point I'd make explicit: the world simulation, medical simulation, and agency simulation should share the same underlying incident state. That way, a collapsing building can injure civilians, block roads, trigger fire and police responses, change ambulance access, and affect hospital demand without each system having to fake the others. The shared state is built (`src/incident/`: roads, units, casualties); each new system adds its own file in `src/incident/domains/`.
- Every Zero-To-Hero story screen now has a first-pass 3D room (`tools/blender/story_<id>.py`, `src/sim3d/life/storyScenes.js`). Chapter scenes use them. Still open: add detail and lighting, and shrink the heavy stocked scenes (grocery, library, lecture hall, 1 to 2.6 MB) for mobile. Every 3D asset should use real, realistic dimensions.

## Emergency services master list (added Dec 29)

From your longer list. Only what is not built and not already on a line above (additions to those lines are written into them). Grouped, not broken into one task per idea.

### Your order for this list
1. Station coverage (every station is now on the dispatch board; move-ups are open).
2. Incidents shared by several agencies.
3. Dispatcher and field player multiplayer.
4. Fireground operations.
5. Vehicle extrication.
6. Hospital operations.
7. Civilian first aid and AED retrieval.
8. Incident command.
9. Secondary incidents.
10. Police scene management.
11. Equipment and vehicle maintenance.
12. Search and technical rescue.
13. Persistent people.
14. Scenario editor.
15. Replay and instructor tools.

### EMS field work
- Scene: size-up (listen at the door and look through a window before going in), safe working areas, several crews with patients assigned between them, treatment areas, triage and tags in 3D (reassessment is built), transfer of care, leaving against advice, patient walking off, witness interviews, photos, belongings, exposure reporting, scene decontamination and gear left behind.
- Paperwork: medication, procedure and vital sign records in one chart, corrections, supervisor audits and quality review, matching the hospital chart, penalties for gaps, billing.
- End-of-life decisions: DNR and POLST forms and advance directives found on scene, obvious signs of death, stopping a resuscitation with medical control, telling the family.
- Consent: minors, guardians, power of attorney, implied consent, protective holds, a patient who cannot decide.
- Controlled medications: locked box, count at shift change, witnessed waste, seals, discrepancy report.
- Infection control: fever and cough flagged at dispatch, N95 and gown, disinfecting the rig and stretcher afterwards.
- Mandated reports: suspected neglect or violence, who must be told and what goes in the chart.
- Everyday low-acuity work: lift assists, nobody found, frequent callers, community paramedic home visits.
- After a call: hospital follow-up on what the patient turned out to have, a crew debrief and peer support after hard ones. Crew stress carries between shifts and eases with time off or support, as in Ready or Not; a partner who gets too worn down leaves.
- Protocol and drug cards you can open during a call or at the dispatch desk, only when you choose to.

### Fire suppression and apparatus
- Hoses you lay and couple: the dispatch controls now engage a pump, stretch and open a line and charge a hydrant, and fire crews put water on recorded fires. Still to do: length and coupling, friction loss, pressure, tender shuttles, pump panel and gauges, several lines, advancing up stairs and round things, kinks and damage, nozzles and flow.
- Tactics: interior and exterior attack, defensive work, protecting exposures, containment, overhaul, rekindle and fire watch.
- Apparatus you work: the engine, ladder, rescue, brush, tender, hazmat and airport roles, pump, hose, hydrant, aerial ladder and hazmat entry controls and station inspections and pump tests are built in the dispatch workstation. What is left: tank and hose stock, staffing and driver qualifications, outriggers, ground ladders, parking for access and fire conditions (the rescue boat and campus carts have no role).

### Police
- Patrol: districts and shift changes, vehicle checks, crashes and community policing are still to do. Dispatch patrol call types (welfare checks, suspicious activity, noise, domestic, missing person, alarm, theft, public assistance, crowds), traffic and pedestrian stops and the pursuit policy are built as modules; starting a stop and supervisor pursuit decisions have no UI buttons yet.
- Scene work: traffic diversion and roadblocks now close the block automatically in a dispatch shift at collisions, fires and reported road hazards. Still to do: perimeters, crowd and bystander control, witnesses, evidence, evacuation and shelter orders, ambulance escorts, access routes and reopening.
- Specialists: K9, traffic, motorcycle, air, marine, transit and airport units, search teams, crisis negotiation, tactical medical standby, bomb squad, custody transfers, hospital security, events.
- Gear: car computer, radios, body and dash cameras, cones, flares, barricades, signs, evidence kits, first aid and AEDs, scene lights.

### Hazardous materials
- Detection and identification (placards, data sheets, inventories), isolation and protective distances, zones, air and leak monitoring, containment, diking and absorbents.
- Decontaminating people and gear, PPE and breathing protection choice (the dispatch hazmat controls let the player don a suit, turn air on and off and enter or leave the hot zone), exposure tracking (health effects are physiology work), team deployment and command, rail, highway, tanker, warehouse, industrial and unknown substance incidents.

### Mass casualty, disasters and events
- Mass casualty: what is left after the dispatch major incident desk (collection, treatment and transport areas, START tags, patient tracking, hospital spread, ambulance staging, loading order, unified command, missing people and reunification, resource boards, objectives, demobilizing and after-action report): field hospitals, and field triage and automatic loading in the 3D scene.
- Big scenes: highway pileup, school bus, train and aircraft crashes, explosions, collapses, floods, storms, earthquakes, wildfire evacuation, stadium, port, tunnel and airport emergencies, chemical releases, wide outages.
- Emergency management: operations center and director, declarations and plans, evacuation orders and routes, shelters with staff and supplies, public alerts, damage assessment, restoring services, food and water, volunteers, state and federal help, long recovery.
- Public events: medical, fire and police cover for stadiums, concerts, festivals, sport, marathons, parades, demonstrations and campuses, first aid posts, crowd density and crush, evacuation, weather, cancellation.

### Air medical
- Air medical: the dispatch air ambulance now has a helicopter, pilot and crew, fuel and maintenance, weather limits and landing zones (pick, prepare, light, secure, talk down); the 3D call view does not show it, and AI air crews do not wait for a cleared landing zone. Still to do: fixed-wing aircraft, loading and handoff, transfers, helipads as separate modeled facilities, and staging.
- Air rescue, aerial search and aerial firefighting.

### City, traffic and driving
- Population: density by hour, weekends, seasons, events and tourists, commuter, school and work traffic, building occupancy, evacuations, gatherings, movement between districts.
- Roads: freeway traffic, highway patrol and crashes, congestion causing more crashes, lane closures, construction and detours, damage, flooding, fallen trees, debris, broken-down cars, tow trucks, dead signals, signal priority for sirens, rail emergencies, parking enforcement.
- Driving: what is left after load, wet, snow and ice grip, skids and tire and suspension damage: rollover, more driver behaviors (stopping in junctions, following the ambulance; pulling over and not noticing exist), backing with a spotter, parking at scenes and the bay, hospital entrance crowding, driver training and grading.

### Careers, management and community
- Careers: EMT, paramedic, firefighter, officer, police and dispatcher paths, specialist, instructor and field training qualifications, continuing education, expiry and renewal, exams and skill checks, hiring, transfers, probation, ranks, schedules, leave, shortages, discipline, commendations, retirement, personal and department reputation (Zero-To-Hero now has rank ladders, pay steps, teaching and precepting for five PATROL and EMS jobs).
- Management: build, upgrade and move stations, buy vehicles and gear, hire and assign people, shifts, budgets and running costs, coverage and specialist units, mutual aid and agency contracts, inspections, accreditation and policy.
- Community: CPR and first aid courses, public AEDs (map and upkeep), fire safety and school visits, smoke alarms, drills, health campaigns, complaints and feedback, recognition, news, social media and rumors, trust, public meetings, open houses.
- Other agencies: search and rescue, volunteer fire, private and hospital ambulance services, emergency management, public works, utilities, towing, roadside help, animal control, park rangers, lifeguards, marine rescue, airport, rail and transit, environmental and public health teams, shelters, coroner and mortuary.

### Settings and mods
- No new game modes: the current ones stay. Firefighting and police work are branches you take in Zero-To-Hero (see the two branch lists under Story).
- Settings: key and controller rebinding, wheel and pedals, several monitors and ultrawide, sliders for crowds, traffic, call rate, difficulty, realism, shortages and AI independence, radio and control options, custom HUD and desk, interiors, uniforms and gear layouts, colorblind modes, audio description, cloud saves and backups, exportable histories, offline play, department protocols and agency setups.
- Mods: vehicles and liveries, uniforms, gear, stations, buildings, maps, districts, hospitals, agencies, units, protocols, scenarios, caller lines, radio and sound packs, animations, people, careers and courses; a mod browser and manager with dependencies and compatibility, sharing and workshop, server mods, creator tools and docs.
- Photo mode (free camera, no overlay) and the game's own text in other languages.

### Games to study
- Flashing Lights (multi-agency co-op), 911 Operator and 112 Operator (calls, workload, resources), Rescue HQ (stations and budgets), Ambulance Life (patients, driving, career), Emergency Call 112 and Firefighting Simulator: The Squad (fireground), EMERGENCY 5 (incident command), Police Simulator (patrol), Contraband Police (inspections, evidence), Ready or Not (briefings, optional objectives, helmet cameras, door wedges), Lethal Company (proximity voice), REALITi and SimX (monitors, debrief, instructor control), Full Code (cases and debrief), Dispatch Simulator (desk grading).

## Realism in depth, area by area (added Dec 29)

Specific things to build so the game feels as close to real EMS as it can. Only what is not
built and not already named above. The priority lists at the top still decide what comes first;
nothing in this section is ordered. "(physiology, later)" marks engine work.

### Looking the patient over

- Count a pulse yourself by touch against your watch, at the wrist, neck, groin, upper arm and foot, with no number shown.
- Count breathing yourself by watching the chest rise.
- Feel skin temperature and moisture with the back of your hand.
- Score alertness and the Glasgow Coma Scale yourself from what the patient does when you speak, then pinch.
- Press the four parts of the belly: soft, guarded or rigid, with a flinch where it hurts.
- Press the chest wall, pelvis, spine and long bones for tenderness, grating and looseness.
- Check pulse, movement and feeling in hands and feet before and after splinting and moving.
- Look at the neck veins and windpipe position.
- Press a thumb into the shin or lower back to find swelling that keeps the dent.
- Check ears and nose after a blow to the head, and pupils for following your finger.
- Take sitting and standing vitals, with the patient able to get dizzy and need catching.
- Find the things real crews look for: medical ID bracelet, medicine patches, insulin pump, feeding tube, dialysis fistula, pacemaker scar, hearing aids, dentures.
- Smells reported as captions when you are close: alcohol, fruity breath, smoke, gas, urine.
- Time contractions by your watch and check for crowning during labor.
- Guess or ask body weight, and measure a child with a length tape.

### How patients act

- More positions people take on their own: knees drawn up, cradling an arm, curled on their side, refusing to lie flat.
- Short phrases between breaths when short of breath, more words as they improve.
- Flinching, groaning and pulling away when a hurt part is touched or moved.
- A fear of needles or masks that reassurance and explanation can get past.
- Asking "am I going to be okay?" and reacting to how you answer.
- Repeating the same question after a head injury.
- Pulling at the mask or wires, trying to stand, wandering off the cot.
- Private answers (drugs, pregnancy, injuries at home) only once others are out of the room.
- A story that changes on the second telling.
- Wanting to be covered when clothes are opened, and asking for a blanket or water.
- Refusing one treatment while accepting the rest.
- Sleepy patients who need waking again and again on the way in.

### Hands and procedures

- Spike a fluid bag, prime the line without bubbles, hang it, set the drip by watching drops, squeeze a pressure bag.
- Draw blood from a new IV line into tubes and label them.
- Intramuscular injection: pick needle length and site, pinch or stretch, push, dispose.
- Put a nebulizer together from its parts and hold or fit it.
- Oral glucose gel on a tongue blade into the cheek, only worth it if they can swallow.
- Flush an eye with saline through tubing while the lids are held open.
- Cool and dress a burn, remove rings and watches before swelling.
- Traction splint for a broken thigh, pelvic binder at the right height.
- Scoop stretcher, long board, head blocks, straps, vacuum mattress and vest-style extrication device.
- Sling and swathe, roll bandage, and a pressure dressing over a packed wound.
- Steady an object stuck in a wound without pulling it out.
- Wrap, bag and cool a severed part and label it with the time.
- Childbirth with the delivery kit: support the head, check the cord, dry and warm the baby, clamp and cut, deliver the placenta, score the newborn at one and five minutes.
- Fit a mechanical CPR device without long pauses.
- Cold packs or ice water cooling for heat stroke, warm blankets and heat packs for cold.
- Soft restraints under protocol, with circulation checks and a chart entry.
- Write the time on a tourniquet with a marker.
- Count compressions and breaths aloud with your partner when you share them.
- A shock while someone is still touching the patient has consequences.

### Medicines

- Read every vial: name, strength, expiry, cloudiness, with look-alike vials side by side.
- Snap an ampule, use a filter needle, draw the volume yourself, clear the air, label the syringe.
- Push speed matters: slow pushes, fast pushes with a flush.
- Work out doses from weight yourself, with a calculator or length tape if you choose to use one.
- Read the dose back with your partner before giving it, or skip it at your own risk.
- Ask when they last took the same medicine, and check their own bottles and pill organizer.
- Spilled, dropped and contaminated doses that have to be replaced from the box.

### Equipment behaving like equipment

- Electrodes and pads that will not stick to wet, hairy or sweaty skin until you dry or shave it.
- Cuff sizes that read wrong when the size is wrong.
- A glucose meter that reads falsely high on a sticky finger, and strips that run out.
- A finger probe that struggles with cold hands and nail polish.
- A suction canister that fills and tubing that kinks.
- Monitor self-test at shift start, and printer paper that runs out.
- Headlamp and flashlight for dark rooms and night roadsides.
- Kit bags with real pockets: you open the pocket a thing is in, and can arrange your own layout.
- Powered cot with its own battery, loading hook and safety catch; forget the catch and it drops.
- Cot shoulder harness and leg straps, a child restraint for the cot, a bariatric cot with a ramp.
- Packaging you tear open, caps you lose, and wrappers to clean up.

### The ambulance and driving

- Seat belts in the back; standing up to treat while moving throws you on hard turns.
- Anything not strapped down slides or flies under hard braking.
- Hands sway while working in a moving box, so a stick is harder unless you ask your partner to pull over.
- Drivers who notice the siren late because their music is on.
- Stopping at red lights before going through, even with lights and siren.
- Speed limits that still apply in part, with complaints and a supervisor talk for reckless driving.
- Turn signals, mirrors, a reversing camera and compartment doors left open.
- Shore power cord at the station that you unplug before pulling out.
- Status buttons on the cab computer: responding, on scene, transporting, at hospital, available.
- Parking to shield the patient on a road, wheels turned away, hi-vis vest on.
- Cleaning and restocking before you can clear the call.
- Heat and cooling in the patient box that the patient feels.

### Arriving and working the scene

- Knock and announce, wait for someone to open, use a lockbox code, or have fire force the door.
- A buzzer or gate code, and an elevator too small for the cot laid flat.
- House numbers that are hard to read at night, a porch light flashed to guide you, the wrong house.
- Pets that bark, get underfoot or need shutting in another room.
- Hazards to notice for yourself: gas smell, car running in a closed garage, downed wire, broken glass, someone smoking near oxygen, something unsafe in view.
- Keeping yourself between the patient and the way out when a scene turns tense, and backing out to wait.
- A loud television or music to turn off before you can hear breath sounds.
- Getting the patient out of rain, off hot pavement or off a cold floor.
- Holding up a sheet for privacy in public places.
- Clutter to clear and furniture to shift so the cot or chair has a path.
- A last look around for gear, sharps and the patient's keys, glasses and phone.

### Family, bystanders and the public

- Give a bystander a job: hold the light, meet the fire crew, hold a fluid bag, gather medicines.
- Someone asks to ride along; you decide, and they sit up front.
- Different grief after a death: silence, anger, crying, disbelief, and you stay or call someone for them.
- Neighbors and coworkers who add history the family did not know.
- A child watching who needs a calm word and an adult to stay with them.
- Someone who insists they are a nurse or doctor and wants to take over.
- A relative who wants a different hospital, or does not want them taken at all.

### Dispatch and radio

- Read the address back, ask for the cross street, apartment number and gate code, and catch mistakes.
- Calls from medical alert pendants, alarm companies, care homes and clinics, each talking differently.
- A caller who has to leave the patient to unlock the door or put the dog away.
- Choose for each call whether units go with lights and siren.
- A timer that flags a unit sitting too long in one status, and a welfare check for a quiet crew.
- Radio habits that are scored: wait for the tone, say who you are calling, keep it short, read back orders.

### Partners and other crews

- A partner who tires on compressions and asks to swap at the two minute mark.
- A spoken count before every lift and move, and a partner who waits for it.
- Fire crews who hold the head, lift, carry gear, force doors or take over compressions.
- Police or fire who got there first may have started CPR or given naloxone, and hand over what they did.
- Care home and clinic staff who hand you a transfer packet, sometimes with old or missing information.
- A partner with habits, moods and pet peeves who talks between calls.

### Moving and transporting

- Load the cot into its floor mount until it latches; an unlatched cot rolls.
- Choose who rides in the back and who drives.
- Gather wires, oxygen tubing and lines before a move so nothing snags.
- Curbs, gravel, grass and door sills that can stop or tip a rolling cot.
- Rechecks on the way are up to you; nothing reminds you, and the review shows the gaps.
- Bad lifting that strains your back and can take you off shift.

### The hospital

- A trauma or stroke team waiting: more people, more noise, one person who takes your report, or straight to the scanner.
- Fresh linen, a wiped cot and restock from the hospital supply room.
- An EMS room to sit, write the report and get a drink before clearing.

### Paperwork

- A monitor event log beside your own notes, with mismatched times pointed out after filing.
- Choose how to write the narrative, with no template forced on you.
- Record what you checked and did not find, not only what you found.
- Attach the printed heart tracing and a picture of the medicine bottles.
- Separate reports for a vehicle bump, lost or broken equipment and a complaint.
- An unfinished chart that follows you to the next call.

### City and time

- Homes and shops that keep hours: dark houses at night, crowded streets at school pickup.
- Night calls where people answer half asleep.
- Heat waves, cold snaps and storms that change which calls come in on a 3D shift.
- Seasons on trees, lawns and sidewalks.
- Road work and double parked cars that force you to park farther away and carry gear.

### Sound

- Breathing you can hear across the room (wheeze, stridor, gurgling), matched to the case.
- Voices that sound breathless, slurred, hoarse or faint.
- Gear sounds: cot wheels and latches, bag zippers, torn packets, the monitor printer, compartment doors.
- Neighbors, pipes and televisions heard through walls.
- Sirens that echo between tall buildings.
- The radio in an earpiece or out loud, so the patient and family can hear it.

### What you see

- Faces that show pain, fear, confusion and relief, with eyes that follow you.
- Tears, sweat that beads and runs, and color that returns as they improve.
- A side of the chest that does not rise when the case calls for it.
- Gloves that get bloody, clothes that get wet, dirty and creased.
- Limbs that hang and heads that loll when an unresponsive person is moved.
- Emergency lights flashing across walls and faces at night, headlights in rain.
- Rain drops and fog on the body camera lens, wipers on the windshield.
- People sitting, getting up and leaning on furniture without sliding or floating.

### Station life and career

- Off-going crew tells you what is broken or missing on the rig.
- Tones for each service that switch the station lights on and wake you from the bunk, and food left to go cold.
- Your own badge, stethoscope and shears, which you can forget or lose.
- A late call that keeps you past the end of your shift, with overtime on the pay stub.
- A supervisor who rides along to evaluate you.
- Skill sign-offs during probation before you may do some things alone.

### Story (Zero-To-Hero)

- Ride along as a student who watches and carries bags before you may touch a patient.
- Practice vitals on classmates, who have their own numbers.
- Practical exam stations with an examiner who says nothing and marks you.
- A call to someone you know from class, work or your street.
- Friends and family who text about your shift and notice when you are worn out.

### Zero-To-Hero branch: firefighting

The story already lists the fire career steps (EMT, physical test, academy, probation, Firefighter I)
and a volunteer fire job. What would make the branch playable, using the fire lists above on calls:

- The physical ability test played in your gear: stair climb, hose drag, ladder, dummy carry.
- Academy days as scenes: classroom, drill yard, written quizzes and skill stations you must pass.
- Put on turnout gear and breathing apparatus by hand against the clock, with a mask seal check.
- Drills before real fires: throw a ladder, tie knots, stretch and reload hose, search a smoke filled training building.
- A live burn with an instructor beside you.
- Volunteer nights first: the pager goes off at home and you drive in to catch the engine.
- Probation: station chores, being quizzed on where every tool sits on the engine, and an officer who signs off skills.
- A riding seat on the engine or ladder with its own job on each call.
- Cleaning gear and washing off soot after a fire, and what happens if you skip it.
- Moving up: driver and pump operator, fire medic, then officer, each with its own test.

### Zero-To-Hero branch: police

Nothing of a police career is in the story yet.

- Apply: written test, fitness test, background interview that looks at choices you made earlier in the story.
- Academy days as scenes: law and report classes, driving course, radio codes, first aid, scenario practice.
- Field training with a senior officer who grades each shift.
- Patrol shifts that reuse the Northwood streets: welfare checks, noise complaints, traffic stops, crashes, lost children.
- Calm talk comes first, and any use of force is reviewed afterward.
- Reports written from what you actually saw, checked against your body camera.
- Days in court where your report and camera footage are questioned.
- First aid on scene before EMS arrives, then handing over to the crew you used to work on.
- Moving up: traffic, K9, detective or tactical medic, each with its own requirements.

### Review and learning

- A graph of the patient's vital signs over the call with your actions marked on it.
- After the call, switch between what you measured and what was really happening.
- Two runs of the same case side by side.
- Your own trends: IV success, compression quality, scene times, missed questions.
- Study questions from the question bank suggested after a call on that topic.

### Sharing and videos

- A short code that gives a friend the exact same call: the `?case=` code now pins the case and its variation (who else is there, withheld history, update timing), but not patient name and body, place, time or weather, and there is no in-game copy or entry yet.
- Export a clip in tall video format with captions, for short videos.

### Comfort and access

- Captions that name who is speaking and point toward off screen sounds.
- An option to caption heard findings for players who cannot hear them.
- Hold or toggle for every held key, and a one handed layout.

### Body changes (physiology, later)

- Calm talk and reassurance that lower an anxious patient's heart rate (physiology, later).
- A cold floor, wet clothes and rain that cool the patient, and blankets that help (physiology, later).
- Pain from rough moves and bumps that shows in the vital signs (physiology, later).
- Age that changes normal vital signs and how fast someone worsens (physiology, later).
- Days of poor eating and drinking that show as dehydration and low sugar (physiology, later).
