# Physiology expansion plan

The standing plan for deepening `src/physio/` toward the stated direction of
maximum physiological fidelity. Written from a read of `3d-game` at `b372fcd`
(2026-12-22) and meant to be worked through item by item, each on its own
branch and its own draft PR, in the order at the end.

**How to read the numbers here.** Every figure below is a target to derive, not
a value to paste. Rule 4 of the engine rules applies to all of it: the sources
say which direction a mechanism runs and roughly how large it is; the
coefficient has to be measured against this engine's own ranges when the
mechanism is built. Where a source is animal-derived or contested, this
document says so rather than hiding it behind a number.

**Status.** Nothing here is built except where a line says otherwise.
Continuous airway patency (the first item) is in progress on its own branch.
The defects this read turned up are recorded in `CLAUDE.md` under "Physiology
engine defects found in the 2026-12-22 airway read" and are not repeated here.

---

## 1. Where the engine stands

`src/physio/` is 24 modules, about 25,000 lines, 192 conditions, and 572
scenario keys. `physiology.js` is the public interface only: it builds a roster
of patients, composes each patient's pathophysiology from one or more
conditions, and steps them.

Per-substep order inside `Patient.update` (`patient.js`), after
`applyProcedures`/`updateDrugs`:

| # | module | what it owns |
|---|---|---|
| 1 | `metabolic.js` | hemorrhage (pressure-driven), hemolysis, Starling fluid shifts, lactate, O2 content, metabolism |
| 2 | `inflammation.js` | shared cytokine and endothelial response (fever, capillary leak, vasodilation) |
| 3 | `pain.js` | peripheral and central sensitization, allodynia |
| 4 | `cardiovascular.js`, `cardiovascular_ode_full.js` | autonomic (baro, chemo, vagal), venous return, 16-state closed-loop ODE, rhythm, ectopy, conduction |
| 5 | `respiratory.js` | ventilation mechanics (compliance, resistance, intrinsic PEEP, threshold load, tension-time index, respiratory muscle fatigue, device unloading) and gas exchange (shunt, dead space, dyshemoglobins) |
| 6 | `renal.js` | GFR, RAAS, ADH, electrolytes, osmotic diuresis, glucose disposal |
| 7 | `acidbase.js` | strong-ion-difference acid-base, anion gap |
| 8 | `thermo.js` | heat balance in watts: metabolic production, radiant and convective loss, sweat, shivering, active warming and cooling |
| 9 | `coagulation.js` | factors, platelets, fibrinolysis, TXA |
| 10 | `neuro.js` | per-organ O2 debt and structural injury (brain, kidney, liver, gut, per limb), cerebral perfusion, consciousness, seizures |
| 11 | `mortality.js` | sustained-mechanism lethal timers, as a pure observer |

Alongside those: `pk.js` (two-compartment PK/PD, organ-dependent clearance,
Gaddum antagonism, desensitization pools, home medications as standing PK),
`obstetric.js`, `airwayAttempt.js` (airway reflexes and instrumentation
consequences), `auscultation.js`, `pupils.js`, `wounds.js`, `ageProfile.js`,
`opioidWithdrawal.js`.

The gaps below are not breadth problems. They are specific mechanisms missing
from an otherwise closed loop, and most of them sit in the airway.

---

## 2. The reflex roster

`airwayAttempt.js` already holds a real graded gag reflex: `gagReflexChance()`
runs on a 0-3 stimulus scale (1 is ordinary laryngoscope blade contact, about 2
is an oral airway on the tongue base, well under 1 is a soft nasal tube),
suppressed exponentially by `sedationDepth` and further by `consciousness`, and
returning 0 where the arc is physically abolished (neuromuscular blockade, no
perfusing rhythm). An OPA is expelled when the patient gags on it while an NPA
stays, which is the real reason you reach for the nasal one. A separate
glossopharyngeal afferent limb survives deeper obtundation than the motor gag,
so a patient who will not gag on a Yankauer can still drop their rate when it
touches the pharynx.

