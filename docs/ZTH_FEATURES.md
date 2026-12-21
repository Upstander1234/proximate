# Zero-To-Hero (ZTH) feature list

Zero-To-Hero is the life-sim campaign in `src/campaign/`. This list is derived from the code: the content packs in `src/campaign/content/`, the hub and map components, `life.js`, `transport.js`, and the `verifyPack_*.mjs` suites in `src/scripts/`. Counts are item counts from the registered packs (`content/index.js` `PACKS`).

## Overview

- The player lives an open week in the town of Northwood, one hour at a time, and works toward EMS certification and a career. Shifts and calls run through the main simulator; everything between calls is the life sim.
- `life.js` is the core loop. Content is added through packs: each file in `content/` default-exports `{ id, locations, geo, activities, jobs, events, hooks, status, panels }` and `life.js` merges them at load (`mergeContentPacks`). A pack never edits `life.js` or `LifeHub.jsx`.
- 27 packs are registered in `PACKS`. Combined with the base game tables, the hub shows places on a town map, activities per place, a phone, and status chips.
- Pack state lives under `g.life.<packId>` and must default safely for old saves. Randomness goes only through the `rng` argument.

## Core systems (life.js, transport.js, core files)

**Calendar and clock**
- Days run Monday to Sunday; 4 seasons (Spring, Summer, Fall, Winter) of 28 days, a 112-day year. `dateText` prints "Weekday, Season N, Year N". The opening day is day 57; the player starts at 07:00 at home, age 18.
- Time passes through `advance(g, hours, { asleep, noDrain, rng })`. `wait`, `doActivity`, `travel`, shifts and classes all go through it.

**Needs and effects**
- Satiety (drops 4 per hour), mood (drifts 0.8 per hour), fatigue (rises 2 per hour awake; energy is 100 minus fatigue), money, debt, stamina (slow, how much work you can take), burnout (slow, 0 to 100, labelled Fresh, Stretched, Worn down, Burnt out), work streak, knowledge and other stats with a soft cap of 25 and a hard cap of 50 (`statGain`).
- Activities declare `needs` (for example `energy`) and `effects`; `applyEffects` lands them after the clock moves. Optional `block(g)` and `run(g, rng)` hooks per pack activity; `cooldownDays`, `substance`, `reputation`, `social` fields exist.
- Clothing affects fatigue per hour (comfort, cold, wrong season) and mood (dirty outfit); worn clothes pick up dirt. Closet, laundry, thrift, mall and online shopping (`clothing.js`, `ClothesPanels.jsx`).
- Difficulty scales some rates (for example fatigue drain) through the `difficulty` pack and `DifficultyPick.jsx`.

**Life paths (chosen before the save starts)**
- Go to Northwood University: classes Monday to Friday 09:00 to 12:00 at the lecture halls, $120 a week tuition (unpaid goes on a student loan), campus PATROL available.
- Go to community college: classes Tuesday and Thursday 18:00 to 21:00, $45 a week, $300 start money, volunteer rescue available.
- Skip college and start working: no classes, no tuition, $500 start money, find your first job.
- Class attendance tracks attended, missed and academic standing (starts at 70).

**Money and rent**
- Rent is $150 a week, due Sunday night; `rentLate` and `debt` accumulate. Weekly tuition, insurance and transport costs are charged in the weekly step.

**Base locations (before packs)**
- Apartment, PATROL Station, University Library, Rec Center, Corner Diner, Riverside Park, Northwood Arena, County Dispatch Center, Northwood General, Crosswind Transport Base, University lecture halls, Northwood Community College, Northwood Volunteer Rescue, Second Chance Thrift, Northwood Commons, Northwood County Courthouse, Northside Coffee Co., Valley Market, The Copper Lantern, Northwood Motors, Riverside Cycles.
- Each location has open hours (`isOpen`) and optional access gates (`canVisit`, `visibleLocations`).

**Base activities** include Get dressed, Do laundry, Shop for clothes online, Browse the racks (thrift), Shop for clothes (mall), Sleep until morning (wakes at 07:00), Nap, Cook and eat (uses the pantry), Read your EMS textbook, plus per-location activities.

