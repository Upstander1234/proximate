// The body-system grouping of the written cases, shared by the 2D case picker (App.jsx) and the
// 3D one (sim3d/MedEd3d.jsx).

// F5: body-system grouping for the Sandbox "pick a specific case" list —
// pairs with the target condition-library categories in CLAUDE.md section 8.
// Keyed by scenario key (not condition id), since a couple of scenarios that
// share a condition (fall/bikeVsCar both use polytraumaFall) are still both
// trauma; this is a display grouping, not a physiology distinction.
// Full sweep (previous session): only ~30 of the 124 scenarios were mapped
// here — everything else (the whole CARD-028..047 cardiac batch, all 14
// Endocrine/Metabolic scenarios, most of the Neurologic/Respiratory/Pediatric
// libraries) silently fell through bodySystemOf's "Other" fallback below.
// Filled in for real against each scenario's own `id:` prefix (CARD-/RESP-/
// NEUR-/ENDO-/TRMA-/PEDS-/OBGY-/ABD-/ALLERGY-/CHOKE-/HEAT-/SHOCK-/PE-/SYNC-),
// with the id used as a strong signal, not gospel — a few scenarios are
// classified by clinical content over id prefix, same as `resp` (RESP-007,
// but CHF/pulmonary edema is cardiac in origin) already was: `childbirth` is
// filed under Obstetric/Gynecologic despite a TRMA-adjacent mechanism (struck
// pedestrian) because the emergency itself is the delivery, and any scenario
// whose title names a Child/Infant/Toddler stays "Pediatric" regardless of
// the underlying organ system, matching the precedent `drowning` (a
// fundamentally respiratory/asphyxial event) already set by being filed
// there instead of under Respiratory.
//
// Two new sections added (order/PINS below, both updated to match):
// "Endocrine / Metabolic" (14 scenarios — previously ALL invisible in
// "Other") and "Environmental" (currently just `heatStroke`, but a real,
// distinct mechanism-of-injury category the same way Trauma/Toxicology
// already aren't literal organ systems either).
const SCEN_BODY_SYSTEM={
  // --- Cardiac ---
  chest:"Cardiac",ami:"Cardiac",cardiogenicShock:"Cardiac",takotsubo:"Cardiac",svt:"Cardiac",
  chestPainM:"Cardiac",chestPainF:"Cardiac",acs:"Cardiac",stableAngina:"Cardiac",unstableAngina:"Cardiac",nstemi:"Cardiac",
  resp:"Cardiac",   // CHF / pulmonary edema — cardiac etiology, respiratory presentation
  acquiredLongQT:"Cardiac",thirdDegreeAVBlock:"Cardiac",firstDegreeAVBlock:"Cardiac",atrialFibrillationRVR:"Cardiac",
  pericardialTamponade:"Cardiac",symptomaticBradycardia:"Cardiac",atrialFlutter:"Cardiac",
  secondDegreeAVBlockTypeI:"Cardiac",secondDegreeAVBlockTypeII:"Cardiac",monomorphicVT:"Cardiac",wpwAfib:"Cardiac",
  digoxinToxicity:"Cardiac",pericarditis:"Cardiac",myocarditis:"Cardiac",hypertensiveUrgency:"Cardiac",
  hypertensiveEmergency:"Cardiac",prematureVentricularContractions:"Cardiac",prematureAtrialContractions:"Cardiac",
  sickSinusSyndrome:"Cardiac",electricalStorm:"Cardiac",aicdMalfunction:"Cardiac",
  mitralStenosis:"Cardiac",
  // --- Respiratory ---
  pe:"Respiratory",fbao:"Respiratory",choking40:"Respiratory",asthmaAttack:"Respiratory",respArrest:"Respiratory",
  spontaneousPneumothorax:"Respiratory",pleuralEffusionCall:"Respiratory",ardsTransfer:"Respiratory",
  aspirationPneumonitis:"Respiratory",acuteBronchitis:"Respiratory",influenzaPneumonia:"Respiratory",
  covidPneumonia:"Respiratory",cysticFibrosisExacerbation:"Respiratory",tuberculosisHemoptysis:"Respiratory",
  copdExacerbationCall:"Respiratory",toxicInhalationChlorine:"Respiratory",
  // upperRespiratoryInfection carries a MISC- id (it predates a dedicated
  // Respiratory backlog entry — see CLAUDE.md section 8), but the content is
  // plainly respiratory.
  upperRespiratoryInfection:"Respiratory",
  // --- Trauma ---
  crush:"Trauma",fall:"Trauma",motorcycle:"Trauma",bikeVsCar:"Trauma",abdGSW:"Trauma",stabChest:"Trauma",
  mciPileup:"Trauma",activeShooter:"Trauma",unsafeSceneAssault:"Trauma",stabbingPair:"Trauma",minorSprain:"Trauma",
  openPneumothorax:"Trauma",hemothorax:"Trauma",neurogenicShock:"Trauma",
  // --- Toxicology ---
  od:"Toxicology",frequentFlyerIntoxicated:"Toxicology",frequentFlyerCannabis:"Toxicology",
  // rocuroniumOverdose (queue item 40's first shipped drug) was never added
  // here when it shipped — a real, previously-undiscovered gap, found and
  // fixed while wiring this batch's own two new overdose scenarios into
  // the same category.
  rocuroniumOverdose:"Toxicology",diltiazemOverdose:"Toxicology",metoprololOverdose:"Toxicology",atropineOverdose:"Toxicology",
  carbonMonoxidePoisoning:"Toxicology",lidocaineOverdose:"Toxicology",tricyclicOverdose:"Toxicology",
  cyanidePoisoning:"Toxicology",cocaineToxicity:"Toxicology",
  methemoglobinemia:"Toxicology",
  lithiumToxicity:"Toxicology",ironOverdose:"Toxicology",hydrocarbonAspiration:"Toxicology",serotoninSyndrome:"Toxicology",neurolepticMalignantSyndrome:"Toxicology",
  // Malaria (queue item 7, Infectious-disease backlog) is the first
  // scenario needing this category — a genuinely new bucket, not a
  // reuse of an existing one, since no prior scenario in this map has
  // been Infectious-disease-primary.
  malaria:"Infectious Disease",
  boxJellyfishSting:"Toxicology",
  // --- Allergy / Immune ---
  anaph:"Allergy / Immune",allergicReactionModerateCall:"Allergy / Immune",
  // --- Obstetric / Gynecologic ---
  childbirth:"Obstetric / Gynecologic",severePreeclampsia:"Obstetric / Gynecologic",pph:"Obstetric / Gynecologic",
  ectopicPregnancyRuptured:"Obstetric / Gynecologic",placentalAbruption:"Obstetric / Gynecologic",
  placentaPrevia:"Obstetric / Gynecologic",ovarianTorsion:"Obstetric / Gynecologic",
  rupturedOvarianCyst:"Obstetric / Gynecologic",
  // --- Pediatric --- (population-based grouping — see comment above)
  drowning:"Pediatric",bronchiolitisInfant:"Pediatric",pertussisInfant:"Pediatric",croupToddler:"Pediatric",
  epiglottitisChild:"Pediatric",febrileSeizureToddler:"Pediatric",absenceSeizureChild:"Pediatric",
  // --- Gastrointestinal ---
  abdPain:"Gastrointestinal",esophagealVaricesBleed:"Gastrointestinal",
  acuteMesentericIschemia:"Gastrointestinal",acuteCholecystitis:"Gastrointestinal",
  lowerGIBleed:"Gastrointestinal",upperGIBleed:"Gastrointestinal",
  acutePancreatitis:"Gastrointestinal",bowelObstruction:"Gastrointestinal",
  // --- Neurologic ---
  seizure:"Neurologic",seizureCombative:"Neurologic",benignFaint:"Neurologic",maskedBleed:"Neurologic",
  activeSeizureGTC:"Neurologic",statusEpilepticus:"Neurologic",simplePartialSeizure:"Neurologic",
  complexPartialSeizure:"Neurologic",migraineHeadache:"Neurologic",clusterHeadacheAttack:"Neurologic",
  tensionHeadacheCall:"Neurologic",trigeminalNeuralgiaAttack:"Neurologic",peripheralVertigoAttack:"Neurologic",
  centralVertigoStroke:"Neurologic",guillainBarreProgressive:"Neurologic",myastheniaGravisCrisisCall:"Neurologic",
  bellsPalsyOnset:"Neurologic",meningitisFeverNeck:"Neurologic",encephalitisConfused:"Neurologic",
  toxicMetabolicConfusion:"Neurologic",deliriumFluctuating:"Neurologic",hypoxicBrainInjuryPostArrest:"Neurologic",
  increasedICPHeadacheVomiting:"Neurologic",ischemicStrokeSudden:"Neurologic",transientIschemicAttack:"Neurologic",
  intracerebralHemorrhageCollapse:"Neurologic",subarachnoidHemorrhageThunderclap:"Neurologic",
  // --- Endocrine / Metabolic (new section — 14 scenarios, all previously "Other") ---
  diabeticKetoacidosisCall:"Endocrine / Metabolic",hyperosmolarHyperglycemicCall:"Endocrine / Metabolic",
  severeHypoglycemiaFound:"Endocrine / Metabolic",alcoholicKetoacidosisCall:"Endocrine / Metabolic",
  starvationKetosisCall:"Endocrine / Metabolic",hyperthyroidRacing:"Endocrine / Metabolic",
  thyroidStormCrisis:"Endocrine / Metabolic",hypothyroidSluggish:"Endocrine / Metabolic",
  myxedemaComaCold:"Endocrine / Metabolic",addisonianCrisisCollapse:"Endocrine / Metabolic",
  siadhConfusedHyponatremia:"Endocrine / Metabolic",diabetesInsipidusThirsty:"Endocrine / Metabolic",
  refeedingSyndromeCall:"Endocrine / Metabolic",hyperammonemiaConfused:"Endocrine / Metabolic",
  // --- Electrolyte (new section — queue item 7's electrolyte batch) ---
  hypokalemia:"Electrolyte",hypercalcemia:"Electrolyte",hypocalcemia:"Electrolyte",
  hypermagnesemia:"Electrolyte",hypomagnesemia:"Electrolyte",hyponatremia:"Electrolyte",
  hypernatremia:"Electrolyte",severeMetabolicAcidosis:"Electrolyte",
  // --- Environmental (new section) ---
  heatStroke:"Environmental",
  accidentalHypothermia:"Environmental",
  // --- Other ---
  // No "Genitourinary" or "Hematologic" Sandbox section exists — inventing
  // one for a single scenario apiece would be scope nobody asked for, so
  // both land in "Other" rather than being force-fit into an unrelated
  // system (same reasoning already on file for testicularTorsion).
  doa:"Other",prankCall:"Other",testicularTorsion:"Other",sickleCellCrisis:"Other",rectalForeignBody:"Other",
  excitedDeliriumAgitated:"Other",chronicBackPain:"Other",
  // No "Vascular" or "Psychiatric" Sandbox section exists — same reasoning
  // as above, both land in "Other" rather than inventing a section for one
  // or two scenarios apiece.
  acuteLimbIschemia:"Other",deepVeinThrombosis:"Other",panicAttackHyperventilation:"Other",
  abdominalAorticAneurysm:"Other",
  // No "Infectious disease" Sandbox section exists — same reasoning as
  // above, "Other" rather than inventing a section for one scenario.
  necrotizingFasciitisCall:"Other",
  dengueFeverCall:"Other",
};
export const bodySystemOf=(k)=>SCEN_BODY_SYSTEM[k]||"Other";
export const BODY_SYSTEMS=["Cardiac","Respiratory","Trauma","Toxicology","Infectious Disease","Allergy / Immune","Obstetric / Gynecologic","Pediatric","Gastrointestinal","Neurologic","Endocrine / Metabolic","Electrolyte","Environmental","Other"];
