// Everyday questions a patient can always answer, whatever the scenario script covers, plus the planner
// that routes a typed question to the scripted SAMPLE/OPQRST history. Pure (testable from Node).
// Only facts the game already holds are stated; anything else gets a short honest "not that I know of".

// Order matters: quickIntent takes the first match ("is it okay to give you aspirin" is aspirin, not consent).
export const INTENTS = [
  ["name", /\b(your (first |full |last )?name|who are you|what do (i|we) call you)\b/i],
  ["age", /\b(how old|your age|date of birth|when were you born)\b/i],
  ["aspirin", /^(?!.*allerg).*(\b(is|would|are you)\b[^?]{0,20}\baspirin\b[^?]{0,20}\b(ok|okay|alright|safe|fine)\b|\b(ok|okay|alright|safe|fine)\b[^?]{0,30}\baspirin\b|\b(can|could) you (take|chew|have) (an? |some |the )?(baby )?aspirin\b)/i],
  ["consent", /\b((can|may) (i|we) (take a look|look|touch|check|examine|feel)|is it (ok|okay|alright) (if|to)|mind if (i|we))\b/i],
  ["nausea", /\b(nause|feel(ing)? sick|sick to (your|the) stomach|throw(ing)? up|vomit|queasy)/i],
  ["social", /\b(smok(e|er|ed|ing)\b|tobacco|cigarettes?\b|vap(e|ing)\b|alcohol|drinking\b|do you drink(?! (any |enough )?(water|fluids))\b|(recreational|street|illicit|illegal) drugs?\b|(use|using|do) (any )?drugs\b)/i],
  ["prior", /\b(happened (to you )?(like this |this )?before(?! (this|it)\b)|had (this|these|anything like this|something like this|it) before|ever (had|felt) (this|that|anything like|something like)|(has|did) (this|it) ever happen|first time (this|you))/i],
];

export const quickIntent = (text) => INTENTS.find(([, re]) => re.test(text || ""))?.[0] ?? null;

export const SAMPLE_KEYWORDS =
  /smok|tobacco|alcohol|happened before|had this|ever had|allerg|medicat|\bmeds?\b|\bpill|prescri|\bdrug|history|\bhx\b|surger|condition|illness|diagnos|\beat|\bate\b|\bmeal|\bfood|\bdrink|led up|leading up|before this|before it started|doing before|blood thinner|taking anything|take anything|inhaler|insulin|heart (problem|trouble|disease)|(health|medical) (problem|issue)|diabet|what were you doing/i;

export const OPQRST_KEYWORDS =
  /where[^?]*(hurt|pain)|where is (it|the pain)\b|which part|show me where|point to|weight|stand on|walk|move it|does (it|the pain) (move|go)|what happened|onset|start(ed)?|when did|begin|began|come on|worse|better|provok|trigger|\bcaus|describe.*(pain|it|feel)|feel like|quality|radiat|go (to|anywhere)|anywhere else|your (back|arm|jaw|shoulder|neck)|spread|scale|out of ten|\b\d+ to \d+\b|how bad|how would you rate|rate (it|the|your)|how long|since when|constant|come and go|comes and goes/i;

// Each SAMPLE/OPQRST element the player can ask about: `q` matches the question, `s` the sentences of the
// scenario's authored paragraph that answer it.
export const HISTORY_TOPICS = [
  { v: "opqrst", q: /where[^?]*(hurt|pain)|where is (it|the pain)\b|which part|show me|point to/i, s: /hurt|pain|outside|inside|side|here/i },
  { v: "opqrst", q: /weight|stand|walk|move it/i, s: /stand|walk|weight|move|step/i },
  { v: "sample", q: /allerg/i, s: /allerg|nkda/i },
  {
    v: "sample",
    q: /medicat|\bmeds?\b|\bpills?\b|prescri|\bdrugs?\b|take anything|taking anything|inhaler|insulin|blood thinner/i,
    s: /medic|\bpills?\b|\btake\b|\btaking\b|prescri|inhaler|insulin|tablet|\bmeds?\b|\bdrugs?\b|thinner|aspirin|nitro|statin/i,
  },
  {
    v: "sample",
    q: /history|\bhx\b|surger|condition|illness|diagnos|problems|health|heart (trouble|disease)|diabet/i,
    s: /history|blood pressure|diabet|heart|surger|asthma|condition|diagnos|only thing|healthy|problems|cholesterol|stent/i,
  },
  {
    v: "sample",
    q: /\beat|\bate\b|meal|food|drink|oral intake/i,
    s: /\bate\b|\beat|lunch|breakfast|dinner|meal|drink|food|intake/i,
  },
  {
    v: "sample",
    q: /led up|leading up|before this|doing when|what were you doing|what happened|happen/i,
    s: /when it started|was just|was doing|was \w+ing|happened|led up|before/i,
  },
  { v: "opqrst", q: /onset|\bstart|when did|\bbegin|\bbegan|come on|how long|since when/i, s: /start|began|\bago\b|all at once|sudden|minutes|hours|days/i },
  {
    v: "opqrst",
    q: /describe|feel like|quality|what kind|what does it/i,
    s: /\blike\b|tearing|sharp|dull|pressure|crushing|burning|stabbing|squeez|ache/i,
  },
  {
    v: "opqrst",
    q: /radiat|spread|go (to|anywhere)|anywhere else|does (it|the pain) (move|go)|your (back|arm|jaw|shoulder|neck)/i,
    s: /\bback\b|\barm|\bjaw|shoulder|neck|radiat|through|spread/i,
  },
  { v: "opqrst", q: /scale|out of ten|\b\d+ to \d+\b|how bad|how would you rate|rate (it|the|your)/i, s: /out of ten|\/10|\bten\b|scale/i },
  { v: "opqrst", q: /worse|better|provok|trigger|reliev|help/i, s: /worse|better|helps?\b|nothing helps|breath|move/i },
  // Reached only when the nausea quick answer defers to a scripted mention.
  { v: "opqrst", q: /nause|feel(ing)? sick|sick to|throw(ing)? up|vomit|queasy/i, s: /nause|vomit|sick|queasy|threw up|throwing up/i },
];