| reflex or response | state |
|---|---|
| Gag (motor), graded by sedation and consciousness | in |
| Pharyngeal vagal response to suction and instrumentation | in |
| Emesis with a finite stomach, feeding airway fluid | in |
| Baroreflex, with setpoint adaptation | in |
| Peripheral and central chemoreflex | in |
| Cushing response to rising ICP | in |
| Hypoxic bradycardia (pre-arrest pattern) | in |
| Shivering thermogenesis, with the 32 C cutoff | in |
| Sweat drive, with thermoregulatory failure | in |
| Pupil light response | partial: derived every read, no stored diameter |
| Clonus and hyperreflexia, hyporeflexia | condition-local fields only |
| Cough | missing |
| Swallowing and mucociliary clearance | missing |
| Laryngospasm | missing |
| Loss of airway tone (tongue, soft palate, epiglottis) | missing |
| Aspiration as a consequence | scripted in 2D, absent in 3D |
| Nausea and central emesis | only opioid withdrawal and mechanical stimulation can vomit |
| Deep tendon reflexes as a general exam | missing |
| Corneal, oculocephalic, posturing | missing |

The reflexes that defend the airway are modeled from the moment a device goes
in the mouth and not at all otherwise. A patient can gag on an OPA, but cannot
cough, cannot swallow, cannot clear their own secretions, and cannot lose their
airway by going unconscious.

---

## 3. Tier 1: the airway

### 3.1 Airway patency as a continuous engine state
*Large. In progress on its own branch. Items 3.2 to 3.5 all sit on it.*

Replace the `"clear" | "occluded"` latch with an obstruction fraction
recomputed every tick from causes that can also go away:

- **Soft-tissue tone.** Pharyngeal dilator tone falls with depth of
  unconsciousness, and the obstruction is at the soft palate and the epiglottis
  rather than simply the tongue falling back, which is why head tilt alone
  sometimes fails and why a nasal airway can bypass what an oral one cannot.
  Drive it from the same arousal fields the gag reflex already uses, so one
  state governs both.
- **Position.** Supine is the worst case, the lateral recovery position is
  protective, neck flexion closes and the sniffing position opens.
- **Rescuer effort.** Head-tilt-chin-lift and jaw thrust each relieve a
  fraction only while held. This makes the scene's `airwayHeld` a
  physiological input instead of a cosmetic one.
- **Devices.** An OPA or NPA relieves part of it; an ETT or SGA bypasses the
  upper airway entirely and `artificialAirwayRes` takes over.
- **Fluid and swelling.** `airwayFluid` and `upperAirwayObstruction` fold into
  one total instead of each having its own path.

Then make the consequence graded. `pat.vt = 0` becomes resistance: partial
obstruction produces snoring, reduced tidal volume, rising work of breathing
and a tension-time index climbing toward fatigue, all machinery
`respiratory.js` already has. Complete obstruction is the end of that curve,
not a separate branch. `fbao` and the croup, epiglottitis and angioedema family
all become consumers of one mechanism.

