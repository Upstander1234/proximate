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

**How to read the "state in the engine" lines.** Every mechanism below was
grepped against `src/physio/` before it was written down, and each one says
whether it is absent, half-built, or already there and only needing a coupling
check. Those lines are a read of the code on the date above, not a measurement,
so grep and confirm before building on them. Several mechanisms that looked
like gaps turned out to be built, and two turned out to be built with the
coupling missing, which is the more dangerous shape.

**Status.** Nothing here is built except where a line says otherwise.
Continuous airway patency (3.1) is in progress on its own branch.

**Scope.** This file is now the single place for physiology engine work. The
physiology entries that used to sit in `CLAUDE.md`'s open work queue were moved
into tiers 7, 9 and 10, and the defect list into section 11; `CLAUDE.md` points here
instead of carrying them. Non-physiology queue entries stayed where they were.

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

**Evidence for the calibration** (research answers, 2026-12-22). Dilator muscle
activity is compromised once the arousal response goes, and from then on the
airway's mechanical properties govern collapsibility, which is the shape this
item needs. Position has measured numbers: elevating the head by 6 cm with the
mouth closed moves the critical closing pressure from about -3 cmH2O at
baseline to about -7 cmH2O; neck extension enlarges the oropharynx and lowers
closing pressure, while neck flexion or bite opening does the reverse. The
transmural pressure swing in quiet breathing is only 2 to 4 cmH2O, which is
enough to collapse the airway once tone is depressed, so the obstruction
fraction should be closing pressure against that swing rather than an invented
curve. The epiglottis, not the tongue, is the main site, and a jaw thrust works
by displacing the hyoid and mandible forward. These closing pressures are also
the verified replacement for the unpublished bag-valve-mask citation, as
section 13 notes.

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
- A cough as a discrete event with its own hemodynamic signature. The channel
  is the intrathoracic pressure term in `updateVenousReturn` (4.1), not
  `vagalSurge`: what a cough does hemodynamically is swing intrathoracic
  pressure and so venous return. An earlier draft of this plan routed it
  through the vagal surge, which was wrong.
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

**Calibrate it down, and get the time course right.** An earlier draft of this
item implied that aspiration reliably produces pneumonitis, and it does not. Up
to 64% of anesthesia aspirations produce no clinical or radiographic
abnormality at all, and aspirated blood usually causes no chemical pneumonitis;
particulate matter, on the other hand, injures even at a higher pH.[28][29]
Direct acid injury develops over one to two hours and the cytokine phase
follows hours after that, which is longer than any call in this engine. So
within a single call the honest signature is bronchospasm, hypoxemia and
tachycardia, not a pneumonitis that blooms in fifteen minutes. The lasting
injury belongs to the outcome report, not to the vitals the crew watches.

**The dependent zone is positional, not always the right base.** Supine
aspiration favors the posterior segments of the upper lobes and the superior
segments of the lower lobes; the right base is the upright pattern. This is
another consumer for the position state, and the auscultation finding should
read off the position the patient was in when it happened rather than a fixed
side.

Sources: Mendelson 1946 for the original description; Mandell and Niederman's
aspiration pneumonia review for the modern summary.[28] Treat the familiar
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

Reflex glottic closure, triggered from the same afferent pathway the pharyngeal
vagal response already uses, plus cold water and laryngeal irritants. It is a
near-total obstruction with an important difference from 3.1's soft-tissue
kind: bagging harder does not get past it.

**Model two grades, because the treatment differs and that is the teaching
point.** An earlier draft of this item treated spasm as one all-or-nothing
state, which gets the management wrong.

- **Partial spasm** responds to a jaw thrust plus steady CPAP with 100% oxygen
  held for 30 to 45 seconds. Air still moves, with stridor.[25][26][27]
- **Complete spasm** resists that. Here CPAP can worsen the closure, and
  intermittent bagging distends the stomach instead of the lungs, which is the
  direct link to 4.2. Deepening sedation, paralysis or time relieves it.

Two further corrections from the same source material. Spasm often relaxes as
hypoxia deepens, so a patient who is allowed to desaturate far enough starts
moving air again, which is a real and counterintuitive finding worth modeling.
And sustained laryngospasm is not the mechanism of death in drowning, so the
drowning conditions should not reach for it as one.[25]

---

## 4. Tier 2: cardiopulmonary coupling and oxygen stores

What positive pressure does to venous return, what mask ventilation does to the
stomach, and how fast an apneic patient desaturates. These are the mechanisms
that make the airway and breathing interventions cost something, and they are
where a crew's technique shows up in the vitals.

Checking them against the engine moved several of them: two are already built
and only want a coupling, one is built with its sign effectively inverted, and
one depends on a field that is written and never read.

### 4.1 Mean airway pressure and venous return
*State in the engine: BUILT, with the rate dependence missing. Small fix, large
consequence.*

`cardiovascular.js`'s `updateVenousReturn` already computes an intrathoracic
pressure and feeds it to the closed loop. It sums a spontaneous baseline,
mandatory positive-pressure breaths, applied PEEP or CPAP (with the correct,
smaller penalty for patient-triggered pressure support), an artificial airway's
contribution only while someone is actually ventilating, intrinsic PEEP from
`respiratory.js`, and tension pneumothorax. The comment records that this term
once silently lost its effect when assisted ventilation moved to its own
declaration, so it has already been debugged once.

What is missing is the rate. The mandatory-breath term is a flat `3 + vt * 2.5`
whenever `assistedVent.rr > 0`, so eight breaths a minute and thirty breaths a
minute raise mean intrathoracic pressure by exactly the same amount. That is
the one variable the hyperventilation-during-arrest literature is about: in a
porcine arrest model, 12, 20 and 30 breaths per minute produced coronary
perfusion pressures of 23.4, 19.5 and 16.9 mmHg, with survival 6/7 at 12
against 1/7 at 30.[4][5]

The hook is already sitting there unused. `pat.assistedRR` is written twice in
`respiratory.js` and read nowhere (it is on the defect list in `CLAUDE.md`).
Wiring it into this term turns the delivered rate into a hemodynamic input
instead of a number nobody reads, and the same term then produces
breath-stacking collapse in the bagged asthmatic and worsens tension
physiology, both of which already route through this variable.

### 4.2 Gastric insufflation from mask ventilation
*State in the engine: ABSENT. `gastricVolume` does not exist yet, and no peak
airway pressure is published.*

Gas enters the stomach once airway pressure exceeds the opening pressure of the
lower esophageal sphincter. In paralysed adults under pressure-controlled
facemask ventilation at 10, 15 and 20 cmH2O, gastric insufflation occurred in
0 of 36 patients at 10 cmH2O and in all 36 of 36 at 20 cmH2O, with the
intermediate level in between.[1] High airway resistance and low compliance
push more gas the wrong way, and a breath delivered over about a second rather
than squeezed fast reduces it.[3] The material this came from also reports
sphincter pressure falling from 18.0 to 3.3 cmH2O after induced ventricular
fibrillation in an animal model, which would make an arrested patient far
easier to insufflate; that figure is carried here as reported and was not
confirmed against its own source. The airway pressures a real rescuer generates
were originally cited to [2], which could not be confirmed as published, so take
the pressure side of this item from the verified closing-pressure work in 3.1
instead.

The tube-placement item fills `gastricVolume` only from an esophageal tube.
Driving it from delivered peak pressure instead means a poorly opened airway
(the patency item) raises the pressure needed to move the same breath, which
fills the stomach, which regurgitates, which feeds the aspiration chain. That
is the whole bag-mask lesson as one causal path rather than four scripted
findings. `respiratory.js` already computes this patient's compliance and
resistance and the delivered breath's own limit, so peak pressure is derivable
there rather than being a new invention; it just needs publishing.

### 4.3 Functional residual capacity as an oxygen store
*State in the engine: ABSENT, and `pat.frc` is a dead field.*

`ageProfile.js` computes a real FRC from weight and age, `patient.js` stores it
as `this.frc` and multiplies it by 1.5 for air trapping, and nothing anywhere
reads it. So there is no oxygen reservoir: an apneic patient's saturation falls
out of gas exchange alone, preoxygenation buys nothing, and the head-up
position buys nothing either.

Model FRC as a denitrogenated store depleted by oxygen consumption. Tolerable
apnea after three minutes of preoxygenation approaches ten minutes in a
lung-healthy adult and is far shorter in children, in obesity and in pregnancy,
where FRC is smaller and consumption higher.[6][7][8] Apneic oxygenation works
only through a patent airway, which is what ties this item to the patency item:
the same obstruction fraction gates it.

This is the item that gives preoxygenation, position and airway patency a
measurable payoff, and it is also the one that makes a pediatric or obstetric
airway genuinely frightening in the way it should be. The per-patient scaling
(FRC and oxygen consumption by age, body habitus and pregnancy) is worth its
own short pass, since `ageProfile.js` and the pregnancy compliance path already
carry the inputs.

### 4.4 Peri-intubation collapse
*State in the engine: on the `CLAUDE.md` queue already, under the realism-plan
steps. This read agrees with the scoping.*

Hypotension complicates a quarter to two-fifths of emergency intubations,
through three effects that stack: induction-drug vasodilation, loss of the
endogenous catecholamine drive that was holding the pressure up, and the
positive pressure of 4.1.[9][10] In metabolic acidemia, apnea also removes the
respiratory compensation the patient was living on, which `acidbase.js` and
`respiratory.js` already model well enough to show.