**Jobs**
- Base jobs: PATROL volunteer, Volunteer rescue member, Ambulance fleet porter, CPR instructor aide, Event medic, 911 call-taker trainee, ED technician, IFT EMT, Barista, Night stocker, Lifeguard, Peer tutor, Barback.
- A job has a location, weekday schedule, start hour, length, pay, uniform, difficulty, a certification requirement, an optional drug test, and either a call list or a paged shift. `applyJob`, `quitJob`, `readiness`, `applyBlock`. A shift can be started up to 1 hour late (grace).
- Paged shifts (`startPagedShift`, `waitForCall`, `nextPage`, `settleShiftIfOver`) run calls through the main simulator; `finishLifeCall` records correct, died and call hours. `declineCall` exists. `TURNOVER` sets per-job turnover probability (for example ift 0.75, volunteerRescue 0.5, eventMedic 0.25).
- `finishCallShift` and `workShift` handle shifts that do not run simulator calls.

**Courses and certifications** (`COURSES`, `enrollCourse`, `attendCourse`, `courseBlock`)
- First Aid and CPR (one Saturday, $60), EMR ($450), EMT ($1100), AEMT ($1400, needs 20 calls run), Paramedic program ($6000, two seasons at Northwood General, needs EMT, a reputation of 15 and 84 days worked). Each course has weekday sessions, a pass score and prerequisites. Certifications: First Aid and CPR card, EMR, EMT, AEMT, Paramedic.

**Transport** (`transport.js`)
- Four modes per trip: walk (5 km/h, free), bus (20 km/h plus wait and stop walk, $2 fare, runs 06:00 to 23:00, bus pass), bike (owned bike, lock time, adds fatigue and fitness, winter slowdown) and car (32 km/h plus parking search and walk).
- `roadKm(a, b)` is the Manhattan grid distance between two places times 0.9, minimum 0.3 km. `modesFor` returns hours, cost, availability and a reason; `bestMode` picks the fastest available.
- Vehicles: Used commuter bike, New hybrid bike, E-bike, 2009 hatchback, Used sedan, New compact; gas per km, breakdown chance per trip, weekly insurance. Buy, finance and sell (`buyVehicle`, `sellVehicle`); bus pass and campus permit (`buyBusPass`, `buyCampusPermit`).
- Parking kinds: free lot, campus permit, campus visitor, meter, garage, event lot ($20). Risky parking skips payment with a per-hour ticket chance ($45 ticket); `payTickets`. Suspended license blocks driving.
- Night trips use night segments (20:00 to 06:00) for risk. `tripOutcome` can produce a breakdown.

**Story events** (`storyEvents.js`, `events/`)
- Event files merged into one table: home, town, diner, campus, patrol, rescue, work, school, cast arcs, romance, seasons, life, calls, arcs, community, crew, friends, emergencies, moments, levels, plus background art mapping (`backdrops.js`). The `E()` DSL is in `events/dsl.js`.
- Interrupting events play as soon as due (arrival, the opening scene, crises); chapter files (`prologue.js`, `chapter1.js` through `chapter9_10.js`) hold the campaign chapters.

## Content packs

Each pack below lists what its default export contains. "Hooks" are the lifecycle functions it registers (`hour`, `day`, `week`, `callDone`, `shiftDone`). Packs with no `locations` use existing places.

### addiction
- Locations: Rehabilitation Center, Casino.
- Activities: Use alcohol (substance "alcohol", at the bar); Gamble at casino (3 h, 7-day cooldown).
- Status chips: Craving, In recovery 30 days, Gambling debt (read from `g.life.addiction`).
- Test: `verifyPack_addiction.mjs`.

### altcareers
- Locations (11): Offshore Platform Alpha; Northwood Stadium; Pine Ridge Ski Area; County Wildland Cache; Northwood Industrial Park; Northwood Cruise Terminal; County Jail; Northwood Elementary; County SWAT Base; County Air Medical Base; County EMS Headquarters.
- Activities: Offshore survival (HUET); Wilderness First Responder; Wilderness EMT upgrade; Tactical EMS; Flight medic selection.
- Jobs (14): Offshore oil rig medic, Sports event medic, Ski patrol medic, Wildland fire medic, Industrial site medic, Cruise ship medic, Corrections medic, School nurse aide, SWAT medic, Flight medic, Critical care transport medic, EMS operations manager, Public information officer, Union representative.
- Events (28), two or more per career: ac_offshore_emergency, ac_offshore_isolation, ac_sports_heat, ac_sports_cardiac, ac_ski_treeWell, ac_ski_seasonEnd, ac_wildland_fireline, ac_wildland_smoke, ac_site_fall, ac_site_near_miss, ac_cruise_isolation, ac_cruise_norovirus, ac_corrections_cell, ac_corrections_contraband, ac_school_fever, ac_school_playground, ac_swat_callout, ac_swat_breach, ac_flight_weather, ac_flight_deteriorate, ac_cct_transfer, ac_cct_drip, ac_admin_budget, ac_admin_contract, ac_pio_story, ac_pio_social, ac_union_grievance, ac_union_shift.
- Notable: the offshore career (`g.life.altcareers.career === "offshore"`) unlocks the Offshore platform tab in the hub.
- Test: `verifyPack_altcareers.mjs`.