Sources: Safar, Escarraga and Chang, "Upper airway obstruction in the
unconscious patient", J Appl Physiol 1959 (the original triple-airway-manoeuvre
work, [PubMed 14440737](https://pubmed.ncbi.nlm.nih.gov/14440737/)); Nandi et
al., "Effect of general anaesthesia on the pharynx", Br J Anaesth 1991 (site of
obstruction).

Tests: a new `verifyAirwayPatency.mjs`, two-sided: obstruction appears when
consciousness falls and the airway is unsupported, resolves when the jaw is
held, the patient is rolled, or a device goes in, and returns when the hand
comes off. New fields go in `scenarioSweep.mjs`'s REQUIRED and NON_NEGATIVE
lists.

### 3.2 Cough, swallowing and mucociliary clearance
*Medium. The sibling of the gag, and the shortest route to making level of
consciousness mean something.*

`pat.airwayFluid` only ever goes down by suction. An awake patient clears their
own airway and an obtunded one does not, and that difference is the whole
reason airway protection is assessed by level of consciousness. Build:

- A clearance rate gated on the same arousal and reflex arc as the gag, so
  sedating a patient genuinely takes their own airway care away from them.
- Cough effectiveness gated on what makes a cough work: inspired volume,
  glottic closure (absent with an ETT or SGA in place) and expiratory muscle
  strength (`respMuscleFatigue`, neuromuscular weakness). This is why a
  Guillain-Barre or myasthenic patient drowns in their own secretions, and both
  of those conditions already exist here and already drive
  `respMuscleFatigue`.
- A cough as a discrete event with its own hemodynamic signature: the transient
  intrathoracic pressure rise is a Valsalva, and `vagalSurge` is already the
  channel for that.
- Baseline mucociliary clearance as a slow floor, so a dry or intubated airway
  thickens secretions.

Tests: an awake patient's rhonchi clear without the player, a sedated
patient's do not, an intubated patient cannot generate an effective cough.

### 3.3 Aspiration as engine state
*Medium.*

The chain stops halfway today: a gag produces emesis, emesis raises
`airwayFluid`, `airwayFluid` adds shunt, and a suction pass removes it. The
injury is missing. Give it a real state (aspirated volume and chemical injury
burden), earned from the existing chain: fluid in the airway, plus an
unprotected airway, plus a breath taken (spontaneous or delivered). Feed
consumers that already exist rather than new ones: `shuntFraction` and
compliance (surfactant disruption, which the hydrocarbon scenario's own prose
already describes), `inflammation.js` for chemical pneumonitis as the same
cytokine process everything else uses, and a side-weighted auscultation finding
so the dependent base really is the one that crackles. Retire `s.aspirated` and
the `hrBase`/`rrBase` writes behind it.

This is also what gives the recovery position, suction before ventilation, and
the "roll them first" lesson their teeth in 3D, where none of it exists.

Sources: Mendelson 1946 for the original description; StatPearls' aspiration
pneumonitis and pneumonia review for the modern summary. Treat the familiar
pH 2.5 and 0.3 mL/kg thresholds as animal-derived and contested, and use them
for direction rather than as trigger values.

Tests: two-sided, fires when a patient with fluid in the airway is bagged
unprotected and silent when they are rolled and suctioned first.

### 3.4 Tube placement and gastric volume
*Medium. Already scoped in `CLAUDE.md`; this read found no reason to change
that scoping, and 3.1 makes it cheaper.*

`pat.ettPlacement` routes delivered volume, an esophageal tube fills
`pat.gastricVolume` instead of the lungs, and gastric volume earns its keep
through diaphragm splinting and regurgitation into the existing `vomit()`
chain. With 3.3 built, unrecognized esophageal intubation gets its real ending
(no ventilation, then aspiration) instead of being scored as a missed attempt.

### 3.5 Laryngospasm
*Small.*

The complete reflex glottic closure that makes drowning, suction on a light
patient, blood in the airway and pediatric airway work dangerous, and the one
obstruction a positive-pressure attempt makes worse. Trigger it from the same
afferent pathway the pharyngeal vagal response already uses, plus cold water
and laryngeal irritants; relieve it with deepening sedation, paralysis or time.
It is a near-total obstruction with an important difference from 3.1's
soft-tissue kind: a jaw thrust will not fix it and bagging harder will not get
past it.

---

## 4. Tier 2: labs and measurements the crew can act on

A lab earns its place here only if it is tied to state the engine already
computes and it changes what a crew does. The ones below are ordered that way.
Several are already built, and are listed so they are not rebuilt.

### 4.1 Fingerstick glucose
**Already built.** `pat.glucose` is real engine state driven by
`renal.js`'s glucose disposal and insulin loop, and the glucometer exists as a
device and an exam action with its own minigame. Nothing to add beyond the
technique bias already on the queue.

### 4.2 Ketones as their own state
*Medium. The highest-value lab item, and the one the engine genuinely lacks.*

There is no ketone state anywhere in `src/physio/`. Ketoacidosis is currently
expressed through `pat.unmeasuredAnions`, the shared strong-anion pool in
`acidbase.js`, which `diabeticKetoacidosis`, `pediatricDKA` and
`alcoholicKetoacidosis` all seed and ramp. That pool is also where every other
gap acidosis lives, which is exactly why a ketone measurement cannot exist
today: the anion gap alone cannot separate ketoacidosis from a toxic alcohol,
salicylate or uremia, and separating them is the teaching point.

Give ketones their own field (a beta-hydroxybutyrate-equivalent pool) that
feeds `unmeasuredAnions` rather than replacing it, produced by the real driver
(low effective insulin plus counter-regulatory drive, which `pat.insulin`
already represents and which DKA already pins near zero) and cleared when
insulin is restored. Then a ketone meter or a urine strip reads something the
engine actually knows, and so does the acetone smell on the breath.

This also makes the DKA family honest in a way `unmeasuredAnions` cannot be:
ketones fall with treatment on their own time course while the gap closes
behind them, which is why a treated DKA patient's gap and glucose move apart.

### 4.3 Euglycemic DKA
*Small, once 4.2 exists. The sharpest trap in this whole document.*

The teaching point is that a normal fingerstick does not rule out DKA.
Euglycemic DKA is defined by a blood glucose below 250 mg/dL with the other
features of DKA present. The engine can already express every piece of it once
ketones are their own state, because `pat.homeMeds` is real standing PK and
`renal.js` already models the SGLT2-mediated sodium-glucose cotransport whose
blockade is the mechanism.

What to build:

- **An SGLT2 inhibitor as a home medication.** The "-flozins" (empagliflozin,
  dapagliflozin, canagliflozin, ertugliflozin) are the main cause, and
  `renal.js`'s own comment already notes that the class is not carried in the
  drug list. It belongs there: it lowers glucose through urinary loss while
  ketogenesis continues, which is the whole mechanism.
- **The other precipitants**, as composable condition modifiers rather than new
  syndromes: prolonged fasting, including the pre- and post-operative kind;
  ketogenic or very low-carbohydrate eating; alcohol intoxication, which
  enhances ketonemia and which `alcoholicKetoacidosis` already partly covers;
  insulin pump malfunction or an otherwise inadequate basal insulin dose.
  Adequate basal insulin is protective, so this is about insulin being absent
  rather than present.
- **Pregnancy** reaches the same endpoint by a related but distinct route:
  ketoacidosis in pregnancy, classically with hyperemesis gravidarum, where
  gestational insulin resistance amplifies poor intake. `obstetric.js` and the
  existing pregnancy conditions are where that belongs, not in the SGLT2 path.
- **The measurement artifact, kept separate from the precipitants.** A dose of
  insulin given before the crew arrives lowers the glucose the crew measures in
  an already-established DKA, so the fingerstick reads near normal. That is not
  a cause of euglycemic DKA; it is a reason the number in front of the player
  lies, and it is worth modeling for exactly that reason.
- **The trap.** A player who checks the sugar, sees 180, and moves on misses
  it. What should give them the answer is already in the engine: the rising gap
  (4.2), the fast deep breathing, and a low end-tidal CO2 on the capnograph,
  which `respiratory.js` and `vitals()` already produce through Winter's
  compensation. The med list on the bottle or from the family is the other
  half.

Sources: Cleveland Clinic Journal of Medicine's euglycemic DKA review (glucose
below 250 mg/dL; SGLT-2 inhibitors; prolonged fasting, ketogenic diets, alcohol
intoxication, insulin pump malfunction; hyperemesis gravidarum as a separate
ketoacidosis route) and the StatPearls euglycemic DKA entry.