The missing piece is a sympathoadrenal drive state that sedation can withdraw.
`pk.js` supplies the drug side and `cardiovascular.js` already has
`catecholLevel`, `alphaTone` and `cardiacSympExtra`, so this is a question of
making a sedative's effect on endogenous drive explicit rather than inventing a
new system.

### 4.5 Coronary perfusion pressure during CPR
*State in the engine: PARTLY BUILT.*

`pk.js` already models compression freshness with a literature-anchored decay,
after a measurement showed that continuous CPR and a poor-compression-fraction
pattern produced byte-identical trajectories; `cardiovascular.js` has
`coronaryFlow` and `myoO2Balance`. What is not explicit is coronary perfusion
pressure itself as aortic diastolic minus right atrial pressure during recoil,
the two minutes of compressions it takes to build, and the observation that in
one series no patient achieved ROSC below about 15 mmHg.[11][12][13] Leaning on
the chest raises right atrial pressure and lowers it.

Building it makes pauses, incomplete recoil and ventilation rate mechanistic
determinants of ROSC rather than behaviors a score marks down, which is the
house rule for this engine anyway. It composes directly with 4.1, since the
ventilation term and the compression term meet in the same right atrium.

### 4.6 Carbon dioxide reactivity of cerebral blood flow
*State in the engine: HALF BUILT, and the half that exists currently points the
wrong way. Fix this before anything else in this tier.*

`neuro.js` sets `pat.icp = 10 + (pat.paco2 - 40) * 0.3 + brainInjury * 20 +
icpMassEffect * 40 - headOfBedRelief`, then `pat.cpp = map - icp`, and brain
oxygen delivery is computed from `cpp` times arterial oxygen content. PaCO2 is
therefore already an input, and head-of-bed elevation already exists.

But the only path PaCO2 has is through ICP, and lowering it lowers ICP, which
raises CPP, which raises brain oxygen delivery. In this engine, hyperventilating
a head-injured patient currently *helps*. The real mechanism is that hypocapnia
constricts cerebral vessels and cuts flow, which is why prehospital hypocarbia
after traumatic brain injury carried an adjusted relative risk of 7.99 for
emergency-department death in a 2025 cohort, alongside 2.05 for a hypotensive
episode.[14][16] Two caveats belong with that figure: the confidence interval is
very wide (2.47 to 25.85), and hypocarbia was only assessed in patients who
received advanced airway management.

The fix is to give PaCO2 a cerebrovascular resistance term rather than only an
ICP term, so that flow falls with hypocapnia even as ICP falls, and hypercapnia
both dilates and raises ICP. Then over-bagging a head injury costs what it
really costs, and the existing Cushing response and head-of-bed relief keep
working unchanged.[15]

### 4.7 Biphasic hemorrhage response
*State in the engine: ALREADY BUILT. Do not rebuild it.*

`cardiovascular.js` has the phase-two reflex: ventricular mechanoreceptor
activation on an underfilled, vigorously contracting ventricle withdraws
sympathetic outflow and produces paradoxical bradycardia with vasodilation. It
is gated on real hypovolemia, driven by the ventricle's own filling against a
documented end-diastolic volume index, scaled by contractile drive and the
speed of the pressure fall, smoothed with hysteresis, and weighted by a
per-patient `hemorrhageVagalSusceptibility` trait so that most patients stay
tachycardic and only susceptible ones go bradycardic. `verifyHemorrhageReflexes.mjs`
covers it.

Two things from the material are not in it and are worth adding: tissue injury
attenuates phase two,[17][19] and the clinical corollary that the response
resolves with volume while atropine is harmful,[18] which is a teaching point
the debrief could make rather than a mechanism.

### 4.8 Lethal-triad cross-coupling
*State in the engine: ALREADY BUILT, with two real edges missing.*

`coagulation.js` computes thrombin from the factor levels, platelet count and
activation, divided by a temperature effect and an acidosis effect and scaled
by ionized calcium, and `metabolic.js` divides the bleeding rate by the
resulting clot strength. Dilution is modeled as a falling hematocrit rather
than as a volume bookkeeping trick, with the reasoning written out. Acute
traumatic coagulopathy via protein C is built on top, cited to Brohi and
Frith. So the three legs do read each other.

The edges:

- **The 7.4 to 7.2 band is flat.** `acidEff` engages only below pH 7.2, so the
  fall in protease activity across 7.4 to 7.2 that the trauma literature
  describes does not exist in the model.[20][22] A graded term starting at
  physiological pH would close it, and the engine's own step at 7.2 is
  evidence of where the current calibration was anchored rather than of where
  the biology starts.
- **Platelet and enzyme function below 33 C** is not separable from the single
  `tempEff` step at 35 C, and the synergy between acidosis and hypothermia is
  multiplicative here by construction rather than by measurement.[21]
- **Cold fluids are not a thermal load.** There is no fluid temperature
  anywhere in the tree, and `thermo.js` takes heat in watts, so a liter of cold
  crystalloid belongs in that balance as a negative power term. Today it
  dilutes the patient without cooling them. The arithmetic is already done
  (research answers, 2026-12-22): warming a liter of 21 C crystalloid to 37 C
  takes about 16 kcal, which is roughly a 0.25 to 0.3 C fall in a 70 kg adult
  who cannot generate it, and two liters at 4 C over thirty minutes costs about
  2.5 C. `thermo.js`'s body heat capacity term already converts that directly,
  so this is a few lines rather than a mechanism.

### 4.9 Pulmonary congestion from redistribution, not just excess fluid
*State in the engine: the causality currently runs BACKWARDS, in a dozen
conditions at once. Worth fixing on its own.*

Lung water is `pat.edema`, and it is scripted. Each condition that needs
pulmonary congestion ramps it at its own hand-picked rate: congestive failure at
0.05 a minute, hypertensive emergency, myocarditis, and about a dozen others,
each with its own ceiling. `respiratory.js` consumes it properly (compliance
falls, and above 0.6 it starts spilling into `airwayFluid`), and
`auscultation.js` reads it. The consumers are right; the producer is a timer.

Worse, the one pressure that should drive it is derived from it.
`cardiovascular.js` computes `pcwp = 6 + edema * 12 + (heartFailure ? 4 : 0)`
and uses that for mean pulmonary artery pressure, so left atrial pressure is a
function of lung water rather than its cause. The full-loop ODE already computes
a real LVEDP, with an end-diastolic pressure-volume curve, and its own comment
notes that a failing ventricle "develops a high LVEDP (pulmonary congestion)".
Nothing publishes it.

The real chain is the one the material describes: sympathetic venoconstriction
shifts blood centrally, rising afterload and impaired relaxation raise
left-sided filling pressure, and pulmonary filtration then exceeds lymphatic
clearance.[42][43] Every piece of that exists here except the last link.
`metabolic.js` already does a Starling balance with real oncotic pressure and
`pat.lymphaticFlow`/`lymphaticCapacity`, and `cardiovascular.js` has venous
capacitance, afterload and lusitropy. So:

- Publish LVEDP from the ODE and let it set pulmonary capillary pressure,
  instead of inferring that pressure from the symptom.
- Make `pat.edema` the integral of pulmonary filtration minus clearance, using
  the Starling machinery that already exists, and let the conditions raise
  filling pressure rather than lung water.

**Key test:** pulmonary edema can develop while total body fluid is unchanged,
which is the whole point of flash pulmonary edema; and lowering filling
pressure reduces ongoing edema *formation* without instantly erasing the water
already in the lung. A patient can be in severe respiratory distress with no
prominent peripheral edema.

**Evidence, with numbers to calibrate against** (research answers,
2026-12-22). Pulmonary capillary pressure is normally 6 to 13 mmHg against a
plasma oncotic pressure near 21 mmHg, which is what keeps the interstitium dry.
An acute rise above about 18 mmHg filters faster than the lymphatics can clear,
so edema can begin there. The clearance asymmetry is what makes this a
mechanism rather than a threshold: a healthy lung's lymphatics take about
20 mL/hr while a chronically loaded one can reach 200 mL/hr, which is precisely
why a chronic failure patient tolerates a pressure that floods a previously
well lung. For the resolution side, improvement inside about two hours with
positioning and positive pressure, and radiographic clearing over a day, is the
right order of magnitude: lowering the pressure stops the inflow, it does not
empty the lung.

This is the single largest rule-1 violation this read found, and unlike the
others it is spread across many conditions rather than sitting in one function.
Doing it also retires `lymphaticFlow` and `lymphaticCapacity` from the
written-but-barely-read list.

### 4.10 Second tier of this tier

- **Oxygen-induced hypercapnia.** Release of hypoxic pulmonary vasoconstriction
  and the Haldane effect contribute alongside reduced respiratory drive, and
  high-concentration oxygen more than doubled mortality in a prehospital COPD
  trial.[23][24] The engine has global hypoxic pulmonary vasoconstriction
  already (`cardiovascular.js` scales pulmonary vascular resistance from SaO2),
  but the V/Q redistribution that drives the hypercapnia needs the queued V/Q
  compartments. CO2 narcosis has a hook: `neuro.js` already moves
  consciousness toward confused above a PaCO2 of 70, and that should feed the
  arousal state the patency item depends on.
- **Negative-pressure pulmonary edema.** Inspiratory effort against a closed
  glottis generates roughly 30 to 60 cmH2O of negative pleural pressure, with
  edema appearing on relief.[25] Cheap once patency and laryngospasm exist,
  because both supply the closed glottis and `respiratory.js` already has the
  shunt and compliance consumers.
