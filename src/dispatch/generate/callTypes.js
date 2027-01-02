// callTypes.js: what kind of call each written scenario is and where in a city it can happen.
// Every value restates the scenario's own `dispatch` lines; nothing clinical is added. Plain data.
//
// Row: scenario key -> [nature, places, weight, extra]
//   nature  what a caller would be calling about (drives the district mix and time of day)
//   places  space-separated place tags (places.js PLACE_TAGS)
//   weight  how common the call is next to the others of its nature, [G]
//   extra   { weather: [kinds], hot: true, cold: true } where the dispatch lines say so
const T = (nature, places, weight = 1, extra = {}) => ({ nature, places: places.split(" "), weight, ...extra });

const HOME = "home dorm", OUT = "home work store restaurant";

export const CALL_TYPES = {
  // cardiac
  chest: T("cardiac", "home"), ami: T("cardiac", `${HOME} work gym`, 1.5), cardiogenicShock: T("cardiac", "home"),
  takotsubo: T("cardiac", "restaurant home", 0.3), svt: T("cardiac", `${HOME} work`), chestPainM: T("cardiac", "home", 2),
  chestPainF: T("cardiac", "home", 2), acs: T("cardiac", "home", 1.5), stableAngina: T("cardiac", "home careHome"),
  unstableAngina: T("cardiac", "home"), nstemi: T("cardiac", "home"), acquiredLongQT: T("cardiac", "home", 0.3),
  thirdDegreeAVBlock: T("cardiac", "home careHome", 0.5), firstDegreeAVBlock: T("fall", "home"),
  atrialFibrillationRVR: T("cardiac", "home work", 1.5), pericardialTamponade: T("respiratory", "home", 0.2),
  symptomaticBradycardia: T("cardiac", "home careHome"), atrialFlutter: T("cardiac", "home", 0.5),
  secondDegreeAVBlockTypeI: T("cardiac", "park gym", 0.3), secondDegreeAVBlockTypeII: T("cardiac", "home", 0.4),
  monomorphicVT: T("cardiac", "home work", 0.4), wpwAfib: T("cardiac", HOME, 0.3), digoxinToxicity: T("cardiac", "home careHome", 0.3),
  pericarditis: T("cardiac", HOME, 0.3), myocarditis: T("cardiac", HOME, 0.3), hypertensiveUrgency: T("cardiac", "pharmacy", 0.6),
  hypertensiveEmergency: T("cardiac", "home"), prematureVentricularContractions: T("cardiac", `${HOME} work`, 0.6),
  prematureAtrialContractions: T("cardiac", "home work", 0.6), sickSinusSyndrome: T("cardiac", "home careHome", 0.4),
  electricalStorm: T("cardiac", "home", 0.2), aicdMalfunction: T("cardiac", "home", 0.2), aorticStenosis: T("cardiac", "home", 0.3),
  mitralStenosis: T("respiratory", "home", 0.2), mitralRegurgitationAcute: T("respiratory", "home", 0.2),
  infectiveEndocarditis: T("neuro", "home shelter", 0.2), hocmObstructive: T("cardiac", "gym school park", 0.2),
  hypoxicBrainInjuryPostArrest: T("cardiac", "gym store work", 0.3),

  // respiratory
  resp: T("respiratory", "home careHome", 2), pe: T("respiratory", "home"), asthmaAttack: T("respiratory", HOME, 2),
  respArrest: T("respiratory", HOME, 0.5), spontaneousPneumothorax: T("respiratory", `${HOME} gym`, 0.3),
  pleuralEffusionCall: T("respiratory", "home careHome", 0.5), aspirationPneumonitis: T("respiratory", "home", 0.4),
  acuteBronchitis: T("respiratory", "work", 0.6), bronchiolitisInfant: T("respiratory", "home", 0.6),
  pertussisInfant: T("respiratory", "home", 0.2), influenzaPneumonia: T("respiratory", "home"), covidPneumonia: T("respiratory", "home"),
  croupToddler: T("respiratory", "home", 0.7), epiglottitisChild: T("respiratory", "home", 0.1),
  cysticFibrosisExacerbation: T("respiratory", "home", 0.2), tuberculosisHemoptysis: T("respiratory", "shelter encampment", 0.3),
  upperRespiratoryInfection: T("respiratory", HOME, 0.8), copdExacerbationCall: T("respiratory", "home careHome", 2),
  toxicInhalationChlorine: T("hazmat", "home gym", 0.2),

  // airway and choking
  fbao: T("respiratory", "restaurant", 0.5), choking40: T("respiratory", "restaurant", 0.4),

  // trauma
  crush: T("trauma", "industrial", 0.2), fall: T("trauma", "industrial home", 0.6), childbirth: T("mvc", "street", 0.2),
  motorcycle: T("mvc", "street"), bikeVsCar: T("mvc", "street"), mciPileup: T("mvc", "street", 0.3),
  drowning: T("drowning", "home", 0.4), minorSprain: T("trauma", "school park gym campus", 0.8), neurogenicShock: T("drowning", "home park", 0.2),
  abdGSW: T("assault", "street store", 0.4), stabChest: T("assault", "street bar", 0.4), openPneumothorax: T("assault", "street home", 0.3),
  hemothorax: T("assault", "street bar", 0.3), unsafeSceneAssault: T("assault", "street", 1.5), stabbingPair: T("assault", "bar", 0.5),
  activeShooter: T("assault", "street bar", 0.4),

  // overdose, poisoning, toxicology
  od: T("overdose", `${HOME} shelter encampment bar`, 3), diltiazemOverdose: T("overdose", "home", 0.3),
  metoprololOverdose: T("overdose", "home", 0.3), atropineOverdose: T("overdose", HOME, 0.2), lidocaineOverdose: T("medical", "clinic", 0.1),
  tricyclicOverdose: T("overdose", HOME, 0.3), amiodaroneOverdose: T("medical", "home", 0.1), norepinephrineOverdose: T("medical", "home", 0.05),
  rocuroniumOverdose: T("medical", "clinic", 0.05), cocaineToxicity: T("overdose", "bar home", 0.8), cyanidePoisoning: T("hazmat", "industrial", 0.1),
  methemoglobinemia: T("medical", "careHome", 0.1), organophosphatePoisoning: T("hazmat", "farm industrial", 0.2),
  carbonMonoxidePoisoning: T("hazmat", "home", 0.2, { weather: ["rain", "fog", "snow"] }), ironOverdose: T("overdose", "home", 0.1),
  hydrocarbonAspiration: T("overdose", "home", 0.1), lithiumToxicity: T("overdose", "home careHome", 0.2),
  serotoninSyndrome: T("overdose", "home", 0.2), neurolepticMalignantSyndrome: T("psych", "home careHome", 0.1),
  alcoholicKetoacidosisCall: T("alcohol", "home shelter", 0.5), frequentFlyerIntoxicated: T("alcohol", "campus store street", 1.5),
  frequentFlyerCannabis: T("alcohol", "campus park", 1),

  // behavior
  panicAttackHyperventilation: T("psych", `${HOME} work school campus`, 3), excitedDeliriumAgitated: T("psych", "street", 0.3),
  rectalForeignBody: T("medical", "home", 0.2),

  // neuro
  seizure: T("neuro", OUT, 1.5), seizureCombative: T("psych", "street home", 0.4), activeSeizureGTC: T("neuro", OUT),
  statusEpilepticus: T("neuro", "home", 0.4), febrileSeizureToddler: T("neuro", "home", 0.6), simplePartialSeizure: T("neuro", "work", 0.3),
  complexPartialSeizure: T("neuro", "street store", 0.4), absenceSeizureChild: T("neuro", "school", 0.3),
  migraineHeadache: T("neuro", HOME, 0.6), clusterHeadacheAttack: T("neuro", "home", 0.2), tensionHeadacheCall: T("neuro", "home work", 0.4),
  trigeminalNeuralgiaAttack: T("neuro", "home", 0.2), peripheralVertigoAttack: T("neuro", "home", 0.6), centralVertigoStroke: T("neuro", "home", 0.4),
  guillainBarreProgressive: T("neuro", HOME, 0.1), myastheniaGravisCrisisCall: T("neuro", "home", 0.1), bellsPalsyOnset: T("neuro", "home work", 0.3),
  meningitisFeverNeck: T("neuro", "dorm", 0.3), encephalitisConfused: T("neuro", "home", 0.2), toxicMetabolicConfusion: T("neuro", "home", 0.3),
  deliriumFluctuating: T("neuro", "careHome", 1.5), increasedICPHeadacheVomiting: T("neuro", "home", 0.1),
  ischemicStrokeSudden: T("neuro", "home careHome", 1.5), transientIschemicAttack: T("neuro", "home", 0.8),
  intracerebralHemorrhageCollapse: T("neuro", "home work", 0.4), subarachnoidHemorrhageThunderclap: T("neuro", "home work", 0.3),

  // metabolic and endocrine
  diabeticKetoacidosisCall: T("medical", HOME, 0.6), hyperosmolarHyperglycemicCall: T("medical", "home careHome", 0.4),
  severeHypoglycemiaFound: T("medical", "home work", 1.5), maskedBleed: T("medical", "home", 0.3),
  starvationKetosisCall: T("medical", HOME, 0.2), hyperthyroidRacing: T("medical", "home work", 0.2), thyroidStormCrisis: T("medical", "home", 0.1),
  hypothyroidSluggish: T("medical", "home", 0.3), myxedemaComaCold: T("medical", "home", 0.1),
  addisonianCrisisCollapse: T("medical", "home", 0.1), siadhConfusedHyponatremia: T("medical", "home careHome", 0.2),
  diabetesInsipidusThirsty: T("medical", "home", 0.1), refeedingSyndromeCall: T("medical", "home", 0.1), hyperammonemiaConfused: T("medical", "home", 0.2),
  hyperkalemiaMissedDialysis: T("medical", "home", 0.6), hypokalemia: T("medical", "home", 0.3), hypercalcemia: T("medical", "home careHome", 0.2),
  hypocalcemia: T("abdominal", "home restaurant", 0.2), hypermagnesemia: T("medical", "home", 0.1), hypomagnesemia: T("medical", "bar", 0.3),
  hyponatremia: T("medical", "park", 0.1), hypernatremia: T("medical", "home", 0.3, { hot: true }), severeMetabolicAcidosis: T("medical", HOME, 0.2),

  // infection, sepsis, shock
  septicShock: T("medical", "home careHome", 0.8), toxicShockSyndrome: T("medical", HOME, 0.1), malaria: T("medical", HOME, 0.05),
  necrotizingFasciitisCall: T("medical", "home", 0.1), dengueFeverCall: T("medical", HOME, 0.05),

  // abdomen, bleeding, vascular
  abdPain: T("abdominal", `${HOME} work school`, 1.5), acuteMesentericIschemia: T("abdominal", "home", 0.3),
  acuteCholecystitis: T("abdominal", "home work", 0.6), lowerGIBleed: T("abdominal", "home careHome", 0.6), upperGIBleed: T("abdominal", "work home", 0.5),
  esophagealVaricesBleed: T("abdominal", "home", 0.2), acutePancreatitis: T("abdominal", "home", 0.5), bowelObstruction: T("abdominal", "home careHome", 0.5),
  abdominalAorticAneurysm: T("abdominal", "home", 0.2), acuteLimbIschemia: T("medical", "home", 0.3), deepVeinThrombosis: T("medical", "home", 0.6),
  testicularTorsion: T("abdominal", "home", 0.2),

  // pregnancy
  severePreeclampsia: T("obstetric", "home", 0.4), pph: T("obstetric", "home", 0.1), ectopicPregnancyRuptured: T("obstetric", "home work", 0.3),
  placentalAbruption: T("obstetric", "home", 0.2), placentaPrevia: T("obstetric", "home", 0.2), ovarianTorsion: T("abdominal", HOME, 0.3),
  rupturedOvarianCyst: T("abdominal", HOME, 0.4),

  // allergy, bites, environment
  anaph: T("allergic", "home restaurant school", 0.8), allergicReactionModerateCall: T("allergic", "park home", 0.8),
  allergicReactionMildCall: T("allergic", HOME, 0.8), acuteDystonicReactionCall: T("medical", HOME, 0.2), copperheadBite: T("environment", "home", 0.1),
  boxJellyfishSting: T("environment", "beach", 0.3), heatStroke: T("environment", "school park campus", 1, { hot: true }),
  accidentalHypothermia: T("environment", "street encampment", 0.5, { cold: true }), benignFaint: T("medical", `${HOME} store restaurant work`, 2),

  // welfare, hoax, transfers and routine
  doa: T("welfare", "home", 0.6), prankCall: T("welfare", `${HOME} school`, 0.15), chronicBackPain: T("medical", "home", 2),
  sickleCellCrisis: T("medical", HOME, 0.4), refractorySepticShock: T("transfer", "hospital", 0.3), ardsTransfer: T("transfer", "hospital", 0.3),
};

