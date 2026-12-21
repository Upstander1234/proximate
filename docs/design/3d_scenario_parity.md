# 3D scenario parity

Survey of the 188 keys in `src/data/scenarios.js` (2026-12-21) against what 3D mode can do today: rouse, pupils, pulse oximeter, BP cuff and manual BP, stethoscope on the arm, BVM, intranasal naloxone, partner vitals, cot and transport.

Method: a script read each scenario's `resolve()` and `extra` handlers for the treatments they check, and listed its `probes` keys. This is a text scan, not a playthrough. No scenario was run except that `od` is the one 3D is wired for.

## 1. Playable with these verbs only

**Fully, including the findings that matter: `od`.** `respArrest` is close: its `resolve()` only requires positive-pressure ventilation, which the BVM gives (fluids, adjunct and oxygen are extras).

Two limits apply even to `od`:

- 3D has no primary-impression pick, so `resolve().correct` (which reads `s.pi`) cannot come out true.
- No history taking: `opqrst` and `sample` probes are on nearly every scenario and have no 3D verb.

**Mechanically completable (assess, load, transport).** 69 single-patient scenarios check no treatment at all. The key finding is usually out of reach (history, exam), so these are not yet meaningful calls. Some should end in a refusal, which 3D also lacks.

Adults or teens (64): `takotsubo`, `pericarditis`, `myocarditis`, `hypertensiveUrgency`, `hypertensiveEmergency`, `prematureAtrialContractions`, `mitralStenosis`, `infectiveEndocarditis`, `baseline`, `benignFaint`, `minorSprain`, `frequentFlyerIntoxicated`, `frequentFlyerCannabis`, `chronicBackPain`, `testicularTorsion`, `rectalForeignBody`, `ardsTransfer`, `acuteBronchitis`, `tuberculosisHemoptysis`, `upperRespiratoryInfection`, `simplePartialSeizure`, `complexPartialSeizure`, `migraineHeadache`, `tensionHeadacheCall`, `trigeminalNeuralgiaAttack`, `peripheralVertigoAttack`, `centralVertigoStroke`, `guillainBarreProgressive`, `myastheniaGravisCrisisCall`, `bellsPalsyOnset`, `meningitisFeverNeck`, `encephalitisConfused`, `toxicMetabolicConfusion`, `deliriumFluctuating`, `hypoxicBrainInjuryPostArrest`, `increasedICPHeadacheVomiting`, `ischemicStrokeSudden`, `transientIschemicAttack`, `subarachnoidHemorrhageThunderclap`, `alcoholicKetoacidosisCall`, `starvationKetosisCall`, `hyperthyroidRacing`, `thyroidStormCrisis`, `hypothyroidSluggish`, `siadhConfusedHyponatremia`, `diabetesInsipidusThirsty`, `refeedingSyndromeCall`, `hyperammonemiaConfused`, `esophagealVaricesBleed`, `atropineOverdose`, `amiodaroneOverdose`, `norepinephrineOverdose`, `cocaineToxicity`, `methemoglobinemia`, `hypokalemia`, `acuteCholecystitis`, `acuteLimbIschemia`, `deepVeinThrombosis`, `panicAttackHyperventilation`, `ovarianTorsion`, `serotoninSyndrome`, `malaria`, `neurolepticMalignantSyndrome`, `boxJellyfishSting`.

Children, so they also need a child body (5): `croupToddler`, `epiglottitisChild`, `febrileSeizureToddler`, `absenceSeizureChild`, `hydrocarbonAspiration`.

Also no treatment checked but not playable: `mciPileup` and `stabbingPair` (multiple patients), `doa` (death determination), `prankCall` (no patient to transport).

## 2. Missing verbs

Counts are scenarios; one scenario can appear in several rows. "Checks" means `resolve()` or `extra` reads it, whether to credit or to penalize it.

Treatments:

| missing verb group | scenarios that check it |
|---|---|
| IV, IM, oral or nebulized drugs (other than IN naloxone) | 64 |
| IV/IO fluids and blood | 37 |
| Oxygen: cannula, non-rebreather, CPAP | 16 |
| Trauma care: tourniquet, packing, pressure, chest seal, needle, chest tube, REBOA, splint, fundal massage | 12 |
| Electrical: pacing, cardioversion, defibrillation | 11 |
| Airway: adjuncts, suction, recovery position, advanced airway, ventilator | 10 |
| 12-lead acquisition | 4 |
| Cooling, warming, move to shade | 4 |
| Valsalva, stroke screen, newborn care | 4 |
| CPR | 2 |
| Glucose check as a task | 2 |

Assessments (scenarios with a custom probe for it):

| missing verb | scenarios |
|---|---|
| History (`sample` / `opqrst` / `history`) | 188 / 177 / 17 |
| Skin | 92 |
| Heart sounds | 64 |
| Lung sounds | 44 |
| Level of consciousness / orientation interview | 31 |
| Abdomen | 18 |
| Glucometer | 7 |
| Airway look | 6 |
| ECG, pedal (`pedL`), neuro | 5 each |
| JVD | 3 |
| Other (`pedR`, `radL`, `etco2`, `cyan`, `eyes`, `face`, `neck`, `breathOdor`) | 1 to 2 each |

History is the cheapest large unlock, then skin, lung and heart sounds.

## 3. Suggested order for ten ports

Work needed by every port: `sim3d/game/call3d.js` hard-codes `SCEN.od`, `createPatientRuntime("od")`, the handoff chief complaint, the bathroom placement and one friend in the hall. `patientRuntime.rouse()` and the `sceneUi.js` labels say "he"/"his". Make these read from the scenario first.

`person.js` has stand, walk, sit and work poses; supine is a rotated stand. The residence plan has living, kitchen, bathroom, bedroom and hall. Furniture-supported postures (bed, couch, chair) need placement work.

| # | scenario | new verbs | posture | room | people besides crew |
|---|---|---|---|---|---|
| 1 | `respArrest` | none required | supine in bed | residence bedroom | woman, 24; family |
| 2 | `panicAttackHyperventilation` | history, calm/coach, refusal | sitting on bed edge | residence bedroom | woman, 27; roommate |
| 3 | `benignFaint` | history, orientation, skin, heart, refusal | floor, leaning on couch | residence living | man, 19; roommate |
| 4 | `frequentFlyerIntoxicated` | history, orientation | floor, leaning on wall | residence living or hall | man, 24; friend |
| 5 | `migraineHeadache` | history, neuro exam | lying on couch, lights off | residence living | woman, 27; roommate |
| 6 | `ischemicStrokeSudden` | history, stroke screen, onset time | sitting in chair, arm drift, slurred speech | residence living | man, 71; spouse |
| 7 | `severeHypoglycemiaFound` | glucometer, oral glucose, glucagon or D10 (with IV) | slumped on couch | residence living | man, 45; partner who found him |
| 8 | `copdExacerbationCall` | lung sounds, nebulized albuterol, oxygen | sitting forward on chair | residence living | man, 66; spouse |
| 9 | `anaph` | airway look, lung sounds, IM epinephrine | upright on a stool | house, business, school or park (`locWeights`) | woman, 22; four friends, one holding her bag |
| 10 | `chestPainM` | heart and lung sounds, 12-lead, aspirin, nitroglycerin | sitting upright | residence kitchen | man, 54; spouse in the doorway |

The order adds one shared system at a time: scenario-driven scene setup (1), dialogue and history (2 to 6), first new drugs (7), auscultation and oxygen (8), injections and off-residence locations (9), cardiac monitor (10).