- **Limb reperfusion washout.** Per-limb oxygen debt and injury already exist,
  and `crushSyndrome` already does the potassium, myoglobin and acid washout on
  release. Extending that same mechanism to tourniquet removal and extrication
  is a reuse rather than a new system.
- **Hypothermia edges.** Core afterdrop and rescue collapse on handling,
  ventricular irritability in the cold heart, and slowed drug clearance.
  `thermo.js` and `pk.js` have the inputs. Wet clothing and wind have measured
  effects to aim at (research answers, 2026-12-22): removing wet clothing under
  a vapour barrier returned skin temperature to baseline in about 12.5 minutes
  against 28.1 minutes when it was left on, so wet clothing more than doubles
  rewarming time even when insulated; convective loss rises with wind velocity;
  and immersion loses heat roughly 25 times faster than air. Clothing
  insulation is the one handle all of these want.
- **Drowning.** Cold-shock gasp and hyperventilation on immersion, then the
  vagal and sympathetic conflict that produces arrhythmia.
- **Posture in distributive shock.** Sitting or standing an anaphylactic
  patient empties the ventricle. This belongs to the position state in tier 8.
- **Hypocapnia and ionized calcium.** Falling ionized calcium with paresthesia
  and carpopedal spasm in the anxious hyperventilator. `pat.ca` already has a
  consumer in `coagulation.js`, and nothing couples it to pH, so this is a
  one-term addition with a reader waiting.
- **Myocardial supply and demand.** Diastolic time and coronary perfusion
  pressure, so that tachycardia and hypotension worsen ischemia and nitrates
  collapse a preload-dependent right ventricular infarct. `myoO2Balance` and
  `coronaryFlow` exist and the full-loop ODE already has the diastolic
  fraction, so this is mostly a coupling check.
- **Monitor physiology.** Pulse-oximeter lag and low-perfusion dropout, cuff
  unreliability in shock, and end-tidal CO2 as a blood-flow surrogate during
  arrest. `call/measurement/biases.js` exists and stateful monitors are already
  on the queue, so this is where that queued item should land.

---

## 5. Shock as four interacting mechanisms

Shock is inadequate tissue perfusion or oxygen use, and **hypotension is neither
required nor sufficient** to establish it.[44][45] The clinically named
syndromes are combinations of four mechanisms, with different triggers, time
courses and organ consequences, and they should be disease-specific *inputs* to
the cardiovascular loop rather than a vital-sign script per diagnosis.

**The good news from checking this against the engine: most of the framework is
already the engine's architecture.** The loop does not need rebuilding, which is
what the material says too. `cardiovascular.js` carries arterial tone
(`baseSVR`, `alphaTone`), venous capacitance (`venousCapacitanceFactor`),
contractility and lusitropy factors, pericardial pressure as a nonlinear
function of the sac's total contents, pulmonary vascular resistance with hypoxic
vasoconstriction, and the intrathoracic pressure term that tension physiology
and auto-PEEP both run through. `metabolic.js` carries capillary leak and a
Starling balance. The named variants exist as composable conditions: septic
shock, cardiogenic shock, neurogenic shock, anaphylaxis, Addisonian crisis,
acute pancreatitis, pulmonary embolism, pericardial tamponade and thermal burn
are all in the condition library, and `physiology.js` already composes a
syndrome with its etiology rather than forking one condition per combination.

So this section is mostly a set of **acceptance tests and three real gaps**,
not a new subsystem.

### 5.1 Hypovolemic: volume and composition

*State in the engine: the hard part is BUILT.* `patient.js` already tracks red
cell volume and `rbcMass` in grams of hemoglobin separately from `plasmaVol`,
and `coagulation.js` models dilution as a falling hematocrit against the
patient's own starting value rather than as volume bookkeeping. So whole-blood
loss removing oxygen-carrying mass, and fluid replacement changing the
concentration afterward, are both expressible today.

- **Hemorrhagic:** whole-blood loss reduces filling and flow *and* removes red
  cell mass, while compensatory vasoconstriction can hold pressure as perfusion
  falls. Tissue injury plus hypoperfusion also activates the coagulopathy
  pathway, which `coagulation.js` already builds via protein C.[46]
- **Nonhemorrhagic:** water, electrolytes and sometimes protein leave the
  effective circulation while red cell mass is preserved, and the composition of
  what was lost sets the electrolyte and acid-base result.[47][48] This is
  section 6.3's shared pathway, and it is the piece that is genuinely scripted
  per condition today.

**Acceptance test:** neither a normal initial hemoglobin nor a preserved blood
pressure excludes significant hemorrhage.

### 5.2 Distributive: tone, capacitance and extraction

*State in the engine: two of the three limbs are built; the third is the
largest gap in this section.* Arterial dilation and venous dilation both have
real handles, and capillary leak adds true depletion. **Microvascular
dysfunction does not exist.** Apart from cyanide's `cytochromeBlock`, tissue
oxygen use is a clean function of delivery, so a patient whose pressure has been
restored always has restored tissue perfusion. That makes the central lesson of
septic shock impossible to show.

| variant | causal chain | what the simulator must preserve | state here |
|---|---|---|---|
| Septic | host response to infection, vasoplegia, endothelial leak, heterogeneous microvascular flow, sometimes myocardial depression | cardiac output may be high or low; normalizing pressure need not normalize tissue perfusion; warm skin is possible, not mandatory[44][49] | condition exists; the microvascular limb does not |
| Anaphylactic | mediator release, rapid vasodilation and permeability, reduced effective volume | collapse can coexist with bronchospasm and airway edema, but shock must not depend on the airway being obstructed[44][47] | built |
| Neurogenic | cervical or high thoracic cord injury interrupting sympathetic control, arterial and venous dilation, impaired cardiac sympathetic response | bradycardia or an inappropriately normal rate with hypotension; coexisting hemorrhage stays possible[49] | built, and its own comment already separates spinal shock's transient drift |
| Adrenal crisis | cortisol deficiency impairing vascular responsiveness, with aldosterone deficiency adding salt and water loss in primary failure | a mixed vasodilatory and hypovolemic state; hypoglycemia may coexist; hyperkalemia is not obligatory[47][49] | condition exists |
| Sterile inflammatory | major tissue injury or severe pancreatitis, inflammatory vasodilation, leak and sequestration | infection is not required for an inflammatory shock phenotype[44][50] | built, through `inflammation.js` |
| Drug or toxin vasodilatory | direct vascular relaxation or impaired autonomic signaling | some agents also impair contractility or conduction, so route them through the drug layer rather than forcing a purely distributive label[47][50] | built, through `pk.js` |

**Keep two distinctions.** Neurogenic shock is not spinal shock: the latter is a
transient loss of reflex function below a cord lesion, not a circulatory
classification. And an ordinary vasovagal faint must not become persistent
neurogenic shock, which matters here because `vasovagalSyncope` and
`neurogenicShock` are both conditions and both reach for vascular tone.

### 5.3 Cardiogenic: causal inputs to the pump

The useful variants are inputs the pump model already accepts: left ventricular
pump failure from infarction, myocarditis or decompensated cardiomyopathy; right
ventricular failure from RV infarction, where systemic venous congestion and
poor LV filling occur *without* pulmonary edema; rate and rhythm mediated
failure; and acute structural failure from valve regurgitation, papillary
rupture or septal rupture.[44][47] Papillary rupture and the septal force
balance are already on the carried-over queue in section 10.

**Acceptance test:** congestion and hypoperfusion are separate outputs.
Pulmonary edema can occur without shock and cardiogenic shock can occur without
crackles. This is the same correction as 4.9: raised pulmonary capillary
pressure drives filtration, and existing lung water persists until clearance
exceeds inflow rather than vanishing when the pressure falls.[51][52]

### 5.4 Obstructive: a mechanical impediment

| variant | causal chain | what to preserve | state here |
|---|---|---|---|
| Pulmonary embolism | raised pulmonary vascular resistance, acute RV pressure overload, reduced LV filling | a vascular obstruction, not hypoxemia causing hypotension[48] | condition exists; `pulmResistFactor` and the RV side of the ODE are the hooks |
| Cardiac tamponade | raised pericardial pressure, reduced transmural filling pressure | the rate of accumulation and pericardial compliance matter, not just volume[44][48] | built, and the sac's pressure is already a nonlinear function of its total contents |
| Tension pneumothorax | raised pleural pressure, impaired venous return and adverse right-heart loading | pressure and its circulatory effects matter; size alone should not define tension[44][48] | built as a fixed intrathoracic pressure step, which is the part worth making a real pressure |

Dynamic hyperinflation and auto-PEEP produce the same physiology through
excessive intrathoracic pressure. Respiratory mechanics already compute
`intrinsicPEEP` and 4.1 already feeds it to venous return, so this is a coupling
test rather than another subsystem.

### 5.5 Named syndromes that are mixed shock

- **Burn shock** combines capillary leak and depletion with inflammatory
  vascular change and myocardial depression, and it is not evaporative
  dehydration. Its evolution matters: the systemic changes develop over time
  rather than arriving complete at the moment of injury.[53] `thermalBurn` and
  `burnTbsaFraction` exist, and the leak pathway is shared.
