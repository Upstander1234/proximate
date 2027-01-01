// questions.js: what a dispatcher's typed (or spoken) sentence is asking or telling. Free text, never
// a menu. First match wins within one clause, so the narrower pattern goes above the broader one.

export const INTENTS = [
  // Telling the caller something.
  ["goodbye", /\b(you (can|may) hang up|go ahead and hang up|good ?bye|bye now)\b/],
  ["stay", /\b(stay (on|with me)|don'?t hang up|hold the line|keep me on)\b/],
  ["reassure", /calm down|take (a )?(deep )?breath(s)?\b|help is (on|coming)|on (the|their|its) way|we'?re (coming|sending|on)|(ambulance|crew|medics?|they) (is|are|'re) (coming|on)|you'?re doing (great|good|well|fine)|doing (a )?(great|good) job|i('| a)m (here|going to help)|you'?re (okay|ok|not alone)|listen to me|i('m| am) sending|sending (help|an ambulance|someone|them)/],
  ["cpr", /\bcpr\b|chest compressions|push (down )?(hard|on (the|his|her|their) chest)|start compressions/],
  ["heimlich", /heimlich|abdominal thrusts?|back (blows|slaps)/],
  ["naloxone", /narcan|naloxone/],
  ["epipen", /epi ?pen|epinephrine|auto[- ]?injector/],
  ["pressure", /(apply|put|keep|hold) (firm |direct )?pressure|press (down )?(hard )?on|(clean )?(cloth|towel)/],
  ["recovery", /(on|onto) (his|her|their|your) side|recovery position|roll (him|her|them) over/],
  ["still", /(don'?t|do not) (move|let (him|her|them) (move|get up|walk))|keep (him|her|them|yourself) still|stay still/],
  ["aspirin", /\b(chew|take|give)\b.*\baspirin\b/],
  ["nothingByMouth", /(nothing|don'?t|do not).*\b(eat|drink)\b/],
  ["door", /unlock|open the (front )?door|porch light|(send|have) (someone|somebody) .*(meet|flag|wave|outside|door)|put (the )?(dog|pets?) (away|up)/],
  ["gather", /(gather|bag|get|bring|write) .*(medications?|meds|bottles|medicine list)/],
  ["goCheck", /\b(go|get|walk|move)\b.*\b(to|back to|over to|check on|near|next to)\b.*\b(him|her|them|patient)\b|go (check|look) on|can you (see|reach|get to) (him|her|them)\??$|are you (with|near|next to|by) (him|her|them|the patient)/],
  // Asking.
  ["verify", /(repeat|confirm|verify|double[- ]?check|say|read)\b.*\b(address|that|it)\b|(address|that|it)\b.*\b(again|back)\b|one more time|spell/],
  ["cross", /cross[- ]?street|intersection|nearest (street|corner)/],
  ["landmark", /landmark|(what|anything).*(around|near(by)?|next to|across)|what can you see/],
  ["unit", /apartment( (number|#))?|unit( (number|#))?|which (floor|apartment|unit|room)|what (floor|room|apartment|unit)/],
  ["address", /\baddress\b|where (are you|is (this|that|the emergency|he|she|it))|your location|location of/],
  ["callback", /(phone|call ?back|callback|telephone|cell) ?number|number (you'?re|are you) calling|number (i|we) can/],
  ["callerName", /(what('?s| is) your name|your (first |full |last )?name|who am i (speaking|talking))/],
  ["relation", /relation(ship)?|who (is|are) (he|she|they|this)\b|do you know (him|her|them|this)|are you (family|related)/],
  ["count", /how many|anyone else|(anybody|someone) else|other (patients?|people)|just (the )?one|only one/],
  ["breathingCount", /(tell|say|shout|count).*(breath)|(each|every) time.*breath|say ['"]?now/],
  ["breathing", /breath|gasping|snoring/],
  ["color", /colou?r|\bblue\b|\bpale\b|\b(his|her|their|your) (lips|skin|face look)/],
  ["stroke", /smile|droop|face|speech|slur|(both )?arms?\b.*(weak|drift|raise|lift)|raise (both )?(his|her|their|your) arms/],
  ["meds", /medication|medicine|\bmeds?\b|\bpills?\b|prescri|taking anything|blood thinner|blood pressure pill|on insulin/],
  ["allergies", /allerg/],
  ["pregnant", /pregnan|how many weeks|contraction/],
  ["history", /history|medical (problem|condition|issue)|health (problem|issue|condition)|diabet|heart (problem|disease|condition|trouble|attack)|any (condition|illness)|happened before|ever had|asthma|\bcopd\b|seizures? before|epilep/],
  ["drugs", /\bdrugs?\b|overdos|(been )?(using|use)\b|alcohol|drinking|did (he|she|they|you) (take|drink|swallow) (any|some)?/],
  ["bleeding", /bleed|\bblood\b/],
  ["seizure", /seiz|shaking|jerking|convuls/],
  ["conscious", /conscious|awake|alert|respond|answer(ing)? you|talk(ing)? to (you|me)|can (he|she|they) (talk|hear|speak)|eyes open|shake (him|her|them)|wak(e|ing)|passed out/],
  ["safety", /safe|weapon|\bgun\b|knife|\bfire\b|smoke|\bgas\b|danger|hazard|violent|traffic|\bdogs?\b|\bpets?\b|anyone (threatening|armed)/],
  ["age", /how old|\bage\b/],
  ["sex", /male or female|man or (a )?woman|boy or (a )?girl|what (sex|gender)/],
  ["patientName", /(his|her|their|the patient'?s) (first |full |last )?name/],
  ["onset", /when (did|was)|how long|what time|since when|last (seen|time|normal|known well)/],
  ["pain", /pain|hurt/],
  ["gate", /gate code|lockbox|lock box|key ?safe|gate or lockbox|gate code|what('?s| is) the (gate|code)|is there a gate/],
  ["access", /\bdoor\b|get in(side)?|gate|buzzer|access code|locked|stairs|elevator/],
  ["what", /what('?s| is)? ?(happened|happening|going on|wrong|the (problem|emergency))|tell me (exactly )?what|your emergency|how can i help|9-?1-?1/],
];

const norm = (s) => String(s ?? "").toLowerCase().replace(/[’‘]/g, "'");
export const intentOf = (clause) => INTENTS.find(([, re]) => re.test(clause))?.[0] ?? null;

/** Every intent in the sentence, in the order said, each once. "Is he awake and breathing?" is two. */
export function intentsOf(text) {
  const out = [];
  const add = (i) => { if (i && !out.includes(i)) out.push(i); };
  for (const clause of norm(text).split(/[?.!;]+/).map((c) => c.trim()).filter(Boolean)) {
    // A greeting that asks for the emergency is one question, not one per word.
    const parts = clause.split(/\s*(?:,\s*and\b|\band\b|\balso\b)\s*/).filter(Boolean);
    const found = parts.map(intentOf);
    if (parts.length > 1 && found.every(Boolean)) found.forEach(add);
    else add(intentOf(clause));
  }
  return out;
}
