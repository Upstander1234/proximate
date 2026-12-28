// handoffScore.js: the bedside handoff scored against what mattered for THIS patient, whether or not
// the crew found it. The receiving team's questions (edStaffTalk.js) are about gaps against the crew's
// own record, so a crew who never asked about allergies was never told that one mattered. This is.
//
// Pure data and text: no DOM, no engine, no writes. Nothing here is shown before the report is
// filed (transportUi.js reads it on the debrief), because the list is the answer.
//
// The facts in NEEDS are the scenario's own (src/data/scenarios.js: impression, probes, resolve).
// Like the radio parser this is a vocabulary, not an understanding: a fact said in words the list
// does not hold counts as not said.
import { DRUGS } from "../../data/drugs.js";
import { TREATMENT_CLAIMS, WORDS, affirmed } from "./radioReport.js";
import { VITAL_WORDS, chartedNumbers, negated } from "./careReport.js";

/** [G] What an item weighs: 3 changes what the team does first, 2 shapes the workup, 1 helps. */
const need = (weight, label, re, extra = {}) => ({ weight, label, re, ...extra });
// The fact is itself a "no" ("no chest pain"), so naming the thing at all is having covered it.
const RULED_OUT = { either: true };

const DOWN = /unresponsive|found (?:him |her )?down|\b(?:rr|resp\w*)(?: (?:rate|of|at|is|was|were|around|about))* \d\b(?!\d)|unconscious|not responding|won'?t wake|wouldn'?t wake|obtunded|not (?:really |hardly )?breathing|barely breathing|hardly breathing|apno?eic|agonal|gasping|(?:slow|shallow)[^.,;]{0,14}(?:breath|resp)|(?:breath\w*|resp\w*)[^.,;]{0,14}(?:slow|shallow)|respiratory (?:arrest|depression|failure)/i;
const BREATHLESS = /short(?:ness)? of breath|\bsob\b|dyspn|breathless|(?:trouble|difficulty|hard time) breathing|breathing[^.,;]{0,20}worse|can'?t (?:catch|get)[^.,;]{0,14}breath|respiratory distress/i;
const SLOW_HEART = /bradycard|slow (?:heart|pulse|hr\b|rate)|(?:heart(?: rate)?|pulse|hr)\b[^.,;\d]{0,14}(?:slow|[345]\d\b)/i;