- **Post-cardiac-arrest shock** is ischemia and reperfusion injury producing
  myocardial stunning, endothelial dysfunction, vasoplegia and relative
  hypovolemia in proportions that change after ROSC. A recovered rhythm must not
  imply a recovered circulation.[54][55] The engine has `_rosc`, cerebral
  reperfusion injury, hepatic and gut stunning, and a stunned-ventricle floor
  for takotsubo, but no post-arrest shock state that ties them together. This is
  the second real gap in this section.
- **Traumatic shock** is usually hemorrhagic, but tension pneumothorax,
  tamponade, cord injury and myocardial injury can coexist, so trauma should
  select possible lesions rather than a shock type.[44][46]
- **Sepsis with cardiac dysfunction:** vasoplegia, depletion and myocardial
  depression coexist. Avoid a mandatory progression from a fixed warm phase to
  a fixed cold phase.[44]

### 5.6 Oxygen-failure states that are not shock

Severe hypoxemia, severe anemia, carbon monoxide exposure and cyanide toxicity
impair oxygen supply or use without beginning as circulatory shock, though they
can end in myocardial dysfunction and collapse. Keeping oxygen content, blood
flow and cellular utilization separate is what stops a normal SpO2 or blood
pressure from becoming a false guarantee, and the engine already does this well:
`caO2` discounts the CO-bound fraction while the monitor reads the inflated
value, and every internal consumer reads `caO2`.

Compensated, decompensated and refractory describe severity or trajectory, not
further etiologies. An irreversible-shock switch would be especially misleading;
recovery should depend on accumulated organ injury and remaining reserve.
`mortality.js` is already built this way, as sustained-mechanism timers over
real state with no elapsed-time switch, so this constraint is already honored.

### 5.7 What the shock layer actually needs

Conceptual inputs and outputs rather than new fields: volume and composition
(plasma, red cell mass, sequestration, ongoing losses); vascular distribution
(arterial tone, venous capacitance, permeability, regional microvascular
perfusion); pump and obstruction inputs; tissue consequences (organ perfusion,
extraction and utilization, reversible dysfunction, accumulated injury); and
observable findings (pressure, pulse quality, skin temperature and mottling,
capillary refill, mentation, urine output) derived from those states rather than
assigned from the diagnosis.

**The three gaps this section actually adds**, in order: microvascular
dysfunction and oxygen extraction (5.2), a post-arrest shock state (5.5), and
tension physiology as a real pleural pressure rather than a step (5.4). Plus
the shared nonhemorrhagic loss pathway, which is already in 6.3.

**The highest-value tests are counterexamples:** shock with preserved blood
pressure; distributive shock without tachycardia; cardiogenic shock without
pulmonary edema; persistent tissue hypoperfusion after the pressure improves;
and mixed shock only partly improved by correcting one cause. Lactate must stay
a consequence of production and clearance rather than a universal shock meter,
since hepatic dysfunction delays its fall and some hypoperfused patients have a
normal one.[56][57] `metabolic.js` already models it that way, and `laCounty.js`
already gates a poor-perfusion rule on it, so the thing to avoid is any new rule
that treats it as the definition.

---

## 6. Tier 3: the everyday call

Abdominal pain, syncope, behavioral presentations and seizures are a large part
of what crews actually see.[30] These eight mechanisms are about those calls
rather than about resuscitation, and the suggested order at the end of this
section is the user's own: glucose and brain fuel, then syncope, then
nonhemorrhagic fluid loss, then postictal recovery, then abdominal examination
mechanics.

Each "key test" below is kept as written, because they read as acceptance
criteria and should become the two-sided assertions when the mechanism is
built.

### 6.1 Brain fuel, not just brain oxygen
*State in the engine: MORE BUILT THAN EXPECTED. The key test already passes.*

`neuro.js` already separates neuroglycopenia from perfusion: consciousness goes
to confused below a glucose of 50 and unresponsive below 30, on an explicit
branch that does not look at `brainO2` at all, anchored to Cryer. Below about 40
the seizure limb engages, and the file's comment makes the point that most
hypoglycemic patients present with impaired consciousness *without* seizing.
Conditions already model glucagon counter-regulation and the reversal by
dextrose or glucagon, and `renal.js` has a glucose disposal and insulin loop.

So the key test (normal SpO2 and blood pressure must not prevent neuroglycopenic
confusion, and low glucose must not cause automatic permanent injury) holds
today. What is genuinely missing is the fuel *reserve* and the person-to-person
variation:

- Hepatic glycogen reserve and endogenous glucose production as state, so a
  patient can run out rather than sit at whatever glucose their condition
  scripted. The neonatal condition's comment already reasons about a neonate's
  minimal glycogen reserve without having a field for it.
- Individual counterregulatory sensitivity, and the blunting of warning symptoms
  after recurrent hypoglycemia, which is why a long-standing diabetic goes
  straight to confusion with no warning.[31][32]
- The autonomic warning symptoms themselves as findings: tremor, sweating,
  hunger. Sweating exists only as a thermal term (`sweatDrive` from core
  temperature), so there is no route for a cold, clammy, sympathetically driven
  sweat at all. That gap is wider than hypoglycemia: it is the same missing
  finding in shock.

### 6.2 Transient loss of consciousness and spontaneous recovery
*State in the engine: the vasovagal half has a channel; the orthostatic half is
absent.*

`vagalSurge` is already the shared parasympathetic-surge handle, and its own
documentation names a vasovagal faint as one of its drivers alongside a Valsalva
and a Cushing response. What is missing is the orthostatic limb and, more
importantly, the idea of reversible cerebral dysfunction as distinct from
structural injury.

- **Orthostatic:** standing produces dependent venous pooling, which cuts
  preload, which an inadequate compensatory vasoconstriction fails to answer.
  This needs the position state, which is why that item should come with this
  one.
- **Vasovagal:** a trigger such as pain, emotion or prolonged standing produces
  sympathetic withdrawal with variable cardioinhibition. Bradycardia is not
  obligatory in every reflex faint,[33][34] so the model should allow a
  vasodepressor faint with no great fall in rate.
- **The visible course:** nausea, pallor, sweating, visual dimming, collapse,
  then rapid recovery once cerebral perfusion returns.

**Key test:** a patient can faint, recover while supine, and become presyncopal
again on standing, without accumulating irreversible brain injury at every
episode. `neuro.js`'s injury accrual has an ischemic deadband already, which is
the right place to check that a brief faint stays below it.

### 6.3 Nonhemorrhagic fluid loss, with composition and history
*State in the engine: PARTLY BUILT, and scattered.*

Hemorrhage is thorough. Everyday dehydration is handled condition by condition:
one scripts ongoing free-water loss, another scripts diarrheal volume depletion,
and `renal.js` has a real osmotic diuresis driven by live glucose which the DKA
family uses. There is no shared pathway, so vomiting and diarrhea cannot differ
in their acid-base signature the way they must (gastric loss is a chloride and
acid loss; diarrheal loss is a bicarbonate loss, which `acidbase.js` already
mentions as a non-gap acidosis it can express).

Two further pieces:

- Track water and electrolyte losses separately rather than subtracting a
  generic volume.
- Serum potassium is already partly separable from total body potassium:
  `patient.js` carries `kMass` as potassium times the distribution volume. That
  is the hook for the hyperglycemic-crisis presentation where serum potassium
  reads normal or high while total body potassium is badly depleted.[35][36]

**Important timescale:** days of losses should initialize the patient's state,
not accrue during a short ambulance encounter. This engine's conditions already
work that way for DKA's bicarbonate, so the idiom exists.

### 6.4 A postictal state, independent of "seizure on or off"
*State in the engine: ABSENT as a mechanism; it exists only as a scripted
scenario.*

`pat.seizing` is derived in `neuro.js` from drug toxicity plus glucose, sodium
and eclampsia, and it is well built. But recovery afterward is not modeled at
all: `seizurePostictal` is a condition that presents a patient who is already
postictal and scripts the recovery curve. Stopping the convulsion in the engine
restores baseline behavior immediately.

Add a recovering state across attention, memory, language, motor function and
arousal, with regional involvement where it applies, so that confusion,
somnolence, agitation, amnesia and transient focal weakness all come out of one
decaying state.

**Avoid a false mechanism.** Postictal dysfunction is not simply global oxygen
debt or neurons running out of energy. Active inhibition, ionic shifts and
altered perfusion are all implicated and the biology is not settled,[37][38] so
this should be its own state with its own time course rather than being wired to
`energyFailure` because that field happens to exist.

**Key test:** convulsions can stop while confusion persists, and focal weakness
must not automatically identify either a stroke or a benign postictal state,
because a persistent deficit can also be ongoing nonconvulsive seizure
activity.[38]

### 6.5 Visceral pain, peritoneal irritation and guarding
*State in the engine: ABSENT, and already acknowledged as a gap.*

`pain.js` models sensitization and allodynia well, but pain is one scalar.
`CLAUDE.md`'s queue already recorded that the `palp` and `abdo` exam text waits
on a per-region pain model, which is now in tier 9 of this plan. What that model
needs, specifically:

- **Distension or smooth-muscle contraction:** poorly localized visceral pain,
  often waxing and waning.
- **Parietal peritoneal irritation:** localized pain, involuntary guarding, and
  pain made worse by movement or coughing.
- **Convergent pathways:** referred pain away from the diseased organ.[39][40]

**Visible payoff:** a patient with ureteral colic is restless while one with
peritonitis lies still. Palpation and moving the stretcher become real inputs
rather than triggers for prerecorded dialogue.[41]