### business
- Location: Northwood Business Center.
- Activities (17): Start a business (restaurant, retail store, transport company, medical transport, consulting); Run the business; Hire a staff member; Fire a staff member; Adjust prices; Apply for a commercial loan; Open a second location; Request the state EMS contract; Skip a vehicle check; Sell the business; Transfer the business; Close the business; File for business bankruptcy.
- Test: `verifyPack_business.mjs`.

### campus
- Locations (17): Lecture Hall A, Lecture Hall B, Science Building, Student Union, Administration Building, Student Health Center, Counseling Center, Financial Aid Office, North Dormitory, South Dormitory, Greek Row, Off Campus Apartments, The College Tap, Tailgate Lot, Fraternity House, Sorority House, Campus Recreation Center.
- Activities (62): 33 "Enroll:" course entries (General Biology I and II, General Chemistry I and II, Organic Chemistry I and II, Human Anatomy, Human Physiology, College Algebra, Calculus I, Statistics for Health Sciences, Introduction to Psychology, Abnormal Psychology, Introduction to Sociology, College Composition, Technical Writing, EMS Systems and Operations, Medical Terminology, Trauma Assessment, Cardiac Emergencies, Critical Care Transport, Pharmacology Basics, Pathophysiology, Medical Ethics, Public Health Foundations, Nutrition for Health, Exercise Physiology, Elementary Spanish I and II, Public Speaking, World History to 1500, Principles of Microeconomics); Drop a course; Browse course catalog; Meet with academic advisor; Attend lecture; Study alone; Join study group; Attend office hours; Cheat on an exam; Request dorm change; Move off campus; Buy groceries for the week; Visit student health center; Attend counseling session; Visit career center; Visit financial aid office; Greek life (Attend rush events, Accept a bid, Pay chapter dues, Attend pledge event, Complete initiation, Report hazing, Participate in philanthropy, Attend chapter party); Go to a dorm party; Go to a house party; Tailgate before the game; Attend a formal; Join a student club; Play intramural sports; Run for student government.
- Events (12): campus_alcohol_poisoning, campus_sexual_consent_workshop, campus_campus_police_warning, campus_hazing_choice, campus_grade_posted, campus_academic_probation, campus_deans_list, campus_internship_offer, campus_transfer_option, campus_drop_out, campus_roommate_conflict, campus_ra_inspection.
- Test: `verifyPack_campus.mjs`.

### civic
- Locations (5): DMV office, Court house, Polling place, Notary public, Immigration clinic.
- Activities (17): Renew driver's license; Renew state ID; Renew passport; Renew vehicle registration; Replace Social Security card; Run background check; File tax return; Jury duty summons; Pay property tax; Register to vote; Vote in local election; File auto insurance claim; File renters insurance claim; File health insurance claim; Check visa status; Renew work authorization; Apply for citizenship.
- Test: `verifyPack_civic.mjs`.

### clinical
- Locations (9): ED Tech Workroom, CNA Training Room, Scribe Workstation, Ski Patrol Hut, Park Ranger Station, Camp Medic Cabin, Fire Explorer Classroom, Volunteer Fire Bay, Career Counseling Center.
- Activities (12): CNA Training Program; Take CNA Certification Exam; Plan a Career Path; Complete a Career Step; ACLS Course; PALS Course; PHTLS Course; CPR Instructor Course; Hazmat Awareness Course; ICS 100 Course; ICS 200 Course; Renew Expired Certification.
- Jobs (7): Certified Nursing Assistant, Medical Scribe, Ski Patrol, Park Ranger EMR, Summer Camp Medic, Fire Explorer, Volunteer Firefighter.
- Events (10): clinical_needlestick (with followup and resolution), clinical_patient_assault (with comp resolution), clinical_failed_exam, clinical_unpaid_placement, clinical_flight_ridealong, clinical_flight_hours, clinical_career_path_nursing.
- Notable: certifications expire and can be renewed.
- Test: `verifyPack_clinical.mjs`.

