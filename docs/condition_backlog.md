## 8. Target condition library

The set the simulator is aiming at, for the condition-library workstream (see CLAUDE.md). **Roughly 280 entries against 188 currently implemented, direct
count as of 2026-09-03's `amiodaroneOverdose` addition (a previous item in the queue's
standing workstream, not a previous item in the queue's condition-library backlog — a
`CONDITIONS` entry regardless, so it bumps this total; see section 3's
topmost entry) on top of the prior 187 from this session's multi-agent
batch's SECOND wave (2026-09-01,
+5: Necrotizing Fasciitis, Neuroleptic Malignant Syndrome, Cocaine
Toxicity, Malaria, Dengue Fever — see section 3's topmost entry) — see this
section's own closing paragraph below the "already implemented" list for
the full reconciliation note.** Running tally as of the PRIOR session (161)
follows below for historical trace, not the current total: (+1 this
session from `cyanidePoisoning`, a previous item in the queue's own suggested "carbon monoxide
and cyanide toxicity" batch, its second half — see section 3's newest entry;
+1 from a real backfill gap, `diabetesT2`, found by the same direct-count
check, not built this session; +1 from `tricyclicOverdose`, a previous item in the queue's
own suggested batch, the PRIOR session — see section 3; 33 before
the first cardiac-conditions batch; +15 from that batch; +1 from the items-8-20
batch (`uterineAtony`); +17 from the items-22/26-plus-respiratory batch; +5
from the second cardiac-conditions batch; +54 from an earlier session's neuro/
endocrine sweep; +1 from `hyperkalemiaMissedDialysis`; +1 from
`rocuroniumOverdose` (a previous item in the queue's overdose-condition workstream); +16
from an earlier batch's electrolyte + shock/GI/vascular/psychiatric batch;
+8 from an earlier session's OB/GYN hemorrhage + AAA + GI batch; +1 from
`carbonMonoxidePoisoning`. **The 152 figure
this paragraph used to carry was stale, confirmed by direct count against
the tree (lesson 16) while updating it this session** — grepping
`Object.keys(CONDITIONS).length` returns 156 conditions BEFORE this
session's own addition, not 152; the named "already implemented" list below
had silently fallen 4 conditions behind the real tree
(`diltiazemOverdose`/`metoprololOverdose`/`toxicInhalationChlorine`/
`atropineOverdose`, all real, all shipped in earlier sessions per section 3,
none ever added to the list below). Those four are now added alongside
`carbonMonoxidePoisoning`; 157 was the real, grep-confirmed total at that
point. This session adds `tricyclicOverdose` (a previous item in the queue's own suggested
batch) on top of that, for the 158 now current. The categorized
lists below are the REMAINING backlog: a condition is REMOVED from its category
list the session it ships (see the standing rule in section 4), so the categories
shrink as the "already implemented" list grows and nothing is built twice.

**Already implemented (187, direct count — see this list's own closing
paragraph below for why the enumerated names below undercount that)** — for
these the job is step (b) review and deepening,
not a build from nothing. Several are thinner than the engine can support:

`aorticDissection`, `chf`, `ami`, `acs`, `stableAngina`, `unstableAngina`, `nstemi`,
`healthyPregnancy`, `copd`,
`chronicKidneyDisease`, `chronicHeartFailure`, `coronaryArteryDisease`,
`cardiogenicShock`, `takotsubo`, `svt`, `pe`, `fbao`, `crushSyndrome`,
`opioidOD`, `anaphylaxis`, `asthma`, `appendicitis`, `pneumoniaSepsis`,
`seizurePostictal`, `polytraumaFall`, `traumaPregnant`, `polytraumaMoto`,
`pediatricDrowning`, `abdominalGSW`, `stabChestTension`, `neonatalTransition`,
`hypoglycemiaMaskedBleed` (the `maskedBleed` scenario — a distracting-injury
teaching pattern rather than a single diagnosis, see section 3),
`acquiredLongQT` (a previous item in the queue — hypokalemia + hypomagnesemia + bradycardia +
a chronic QT-prolonging medication converging on a real, self-initiating
torsades substrate; see section 3), and — from the cardiac-conditions batch,
most recent session — `thirdDegreeAVBlock`, `firstDegreeAVBlock`,
`atrialFibrillation` (covers both plain and RVR presentations — a scenario
parameterizes the rate via its own `patient:` override), `atrialFlutter`,
`secondDegreeAVBlockTypeI`, `secondDegreeAVBlockTypeII`, `monomorphicVT`,
`wpw`, `pericardialTamponade`, `symptomaticBradycardia`, `digoxinToxicity`,
`pericarditis`, `myocarditis`, `hypertensiveUrgency`,
`hypertensiveEmergency`, and — from the items-8-20 batch, most recent
session — `uterineAtony` (a previous item in the queue, scenario `pph`/OBGY-043: uterine
atony as the leading, most field-treatable cause of postpartum hemorrhage;
see section 3), and — from THIS session's items-22/26-plus-respiratory
batch — `sickleCellCrisis` (a previous item in the queue), `heatStroke` (a previous item in the queue),
`spontaneousPneumothorax`, `openPneumothorax`, `hemothorax`,
`pleuralEffusion`, `ards`, `aspirationPneumonitis`, `bronchitis`,
`bronchiolitis`, `pertussis`, `influenzaPneumonia`, `covidPneumonia`,
`croup`, `epiglottitis`, `cysticFibrosisExacerbation`,
`tuberculosisHemoptysis`, and — from THIS session's second cardiac-conditions
batch — `prematureVentricularContractions`, `prematureAtrialContractions`,
`sickSinusSyndrome`, `electricalStorm`, `aicdMalfunction`, and — from THIS
session's neuro/endocrine sweep (a previous item in the queue) — Neurologic:
`activeSeizureGTC`, `statusEpilepticus`, `epilepsy`, `febrileSeizure`,
`simplePartialSeizure`, `complexPartialSeizure`, `absenceSeizure`, `migraine`,
`clusterHeadache`, `tensionHeadache`, `trigeminalNeuralgia`,
`peripheralVertigo`, `centralVertigo`, `guillainBarre`,
`myastheniaGravisCrisis`, `bellsPalsy`, `dementia`, `meningitis`,
`encephalitis`, `toxicMetabolicEncephalopathy`, `delirium`,
`hypoxicBrainInjury`, `increasedICP`, `ischemicStroke`, `tia`,
`intracerebralHemorrhage`, `subarachnoidHemorrhage`; Endocrine/Metabolic:
`diabeticKetoacidosis`, `hyperosmolarHyperglycemicState`,
`severeHypoglycemia`, `typeIDiabetes`, `diabetesT2` (a real, already-shipped
condition this list had silently fallen behind on — see the header paragraph
above), `alcoholicKetoacidosis`,
`starvationKetosis`, `hyperthyroidism`, `thyroidStorm`, `hypothyroidism`,
`myxedemaComa`, `addisonianCrisis`, `cushingSyndrome`, `siadh`,
`diabetesInsipidus`, `refeedingSyndrome`, `hyperammonemia`; plus a previous item in the queue's own conditions: `hypertension`, `hyperlipidemia`,
`diabeticVasculopathy`, `copdExacerbation`, `esophagealVaricealHemorrhage`,
`allergicReactionModerate`, `vasovagalSyncope`, `minorSprain`,
`chronicBackPain`, `excitedDelirium`, `hyperkalemiaMissedDialysis`, and
`rocuroniumOverdose` (a previous item in the queue's overdose-condition workstream) — and,
from THIS session's electrolyte + shock/GI/vascular/psychiatric batch,
the entire Electrolyte category: `hypokalemia`, `hypercalcemia`,
`hypocalcemia`, `hypermagnesemia`, `hypomagnesemia`, `hyponatremia`,
`hypernatremia`, `severeMetabolicAcidosis`; plus `neurogenicShock`,
`acuteMesentericIschemia`, `acuteCholecystitis`, `lowerGIBleed`,
`upperGIBleed`, `acuteLimbIschemia`, `deepVeinThrombosis`,
`panicAttackHyperventilation` (144 conditions at that point — the
Electrolyte category was removed in full, and the Shock states/
Gastrointestinal/Vascular-Hematology/Psychiatric categories were all
updated to remove what shipped); and, from THIS session's OB/GYN
hemorrhage + AAA + GI batch, `ectopicPregnancyRuptured`,
`placentalAbruption`, `placentaPrevia`, `ovarianTorsion`,
`rupturedOvarianCyst`, `abdominalAorticAneurysm`, `acutePancreatitis`,
`bowelObstruction` (152 conditions implemented at that point — the
Obstetric/Gynecologic, Vascular/Hematology, and Gastrointestinal
categories below are all updated to remove what shipped, not just added
here); plus four real, already-shipped conditions this list had fallen
behind on (found and backfilled this session, see the header paragraph
above): `diltiazemOverdose`, `metoprololOverdose` (a previous item in the queue's
overdose-condition workstream), `toxicInhalationChlorine` (a previous item in the queue's
physiology half), `atropineOverdose` (a previous item in the queue); and, from THIS
session's condition-library batch, `carbonMonoxidePoisoning` (a previous item in the queue,
Toxicology); and, from THIS session, `tricyclicOverdose` (a previous item in the queue,
Toxicology — see section 3's newest entry); and, from the MOST RECENT
session, `cyanidePoisoning` (a previous item in the queue, Toxicology — see section 3's
newest entry); and, from THIS session's multi-agent parallel batch,
`hocmObstructive` (HOCM, shipped between the last count and this one — see
its own section 3 entry immediately below this session's newest one),
`acquiredMethemoglobinemia` (a previous item in the queue) and `serotoninSyndrome`
(a previous item in the queue, Toxicology); and, from this SAME session's second wave,
`necrotizingFasciitis`, `neurolepticMalignantSyndrome`, `cocaineToxicity`,
`malaria` (a genuinely new pure-hemolysis mechanism, `updateHemolysis` in
metabolic.js) and `dengueFever` (see section 3's topmost entry); and, from
a later session, `toxicShockSyndrome` (INFD-052, condition-library
workstream, see section 3's newest entry) —
**188 conditions implemented in total now, confirmed by direct count
against the tree**
(`Object.keys(CONDITIONS).length`), not the running tally alone (lesson
16). That is MORE than this paragraph's own name-by-name arithmetic would
predict — the gap between a maintained running list and the real tree has
recurred repeatedly across sessions (see the `diabetesT2`/
`diltiazemOverdose`/etc. backfills above), and each successive session's
direct count confirms it keeps widening rather than closing. A full
name-by-name reconciliation of this list against `Object.keys(CONDITIONS)`
is genuinely overdue but was not attempted this session (large, separate
audit work, out of scope for a parallel physiology batch) — treat the 187
figure as the trustworthy total and this list's own enumerated names as an
incomplete, but not misleading, subset of it.

Note that some entries below overlap these at finer grain — it separates the AV
blocks and shock states that are presently collapsed or absent. That granularity
is the point: the difference between a Mobitz I and a Mobitz II is exactly the
kind of distinction a candidate is being trained to make, and it has to emerge
from conduction physiology rather than from a label. The coronary triad
(stable / unstable angina / NSTEMI) plus acs and ami now cover the ischemic
spectrum end to end: fixed-plaque demand ischemia that resolves with rest;
rest ischemia without necrosis; subendocardial infarct (limitable); the evolving
NSTE-ACS that can be prevented; and the completed transmural STEMI.

### Cardiac
Pacemaker Failure · Pacemaker Syndrome

*(Infective Endocarditis shipped this session in scoped form (fever/bacteremia
+ valve involvement + one timed embolic event) — the full vegetation-growth
composite remains open, see section 3. Aortic Stenosis and acute Mitral
Regurgitation both shipped this session — see section 3's newest entries.
Hypertrophic Obstructive Cardiomyopathy shipped 2026-09-01 (see section 3's
newest entry) — a real dynamic LVOTO mechanism now exists (composed into the
already-built aorticStenosisSeverity/eaEff channel), closing the gap
takotsubo's own entry had flagged. Mitral Valve Disease's chronic/stenotic
forms shipped this session as `mitralStenosis` — see section 3's newest
entry; the remaining valve-disease backlog is now just Pacemaker Failure
and Pacemaker Syndrome.)*

*(This category shrank from 22 entries to 6, then to the 6 above, across two
cardiac-conditions batches — see section 3 for the full writeup of both.
The second batch shipped `prematureVentricularContractions`,
`prematureAtrialContractions`, `sickSinusSyndrome`, `electricalStorm`, and
`aicdMalfunction` — all five reusing existing machinery rather than adding
new cardiovascular.js state (see section 3's entry for exactly what each
reused). **Pulseless Electrical Activity (PEA), Asystole, and Ventricular
Fibrillation are REMOVED from this list, not built, on the same reasoning
already applied once to VF and once to Respiratory Distress/Failure/Arrest**:
all three are already fully-implemented, already-verified terminal RHYTHM
STATES (mechAct=0, the PERFUSING/non-PERFUSING state machine, real entry and
exit transitions — cardiovascular.js), not distinct disease entities with
their own pathophysiology to model. A witnessed-arrest scenario starting a
patient directly in any of the three (a `rhythm:` patient override, the same
idiom `atrialFibrillation`/`atrialFlutter` already use) is a cheap,
content-only follow-up whenever one is wanted — not physiology-engine work.
**Infective Endocarditis** shipped this session in scoped form (see section 3)
— the full vegetation-growth composite (size/growth over time, skin findings,
right-sided pulmonary emboli) remains its own future batch. **Hypertrophic
Obstructive Cardiomyopathy shipped 2026-09-01** (see section 3's newest
entry) — the dynamic-LVOTO mechanism the engine previously lacked (the same
gap takotsubo's own entry flagged) now exists, composed into the already-built
aorticStenosisSeverity/eaEff resistance-in-series channel rather than a
parallel one. **Aortic Stenosis and acute
Mitral Regurgitation both shipped this session** (see section 3) — the
valve-resistance-in-series/regurgitant-fraction mechanisms they needed turned
out to already exist (built for a previous item in the queue, never wired to a condition).
**Mitral Valve Disease's chronic/degenerative forms** would need the same
mechanism family, mechanistically distinct from vascular tone (SVR/
baseSVR) — approximating through baseSVR would conflate a fixed
anatomic obstruction with vasodilation/vasoconstriction, a real
mechanism-category error this project's own discipline forbids. **Pacemaker
Failure and Pacemaker Syndrome — investigated this batch, deliberately NOT
built, for two different reasons.** Pacemaker Syndrome's defining physiology
IS loss of AV synchrony/atrial kick from ventricular-only pacing — but the
atrialFibrillation entry above already documents that wiring the engine's own
NO_ATRIAL_KICK atrial-elastance term into the AUTHORITATIVE full-loop ODE
solver was tried and MEASURED WORSE (an emergent LA-pressure-backup
compensation nets MORE filling, not less) — retrying the identical approach
here would repeat an already-documented dead end (lesson 4/8's own
discipline), and no different mechanism for the syndrome's hemodynamic
compromise was identified this batch. Pacemaker Failure (loss of capture in a
device-dependent patient) is mechanistically near-identical to the already-
shipped `thirdDegreeAVBlock` — chronic complete block with a fixed
ventricular-escape hr — and building it without a genuine implanted-device
state layer (battery/lead status, spike-without-capture as a distinct ECG
finding from CHB's "no spikes at all") would just be `thirdDegreeAVBlock`
with different narrative text, the exact decorative-duplication pattern
section 1 forbids. A real implanted-device layer is a legitimate, separately-
scoped mechanism (it would ALSO unblock AICD Malfunction's "device fails to
shock a true VF" variant, not built this batch — only the inappropriate-
shock variant was) — filed as its own future batch rather than faked. A
"plain, rate-controlled" **Atrial Fibrillation** presentation (distinct from
RVR) is NOT listed here since the shipped `atrialFibrillation` condition's
mechanism already covers it — composing it with a scenario's own
`patient:{hr:78}`-style override gets one for free, no new condition needed.)*

### Neurologic

*(EMPTY — the entire category shipped this session. See section 3's neuro/
endocrine sweep entry for the full writeup. Thrombotic/Embolic Stroke were
folded into `ischemicStroke` by time-course rather than built separately
(the same reasoning that kept plain-rate-controlled AFib from needing its
own condition) — a stuttering thrombotic course would need beat-by-beat
tracking this continuous-tick engine has the same documented limitation
modeling as afib/flutter's own R-R irregularity. Cushing Reflex and Brain
Herniation Syndrome were deliberately NOT built as separate conditions —
both are now genuinely EMERGENT properties of `increasedICP`/
`intracerebralHemorrhage`/`subarachnoidHemorrhage`'s shared `icpMassEffect`
mechanism (Cushing's triad fires automatically once `pat.icp>25`; herniation
is the same variable reaching its own lethal ceiling), the same "staging
label, not a disease" reasoning already applied to PEA/Asystole/VF.)*

### Endocrine / Metabolic

*(EMPTY — the entire category shipped this session except Lactic Acidosis,
deliberately RETIRED rather than built: `pat.lactate` is already a real,
multi-source emergent observable (sepsis, sympathetic tone, ischemia), not a
primary disease needing its own condition — the same reasoning already
applied to PEA/Asystole/VF and Respiratory Distress/Failure/Arrest. See
section 3's neuro/endocrine sweep entry for the full writeup.)*

### Electrolyte
Severe Metabolic Alkalosis · Hypophosphatemia · Hyperphosphatemia ·
Mixed Acid-Base Disorder

*(Hyperkalemia shipped as `hyperkalemiaMissedDialysis`, and THIS session
shipped every other entry that had a real engine handle to reuse —
`hypokalemia`, `hypercalcemia`, `hypocalcemia`, `hypermagnesemia`,
`hypomagnesemia`, `hyponatremia`, `hypernatremia`, `severeMetabolicAcidosis`
— see the "already implemented" list and section 3's newest entry for the
full mechanism writeup. What's left needs either a new mechanism this
engine doesn't have (Hypophosphatemia/Hyperphosphatemia — no phosphate
model exists anywhere in `physio/`, confirmed by grep before this session's
batch started) or a real, deliberate design decision rather than reuse
(Severe Metabolic Alkalosis would need a genuinely new respiratory-
compensation term — `respiratory.js`'s Winter's-formula term is
one-directional, hypoventilation-for-alkalosis compensation was not
attempted this session, deliberately, to keep this batch's mechanisms all
independently verified rather than adding one un-measured new term under
time pressure; Mixed Acid-Base Disorder is a real category, not a single
disease, and needs its own scoped design pass before being built.)*

### Respiratory
Smoke Inhalation Injury (see note) · Pulmonary Edema (non-cardiogenic) ·
Mucus Plug Airway Obstruction ·
Tracheostomy Obstruction ·
Tracheostomy Dislodgement

*(This category shrank sharply in a single session (most
recent) — thirteen new conditions shipped: `bronchitis`, `bronchiolitis`,
`pertussis`, `influenzaPneumonia`, `covidPneumonia`, `croup`, `epiglottitis`,
`spontaneousPneumothorax`, `openPneumothorax`, `hemothorax`,
`pleuralEffusion`, `ards`, `aspirationPneumonitis`, plus
`cysticFibrosisExacerbation` and `tuberculosisHemoptysis` — see section 3
for the full writeup, including two genuine new engine mechanisms this batch
built (`pat.pleuralEffusion`, a shared external-lung-compression handle for
hemothorax/effusion, and `pat.upperAirwayObstruction`, a separate
non-beta-2-responsive resistance axis for croup/epiglottitis) and a real,
previously-inert bug fix (the vented chest seal procedure had `fx:{}` —
completely dead — despite three existing trauma scenarios' own resolve()
text already claiming it prevented tension physiology).
**Upper Respiratory Infection was deliberately NOT given a `CONDITIONS`
entry and is not listed here** — same reasoning `doa`/`prankCall` already
established (section 4's own note): its physiology is genuinely trivial (a
mild self-limited illness with no meaningful systemic derangement), so a
condition would write fields nothing meaningfully reads, the exact
decorative-mechanism pattern section 1 forbids. It shipped as a
content-only scenario instead (`upperRespiratoryInfection`, MISC-041), the
same pattern `minorSprain`/`chronicBackPain` use.
**Respiratory Distress / Respiratory Failure / Respiratory Arrest are
REMOVED from this list, not built, on the same reasoning the cardiac batch
already applied to Ventricular Fibrillation**: these are clinical STAGING
labels along a continuum this engine already produces emergently
(respiratory drive suppression, fatigue-driven hypoventilation, progressive
hypoxia/hypercapnia — all pre-existing, already-verified mechanisms in
`respiratory.js`), not distinct disease entities with their own
pathophysiology. They are already exercised by existing scenarios
(`resp`, `respArrest`, `pneumoniaSepsis`'s own respiratory-failure limb,
and now this batch's own `ardsTransfer`) — there was never a missing
mechanism here, only a mislabeled backlog entry.
**Smoke Inhalation Injury remains genuinely deferred** — it needs a real
carboxyhemoglobin mechanism (pulse oximetry cannot distinguish COHb from
O2Hb, so displayed SpO2 reads falsely normal — the actual teaching point)
that this session did not build, and which the Toxicology category's own
then-unbuilt Carbon Monoxide Poisoning entry would share; building it
piecemeal for one condition risked having to redo it for the other. **UPDATE
(a later session): that mechanism is now real** — `carbonMonoxidePoisoning`
shipped with a genuine `pat.cohb`/`pat.caO2` pulse-ox-blindspot mechanism
(see section 3's own entry). Smoke Inhalation Injury and Cyanide Poisoning
can both reuse it directly rather than build it from scratch; neither was
attempted in that same session, per its own "one condition per batch"
discipline. See a previous item in the queue for the original fuller reasoning.)*

### Toxicology / Poisoning
Acetaminophen Overdose ·
Aspirin Toxicity · Beta Blocker Overdose ·
Calcium Channel Blocker Overdose ·
Methamphetamine Toxicity ·
Benzodiazepine Overdose · Alcohol Intoxication · Alcohol Withdrawal ·
Opioid Withdrawal · Caustic Acid Ingestion · Alkali Ingestion · Synthetic Cannabinoid Intoxication ·
Fentanyl Overdose ·
Hallucinogen Toxicity ·
MDMA Toxicity ·
Inhalant Abuse ·
Scorpion Envenomation ·
Spider Envenomation
(Snake/crotaline Envenomation shipped as `envenomation`; Hydrocarbon Aspiration,
Lithium Toxicity, Iron Overdose, and Marine (box jellyfish) Envenomation all
shipped this session — see section 3)

### Shock states
Hypovolemic Shock · Hemorrhagic Shock · Non-Hemorrhagic Hypovolemic Shock ·
Burn Shock · Obstructive Shock ·
(Septic Shock shipped this session as `septicShock` — see section 3)
Metabolic Shock · Undifferentiated Shock ·
Mixed Shock ·
Post-Cardiac Arrest Syndrome

*(Neurogenic Shock shipped this session — see the "already implemented"
list and section 3's newest entry: reuses `pat.vasodilation`, the same
distributive-shock handle `addisonianCrisis`/`anaphylaxis` already use.)*

### Vascular / Hematology
Femoral Artery Hemorrhage · Carotid Artery Hemorrhage ·
Brachial Artery Hemorrhage · Radial Artery Hemorrhage · Anemia ·
Sickle Cell Disease · Hemophilia · Disseminated Intravascular Coagulation ·
Thrombotic Thrombocytopenic Purpura · Epistaxis with Hemorrhage ·
Upper Extremity DVT ·
Factor Xa Inhibitor Associated Bleeding ·
Warfarin Associated Bleeding

*(Deep Vein Thrombosis and Pulseless Extremity/Acute Limb Ischemia both
shipped this session as `deepVeinThrombosis`/`acuteLimbIschemia` — a
deliberate contrast pair (venous vs. arterial occlusion), see section 3's
newest entry. Upper Extremity DVT, a distinct anatomic variant, is left
open. Abdominal Aortic Aneurysm shipped in a later session as
`abdominalAorticAneurysm` — see the "already implemented" list and section
3's newest entry.)*

### Gastrointestinal
Gastroenteritis · Peritonitis ·
Peptic Ulcer Disease ·
Diverticulitis · Constipation / Fecal Impaction ·
(Incarcerated Hernia shipped this session — see section 3)
Volvulus ·
Ischemic Colitis ·
Acute Hepatitis ·
Hepatic Encephalopathy ·
Spontaneous Bacterial Peritonitis ·
Rectal Bleeding

*(Acute Cholecystitis, Upper GI Bleed, Lower GI Bleed, and Mesenteric
Ischemia all shipped this session — see the "already implemented" list and
section 3's newest entry. Upper/lower GI bleed were built and asserted as
a deliberate pair: `lowerGIBleed` (diverticular, painless) vs.
`upperGIBleed` (peptic ulcer, painful) — both reuse `pat.activeBleedRate`,
the same mass-conserving hemorrhage mechanism every trauma bleed already
uses, per `tuberculosisHemoptysis`'s own precedent comment. Acute
Pancreatitis and Bowel Obstruction shipped in a later session as
`acutePancreatitis`/`bowelObstruction` — see the "already implemented"
list and section 3's newest entry.)*

### Renal / Genitourinary
Urinary Tract Infection · Pyelonephritis · Urosepsis · Acute Urinary Retention ·
Renal Calculi · Testicular Torsion · Epididymitis · Priapism Acute · Kidney Injury ·
Dialysis Disequilibrium Syndrome ·
Hematuria ·
Paraphimosis ·
Phimosis

*(Hyperkalemia from Missed Dialysis shipped as `hyperkalemiaMissedDialysis`
— see the "already implemented" list and section 3's newest entry. Testicular
Torsion's own scenario already shipped content-only, with no condition —
see that scenario's own note under "already implemented" — a true
physiology-mechanism version of it, if ever wanted, is a separate,
still-open question from this list's own framing, left as-is.)*

### Obstetric / Gynecologic
Pregnancy-Induced Hypertension · Preeclampsia ·
Eclampsia · Premature Rupture of Membranes · Spontaneous Abortion ·
Breech Presentation · Limb Presentation · Shoulder Dystocia ·
Umbilical Cord Prolapse · Nuchal Cord · Meconium Aspiration ·
Supine Hypotensive Syndrome · Dysmenorrhea · Mittelschmerz ·
Pelvic Inflammatory Disease · Preterm Labor ·
False Labor ·
Postpartum Preeclampsia ·
Retained Products of Conception ·
Retained Placenta ·
Vaginal Hemorrhage (Non-Pregnant)

*(Preeclampsia is called out in the condition-library workstream's suggested
first batches (a previous item in the queue). The eclampsia seizure writer it once needed already
shipped, so that is no longer an open dependency. Supine Hypotensive Syndrome is
largely already modeled — `updateObstetric` applies aortocaval compression scaled
by gestation and relieved by tilt — so it is a review, not a build. Postpartum
Hemorrhage shipped this session as `uterineAtony` — see the "already
implemented" list above — and is removed from this backlog. Ectopic
Pregnancy, Placental Abruption, Placenta Previa, Ovarian Torsion and
Ruptured Ovarian Cyst shipped in a later session as
`ectopicPregnancyRuptured`/`placentalAbruption`/`placentaPrevia`/
`ovarianTorsion`/`rupturedOvarianCyst` — see the "already implemented"
list and section 3's newest entry.)*

### Pediatric
Sudden Infant Death Syndrome (SIDS) · Congenital Heart Disease ·
Pediatric Septic Shock ·
Pyloric Stenosis · Partial Foreign Body Airway Obstruction · Febrile Infant ·
(Neonatal Sepsis, Pediatric DKA, and Intussusception all shipped this session — see section 3)
BRUE (Brief Resolved Unexplained Event) ·
Failure to Thrive ·
Neonatal Hypoglycemia ·
Pediatric Asthma Exacerbation ·
Pediatric Anaphylaxis ·
Pediatric Respiratory Arrest ·
Pediatric Cardiac Arrest

*(The age profile machinery already exists and is barely exercised, so pediatric
variants are cheaper to build than they look — but weight-scaled dosing and
age-scaled physiology must both be checked. Body-size reference errors are a
recurring defect class here — the `_restCo` defect and the `bodyScaleBaselineL`
frame error in section 3 were both exactly this shape.)*

### Infectious disease
HIV/AIDS · Human Papillomavirus (HPV) · Sexually Transmitted Disease
(unspecified) · Cellulitis · Septic Arthritis ·
Sepsis (Undifferentiated Source) ·
Neutropenic Fever ·
Influenza ·
COVID-19 (Mild) ·
Herpes Zoster ·
Clostridioides difficile Colitis ·
Lyme Disease

*(Necrotizing Fasciitis, Malaria — with a genuinely new pure-hemolysis
mechanism, `updateHemolysis` in metabolic.js — and Dengue Fever all shipped
this session, see section 3's newest entries. A new "Infectious Disease"
`SCEN_BODY_SYSTEM` category was created in App.jsx for them, since none
existed before. Toxic Shock Syndrome shipped in a later session (see
section 3's newest entry) — a superantigen-driven distributive shock
mechanistically distinct from `septicShock`, reusing the same inflammation
cascade/`riskFactors.sepsis` substrate at a faster onset and higher
ceiling.)*

### Psychiatric
Acute Psychosis ·
Catatonia · Suicidal Ideation / Suicide Attempt · Excited Delirium Syndrome ·
Acute Agitation ·
Behavioral Emergency ·
Acute Mania ·
Major Depressive Episode ·
Conversion Disorder ·
Dissociative Episode

*(Panic Attack / Hyperventilation Syndrome shipped this session as
`panicAttackHyperventilation`, exactly the way this note used to predict:
zero new engine code, just a sustained elevated `rrBase` and
`respiratory.js`'s own already-existing hypocapnic brake — see the "already
implemented" list and section 3's newest entry.)*

### Trauma
Pelvic Fracture with Hemorrhage · Flail Chest · Pulmonary Contusion ·
Cardiac Contusion · Commotio Cordis · Traumatic Asphyxia · Rib Fracture ·
Liver Laceration · Splenic Rupture · Retroperitoneal Hemorrhage ·
Open Skull Fracture · Basilar Skull Fracture · Concussion · Epidural Hematoma ·
Subdural Hematoma · High Cervical Spinal Cord Injury · Spinal Shock ·
Central Cord Syndrome · Anterior Cord Syndrome · Brown-Sequard Syndrome ·
Neurogenic Hypotension · Traumatic Amputation · Degloving Injury ·
Compartment Syndrome · Crush Hand Injury · Eye Globe Rupture ·
Penetrating Neck Trauma · Blast Injury · Open Tibia/Fibula Fracture ·
Open Humerus Fracture · Facial Trauma with Airway Compromise · Hematoma ·
Contusion · Avulsion · Epistaxis · Strain · Closed Femur Fracture ·
Hip Fracture ·
Shoulder Dislocation ·
Anterior Shoulder Dislocation ·
Posterior Shoulder Dislocation ·
Elbow Dislocation ·
Patellar Dislocation ·
Hip Dislocation ·
Ankle Fracture ·
Wrist Fracture ·
Clavicle Fracture ·
Mandibular Fracture ·
Nasal Fracture ·
Dental Avulsion ·
Burn Inhalation Injury ·
Thermal Burn ·
Chemical Burn ·
Electrical Burn ·
Radiation Burn ·
Corneal Abrasion ·
Foreign Body in Eye ·
Traumatic Hyphema ·
Auricular Hematoma ·
Nail Bed Injury ·
Finger Amputation ·
Hand Crush Injury ·
Tourniquet Syndrome

*(Facial Trauma with Airway Compromise pairs with a previous item in the queue — it is one of
the four sources named for the `pat.airwayFluid` mechanism that would finally make
`suction` do something. Sprain also has a waiting consumer: the `minorSprain`
scenario (TRMA-033) is currently condition-LESS — an isolated ankle inversion
injury with static vitals — because no sprain/isolated-extremity-injury
condition exists yet. See a previous item in the queue.)*

### Environmental
Heat Cramps · Heat Exhaustion · Mild Hypothermia ·
Moderate Hypothermia · Severe Hypothermia · Frostbite · Near Lightning Strike ·
High Altitude Illness · Decompression Sickness · Cold Water Immersion ·
Near Hanging ·
Strangulation Injury ·
Smoke Inhalation ·
Carbon Monoxide Exposure ·
Toxic Gas Exposure ·
Drowning (Adult) ·
Near Drowning (Adult) ·
Animal Bite ·
Dog Bite ·
Human Bite ·
Marine Envenomation

*(The thermoregulation layer already exists — `thermo.js` — and the heat and cold
ladders are graded severities of one mechanism, so they are efficient to build as
a group once the underlying heat-balance model has been reviewed. Note the
post-arrest work made core temperature a live modifier of cerebral ischaemic
injury, so the hypothermia entries now have a real consumer: a cold arrest
genuinely takes longer to reach brain death than a warm one.)*

### Chronic
Coronary Artery Disease (as symptomatic chronic disease, not merely stenosis) ·
Neuropathy · Osteoporosis · Congestive Heart Failure (Stable) ·
Chronic Anemia ·
Peripheral Arterial Disease ·
Peripheral Neuropathy ·
Parkinson Disease ·
Multiple Sclerosis ·
Amyotrophic Lateral Sclerosis (ALS) ·
Dementia with Behavioral Disturbance

*(These are composable baselines rather than emergencies — the pattern the
existing `copd` and `chronicKidneyDisease` entries use, where a chronic condition
sets the physiology an acute condition then acts on. Chronic Mechanical Low Back
Pain is newly added here — the `chronicBackPain` scenario (MISC-034) is
condition-LESS today, and this is the only category it fits: chronic, not an
emergency, essentially no systemic physiology to model beyond intrinsic pain
(`pat.intrinsicPain` now exists and is unblocked — see section 3). See
a previous item in the queue.)*