// The CAD incident type (core/types.js INCIDENT_TYPES) a call turns out to be. The nature decides,
// except for the cases below.
const TYPE_OF_NATURE = {
  cardiac: "chestPain", respiratory: "breathing", trauma: "trauma", fall: "fall", mvc: "mvc", assault: "assault",
  overdose: "overdose", alcohol: "sick", psych: "behavioral", neuro: "sick", medical: "sick", abdominal: "sick",
  obstetric: "sick", allergic: "allergic", hazmat: "breathing", environment: "sick", drowning: "cardiacArrest",
  welfare: "unconscious", transfer: "sick", fire: "fire",
};
const TYPE_OF_CASE = {
  fbao: "choking", choking40: "choking",
  respArrest: "unconscious", electricalStorm: "cardiacArrest", hypoxicBrainInjuryPostArrest: "cardiacArrest", prankCall: "cardiacArrest",
  maskedBleed: "unconscious", severeHypoglycemiaFound: "unconscious", myxedemaComaCold: "unconscious", accidentalHypothermia: "unconscious",
  seizure: "seizure", seizureCombative: "seizure", activeSeizureGTC: "seizure", statusEpilepticus: "seizure",
  febrileSeizureToddler: "seizure", simplePartialSeizure: "seizure", complexPartialSeizure: "seizure", absenceSeizureChild: "seizure",
  centralVertigoStroke: "stroke", ischemicStrokeSudden: "stroke", transientIschemicAttack: "stroke",
  intracerebralHemorrhageCollapse: "stroke", subarachnoidHemorrhageThunderclap: "stroke", bellsPalsyOnset: "stroke",
  anaph: "allergic", boxJellyfishSting: "sick", neurogenicShock: "trauma", drowning: "cardiacArrest",
  rocuroniumOverdose: "breathing", cocaineToxicity: "chestPain", methemoglobinemia: "breathing", hyponatremia: "sick",
};

export const incidentTypeOf = (scen, nature) => TYPE_OF_CASE[scen] ?? TYPE_OF_NATURE[nature] ?? "other";