**Key test:** pain intensity, tenderness and guarding are separate outputs, and
severe pathology need not produce dramatic guarding, especially in an older
patient.[41]

**Evidence for the three kinds** (research answers, 2026-12-22). Visceral
afferents respond to distension and smooth-muscle contraction, not to cutting or
local irritation, travel on unmyelinated C fibres by bilateral pathways, and
refer by embryonic origin: foregut to the upper abdomen, midgut to the
periumbilical region, hindgut to the lower abdomen. That mapping is the natural
implementation of a per-region model, since it gives each organ a referral
target without a table of authored findings. Parietal afferents are myelinated
and reach one dorsal root ganglion at the same level and side, so parietal pain
is sharp, discrete and localized and movement or coughing aggravates it. Keep
the guarding distinction exactly: involuntary guarding is slower and more
sustained than the rapid voluntary flinch of an anxious patient, so the engine
needs two different muscle responses rather than one with a severity dial.

### 6.6 Attention and behavior, separate from arousal
*State in the engine: one piece exists; the rest does not.*

`pat.agitation` is real, physiology-native, and already computed in `neuro.js`
(and deliberately kept separate from the dialogue layer's emotional state).
`consciousness` is a discrete string, and the continuous arousal score in tier 10
replaces it. Neither gives cognition.

Awake is not the same as cognitively intact. Useful independent outputs:
attention (can they follow and retain an instruction), orientation and memory (a
coherent history against repetitive questioning), threat perception and distress
(cooperation, fear, defensive behavior), and motor organization (purposeful
against disorganized movement). That one set serves delirium, intoxication,
hypoglycemia, postictal states and baseline cognitive impairment without forcing
every altered patient onto a GCS-like scale, and behavioral calls are a
substantial share of EMS work.[30]

**Implementation principle, worth keeping verbatim:** agitation is an observable
behavior with several possible causes, not a diagnosis, not a guaranteed
catecholamine level, and not an automatic countdown to collapse.

**What separates the four states** (research answers, 2026-12-22), which is the
specification for the outputs above:

| feature | delirium | postictal | hypoglycemia | intoxication |
|---|---|---|---|---|
| onset | hours to days | immediately after the seizure | minutes | tracks the exposure |
| course | fluctuating | resolves on its own | reverses with glucose | clears with elimination |
| motor signs | not primary | aphasia and focal deficits common | autonomic signs prominent | agent-specific |
| the clue | acute, fluctuating, attention deficit | witnessed event, tongue biting | low glucose, autonomic features | history and exposure |

Delirium's defining feature is a disturbance of attention with an acute change
in cognition that fluctuates, and it has hyperactive, hypoactive and mixed
forms. The hypoactive form is the one a simulator usually forgets and the one
that gets missed in the field, so the model should be able to produce a quiet,
lethargic, inattentive patient and not only an agitated one. Bedside glucose is
the most time-critical of the four tests, which is worth the engine rewarding.

### 6.7 Local injury mechanics
*State in the engine: thin. `wounds.js` is a 50-line static table.*

A wound today carries a description, a bleed rate and a pain value, all fixed at
construction. Per-limb ischemic injury exists in `neuro.js`, and compartment
syndrome masking and the flat `fx.pain` on splinting are both already on the
carried-over queue. What is missing is mechanics:

- Movement loads an injured structure, producing pain and protective spasm.
- Splinting reduces motion-related pain without healing anything.
- Swelling or external compression impairs venous drainage and nerve function
  before arterial flow disappears.
- Distal sensation and motor function can deteriorate with a palpable pulse.

**Key test:** a splinted fracture becomes more comfortable without a scripted
heart-rate drop, and an over-tight wrap makes distal findings worse.

**The order of failure, which is the mechanism** (research answers,
2026-12-22). Rising compartment pressure compresses the thin-walled veins
first, so venous outflow falls while arterial inflow continues and the pressure
climbs further; that positive feedback is the model. Nerve conduction is
pressure-sensitive, so paresthesia and sensory loss precede motor loss, and
pulselessness is a late sign that may already mean irreversible injury, since
distal pulses can stay palpable almost to the end. Muscle necrosis begins at
four to six hours of ischemia and irreversible nerve and muscle damage from
about six. Pain out of proportion to the injury, and pain on passive stretch,
are the earliest findings, which gives the engine something to express long
before any pulse changes.

### 6.8 Order within this tier

Glucose and brain fuel, then syncope and recovery, then nonhemorrhagic fluid
loss, then postictal recovery, then abdominal examination mechanics. These add
distinct, common patient behaviors rather than more variants of respiratory
failure. Cognition (6.6) wants the arousal score from tier 10, and both 6.2 and
6.7 want the position state, so they fall out naturally after those.

---

## 7. Tier 4: labs and measurements the crew can act on

A lab earns its place here only if it is tied to state the engine already
computes and it changes what a crew does. The ones below are ordered that way.
Several are already built, and are listed so they are not rebuilt.

### 7.1 Fingerstick glucose
**Already built.** `pat.glucose` is real engine state driven by
`renal.js`'s glucose disposal and insulin loop, and the glucometer exists as a
device and an exam action with its own minigame. Nothing to add beyond the
technique bias already on the queue.

### 7.2 Ketones as their own state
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

**Why the two markers diverge** (research answers, 2026-12-22), which is the
acceptance test for this item. Beta-hydroxybutyrate is normally two to three
times acetoacetate, and the ratio rises further with the mitochondrial redox
shift of DKA, so a method that misses BHB underestimates the ketone load.
During treatment the divergence comes from the saline: rising chloride produces
a hyperchloremic non-gap acidosis, so the anion gap can close while BHB is
still high, or BHB can fall while the gap persists. The engine already has
`clShift` and a strong-ion model, so it can produce that divergence honestly
once ketones are their own pool; today, with ketoacid and chloride effects both
collapsed into one anion term, it cannot. Current guidance prefers BHB over the
gap for judging resolution, which is also the right default for a debrief.

### 7.3 Euglycemic DKA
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

### 7.4 Lactate as a measurement, not just a state
*Small.* `pat.lactate` is real, driven by the oxygen-debt chain, and published
as `v._lactate`. Its only readers are one LA County protocol rule and a debrief
row, so the number exists and the crew cannot see it. Where a service carries a
point-of-care lactate meter, it should be a device with the same acquisition
delay and technique bias the other measurements have. Keep it honest: field
lactate is not universal, so it belongs behind the scope and equipment gates
rather than in every kit.

### 7.5 Potassium through the ECG
**Already built.** Peaked T waves are in `ecg.js` and `twelveLead.js` as a
`peakedT` rhythm with real amplitude and QRS widening, driven by `pat.k`, which
`renal.js` and `metabolic.js` compute and which `crushSyndrome` exercises
through reperfusion. The open work is the hyperkalemia items already on the
`CLAUDE.md` queue, not a new mechanism.

### 7.6 Carbon monoxide, and a CO-oximeter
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

### 7.7 HbA1c as hidden chronic background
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

## 8. Tier 5: depth the engine can carry now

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

## 9. Tier 6: calibration, PK and condition work

Moved here from `CLAUDE.md`'s physiology queue so that all of it lives in one
place. Wording is condensed; the full background for each is in git history,
searchable by subject.

### 9.1 Calibration owed
- **Limb bleeding split** in `polytraumaFall` and `polytraumaMoto`. A
  tourniquet now stops only its own limb's wound bleed, so each scenario's extra
  `initial.bleed` (0.08 and 0.14, with no location) keeps running even though
  the story attributes the bleeding to the femur. Decide whether that is occult
  bleeding or belongs on the leg wound, with an anchor for the rate.
- **`blood: 6` placeholder in 22 conditions** makes patients arrive
  hypervolemic. Fixing it needs the ACS and ischemia calibrations re-derived
  (31 assertions).
- **Resting drift.** PaCO2 and pH settle at a mild respiratory alkalosis after
  60 to 90 minutes, potassium settles near 3.86, ECF creeps up, and
  transcapillary refill comes out near 0.2 L against a real 0.3 to 0.5.
- **Nitro's single dose is oversized** (a healthy SBP of 126 falls to 73).
  Recalibrate before building the SBP-tiered second and third doses.
- **Midazolam and morphine calibration drift** against their own comments. Audit
  every "measured intensity" comment in `drugs.js` first.

### 9.2 Pharmacology
- **Realism plan steps 4 to 8:** home medications as standing PK (beta-blocker
  and calcium-channel-blocker blunting of compensation), shock PK per drug,
  peri-intubation collapse (now 4.4 above), stateful monitors
  (`value/measuredAt/quality/status`, which is where the monitor-physiology
  item in 4.10 belongs), and arrival state from history.
- **Weight-aware PK phases 3 to 6:** curve drugs, pediatric protocol branches,
  neonatal epinephrine and saline through real PK, dose-sanity checks, the
  midazolam maturation Hill exponent, fentanyl bolus Vc, and the rocuronium age
  table.
- **Pressors:** pressor gain overshoot in healthy patients; norepinephrine
  offset near 4.3 minutes against a label 1 to 2; the reflex heart-rate slope
  four to five times too weak in the vagal limb; vasopressin split from the
  alpha accumulator; catecholamine resistance as a separate non-adrenergic
  channel.
- **`opioidOD` cannot reach near-apnea via fentanyl alone** because of the
  per-drug Emax ceiling. Midazolam overdose hits the same ceiling; morphine
  overdose is still to build.
- **Hyperkalemia:** whether potassium-lowering treatment should decay
  `rhythmInstability` faster, and the biphasic catecholamine potassium response
  to acute hyperventilation. Related to 7.5, which is otherwise built.

### 9.3 Cardiology
- Ischemic mitral regurgitation is still partly unconsumed; AV dyssynchrony
  beyond the shipped penalty; papillary rupture; the septal force balance;
  chronic pericardial adaptation; and widening the regional-NSTEMI survivable
  band, which needs the segmental LV in tier 10.

### 9.4 Pain
- Peri-neural block variant; rebound pain on block offset; compartment-syndrome
  masking (density-dependent); the flat `fx.pain` on splinting and traction;
  intravenous regional anesthesia; a per-region pain model (which the
  `palp`/`abdo` exam text is waiting on); A-beta counter-stimulation, which
  needs a producer; and the below-neutral calm gate state.

### 9.5 Exam and auscultation
- Stored pupil diameters and latency, which is the pupil item in tier 8. The
  numbers to build it against (research answers, 2026-12-22): a normal adult
  pupil is 3.9 to 4.2 mm, latency is the delay between the light stimulus and
  the start of constriction, opioids cut diameter and dilation velocity
  dose-dependently while leaving the scaled light reflex itself measurable
  (so an opioid pupil is small and sluggish, not fixed), atropine blocks the
  iris sphincter for a bilateral mydriasis with no reflex at all, and rising
  intracranial pressure compresses the third nerve against the tentorium for an
  ipsilateral fixed dilation. Those are three distinguishable signatures, which
  is the whole reason to store diameter and latency rather than a label.
- 12-lead ST depression for NSTEMI and unstable angina, which needs `atp`
  published; axis, bundle branch and LVH.
- Early and late systolic murmurs; pericardial rub; pneumothorax and
  hemothorax recordings.

### 9.6 Scene and content
- A hazmat scene mechanic (wind, visibility, progressive discovery) for
  `toxicInhalationChlorine`; alcohol breath odor.
- Condition library: one condition per batch, done fully (literature,
  mechanism, time course, treatment, two-sided assertions). Backlog in
  `docs/condition_backlog.md`.
- A dead-field sweep across non-constructor fields. Section 11 lists what the
  2026-12-22 read already found.

---

## 10. Tier 7: structural work

The queue's own structural list, with one correction from this read.

V/Q compartments in place of a single shunt fraction; explicit microcirculation
and endothelium state; a segmental LV, needed before the NSTEMI and
ST-depression work can be honest; `pat.renal` and `pat.liver` as objects with a
full nephron chain plus a diuretic; liver albumin, ammonia and glucose links; a
continuous arousal score in place of the discrete `consciousness` string; a
cardiac reserve trait; nephron loss and atherosclerosis as chronic states; and
receptor classes for H1, H2 and serotonin when a drug needs them.

**Which liver functions are worth modelling first** (research answers,
2026-12-22). The liver has hundreds of functions and almost none of them move
fast enough to matter on a call. Three do: coagulation (an INR at or above 1.5
with encephalopathy is the definition of acute liver failure, and a fulminant
case can run an INR of 4 with factor V below 5%), glucose (hypoglycemia is
common in acute liver failure and needs continuous dextrose), and lactate. All
three can deteriorate or normalize within hours, and after hepatic perfusion is
restored, INR, creatinine, lactate and bilirubin can normalize within 48 hours,
which is what distinguishes reversible hypoperfusion from primary liver
disease. So a `pat.liver` object earns its place with those three outputs, each
of which already has a consumer here: `coagulation.js` reads the factors,
`renal.js` and `neuro.js` read glucose, and `metabolic.js` already clears
lactate hepatically.

**Correction.** The queue also listed "respiratory-muscle state and auto-PEEP
ceiling" as structural work still to do. Both are built:
`respiratory.js` computes a tension-time index, a sustainable threshold that
falls with poor oxygen delivery, `pat.respMuscleFatigue` with its own fatigue
and recovery rates, `pat.workOfBreathing`, device unloading, and
`pat.intrinsicPEEP` from trapped volume with a threshold load against applied
PEEP. Guillain-Barre and myasthenia already drive the fatigue field. That entry
should come off the list.

Note that 3.1, 3.2 and 6.6 all want the continuous arousal score, so it is worth
doing with them rather than after.

---

## 11. Known defects

Moved here from `CLAUDE.md`. Found by reading `src/physio/` and the 3D airway
path on `3d-game` at `b372fcd`, plus one more found while checking the
cardiopulmonary coupling in tier 2. Entries that say "measured" were run against
the engine and quote what came back; every other claim is a read of the code, so
grep and confirm it before building on it. None of them is fixed unless its own
entry says so.

- **Compressions generate no coronary perfusion pressure.** Measured from inside
  `updateMyocardialOxygen` during fibrillation with a real stream of `cpr`
  doses, so `pat.cprActive` sat at 0.61 and the compressions were genuinely
  running: `pat.dbp` was 4 to 6 mmHg against a `cvp` of 13 to 15, so
  `perf = max(0, dbp - cvp)` was exactly zero, `coronaryTarget` was zero and the
  myocardium received nothing. Oxygen was not the limit, since `sao2` was 98 to
  100 with ventilation. Real CPR produces an aortic diastolic of roughly 20 to
  40 mmHg and a coronary perfusion pressure of 15 to 25, with ROSC very unlikely
  below 15, which is the number the compression-quality teaching is about. As it
  stands, no quality of CPR buys the heart anything, so the myocardial clock
  runs the same whether the crew compresses well, badly or not at all. This is
  item 4.5's own subject and is the companion to the fibrillation-demand fix:
  the demand side is now right and the supply side is not.
  Note for whoever measures this: `pk.js` resets `pat.cprActive` to 0 every
  tick, so a probe that assigns it directly measures nothing. CPR has to be
  given as repeated `cpr` doses, which is how `pk.js` builds the freshness term.
- **Fibrillation never becomes asystole.** `updateRhythm` returns early for any
  of `asystole`, `PEA` or `VF`, and the `pat.atp < 0.1` asystole trigger sits
  below that return, so it is unreachable for the one rhythm whose energy state
  it was written for. Measured: a fibrillating heart held at an ATP floor of
  0.02 for twenty minutes stayed in VF. Untreated VF degenerating to asystole is
  one of the few things about a long code that every protocol assumes, and the
  monitor should show it.

- **Airway patency is a binary latch and nothing ever re-closes it.**
  `pat.airway` is the string `"clear" | "occluded"`, and `respiratory.js` does
  `if (pat.airway !== "clear") pat.vt = 0`: the whole breath or none of it.
  `pk.js`'s `applyProcedures` sets `pat.airway = "clear"` for any procedure
  carrying `airwayFix` and never unsets it, so letting go of a jaw thrust,
  pulling the OPA back out, or letting the patient slump leaves the airway open
  for the rest of the call. `sim3d/call/patientRuntime.js` works around this
  with a scene-side `airwayHeld` flag whose own comment says the engine cannot
  answer the question; that flag drives only the narrated signs. Only `fbao`
  ever occludes an airway, and it does so from a session flag. Item 3.1 is the
  fix.
- **`fbao` scripts its own bradycardia.** Its `progress()` runs
  `pat.hrBase = clamp(pat.hrBase - dt * 20, 0, 150)`. Complete obstruction
  should reach bradycardia through hypoxia, which `cardiovascular.js` already
  models with a severe-hypoxia term. A stat write under rule 1, and it will
  fight the real mechanism once patency is continuous.
- **Aspiration has no engine state.** `s.aspirated` is a session boolean set
  only in `App.jsx` when an airway device is used on a patient who vomited and
  was not rolled; `conditions.js` answers it for `opioidOD` with
  `pat.hrBase = 128; pat.rrBase = 30`. Nothing in `src/sim3d/` sets it at all,
  so in the 3D game vomiting into an unprotected airway costs nothing beyond
  `airwayFluid`'s shunt term. Item 3.3 is the fix.
- **Dead fields** (rule 2): `pat.assistedRR` (written twice in
  `respiratory.js`, read nowhere), `pat.frc` (set in the constructor from
  `ageProfile.js`'s real formula and multiplied by 1.5 for air trapping, read
  nowhere), `pat.venousReturnResistance` (`cardiovascular.js`, read nowhere),
  and `pat._cardiacScale` (`cardiovascular.js`, read nowhere). The first two
  are worth wiring rather than deleting: `assistedRR` is the rate input 4.1
  needs, and `frc` is the oxygen store 4.3 needs.
- **`pat.drugHr` and `pat.drugSbp` are dead sinks.** `pk.js` still routes
  `fx: { hr }` and `fx: { sbp }` into accumulators nothing reads. No live drug
  declares either any more (every hit in `drugs.js` is a comment recording a
  past fix), so this is a trap rather than a live bug: the next
  `fx: { sbp: -10 }` anybody writes will be silently inert. Delete the sinks or
  make `pk.js` throw on those props. `pat.drugRr` is real and read.
- **The capnograph waveform is a fixed shape.** `ecg.js`'s `capnoPoints()`
  always draws a square alveolar plateau. The obstructive upslope is a taught
  diagnostic finding and `pat.broncho` already exists to drive it; the curare
  cleft and the sudden loss of trace on a dislodged tube are the same
  mechanism's other ends.
- **Two stale "no such mechanism" notes in `protocols/laCounty.js`.** Its own
  comment records that CO exposure has no representable signal because no
  carboxyhemoglobin mechanism exists, and that no dystonic signal exists
  anywhere in the engine. Both are now real state published in `vitals()`
  (`pat.cohb`, `pat.dystonia`), so TP 1238 and TP 1239 can have rules. See 7.6.

---

- **A fibrillating ventricle is scored as nearly quiescent.** Measured, not
  read: with `pat.rhythm` held at `"VF"`, `updateMyocardialOxygen` reports
  `coronaryFlow` 0.00 and `myoO2Balance` a flat -0.200 for as long as the arrest
  lasts, so `pat.atp` drains at 0.03 per minute and takes about 33 minutes of
  zero coronary flow to reach its floor. The supply side is right, and the
  demand side is the problem: the balance says a fibrillating myocardium
  consumes 0.2 against a resting coronary supply near 3.5, about six percent of
  resting demand. Fibrillation is not a resting state, and the real ischemic
  fibrillating heart depletes its high-energy phosphates in minutes. Everything
  downstream of `pat.atp` inherits this: contractility's `atpFactor`, the
  QRS-width and AV-conduction terms, the ischemic ectopy substrate, the
  defibrillation-success limb, and now the post-arrest stun in section 5, which
  is taken from the ATP nadir and is therefore shallow for the same reason. This
  is the one defect here whose fix changes behaviour in every arrest and every
  shock in the game, so it wants its own measured pass rather than a coefficient
  nudge.
- **The post-ROSC adrenergic surge outweighs everything it is supposed to
  compete with.** Measured on a patient arrested ten minutes and shocked back:
  `beta1Tone` sits at 0.88 five minutes after the rhythm returns, against a
  resting 0.175, and decays slowly from there; `svr` holds near 1500 and the
  mean pressure runs 116 to 118 while the ventricle is stunned and vasoplegic.
  So the engine's post-arrest patient is hyperadrenergic, vasoconstricted and
  high-output, which is the opposite of the post-arrest shock the literature
  describes. A real early hypertensive phase does exist, so the surge itself is
  not wrong; its size and its decay are what need measuring against the eight
  hours of falling cardiac index in section 5's sources.
- **A needle cures a pneumothorax outright, and where the pleural pressure
  equilibrates is unmeasured.** Two loose ends left by making tension a real
  pressure. `pk.js`'s `ptxFix` sets `pat.ptx` to null and now empties
  `pat.pleuralPressure` with it, so one needle ends the problem permanently.
  Real needle decompression converts a tension pneumothorax to a simple one, the
  lung stays down, and a 14-gauge catheter kinks, clots or is outpaced by the
  leak often enough that every protocol teaches reassessment; the engine has no
  way to express a partial or failing vent. Separately, the pressure ramp is
  capped at the 18 cmH2O this engine has always used for an established tension,
  which deliberately keeps untreated tension exactly as lethal as it was. A real
  chest keeps accumulating toward equilibrium with whatever airway pressure is
  driving it, which under positive-pressure ventilation is well above 18. Both
  want their own measured pass, and the second changes how lethal every
  untreated tension is.

## 12. Order

1. Airway patency as continuous state. Unblocks 3.2 to 3.5, the position item
   and part of the arousal score.
2. Cough, swallowing and clearance. Small once the first is in, and it is what
   makes level of consciousness mean something.
3. Aspiration as engine state.
4. Ketones as their own state, then euglycemic DKA on top of it.
5. Capnograph morphology and the CO-oximeter, with the stale LA County protocol
   notes corrected. A short, satisfying pass.
6. Tube placement and gastric volume, then gastric insufflation from mask
   pressure on top of it (4.2).
7. Position, then laryngospasm in both grades, then central emesis.

Two of tier 2 jump the queue, because each is a small change to something that
already exists and each is currently wrong rather than merely absent:

- **Carbon dioxide reactivity of cerebral blood flow (4.6)** should be fixed
  first of all. Today the engine rewards hyperventilating a head injury, which
  is the opposite of what the outcome data says, and that is worse than having
  no mechanism at all.
- **The delivered rate in the intrathoracic pressure term (4.1)** is a few
  lines, it retires a dead field, and it is what makes bagging too fast cost
  something.

Then the oxygen store (4.3), which is the other dead field, and the lethal-triad
edges (4.8), which are small additions to a mechanism that already works.

Shock (section 5) is mostly acceptance tests over machinery that exists, so it
costs little: run its counterexamples against the current engine first and let
the failures pick the work. Its three real additions are microvascular oxygen
extraction, a post-arrest shock state, and tension physiology as a real pleural
pressure.

Tier 3's everyday-call work runs alongside this rather than after it, since it
touches different modules: glucose and brain fuel, then syncope and recovery,
then nonhemorrhagic fluid loss, then postictal recovery, then abdominal
examination mechanics. Pulmonary congestion (4.9) is the one tier 2 item that
belongs with that group by subject even though it sits with the coupling work
by mechanism, and it is the largest single correction in this document.

Items 1 to 3 and 6 all touch `respiratory.js` and `pk.js`'s procedure block,
which the 3D airway work (`sim3d/interact/adjuncts.js`,
`sim3d/call/patientRuntime.js`) also reads. Do them as one branch in that order
rather than in parallel.

---

## 13. References

References 1 to 29 are numbered as in the material tier 2 came from, 30 to 43
as in the material tier 3 came from, and 44 to 57 as in the shock material,
each renumbered to run on. The research answers of 2026-12-22, cited inline by
date, carried no numbered list. Three were
spot-checked against their sources while writing it: [1] (the 0 of 36 and 36 of
36 insufflation figures), [3], and [14] (the adjusted relative risks of 7.99 and
2.05, with the wide confidence interval and the advanced-airway-only caveat).
**[2] could not be confirmed as published**: a trial of that exact title is
registered (NCT07591909) but no BMC Pulmonary Medicine paper for it was found,
so treat it as a registered trial rather than a published source. The rest were
carried over as given and have not been checked one by one.

1. Evaluation of Adequacy of Ventilation and Gastric Insufflation at Three Levels of Inspiratory Pressure for Facemask Ventilation During Induction of Anaesthesia: A Randomised Controlled Trial. Gamal M, Mostafa M, Farrag Y, et al. Anaesthesia, Critical Care & Pain Medicine. 2022;41(5):101132. doi:10.1016/j.accpm.2022.101132.
2. The airway pressures during bag-valve-mask ventilation: a randomized crossover manikin trial. Suleyman Ibze, Ramazan Sivil, Ali Vefa Sayrac, et al. BMC Pulmonary Medicine. 2026. (Unconfirmed; see the note above.)
3. Fast or Slow Rescue Ventilations: A Predictive Model of Gastric Inflation. Fitz-Clarke JR. Respiratory Care. 2018;63(5):502-509. doi:10.4187/respcare.05620.
4. Death by Hyperventilation: A Common and Life-Threatening Problem During Cardiopulmonary Resuscitation. Aufderheide TP, Lurie KG. Critical Care Medicine. 2004;32(9 Suppl):S345-51. doi:10.1097/01.ccm.0000134335.46859.09.
5. Airway and ventilation management during cardiopulmonary resuscitation and after successful resuscitation. Newell C, Grier S, Soar J. Critical Care (London, England). 2018;22(1):190. doi:10.1186/s13054-018-2121-y.
6. Preoxygenation and General Anesthesia: A Review. Bouroche G, Bourgain JL. Minerva Anestesiologica. 2015;81(8):910-20.
7. Preoxygenation With and Without Positive End-Expiratory Pressure in Lung-Healthy Volunteers: A Randomized Clinical Trial. Roveri G, Camporesi A, Hofer A, et al. JAMA Network Open. 2025;8(5):e2511569. doi:10.1001/jamanetworkopen.2025.11569.
8. Preoxygenation: Physiologic Basis, Benefits, and Potential Risks. Nimmagadda U, Salem MR, Crystal GJ. Anesthesia and Analgesia. 2017;124(2):507-517. doi:10.1213/ANE.0000000000001589.
9. Evidence-based Emergency Tracheal Intubation. DeMasi SC, Casey JD, Semler MW. American Journal of Respiratory and Critical Care Medicine. 2025;211(7):1156-1164. doi:10.1164/rccm.202411-2165CI.
10. Emergency Medicine Updates: The Physiologically Difficult Airway. Lacy AJ, Long B, Gottlieb M, Mosier JM. The American Journal of Emergency Medicine. 2026;108:180-191. doi:10.1016/j.ajem.2026.07.017.
11. Different forms of bystander cardiopulmonary resuscitation in out-of-hospital cardiac arrest. Riva G, Hollenberg J. Journal of Internal Medicine. 2021;290(1):57-72. doi:10.1111/joim.13260.
12. Cardiopulmonary Resuscitation Quality: Improving Cardiac Resuscitation Outcomes Both Inside and Outside the Hospital: A Consensus Statement From the American Heart Association. Meaney PA, Bobrow BJ, Mancini ME, et al. Circulation. 2013;128(4):417-35. doi:10.1161/CIR.0b013e31829d8654.
13. Part 7: Adult Basic Life Support: 2025 American Heart Association Guidelines for Cardiopulmonary Resuscitation and Emergency Cardiovascular Care. Kleinman ME, Buick JE, Huber N, et al. Circulation. 2025;152(16_suppl_2):S448-S478. doi:10.1161/CIR.0000000000001369.
14. Adverse Prehospital Events and Outcomes After Traumatic Brain Injury. Maiga AW, Lin HS, Wisniewski SR, et al. JAMA Network Open. 2025;8(1):e2457506. doi:10.1001/jamanetworkopen.2024.57506.
15. Prehospital Guidelines for the Management of Traumatic Brain Injury, 3rd Edition. Lulla A, Lumba-Brown A, Totten AM, et al. Prehospital Emergency Care. 2023;27(5):507-538. doi:10.1080/10903127.2023.2187905.
16. Impact of oxygen and carbon dioxide levels on mortality in moderate to severe traumatic brain injury: a systematic review and meta-analysis. Atkin-Jones T, Solorzano-Aldana MC, Rezk A, et al. Critical Care (London, England). 2025;29(1):357. doi:10.1186/s13054-025-05604-3.
17. Haemodynamic Changes in Trauma. Kirkman E, Watts S. British Journal of Anaesthesia. 2014;113(2):266-75. doi:10.1093/bja/aeu232.
18. Hemorrhagic Shock With Paradoxical Bradycardia. Barriot P, Riou B. Intensive Care Medicine. 1987;13(3):203-7. doi:10.1007/BF00254705.
19. The non-haemorrhagic vagal response to trauma: a review of hypotensive and bradycardic responses to injury in the absence of bleeding. Woods J, Turner J, Hughes A, Davies G, Grier G. European Journal of Trauma and Emergency Surgery. 2024;50(5):1995-2004. doi:10.1007/s00068-024-02648-y.
20. Trauma-induced coagulopathy. Moore EE, Moore HB, Kornblith LZ, et al. Nature Reviews Disease Primers. 2021;7(1):30. doi:10.1038/s41572-021-00264-3.
21. A recommended early goal-directed management guideline for the prevention of hypothermia-related transfusion, morbidity, and mortality in severely injured trauma patients. Perlman R, Callum J, Laflamme C, et al. Critical Care (London, England). 2016;20(1):107. doi:10.1186/s13054-016-1271-z.
22. Trauma-Induced Coagulopathy: What You Need to Know. Buzzard L, Schreiber M. The Journal of Trauma and Acute Care Surgery. 2024;96(2):179-185. doi:10.1097/TA.0000000000004170.
23. Oxygen Therapy Part 2, Indications and Toxicity. Wemple ML, Swenson KE, Swenson ER. NEJM Evidence. 2023;2(7):EVIDra2300111. doi:10.1056/EVIDra2300111.
24. The effect of 50% oxygen on PtCO2 in patients with stable COPD, bronchiectasis, and neuromuscular disease or kyphoscoliosis: randomised cross-over trials. Pilcher J, Thayabaran D, Ebmeier S, et al. BMC Pulmonary Medicine. 2020;20(1):125. doi:10.1186/s12890-020-1132-z.
25. Otolaryngological and Dental Surgery. Olutoye OA, Chandrakantan A, Watcha M. Chapter 34.
26. Laryngospasm: review of different prevention and treatment modalities. Alalami AA, Ayoub CM, Baraka AS. Paediatric Anaesthesia. 2008;18(4):281-8. doi:10.1111/j.1460-9592.2008.02448.x.
27. Pediatric laryngospasm. Hampson-Evans D, Morgan P, Farrar M. Paediatric Anaesthesia. 2008;18(4):303-7. doi:10.1111/j.1460-9592.2008.02446.x.
28. Aspiration Pneumonia. Mandell LA, Niederman MS. The New England Journal of Medicine. 2019;380(7):651-663. doi:10.1056/NEJMra1714562.
29. Aspiration pneumonia. Blomberg B, Sharda N. Chapter 40.
30. Methods and Implementation of the 2019 EMS Practice Analysis. Panchal AR, Rivard MK, Cash RE, et al. Prehospital Emergency Care. 2022;26(2):212-222. doi:10.1080/10903127.2020.1856985.
31. The consequences of hypoglycaemia. Amiel SA. Diabetologia. 2021;64(5):963-970. doi:10.1007/s00125-020-05366-3.
32. Glycaemic thresholds for counterregulatory hormone and symptom responses to hypoglycaemia in people with and without type 1 diabetes: a systematic review. Verhulst CEM, Fabricius TW, Teerenstra S, et al. Diabetologia. 2022;65(10):1601-1612. doi:10.1007/s00125-022-05749-8.
33. 2018 ESC Guidelines for the Diagnosis and Management of Syncope. Brignole M, Moya A, de Lange FJ, et al. European Heart Journal. 2018;39(21):1883-1948. doi:10.1093/eurheartj/ehy037.
34. Baroreflex Dysfunction. Kaufmann H, Norcliffe-Kaufmann L, Palma JA. The New England Journal of Medicine. 2020;382(2):163-178. doi:10.1056/NEJMra1509723.
35. Hyperglycaemic crises in adults with diabetes: a consensus report. Umpierrez GE, Davis GM, ElSayed NA, et al. Diabetologia. 2024;67(8):1455-1479. doi:10.1007/s00125-024-06183-8.
36. Diabetic ketoacidosis (DKA), hyperglycaemic hyperosmolar state (HHS) and lactic acidosis. Idris I, Bilous R, Donnelly R. Chapter 12.
37. The postictal state, what do we know? Pottkamper JCM, Hofmeijer J, van Waarde JA, van Putten MJAM. Epilepsia. 2020;61(6):1045-1061. doi:10.1111/epi.16519.
38. Prolonged postictal deficit: uncomplicated Todd's palsy or nonconvulsive status epilepticus? Kermorvant H, Di Caprio KL, Damien C, et al. Epilepsia. 2026;67(5):2294-2304. doi:10.1002/epi.70140.
39. Approach to the patient with acute abdomen. Sherman CB, McQuaid K. Chapter 36.
40. Referred Abdominal Pain. Lax Y, Singh A. Pediatrics in Review. 2020;41(8):430-433. doi:10.1542/pir.2019-0221.
41. Acute Abdominal Pain in Adults: Evaluation and Diagnosis. Yew KS, George MK, Allred HB. American Family Physician. 2023;107(6):585-596.
42. Acute heart failure. Arrigo M, Jessup M, Mullens W, et al. Nature Reviews Disease Primers. 2020;6(1):16. doi:10.1038/s41572-020-0151-7.
43. Dyspnea in heart failure: pathophysiology, clinical assessment, and evidence from clinical trials. Garus M, Guzik M, Tymkow R, et al. Heart Failure Reviews. 2026;31(1):88. doi:10.1007/s10741-026-10659-7.
44. Circulatory Shock. Vincent JL, De Backer D. The New England Journal of Medicine. 2013;369(18):1726-34. doi:10.1056/NEJMra1208943.
45. Detailing the cardiovascular profile in shock patients. De Backer D. Critical Care (London, England). 2017;21(Suppl 3):311. doi:10.1186/s13054-017-1908-6.
46. Hemorrhagic Shock. Cannon JW. The New England Journal of Medicine. 2018;378(4):370-379. doi:10.1056/NEJMra1705649.
47. Pediatric Shock Review. Bjorklund A, Resch J, Slusher T. Pediatrics in Review. 2023;44(10):551-565. doi:10.1542/pir.2022-005630.
48. A Guide to the Use of Vasopressors and Inotropes for Patients in Shock. Mergoum AM, Rhone AR, Larson NJ, et al. Journal of Intensive Care Medicine. 2025;40(7):726-738. doi:10.1177/08850666241246230.
49. Current Concepts in Resuscitation. Pieracci FM, Biffl WL, Moore EE. Journal of Intensive Care Medicine. 2012;27(2):79-96. doi:10.1177/0885066610394318.
50. Vasopressor Choice and Timing in Vasodilatory Shock. Wieruszewski PM, Khanna AK. Critical Care (London, England). 2022;26(1):76. doi:10.1186/s13054-022-03911-7.
51. Cardiogenic Pulmonary Edema. Dobbe L, Rahman R, Elmassry M, Paz P, Nugent K. The American Journal of the Medical Sciences. 2019;358(6):389-397. doi:10.1016/j.amjms.2019.09.011.
52. Measuring and managing pulmonary edema in ARDS: a narrative review. Schippers JR, Bogaard HJ, Aman J. Critical Care (London, England). 2026;30(1):258. doi:10.1186/s13054-026-06015-8.
53. Burn injury. Jeschke MG, van Baar ME, Choudhry MA, et al. Nature Reviews Disease Primers. 2020;6(1):11. doi:10.1038/s41572-020-0145-5.
54. Post-Resuscitation Shock: Recent Advances in Pathophysiology and Treatment. Jozwiak M, Bougouin W, Geri G, Grimaldi D, Cariou A. Annals of Intensive Care. 2020;10(1):170. doi:10.1186/s13613-020-00788-z.
55. Mixed Cardiogenic-Vasodilatory Shock: Current Insights and Future Directions. Jentzer JC, Berg DD, Chonde MD, et al. JACC Advances. 2025;4(1):101432. doi:10.1016/j.jacadv.2024.101432.
56. The European guideline on management of major bleeding and coagulopathy following trauma: sixth edition. Rossaint R, Afshari A, Bouillon B, et al. Critical Care (London, England). 2023;27(1):80. doi:10.1186/s13054-023-04327-7.
57. SCAI SHOCK Stage Classification Expert Consensus Update. Naidu SS, Baran DA, Jentzer JC, et al. Journal of the American College of Cardiology. 2022;79(9):933-946. doi:10.1016/j.jacc.2022.01.018.