### dating
- Locations: Red Light District Block, Neon Club, Northwood Sexual Health Clinic.
- Activities (23): Add photos to your dating profile; Write an honest bio; Embellish your bio; Swipe on dating apps; Message a match; Run a background check on a match; Coffee date; Dinner date; Walk date; Casual encounter; Casual encounter without protection; Group encounter; Encounter with a coworker; Walk the Red Light block; Go to Neon Club; Sex work; Bartender shift; Dancer shift; Security shift; Post content publicly; Post content for subscribers only; Make your content public; Make your content private.
- Events (11): ghosted, catfishDiscovered, sextortionScam, stiScare, pregnancyScare, exReturns, rumorSpreading, policeSting, robberyNight, contentLeak, coercionPressure.
- Notable: consequence-driven (health scares, scams, legal risk, reputation); the Dating phone app is the entry point.
- Test: `verifyPack_dating.mjs`.

### difficulty
- No locations, activities or events. Provides the difficulty scale used by `life.js` (`scale(g, "fatigueDrain")` and similar multipliers) and the picker in `DifficultyPick.jsx`.
- Test: `verifyPack_difficulty.mjs`.

### digital
- Activities (10): Manage phone apps; Post to social media; Order something online; Review a suspicious message; Recover an online account; Enroll in an online class; Take a remote certification exam; Use your computer for work; Work on a computer hobby; Review your digital footprint.
- Exports `APP_CATALOG` (single source for phone app name and storage) and hardware tiers (basic computer, upgraded computer with more storage). Phone storage limit enforced on installs. Hooks: hour, day, week.
- Test: `verifyPack_digital.mjs`.

### economy
- Activities (4): Attend today's public event; Market produce sale; Clinic aide applications open; A crew member invites you to dinner.
- Events: economy-public-event, economy-dark-walk.
- Panel: `news` (daily town news). Hooks: day, week, shiftDone.
- Test: `verifyPack_economy.mjs`.

### education
- Location: Northwood student center.
- Activities (6): Register for a semester; Attend a semester class; Study for class; Attend a student club; Complete an EMS internship shift; Work on your capstone.
- Events (4): education_scholarship, education_study_abroad, education_honor_board, education_family.
- Test: `verifyPack_education.mjs`.

### fertility
- Locations: Northwood Family Planning Clinic, Northwood Fertility Center, Heartland Adoption Services.
- Activities (20): Contraception consultation; Start contraception; Stop contraception; Fertility testing; IVF cycle; IUI cycle; Donor egg or sperm consultation; Surrogacy consultation; Adoption consultation; Couples counseling for fertility stress; Prenatal visit; Start maternity leave; Return from maternity leave; Set fertility treatment savings goal; Contribute to fertility savings; Finance treatment cycle; Skip prenatal visits; Work a high-risk shift while pregnant; Conceal pregnancy from employer; Fall for a fertility clinic scam.
- Events (6): pregnancy_positive, miscarriage, financial_strain_treatment, employer_reaction_pregnancy, family_reaction_pregnancy, birth_outcome.
- Test: `verifyPack_fertility.mjs`.

### finance
- Location: Northwood Credit Union.
- Activities (9): Visit the credit union; Open a savings account; Set auto-sweep percentage; Transfer between accounts; Apply for a mortgage; Cancel a subscription; Take a payday loan; Gamble at the casino; Set a financial goal.
- Events (10): fin_monthly_statement, fin_forgotten_subscription, fin_car_repair, fin_dental_emergency, fin_er_visit, fin_phone_broken, fin_goal_reached, fin_payday_rollover, fin_collections_notice, fin_credit_improved.
- Panel: `bank` (also the Bank phone app).
- Test: `verifyPack_finance.mjs`.

### friends
- Locations: Friend's house, Community hall, Local shop.
- Activities (15): Call your family; Hang out with friends; Do clean chore; Resolve dishes fight; Pay rent; Check in on hot roommate; Attend gathering; Buy birthday gift; Sibling in trouble; Parent health scare; Lie to a friend; Steal from roommate; Throw wild party; Ghost family call; Check status chips.
- Test: `verifyPack_friends.mjs`.

### health
- Locations (8): Northwood Primary Care, Northwood Urgent Care, Northwood General Emergency Department, Northwood Specialty Clinic, Northwood Community Pharmacy, Northwood Counseling Center, Northwood Dental Clinic, Northwood Vision Clinic.
- Activities (18): Get a physical checkup; Get a dental checkup; Get a vision checkup; Get a vaccine checkup; Visit urgent care; Visit specialist care; Visit pharmacy care; Start asthma care; Start diabetes care; Start back pain care; Start anxiety care; Receive emergency care; Discuss serious illness care; Review health insurance; Request therapy; Attend therapy; Attend physical therapy; Follow chronic care plan.
- Event: health_serious_illness. Hooks: day, week. Emergency and urgent care are allowed through `blockedReason` when the player is unwell.
- Test: `verifyPack_health.mjs`.