/** What the receiving team needs to hear, for each hand-staged case (scenario3d.js STAGING). */
export const NEEDS = {
  od: [
    need(3, "unresponsive and barely breathing when found", DOWN),
    need(3, "a suspected opioid overdose", /opioid|opiate|heroin|fentanyl|narcotic|overdos|\bod\b|drug use|\bhe uses\b/i),
    need(2, "pinpoint pupils", /pin.?point|(?:pupils?)[^.,;]{0,14}(?:small|tiny|constrict)|(?:small|tiny|constricted) pupils?|miosis|miotic/i,
      { about: "pupils", answer: /pin|small|tiny|constrict/i }),
    need(2, "pills on scene, so maybe more than one drug", /\bpills?\b|tablets?|poly.?substance|co.?ingest|(?:multiple|several|other|mixed) (?:drugs|agents|substances)|more than one drug/i),
  ],
  respArrest: [
    need(3, "unresponsive and barely breathing when found", DOWN),
    need(3, "the Augmentin allergy", /augmentin|amoxicillin/i),
    need(2, "days of fever", /fever|febrile|high temp/i),
    need(2, "signs of a lung infection (cough, crackles on the right)", /cough|crackles|rales|pneumonia|sepsis|septic|(?:lung|chest) infection/i),
  ],
  panicAttackHyperventilation: [
    need(3, "breathing fast", /hyperventilat|tachypn|(?:fast|rapid)[^.,;]{0,14}(?:breath|resp)|(?:breath\w*|resp\w*)[^.,;]{0,14}(?:fast|rapid)/i),
    need(2, "it started after an upsetting phone call", /phone|argument|argu(?:ed|ing)|upset|emotional|stress|\bher ex\b/i),
    need(2, "past panic attacks, with no heart or lung disease", /panic|anxiety/i),
    need(1, "tingling and cramping hands", /tingl|cramp|numb|paresthesia|spasm|hands? (?:are |were )?curl/i),
  ],
  benignFaint: [
    need(3, "a brief loss of consciousness", /pass(?:ed|ing) out|faint|syncop|lost consciousness|loss of consciousness|\bloc\b|blacked out|went down|collaps/i),
    need(3, "a fast, full recovery with no confusion", /came (?:right |back |a)*(?:round|around|to)\b|recover|confus|post.?ictal|alert|oriented|back to normal|woke (?:right )?up/i, RULED_OUT),
    need(2, "it happened while shouting at a game", /shout|scream|yell|\bgam(?:e|ing)\b|strain|vasovagal|vagal/i),
    need(1, "little food today and a warm room", /\b(?:eat|eaten|ate|food|meals?|intake|dehydrat\w*|warm|hot)\b/i, RULED_OUT),
  ],
  chronicBackPain: [
    need(3, "long-standing low back pain, worse today", /back pain|(?:back)[^.,;]{0,14}(?:hurt|pain|worse)|pain in (?:his |the )?(?:lower |low )?back|degenerative|\bdisc\b/i),
    need(3, "no leg numbness or weakness", /numb|weakness|tingl|sensation|\bcms\b|csm|motor|neuro|moves? (?:his |both )?(?:legs|feet|toes)|cauda|saddle/i, RULED_OUT),
    need(2, "it started after moving boxes", /\bbox|lifting|lifted|moving/i),
    need(1, "ibuprofen this morning did not help", /ibuprofen|nsaid|advil|motrin/i, RULED_OUT),
  ],
  testicularTorsion: [
    need(3, "sudden, severe groin pain", /groin|testic|scrot|torsion|genital/i),
    need(3, "when the pain started", /\b(?:\d+|forty.?five|half an|an|one|two)[ -]?(?:minutes?|mins?|hours?|hrs?)\b(?! (?:out|away|eta|ride|transport))|onset (?:time|at|was|about|around|\d)|(?:started|began) (?:at|about|around)/i),
    need(1, "nausea and vomiting", /nause|vomit|threw up|thrown up|emesis/i),
    need(1, "no injury", /injur|trauma|spontaneous|\bhit\b/i, RULED_OUT),
  ],
  hyperkalemiaMissedDialysis: [
    need(3, "kidney failure, on dialysis", /dialysis|kidney|renal|esrd/i, { about: "their treatment at home", answer: /dialysis|three (?:days|times)|3 (?:days|times)/i }),
    need(3, "the session he missed on Friday", /miss(?:ed|ing)|skipp?ed|overdue|(?:last|no) (?:dialysis|session|treatment)|since (?:wednesday|friday)|did(?:n'?t| not) go/i, RULED_OUT),
    need(2, "the danger to his heart from high potassium", /potassium|hyperk|peaked|\bt.?waves?\b|\bqrs\b|wide.?complex|(?:ecg|ekg|12.?lead|monitor) (?:shows|showed|changes)/i),
    need(1, "weakness since yesterday", /weak|tired|fatigue/i),
  ],
  hypothyroidSluggish: [
    need(3, "weeks of being tired and slowed down", /tired|fatigue|sluggish|exhaust|letharg|slowed|slow to (?:respond|answer)|speaking slowly/i),
    need(2, "always cold, even in a warm room", /\bcold\b|blanket/i),
    need(2, "a slow heart rate", SLOW_HEART),
    need(1, "no medicines and no recent doctor visit", /\bmeds?\b|medications?|medicines?|doctor|medical care|thyroid/i, RULED_OUT),
  ],
  copdExacerbationCall: [
    need(3, "known COPD", /\bcopd\b|emphysema|chronic bronchitis/i),
    need(3, "shortness of breath, worse over three days", BREATHLESS),
    need(2, "more sputum, thick and yellow", /sputum|phlegm|mucus|yellow|productive|gunk/i),
    need(2, "wheezing", /wheez/i),
    need(1, "his inhalers and home oxygen", /inhaler|albuterol|steroid|home (?:oxygen|o2)|(?:oxygen|o2) at (?:home|night)|concentrator/i),
  ],
  symptomaticBradycardia: [
    need(3, "a very slow pulse", SLOW_HEART),
    need(2, "two days of dizziness and weakness", /dizz|weak|light.?headed/i),
    need(2, "no medicine that slows the heart", /\bmeds?\b|medications?|medicines?|beta.?blocker|calcium channel|digoxin|aspirin/i, RULED_OUT),
    need(1, "pale, cool skin", /\bpale\b|pallor|cool/i),
  ],
  pleuralEffusionCall: [
    need(3, "breathlessness building for weeks, worse today", BREATHLESS),
    need(3, "stage four lung cancer", /cancer|malignan|\bca\b|oncolog/i),
    need(2, "fluid drained from around her lung before", /fluid|drained|thoracentesis|effusion/i),
    need(2, "no breath sounds at the right base", /(?:absent|decreased|diminished|no|quiet|reduced)[^.;]{0,16}(?:breath|lung) sounds|(?:breath|lung) sounds[^.;]{0,24}(?:absent|decreased|diminished|gone|quiet|reduced)|dull/i, RULED_OUT),
  ],
  deepVeinThrombosis: [
    need(3, "a swollen, painful right calf", /(?:calf|leg)\b[^.;]{0,30}(?:swol|swell|pain|ach|warm)|(?:swol\w*|swell\w*|pain\w*|ach\w*|warm)[^.;]{0,30}(?:calf|leg)\b|\bdvt\b/i),
    need(2, "a long flight last week", /flight|flew|flying|plane|travel/i),
    need(2, "knee surgery a month ago", /surgery|operation|post.?op/i),
    need(2, "no chest pain or trouble breathing", /chest pain|short(?:ness)? of breath|\bsob\b|(?:trouble|difficulty) breathing|dyspn|embol/i, RULED_OUT),
  ],
  bowelObstruction: [
    need(3, "belly pain that comes in waves", /(?:abd\w*|belly|stomach)[^.;]{0,20}(?:pain|cramp)|(?:pain|cramp\w*)[^.;]{0,20}(?:abd|belly|stomach)|colicky|cramp/i),
    need(3, "no bowel movement in three days", /bowel movement|\bbm\b|constipat|(?:go|gone) to the bathroom|pass(?:ed|ing) (?:gas|stool)|obstruct/i, RULED_OUT),
    need(2, "vomiting", /vomit|threw up|thrown up|throwing up|emesis/i),
    need(2, "past gallbladder surgery", /surger|gallbladder|cholecystectomy|operation/i),
    need(1, "a swollen, tender belly", /distend|distension|distention|tender|bloat|tympan/i),
  ],
  firstDegreeAVBlock: [
    need(3, "a fall after tripping on a rug", /\bf[ae]ll\b|tripp|stumbl|\brug\b/i),
    need(3, "she did not pass out", /pass(?:ed)? out|\bloc\b|consciousness|syncop|faint|black(?:ed)? out|mechanical/i, RULED_OUT),
    need(2, "a sore hip", /\bhip\b/i),
    need(1, "the known slow electrical signal in her heart", /electrical|conduction|(?:av|heart) block|first.?degree|\bpr interval/i),
    need(1, "her medication list", /\bmeds?\b|medications?|medicines?|statin/i, RULED_OUT),
  ],
  covidPneumonia: [
    need(3, "a low oxygen level", /low (?:oxygen|o2|sats?|spo2|pulse ox|saturation)|hypox|desat|(?:sats?|spo2|pulse ox|saturation|satting|oxygen|o2)\b[^.;\d]{0,20}(?:low\b|[78]\d\b)|in the (?:low |mid |high )?(?:80|eighti)/i),
    need(3, "a positive COVID test five days ago", /covid|coronavirus/i),
    need(2, "she does not feel short of breath", /feels? (?:fine|ok|okay|well|good)|asymptomatic|no (?:apparent )?distress|short(?:ness)? of breath|\bsob\b|dyspn|silent|comfortable/i, RULED_OUT),
    need(1, "crackles at both lung bases", /crackles|rales|bibasilar/i),
    need(1, "her blood pressure pill", /(?:blood pressure|bp) (?:pill|med\w*)|antihypertensive|hypertension/i),
  ],
};

const EXAM = /\b(?:skin|lungs?|breath sounds|pupils?|alert|oriented|tender|pale|diaphoretic|sweating|swollen|deform\w*|wheez\w*|crackles|pulses?|gcs|responsive|unresponsive|confused|bruis\w*|wound|laceration|rash)\b/i;
const PROBLEM_TAGS = ["unresponsive", "opioid", "apneic", "arrest", "seizure", "chestPain", "trauma", "bleeding"];
const FILLER = /^(?:with|from|after|this|that|have|been|very|known|today|male|female|patient|caller|states?|reports?|worse|severe|sudden|medical|complaint|home|time)$/;

/** A case nobody has written a row for: what was wrong, and what the crew found. */
function genericNeeds(complaint) {
  const words = (String(complaint ?? "").toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !FILLER.test(w));
  const wrong = [...words.map((w) => `\\b${w}`), ...PROBLEM_TAGS.map((t) => WORDS[t].source)].join("|");
  return [
    need(3, "what was wrong with the patient", new RegExp(wrong, "i")),
    need(2, "what you found on your exam", EXAM, RULED_OUT),
  ];
}

const YES = null;   // any answer that is not a no or a don't know
/** Treatments, each counted once however many of its record ids are on the call. */
const TREATMENTS = [
  need(3, "that you breathed for the patient", /bagg(?:ed|ing)|bag.?(?:valve.?)?mask|\bbvm\b|ventilat(?:ed|ing|ion)|breath(?:ed|ing) for (?:him|her|them)|assisted (?:his |her |their )?(?:breathing|respirations|ventilations)|rescue breath/i,
    // Asked as "Did he breathe without help on the way in?", so here the no is the yes.
    { about: "ventilating", answer: /^\s*(?:no\b(?! idea)|nope|not (?!sure)|barely)|we (?:helped|breathed)/i }),
  need(3, "the naloxone you gave", WORDS.naloxoneGiven, { about: "naloxoneGiven", answer: YES }),
  need(3, "the CPR or shocks you gave", /\bcpr\b|compressions?|defib|shock(?:ed|s)\b/i, { about: "arrest", answer: YES }),
  need(2, "the oxygen you gave", /(?<!home )\b(?:oxygen|o2)\b(?!\s*(?:sat|level|reading|at home|at night|concentrator))|non.?rebreather|\bnrb\b|cannula|nasal prongs|\b\d+\s*(?:l\b|lpm|liters?)/i, { about: "oxygen", answer: YES }),
  need(2, "the IV or IO line", WORDS.access, { about: "access", answer: YES }),
  need(2, "what you did for the airway", /airway|\bopa\b|\bnpa\b|suction|jaw.?thrust|head.?tilt|chin.?lift|recovery position|(?:on|onto) (?:his|her|their) side/i, { about: "airway", answer: YES }),
];
const TAGS = ["ventilating", "naloxoneGiven", "arrest", "oxygen", "access", "airway"];

function treatmentNeeds(treatments = []) {
  // A device that never seated, and an attempt that failed, is not a treatment the patient has.
  const ids = new Set(treatments.filter((t) => t.seated !== false).map((t) => t.id));
  const out = [];
  TAGS.forEach((tag, i) => {
    let hit = false;
    for (const id of TREATMENT_CLAIMS[tag]) if (ids.delete(id)) hit = true;   // so a bag is not also an airway
    if (hit) out.push(TREATMENTS[i]);
  });
  // Any other drug goes by its own name.
  for (const id of ids) {
    const name = DRUGS[id]?.name?.replace(/\s*(?:\d|\(|\u2014).*$/, "").trim();
    if (name) out.push(need(2, `the ${name.toLowerCase()} you gave`, new RegExp((name.match(/[A-Za-z]{5,}/g) ?? [name]).map((w) => `\\b${w}`).join("|"), "i")));
  }
  return out;
}

const VITALS = need(2, "vital signs, with numbers", null, { about: "vitals", answer: /\d/ });
const saysVitals = (text) => Object.values(VITAL_WORDS).some((re) => chartedNumbers(text, re).length)
  || /\b\d{2,3}\s*(?:%|percent)|\b\d{2,3}\s*(?:\/|over)\s*\d{2,3}\b/i.test(text);

// "No response to naloxone" says it was given. Reworded before the denials are read.
const NO_EFFECT = /\b(?:no|not|did ?n[o']?t|without|never)\s+(?:(?:any|much|a)\s+)?(respon\w+|improv\w+|chang\w+|effect)\s+(?=(?:to|with|from|after)\s+(?:the |any |our )?(?:narcan|naloxone|oxygen|o2|bagg|cpr))/gi;
// Where one statement ends and the next begins, for how far back a "no" reaches.
const CLAUSE = /[.,;:!?\n]|\b(?:but|and|then|so|after|until)\b|(?<!never )\bgave\b/i;

/** Whether the text says it, rather than denying it. */
function says(text, re) {
  return affirmed(text, re).some(({ at }) => {
    const before = text.slice(0, at).split(CLAUSE).pop();
    return !negated(before, before.length);
  });
}

const DECLINED = /^\s*(?:no\b|nope|none|nothing|not\b|never|negative|unsure|unknown|(?:i |we )?(?:do|did) ?n[o']?t\b|(?:i |we )?have ?n[o']?t\b|(?:i |we )?forgot)/i;

/**
 * The handoff against what mattered. `said` is the report, `asked` the team's questions with the
 * player's answers ([{ about, answer }]), `treatments` the record's own entries ([{ id }]).
 * Returns { score 0-100, said: [labels], missed: [labels] }.
 */
export function scoreHandoff({ scen, said = "", asked = [], treatments = [], complaint = "" } = {}) {
  const answers = asked.filter((q) => String(q.answer ?? "").trim());
  const text = [said, ...answers.map((q) => q.answer)].join(".\n").replace(/\u2019/g, "'")
    .replace(/\b(did|do|does|have|has|had|was|were|is|could)n't\b/gi, "$1 not").replace(NO_EFFECT, "poor $1 ");
  const items = [...(Object.hasOwn(NEEDS, scen ?? "") ? NEEDS[scen] : genericNeeds(complaint)), VITALS, ...treatmentNeeds(treatments)];
  const covered = (it) => {
    if (it === VITALS ? saysVitals(text) : it.either ? it.re.test(text) : says(text, it.re)) return true;
    // A short answer means what it means because of the question: "Yes, four milligrams."
    return it.about != null && answers.some((q) => q.about === it.about && (it.answer ? it.answer.test(q.answer) : !DECLINED.test(q.answer)));
  };
  const out = { score: 0, said: [], missed: [] };
  let got = 0, all = 0;
  for (const it of items) {
    all += it.weight;
    if (covered(it)) { got += it.weight; out.said.push(it.label); } else out.missed.push(it.label);
  }
  out.score = Math.round(100 * got / all);
  return out;
}

/** The debrief's lines. */
export function handoffLines(r) {
  return [`Your handoff: ${r.score} of 100, against what mattered for this patient`,
    ...(r.said.length ? [`  You told them: ${r.said.join("; ")}`] : []),
    ...(r.missed.length ? [`  They never heard: ${r.missed.join("; ")}`] : [])];
}