### 4.4 Lactate as a measurement, not just a state
*Small.* `pat.lactate` is real, driven by the oxygen-debt chain, and published
as `v._lactate`. Its only readers are one LA County protocol rule and a debrief
row, so the number exists and the crew cannot see it. Where a service carries a
point-of-care lactate meter, it should be a device with the same acquisition
delay and technique bias the other measurements have. Keep it honest: field
lactate is not universal, so it belongs behind the scope and equipment gates
rather than in every kit.

### 4.5 Potassium through the ECG
**Already built.** Peaked T waves are in `ecg.js` and `twelveLead.js` as a
`peakedT` rhythm with real amplitude and QRS widening, driven by `pat.k`, which
`renal.js` and `metabolic.js` compute and which `crushSyndrome` exercises
through reperfusion. The open work is the hyperkalemia items already on the
`CLAUDE.md` queue, not a new mechanism.

### 4.6 Carbon monoxide, and a CO-oximeter
*Small, and it closes a stale gap.* The mechanism is built: `pat.cohb` is real,
with oxygen-competitive clearance in `respiratory.js`, a CO poisoning condition
that seeds it, and the pulse oximeter artifact in `vitals()` where displayed
SpO2 is `sao2 + cohb * 100` while every internal consumer reads the true
`caO2`. The monitor already lies, exactly as the bag-mask seal used to.

Two things are missing. There is no SpCO measurement, so a crew cannot resolve
the lie even when they suspect it; a CO-oximeter belongs in the kit behind the
usual scope gate. And `protocols/laCounty.js` still records, in its own
comment, that CO exposure "has no representable signal" because "no
carboxyhemoglobin mechanism exists in this engine". That is no longer true, so
TP 1238 can have real rules. The same comment says no dystonic signal exists
either, and `pat.dystonia` is now real engine state published in `vitals()`, so
TP 1239 is in the same position. Both notes should be corrected when this item
is built.