### home
- Locations (14): Seaside Cove, Pine Ridge Cabin, Metro Center, Home Town, County Animal Shelter, University Dorm, Rented Room, Studio Apartment, One Bedroom Apartment, Town Vet Clinic, Paws and Claws, Spin Cycle Laundromat, Northwood Hardware, SafeHarbor Insurance.
- Activities (23): Weekend trip to the beach, mountains, city, or hometown; Take a week of vacation; Adopt a dog; Adopt a cat; Adopt a small pet; Care for your pet; Vet checkup; Buy pet food and supplies; Hire a pet sitter for your shift; Move into a dorm, rented room, studio apartment or one bedroom apartment; Renew your lease; Do chores and cleaning; Do laundry; Fix a broken appliance; Buy renters insurance; Request time off from work; Spend rent money on a trip instead.
- Events (21): pet_aging, pet_loss, pet_aftermath, pet_welfare_visit, landlord_dispute_repair, landlord_dispute_noise, break_in, car_break_in, noisy_neighbors, good_neighbor, pests, appliance_breaks, appliance_broken_state, eviction_warning, couch_surfing, damage_rental, travel_lost_luggage, travel_bystander_medical, travel_tourist_scam, travel_clear_event, family_tension.
- Test: `verifyPack_home.mjs`.

### identity
- Activities (17): Study with a plan; Catch up with someone; Help a new volunteer; Practice an interview; Practice speaking to a group; Lead a short briefing; Put off a difficult task; Think through a difficult event; Have an honest conversation; Take credit for the team's work; Work toward a personal goal; Set aside a personal goal; Show up for someone; Cancel a commitment; Give time to help someone; Keep your time to yourself; Ask about a ride along.
- Events (6): identity_reflection_introversion, _conscientiousness, _impulsiveness, _agreeableness, _neuroticism, and identity_call_memory.
- Notable: personality traits are shaped by the player's choices and read back in reflection events.
- Test: `verifyPack_identity.mjs`.

### legacy
- Locations: Family Court, Sunrise Senior Living, Northwood Community Center, Heritage Park.
- Activities (6): Try for a child; Spend time with your child; Care for elderly parent; Write or update your will; Host a family reunion; Start adoption process.
- Events (7): legacy_tantrum, legacy_school_call, legacy_parent_fall, legacy_inheritance_dispute, legacy_teen_rebellion, legacy_first_steps, legacy_graduation.
- Test: `verifyPack_legacy.mjs`.

### lifestyle
- Locations (6): Juniper Noodle House, Rosa's Taqueria, Maple Street Deli, Saffron Corner, Lucky Star Taco Truck, Northwood Cinema.
- Activities (40): food preferences (regular and vegetarian, each for Mexican, East Asian, South Asian and American); Stock the kitchen; Cook a meal; Eat leftovers; Eat at each of the five restaurants; fitness (Run the river loop, Cycle the riverside path, Swim laps, Follow a yoga session, Lift weights); hobbies (Practice gaming, photography, music, reading, art; Buy a hobby kit); entertainment (See a movie, Watch a streaming episode, Attend a concert, Watch the game at the sports bar); purchases (Upgrade your phone, Buy a study laptop, Buy a home decoration, Buy work clothes, Browse electronics, Buy an energy drink); Eat after a rough call; Scroll through your phone; Study with your laptop.
- Events (3): lifestyle_shift_sleep, lifestyle_station_vending, lifestyle_hobby_photo.
- Test: `verifyPack_lifestyle.mjs`.

### neighbors
- Location: Your building's hallway. State: block goodwill, a complaint ladder (note, landlord warning, formal notice, eviction track), gossip.
- Activities (10): Introduce yourself; Leave a welcome note and baked goods; Apologize and agree on quiet hours; Help a neighbor carry groceries; Host a loud get-together; four favors (a ride, a small loan, pet watching, an apartment reference) gated by goodwill; Sign the neighbors' petition.
- Notable: thin walls cost sleep nightly; your own noise and late rent add complaint strikes; gossip (exported `gossip(g, fact, tone)` for other packs) reaches the block after two days and moves goodwill once.
- Test: `verifyPack_neighbors.mjs`.

### property
- Location: Northwood Realty. One owned home with a mortgage (amortized weekly), condition, age, tenant, alarm, insurance and renovations.
- Activities (9): Buy a starter home; Sell your home; Screen a tenant; Rent to the first applicant; Pay for a pending repair; Renovate the kitchen (with or without a permit); Install an alarm and good locks; Buy homeowner's insurance.
- Notable: weekly mortgage, utilities, rent, maintenance failures that rise with age, burglaries cut by an alarm, storms paid or denied by insurance, outages that block work, foreclosure after three missed payments.
- Test: `verifyPack_property.mjs`.