export const splitSentences = (say) => {
  const raw = String(say || "");
  const quoted = /^\s*"/.test(raw);
  const parts = raw.replace(/^\s*"|"\s*$/g, "").split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
  return { parts, quoted };
};

const SOCIAL_SENTENCE = /\b(smok|tobacco|cigar|vap(e|es|ing)\b|alcohol|beers?\b|wine\b|liquor|drank\b|drinks\b|drinking\b|cocaine|heroin|marijuana|weed\b|recreational|street drugs|uses\b)/i;
const PRIOR_SENTENCE = /never (had|felt)|(had|felt) (this|it|one|something like (this|it))[^.!?]*before|happened[^.!?]*before(?! (this|it)\b)|like (this|it)[^.!?]*before|first time|last time|once before/i;
const NO_ALLERGIES = /\bnkda\b|\bno (known )?(drug )?allerg|allergies,? none/i;

const sentenceWith = (re, ...paragraphs) => {
  for (const p of paragraphs) {
    const hit = splitSentences(p).parts.find((x) => re.test(x));
    if (hit) return `"${hit.replace(/"/g, "").trim()}"`;
  }
  return null;
};

/** What the patient says to it, or null when the scripted history should answer instead. */
export function quickAnswer(intent, { name, age, history = "", sample = "", opqrst = "" } = {}) {
  if (intent === "name") return name ? `"It's ${name}."` : null;
  if (intent === "age") return age ? `"I'm ${age}."` : null;
  if (intent === "consent") return `"Yeah, go ahead. Just be careful."`;
  if (intent === "nausea") return /nause|vomit|sick|queasy/i.test(history) ? null : `"Not that I've noticed."`;
  if (intent === "social") return sentenceWith(SOCIAL_SENTENCE, sample) || `"Nothing to add on that."`;
  if (intent === "aspirin") {
    return sentenceWith(/aspirin/i, sample)
      || (NO_ALLERGIES.test(sample) ? `"I'm not allergic to anything, so I think so."` : `"I'm not sure."`);
  }
  if (intent === "prior") return sentenceWith(PRIOR_SENTENCE, sample, opqrst) || `"Not that I can remember."`;
  return null;
}

const isQuestionAbout = (part, vocab) => (vocab === "sample" ? SAMPLE_KEYWORDS : OPQRST_KEYWORDS).test(part);
const topicHit = (part, vocab) => HISTORY_TOPICS.some((tp) => tp.v === vocab && tp.q.test(part));

// What a fragment asks about on its own: its quick intent, or the history topics it names. Empty for
// anything that is not a question by itself.
function signature(part) {
  const intent = quickIntent(part);
  if (intent) return [`intent:${intent}`];
  const topics = HISTORY_TOPICS.flatMap((tp, i) => (tp.q.test(part) ? [`topic:${i}`] : []));
  if (topics.length) return topics;
  return ["sample", "opqrst"].filter((v) => isQuestionAbout(part, v));
}

// "heart problems or blood thinners" is two questions; "better or worse" and "nausea and vomiting" are
// one, because both sides ask about the same thing.
function splitConjunctions(chunk) {
  for (const m of chunk.matchAll(/\s*(?:;|\band also\b|\band\b|\bor\b|\balso\b)\s*/gi)) {
    const before = chunk.slice(0, m.index).replace(/[,\s]+$/, "");
    const after = chunk.slice(m.index + m[0].length).replace(/^[,\s]+/, "");
    const a = signature(before), b = signature(after);
    if (a.length && b.length && !a.some((x) => b.includes(x))) {
      return [...splitConjunctions(before), ...splitConjunctions(after)];
    }
  }
  return [chunk];
}

export function splitQuestions(text) {
  return String(text || "").split("?").map((x) => x.trim()).filter(Boolean).flatMap(splitConjunctions);
}

/** Every quick intent and history vocabulary the text asks for, each listed once, in the order asked. */
export function planAnswer(text, asked = {}) {
  const quick = [];
  const history = [];
  for (const part of splitQuestions(text)) {
    const intent = quickIntent(part);
    if (intent) {
      if (!quick.includes(intent)) quick.push(intent);
      continue;
    }
    const isSample = SAMPLE_KEYWORDS.test(part);
    const isOpqrst = OPQRST_KEYWORDS.test(part);
    if (!isSample && !isOpqrst) continue;
    // Matching both sets: the vocabulary whose specific topics it names; a truly generic question goes to
    // whichever history has not been asked yet.
    let vocab = isSample ? "sample" : "opqrst";
    if (isSample && isOpqrst) {
      vocab = topicHit(part, "sample") ? "sample" : topicHit(part, "opqrst") ? "opqrst" : asked.opqrst ? "sample" : "opqrst";
    }
    const entry = history.find((h) => h.vocab === vocab);
    if (entry) entry.parts.push(part);
    else history.push({ vocab, parts: [part] });
  }
  return { quick, history };
}

/** Indices of the paragraph sentences that answer any topic the question names. */
export function selectSentences(paragraphParts, question, vocab) {
  const topics = HISTORY_TOPICS.filter((tp) => tp.v === vocab && tp.q.test(question));
  return (paragraphParts || []).flatMap((x, i) => (topics.some((tp) => tp.s.test(x)) ? [i] : []));
}