### 4.7 HbA1c as hidden chronic background
*Small. Deliberately not a lab the crew sees.*

HbA1c reflects average glycemia over roughly the preceding two to three months,
weighted toward the more recent weeks, because it accumulates over the red
cell's lifespan. EMS does not measure it and it changes nothing on a call, so
it should not be a field measurement. It earns its place as a per-patient
chronic trait, in the same class as the existing drawn traits
(`baroreflexGain`, `renalReserve`, `pulmonaryReserve`), shaping who the patient
is before the call starts: poor long-term control makes DKA, infection and
silent ischemia more likely, and raises the chronic burden the acute process
lands on. It can also surface as a number on a hospital lab sheet or as a line
in the medication history, which is where a player would really meet it.

It does not predict euglycemic DKA. That is an SGLT2 and insulin-availability
story, and a patient's HbA1c can be high, normal or anything between.

---

## 5. Tier 3: depth the engine can carry now

- **A real patient position state.** Position is a session flag that only
  pregnancy reads, for aortocaval compression. Make it a first-class patient
  field and three existing mechanisms become position-dependent: airway patency
  (3.1), aspiration drainage (3.3), and ventilation (orthopnea, the tripod
  position, diaphragm splinting in the supine obese or pregnant patient, which
  uses the compliance path pregnancy already uses). Head-of-bed elevation
  belongs to the ICP model too.
- **Central nausea and emesis.** Only mechanical stimulation and opioid
  withdrawal can make a patient vomit. Real prehospital vomiting comes from
  opioids and other emetogenic drugs, rising ICP, an inferior MI's vagal load,
  DKA, bowel obstruction, pregnancy and motion. Give the shared
  `vomitEpisode()` a drive term those conditions can push on, plus a nausea
  state the patient can report before it happens, which is the warning a
  competent provider acts on and the engine cannot currently give.
- **Capnograph waveform morphology.** `ecg.js`'s `capnoPoints()` always draws a
  square alveolar plateau. Drive its shape from `pat.broncho` (the obstructive
  upslope), the delivered rate, partial neuromuscular blockade (the curare
  cleft) and the sudden loss of trace on a dislodged tube or arrest. The
  waveform is the diagnostic artifact; today only the number moves.
- **Pupil dynamics.** Stored diameter per eye with light-reflex latency, so the
  exam has a time course rather than a label.
- **Deep tendon reflexes and the neurologic exam.** One graded reflex state
  driven by existing neuro state (cord and nerve involvement, magnesium,
  serotonergic tone, cerebral perfusion) turns several scripted exam strings
  into readouts, and gives posturing and the corneal and oculocephalic
  responses somewhere to live.
- **Thermoregulation's edges.** Shivering produces heat but costs no oxygen or
  glucose, so a shivering patient does not pay for it metabolically. Wet
  clothing and wind have no term, which matters for every drowning and exposure
  call, and covering a patient has no mechanism. Clothing insulation is the
  handle all three want.

---

## 6. Tier 4: structural work already on the queue

This read agrees with these and adds nothing to them: V/Q compartments in place
of a single shunt fraction; explicit microcirculation and endothelium; a
segmental LV, needed before the NSTEMI and ST-depression work can be honest;
`pat.renal` and `pat.liver` as objects with a full nephron chain; and a
continuous arousal score in place of the discrete `consciousness` string. Note
that 3.1 and 3.2 both want that arousal score, so it is worth doing with them
rather than after.

---

## 7. Order

1. Airway patency as continuous state. Unblocks 3.2 to 3.5, the position item
   and part of the arousal score.
2. Cough, swallowing and clearance. Small once the first is in, and it is what
   makes level of consciousness mean something.
3. Aspiration as engine state.
4. Ketones as their own state, then euglycemic DKA on top of it.
5. Capnograph morphology and the CO-oximeter, with the stale LA County protocol
   notes corrected. A short, satisfying pass.
6. Tube placement and gastric volume.
7. Position, then laryngospasm, then central emesis.

Items 1 to 3 and 6 all touch `respiratory.js` and `pk.js`'s procedure block,
which the 3D airway work (`sim3d/interact/adjuncts.js`,
`sim3d/call/patientRuntime.js`) also reads. Do them as one branch in that order
rather than in parallel.