### arcs
- No locations; arcs unlock at home by trigger. Shared tracks: integrity and obligation.
- Six arcs: a mentor's legacy (defend, expose, inherit); a scholarship with strings (accept, bargain, refuse, repay the favor); a stranger's claim (investigate, confront, ignore, settle); an eviction countdown (side job, family help once, payday trap, pay arrears); a small business (start, expand, partner, rest, with exhaustion and skimming); a pledge (join, keep, report, drop out, with notoriety).
- Test: `verifyPack_arcs.mjs`.

### newems
- No locations. Exports `nremtState(g)`.
- Activities (27): NREMT study, refresher, cognitive exam (adaptive, fees, wait periods, six attempts) and psychomotor exam; license renewal, reciprocity, protocol study; applying with or without disclosing counseling history; fear exposure and avoidance, peer support, therapy; partner choices (talk, swap, endure, report a safety issue); gym plan, stair chair drill, boots, overtime, decompressing, challenge coins, Ricky Rescue behavior; career planning, prerequisites and program application.
- Notable: expiring license and working on an expired card, regional hiring saturation, fear that can freeze you on calls, a first death, injuries with workers' compensation, compassion fatigue, strain on friends and family closeness.
- Test: `verifyPack_newems.mjs`.

### misconduct
- Registered in `PACKS`.
- Location: Administration Office.
- Activities (12): Skip the rig check; Skip the shave protocol; Falsify a report; Sleep on shift; Nap in the rig; Pocket a vial; Take supplies home; Run the siren in traffic; Post confidential details; Accept a patient gift; Drive after drinking; Come clean to your supervisor.
- Notable: consequences flow through the conduct state shown in the hub schedule panel (fines, court date, warrant, bans, failed drug tests).
- Test: `verifyPack_misconduct.mjs`.

### nonclinical
- Activities (9): Dispatch fundamentals course; Pharmacy technician course; Phlebotomy course; De-escalation workshop; Run a medical transport trip; Run a wheelchair van trip; Drive a rideshare block; Drive a delivery block; Service the work vehicle.
- Jobs (15, `ems: false`): Hospital EVS attendant, NEMT driver, Wheelchair van driver, Hospital patient transporter, Hospital security officer, Arena security guard, Event standby staff, Arena concession worker, Dispatcher trainee, Ambulance billing clerk, Medical records clerk, Pharmacy technician, Phlebotomist, Rideshare driver, Delivery driver.
- Events (19): one per job (nc_hospitalEvs, nc_nemtDriver, nc_wheelchairVanDriver, nc_patientTransporter, nc_hospitalSecurity, nc_venueSecurity, nc_eventStandby, nc_concessionWorker, nc_dispatcherTrainee, nc_callTaker, nc_ambulanceBilling, nc_medicalRecords, nc_pharmacyTech, nc_phlebotomist, nc_rideshareDriver, nc_deliveryDriver) plus nc_patientTransporter_nurse, nc_eventStandby_crew, nc_nemtDriver_patient.
- Test: `verifyPack_nonclinical.mjs`.

### phone
- Activities (5): Check your phone; Doomscroll; Leave someone on read; Text your ex; Handle a family obligation.
- Test: `verifyPack_phone.mjs`; UI test `verifyPhoneUI.mjs`.

### romance
- Activities (14): Meet someone over dinner; Try a dating app; Talk after a park walk; Talk after a shift; Date at neighborhood restaurant; Date at park walk; Date at movie night; Date at game night; Talk about the future; End the relationship; File for divorce; Meet a coworker after shift; Meet someone unavailable; Get coffee with your crew partner.
- Events (8): romance_friend_tells, romance_text_seen, romance_schedule_slip, romance_partner_cheated, romance_hr_complaint, romance_spouse_files, romance_pregnancy_scare, romance_crew_friction.
- Test: `verifyPack_romance.mjs`.

### surprises
- Activities (29): paired accept or decline responses to surprise offers and crises: Accept or Decline the inheritance; Ask for a review; Focus on the next step; Save messages and write down what happened; Let the accusation go unanswered; Present your evidence; Attend the hearing; Accept a modest settlement; Accept or Decline the temporary position; Make a plan to stay in touch; Let the friendship take its course; Make time to visit; Keep your existing commitments; Take on weekly care tasks; Explain that you cannot take this on; Replace the important item; Borrow a temporary replacement; Accept or Decline the scholarship; Accept the selection; Decline respectfully; Speak with the local paper; Ask them to respect your privacy; Put the payment toward bills; Share some with family; Keep the family commitment; Cover the EMS shift.
- Test: `verifyPack_surprises.mjs`.

### travel2
- Exports no locations, activities, events or hooks (an empty pack). It has a test file, `verifyPack_travel2.mjs`.

### venues
- Locations (6): Fast Food Place, Corner Diner, Family Restaurant, Bistro, Fine Dining, Neighborhood Cafe.
- Activities (52), by group: per restaurant, View menu, Eat, Tip the server (or barista), Experience a bad meal, and at the fast food place Complain about food; Fuel up; Running dry, stranded; Convenience store run; Late-night robbery risk; parks (Park activities, Pickup basketball, Pickup soccer, Farmers market, dog park, concert in the park, Safety check by district); bars (Enter the bar, Karaoke night, Trivia night, Dive bar, Club night, Designated driver, Bar fight, Build bartender relationship); sports leagues (Join basketball, soccer, softball or volleyball team; Team practice; Check standings; Spectator event; Player injury); Business week status; Check if place is open.
- Test: `verifyPack_venues.mjs`.

### world
- Locations (6): Mara's Bakery, Valley Market, Ortiz Repair, Northwood Family Clinic, Northwood Town Hall, Corner Cafe.
- Activities (6): Talk with the bakery crew; Check in at the market; Stop by the repair shop; Visit the clinic lobby; Ask about town plans; Talk over a coffee.
- Hooks: day, week (town state updates).
- Test: `verifyPack_world.mjs`.

## UI features

### Life hub (LifeHub.jsx)
- Scene view: painted location backdrop with a night shade that follows the hour, the player portrait (uniform when at work, expression by mood), and toast popups for the newest 3 log lines (fade after 4.5 s).
- Top bar: clock and date with time of day; meters for energy, satiety and mood; status chips (up to 8 shown, "+N more" expander). Built-in chips: Drunk (BAC 0.08 or more), Buzzed (0.03 or more), High (cannabis, 6 h), Crashing, Hungover; pack chips from `packStatus`.
- Top-bar buttons: Week (schedule panel), Go out (town panel), Phone.
- Schedule panel: next shift, course schedule and end date, next class, rent and tuition due countdown, student loan, your jobs, a record (license status, unpaid parking tickets, unpaid fines, court date, warrant, active location bans, failed drug tests) and the last 5 log lines.
- Hub tabs inside Go out: Town, Metro area, and Offshore platform (only for the offshore career).
- Panels: Job board, Course board, Dresser, Shop (online, thrift, mall), Car dealer, Bike dealer, Garage, Lecture (during a course session), Phone, App store, plus pack panels (bank, news).
- Actions: start shift (paged, simulator-call, or simple), wait for call, Wait 1 h, story-pending prompt, interrupting story scenes.

### Town map (TownMap.jsx, townPlan.js)
- SVG map of Northwood, 800 by 600. Pins come from `GEO_ALL` (base `GEO` plus every pack's `geo`), grouped into districts: campus, downtown, riverside, eastside, industrial (offshore tint also defined).
- Street grid: avenues every 66 units and streets every 50, major roads every third line, a sine-wave river, deterministic building fill by district tint. Places snap to intersections (`snapToGrid`) and the river is kept clear.
- Route preview: hover or focus a pin to draw the street route from your location (`routeOnGrid`).
- Zoom 1x to 5x: mouse wheel, + and minus buttons, and a reset button; drag to pan; labels appear by zoom level (`placeLabels` cap grows with zoom).
- Travel mode picker (walk, bus, bike, car) showing time, cost and fatigue or fitness change per pin; Risky parking and Skip the fare checkboxes.
- Searchable place list ("Filter places...") with Open, Closed or Unavailable status and hover tooltips; keyboard selection with Enter or Space.

### Metro map (MetroMap.jsx, metro/render.js)
- Procedurally generated 8 by 8 tile metro (512 px tiles), rendered as SVG strings by `metro/render.js` (`tileSvg`, `viewportSvg`).
- Four zoom levels: Region, City, District, Building (thresholds 0.5, 1.5, 2.5; zoom range 0 to 3).
- Controls: wheel zoom, drag pan, keyboard (arrow keys to pan, + and - to zoom, 0 to reset, Escape to close), address and place search with geocoding ("1200 N Harbor Way, county hospital"), reverse lookup of the selected building, route display, a "here" marker.
- Layer toggles: Transit, EMS Coverage, Traffic (off by default), Hospitals. Optional `tripMinutes` and `responseTime` props show Distance and Response time for the selected building when the host supplies them (the hub passes none).

### Offshore platform (OffshoreMap.jsx, offshore.js)
- Deck tabs: Cellar, Main, Mezzanine, Upper, Helideck. Clickable module cards with deck, indoor or outdoor, and hazard tags (hazardous, h2s, flare, simops).
- Modules (14): Sickbay (medical), Derrick Floor, Production Train, Crew Quarters, Galley, Utilities, Power Generation, Machine Workshop, Deck Crane, Flare Boom, Port Lifeboat, Starboard Lifeboat, Muster Station A and B; plus the Helideck routing node.
- "Route here from sickbay" shows the path and response time; medevac estimate to the mainland hospital in clear weather (about 45 nautical miles; helicopter cruise 130 kt, call-out 10 min, load 5 min; ship option at 12 kt with 20 min loading); `musterRoute` for muster paths.
- Sickbay kit listing: Oxygen cylinder x2, Burn dressings x6, Splints x4, Bleeding-control dressings x8, IV start kits x4.
- Scenario event builders: crushInjuryDrilling, flareBurn, quartersChestPain, manOverboardDrill.

### Phone (PhoneUI.jsx, phoneApps.js, PhoneUIScreens.js)
- Phone frame with status bar (clock, battery, signal), home screen grid, dock and home bar. Opened from the hub (Phone) or the App Store entry.
- Preinstalled (5): Phone (contacts, recent calls), Messages (mark all read), Settings, Camera, App Store.
- Downloadable (12, with storage cost from `APP_CATALOG`): Dating, Social, Mail, Calendar, Maps, Market, Video, Bank, Study Desk, Cloud Backup, News, Fitness. Install is blocked when the phone's storage is full ("does not have enough room"). The Maps app shows your current location and opens the town map.
- Screens: home, store, messages, phone, settings, dating (matches, swipe), social (recent posts), mail, calendar, maps, market, video, bank, study, backup, news, fitness, camera.
- Phone upgrades come from the lifestyle pack (Upgrade your phone) and the digital pack (Manage phone apps).

### Other UI
- Clothing: Dresser and shop panels (`ClothesPanels.jsx`, `useClothing.js`).
- Difficulty picker (`DifficultyPick.jsx`) and story title screen (`StoryTitle.jsx`).
- Activity icons by activity type (`activityIcon.js`).

## Not yet wired

The metro service models exist and are unit-tested but nothing in the game imports them (only `MetroMap.jsx` imports `metro/render.js`).
- `src/campaign/metro/services.js`: EMS system model over a plain state object (`newState`, `nearestAvailable`, `effectiveSpeed`, `travelSeconds`, `responseTime`, `coverage`, `traumaTriage`). Trauma triage uses a 30 minute ceiling to a Level I to III center.
- `src/campaign/metro/traffic.js`: road-network speed model (`ROAD_SPEEDS` by road class, weather factors for clear, rain, snow, ice and fog, event egress factors for stadium, concert and parade, incident slowdown 0.7, siren gain 1.3, `intersectionRisk`, `incident`, `bridgeChokepoint`, incident duration 900 s).
- Test: `verifyMetroServices.mjs`.

## Not shipped

Nothing planned is missing. `metro/services.js` and `metro/traffic.js` (response time, coverage, trauma triage, road speeds, incidents) exist with a test but nothing in the game calls them yet.

## Testing and tooling

- Pack suites: one `src/scripts/verifyPack_<id>.mjs` per registered pack (addiction, altcareers, arcs, business, campus, civic, clinical, dating, difficulty, digital, economy, education, fertility, finance, friends, health, home, identity, legacy, lifestyle, misconduct, neighbors, newems, nonclinical, phone, property, romance, surprises, travel2, venues, world). Output is PASS and FAIL lines plus "N passed, M failed", exit 1 on failure.
- Core and UI suites: `verifyLifeLoop.mjs`, `verifyLifeAccess.mjs`, `verifyLifeCalls.mjs`, `verifyLifeIntegrate.mjs`, `verifyTransport.mjs`, `verifyTownMap.mjs`, `verifyMetroRender.mjs`, `verifyMetroServices.mjs`, `verifyOffshore.mjs`, `verifyPhoneUI.mjs`, `verifyClothing.mjs`, `verifyConduct.mjs`, `verifyStoryEvents.mjs`.
- Authoring rules (from `content/README.md`): pure functions, state under `g.life.<packId>`, randomness only via `rng`, every written field must be read, every number carries an anchor comment or "no anchor", no em or en dashes in player-facing text, nothing sexual or graphic.
- A pack can also be registered at runtime with `registerPack` (duplicate ids throw).
