const ZERO = 0; // Empty counts and the baseline event clock.
const ONE = 1; // One event, one week, and one unit step.
const HALF = 0.5; // Half of an amount when sharing or resolving a case.
const START_DAY = 1; // The simulation's first calendar day.
const START_HOUR = 0; // Midnight fallback for older saves.
const EVENT_CHANCE = 0.0025; // No anchor: unexpected events are uncommon calendar rolls.
const INHERITANCE = 2400; // No anchor: modest family estate after fees.
const LAYOFF_STANDING = 8; // No anchor: abrupt dismissal costs some standing.
const ACCUSATION_STANDING_LOSS = 12; // No anchor: unresolved allegation harms standing.
const ACCUSATION_STANDING_GAIN = 8; // No anchor: a documented defense restores standing.
const LAWSUIT_WIN = 1200; // No anchor: small civil award after costs.
const LAWSUIT_LOSS = 700; // No anchor: fees and filing costs after losing.
const LAWSUIT_WIN_STANDING = 12; // No anchor: vindication improves standing.
const LAWSUIT_LOSS_STANDING = 8; // No anchor: public loss reduces standing.
const OFFER_WEEKLY_PAY = 180; // No anchor: part-time entry-level weekly pay.
const OFFER_WEEKS = 4; // No anchor: short introductory contract.
const FRIENDSHIP_GAIN = 12; // No anchor: regular contact sustains a friendship.
const FRIENDSHIP_LOSS = 10; // No anchor: distance weakens a friendship.
const FAMILY_RELATIONSHIP_LOSS = 8; // No anchor: missed support strains family ties.
const FAMILY_RELATIONSHIP_GAIN = 10; // No anchor: showing up supports family ties.
const CARE_WEEKLY_COST = 45; // No anchor: recurring transport and household help.
const CARE_DECLINE_LOSS = 12; // No anchor: declining care strains family ties.
const POSSESSION_REPLACEMENT_COST = 160; // No anchor: replace a lost essential item.
const SCHOLARSHIP_AWARD = 900; // No anchor: one-term local education grant.
const SELECTION_STANDING_GAIN = 15; // No anchor: selection is a visible credential.
const SELECTION_DECLINE_GAIN = 2; // No anchor: professional courtesy for declining.
const FAME_STANDING_GAIN = 10; // No anchor: local recognition improves standing.
const FAME_RELATIONSHIP_GAIN = 6; // No anchor: neighbors respond to helpful visibility.
const WINDFALL = 550; // No anchor: unexpected insurance or rebate payment.
const OBLIGATION_STANDING_LOSS = 6; // No anchor: missed shift affects EMS standing.
const OBLIGATION_RELATIONSHIP_LOSS = 7; // No anchor: missing a family commitment strains ties.

const EMPTY_STATE = {
  generated: [],
  pending: null,
  history: [],
  evidence: false,
  jobOffer: null,
  obligations: [],
};

const TITLES = {
  inheritance: "A family inheritance",
  layoff: "A sudden layoff",
  accusation: "A mistaken accusation",
  lawsuit: "A civil lawsuit",
  jobOffer: "An unexpected job offer",
  friendMoving: "A close friend is moving",
  familyIllness: "A family member is ill",
  careResponsibility: "A request for ongoing care",
  lostPossession: "An important possession is lost",
  scholarship: "A scholarship offer",
  prestigiousSelection: "A prestigious selection",
  localFame: "Local recognition",
  windfall: "A financial windfall",
  competingObligations: "Two obligations at once",
};

const stateOf = (g) => ({ ...EMPTY_STATE, ...(g?.life?.surprises || {}) });

function withState(g, surprises) {
  const life = g.life || { day: START_DAY, hour: START_HOUR, log: [] };
  return { ...g, life: { ...life, surprises } };
}

function addLog(g, text) {
  const life = g.life || { day: START_DAY, hour: START_HOUR, log: [] };
  return {
    ...g,
    life: {
      ...life,
      log: [...(life.log || []), { day: life.day ?? START_DAY, hour: life.hour ?? START_HOUR, text }],
    },
  };
}

function relationshipChange(g, id, amount) {
  const relationships = g.relationships || {};
  const current = relationships[id] || {};
  return {
    ...g,
    relationships: {
      ...relationships,
      [id]: { ...current, met: true, friendship: (current.friendship || ZERO) + amount },
    },
  };
}

function finalize(g, outcome, text) {
  const state = stateOf(g);
  const nextState = {
    ...state,
    pending: null,
    history: [...state.history, { id: state.pending.id, outcome }],
  };
  return addLog(withState(g, nextState), text);
}

function eligible(g, id, state) {
  const jobs = g.life.jobs || [];
  const paidJob = jobs.find((jobId) => !["patrol", "volunteerRescue"].includes(jobId));
  const accusationDefended = state.history.some((entry) => entry.id === "accusation" && entry.outcome === "defended");
  const conditions = {
    inheritance: g.money != null,
    layoff: Boolean(paidJob),
    accusation: Number.isFinite(g.reputation),
    lawsuit: accusationDefended,
    jobOffer: !state.jobOffer,
    friendMoving: g.relationships?.friend?.met !== false,
    familyIllness: (g.life.day ?? START_DAY) >= START_DAY,
    careResponsibility: !state.obligations.some((item) => item.id === "familyCare"),
    lostPossession: jobs.length > ZERO,
    scholarship: g.money != null,
    prestigiousSelection: g.level != null,
    localFame: jobs.length > ZERO,
    windfall: g.money != null,
    competingObligations: jobs.length > ZERO,
  };
  return conditions[id];
}

function begin(g, id, rng = Math.random) {
  if (!g?.life || typeof rng !== "function") return g;
  const state = stateOf(g);
  if (state.pending || state.generated.includes(id) || !eligible(g, id, state)) return g;
  if (rng() >= EVENT_CHANCE) return g;
  const result = id === "lawsuit" ? (rng() < HALF ? "won" : "lost") : null;
  const pending = {
    id,
    stage: id === "accusation" ? "accused" : "choice",
    result,
    ...(id === "layoff"
      ? { jobId: (g.life.jobs || []).find((jobId) => !["patrol", "volunteerRescue"].includes(jobId)) }
      : {}),
  };
  const nextState = { ...state, generated: [...state.generated, id], pending };
  return addLog(withState(g, nextState), `${TITLES[id]} has interrupted your plans. Check in at home to decide what to do.`);
}

export const generators = Object.fromEntries(Object.keys(TITLES).map((id) => [
  id,
  (g, rng = Math.random) => begin(g, id, rng),
]));

function canResolve(g, id, stage = "choice") {
  const pending = stateOf(g).pending;
  return pending?.id === id && pending.stage === stage ? null : "No matching surprise is waiting.";
}

function resolveActivity(id, name, eventId, apply, stage = "choice") {
  return {
    id,
    at: ["home"],
    name,
    hours: 0.25, // No anchor: brief decision and follow-up conversation.
    desc: "Respond to the unexpected news.",
    block: (g) => canResolve(g, eventId, stage),
    run: (g) => apply(g),
  };
}

const activities = [
  resolveActivity("surprises_inheritance_accept", "Accept the inheritance", "inheritance", (g) =>
    finalize({ ...g, money: (g.money || ZERO) + INHERITANCE }, "accepted", "You settled the estate and received the remaining funds.")),
  resolveActivity("surprises_inheritance_decline", "Decline the inheritance", "inheritance", (g) =>
    finalize(relationshipChange(g, "family", ONE), "declined", "You declined the inheritance, thanked your family, and let the estate close.")),

  resolveActivity("surprises_layoff_appeal", "Ask for a review", "layoff", (g) => {
    const jobs = (g.life.jobs || []);
    const jobId = stateOf(g).pending.jobId;
    const next = { ...g, life: { ...g.life, jobs: jobs.filter((entry) => entry !== jobId) },
      reputation: (g.reputation || ZERO) - LAYOFF_STANDING };
    return finalize(next, "appealed", "The review confirmed your position had been eliminated. You kept a professional reference.");
  }),
  resolveActivity("surprises_layoff_move_on", "Focus on the next step", "layoff", (g) => {
    const jobs = (g.life.jobs || []);
    const jobId = stateOf(g).pending.jobId;
    return finalize({ ...g, life: { ...g.life, jobs: jobs.filter((entry) => entry !== jobId) } },
      "moved_on", "You wrapped up your last paid shift and began looking for other work.");
  }),

  resolveActivity("surprises_accusation_evidence", "Save messages and write down what happened", "accusation", (g) => {
    const state = stateOf(g);
    return addLog(withState(g, { ...state, evidence: true, pending: { ...state.pending, stage: "defend" } }),
      "You saved the relevant messages and made a timeline while the details were fresh.");
  }, "accused"),
  resolveActivity("surprises_accusation_ignore", "Let the accusation go unanswered", "accusation", (g) =>
    finalize({ ...g, reputation: (g.reputation || ZERO) - ACCUSATION_STANDING_LOSS },
      "unanswered", "The misunderstanding spread before you could explain your side."), "accused"),
  resolveActivity("surprises_accusation_defend", "Present your evidence", "accusation", (g) => {
    const defended = stateOf(g).evidence;
    return finalize({ ...g, reputation: (g.reputation || ZERO) + (defended ? ACCUSATION_STANDING_GAIN : -ACCUSATION_STANDING_LOSS) },
      defended ? "defended" : "unsubstantiated",
      defended ? "Your records clarified what happened, and the complaint was withdrawn."
        : "Without supporting records, the complaint remained on file.");
  }, "defend"),

  resolveActivity("surprises_lawsuit_attend", "Attend the hearing", "lawsuit", (g) => {
    const won = stateOf(g).pending.result === "won";
    const amount = won ? LAWSUIT_WIN : -LAWSUIT_LOSS;
    const next = { ...g, money: (g.money || ZERO) + amount,
      reputation: (g.reputation || ZERO) + (won ? LAWSUIT_WIN_STANDING : -LAWSUIT_LOSS_STANDING) };
    return finalize(next, won ? "won" : "lost",
      won ? "The judge ruled in your favor. The award covered your documented losses."
        : "The judge ruled against you. Filing and preparation costs left you out of pocket.");
  }),
  resolveActivity("surprises_lawsuit_settle", "Accept a modest settlement", "lawsuit", (g) => {
    const next = { ...g, money: (g.money || ZERO) + Math.floor(LAWSUIT_WIN * HALF) };
    return finalize(next, "settled", "You accepted a modest settlement and avoided a longer court process.");
  }),

  resolveActivity("surprises_job_offer_accept", "Accept the temporary position", "jobOffer", (g) => {
    const state = stateOf(g);
    const jobOffer = { weeklyPay: OFFER_WEEKLY_PAY, weeksRemaining: OFFER_WEEKS };
    return finalize(withState(g, { ...state, jobOffer }), "accepted", "You accepted a temporary position with a clear schedule and weekly pay.");
  }),
  resolveActivity("surprises_job_offer_decline", "Decline and keep your schedule open", "jobOffer", (g) =>
    finalize({ ...g, reputation: (g.reputation || ZERO) + ONE }, "declined",
      "You declined promptly and professionally because the schedule did not fit your commitments.")),

  resolveActivity("surprises_friend_keep_in_touch", "Make a plan to stay in touch", "friendMoving", (g) =>
    finalize(relationshipChange(g, "friend", FRIENDSHIP_GAIN), "kept_in_touch", "You agreed to make regular calls after your friend moves.")),
  resolveActivity("surprises_friend_drift", "Let the friendship take its course", "friendMoving", (g) =>
    finalize(relationshipChange(g, "friend", -FRIENDSHIP_LOSS), "drifted", "You wished your friend well, knowing that distance may change things.")),

  resolveActivity("surprises_family_visit", "Make time to visit", "familyIllness", (g) =>
    finalize(relationshipChange(g, "family", FAMILY_RELATIONSHIP_GAIN), "visited", "You arranged a visit and checked what help your family member needs.")),
  resolveActivity("surprises_family_keep_schedule", "Keep your existing commitments", "familyIllness", (g) =>
    finalize(relationshipChange(g, "family", -FAMILY_RELATIONSHIP_LOSS), "kept_schedule", "You called to explain, but your family member was disappointed you could not visit.")),

  resolveActivity("surprises_care_accept", "Take on weekly care tasks", "careResponsibility", (g) => {
    const state = stateOf(g);
    const obligations = [...state.obligations.filter((item) => item.id !== "familyCare"),
      { id: "familyCare", weeklyCost: CARE_WEEKLY_COST }];
    const supported = relationshipChange(withState(g, { ...state, obligations }), "family", FAMILY_RELATIONSHIP_GAIN);
    return finalize(supported, "accepted", "You set up a weekly care routine and shared the plan with your family.");
  }),
  resolveActivity("surprises_care_decline", "Explain that you cannot take this on", "careResponsibility", (g) =>
    finalize(relationshipChange(g, "family", -CARE_DECLINE_LOSS), "declined", "You explained your limits and helped your family look for another arrangement.")),

  resolveActivity("surprises_possession_replace", "Replace the important item", "lostPossession", (g) =>
    finalize({ ...g, money: (g.money || ZERO) - POSSESSION_REPLACEMENT_COST }, "replaced", "You paid to replace the item you rely on every day.")),
  resolveActivity("surprises_possession_adapt", "Borrow a temporary replacement", "lostPossession", (g) =>
    finalize(relationshipChange(g, "crew", ONE), "adapted",
      "You borrowed a spare from the crew and adjusted your routine while you look for the original.")),

  resolveActivity("surprises_scholarship_accept", "Accept the scholarship", "scholarship", (g) =>
    finalize({ ...g, money: (g.money || ZERO) + SCHOLARSHIP_AWARD }, "accepted", "The scholarship office confirmed the grant for your education costs.")),
  resolveActivity("surprises_scholarship_decline", "Decline the scholarship", "scholarship", (g) =>
    finalize({ ...g, reputation: (g.reputation || ZERO) + ONE }, "declined",
      "You thanked the scholarship committee and declined because its conditions did not fit your plans.")),

  resolveActivity("surprises_selection_accept", "Accept the selection", "prestigiousSelection", (g) =>
    finalize({ ...g, reputation: (g.reputation || ZERO) + SELECTION_STANDING_GAIN }, "accepted", "You accepted the selection and added the responsibility to your calendar.")),
  resolveActivity("surprises_selection_decline", "Decline respectfully", "prestigiousSelection", (g) =>
    finalize({ ...g, reputation: (g.reputation || ZERO) + SELECTION_DECLINE_GAIN }, "declined", "You thanked the organizers and declined while your schedule is full.")),

  resolveActivity("surprises_fame_speak", "Speak with the local paper", "localFame", (g) =>
    finalize(relationshipChange({ ...g, reputation: (g.reputation || ZERO) + FAME_STANDING_GAIN },
      "neighbors", FAME_RELATIONSHIP_GAIN), "spoke", "You shared a brief account of helping out, and neighbors began to recognize you.")),
  resolveActivity("surprises_fame_privacy", "Ask them to respect your privacy", "localFame", (g) =>
    finalize(relationshipChange(g, "reporter", ONE), "private",
      "You thanked the reporter and asked them to leave your name out of the story.")),

  resolveActivity("surprises_windfall_save", "Put the payment toward bills", "windfall", (g) =>
    finalize({ ...g, money: (g.money || ZERO) + WINDFALL }, "saved", "You deposited the unexpected payment and set it aside for upcoming bills.")),
  resolveActivity("surprises_windfall_share", "Share some with family", "windfall", (g) =>
    finalize(relationshipChange({ ...g, money: (g.money || ZERO) + Math.floor(WINDFALL * HALF) },
      "family", FAMILY_RELATIONSHIP_GAIN), "shared", "You shared part of the payment with family and kept the rest for expenses.")),

  resolveActivity("surprises_obligation_family", "Keep the family commitment", "competingObligations", (g) =>
    finalize({ ...relationshipChange(g, "family", FRIENDSHIP_GAIN),
      reputation: (g.reputation || ZERO) - OBLIGATION_STANDING_LOSS },
    "family", "You kept your family promise and told the EMS crew you could not cover the shift.")),
  resolveActivity("surprises_obligation_shift", "Cover the EMS shift", "competingObligations", (g) =>
    finalize({ ...relationshipChange(g, "family", -OBLIGATION_RELATIONSHIP_LOSS),
      reputation: (g.reputation || ZERO) + ONE },
    "shift", "You covered the EMS shift and called your family to explain you would miss the commitment.")),
];

function withWeeklyConsequences(g) {
  const state = stateOf(g);
  let next = g;
  let jobOffer = state.jobOffer;
  if (jobOffer?.weeksRemaining > ZERO) {
    next = { ...next, money: (next.money || ZERO) + jobOffer.weeklyPay };
    const weeksRemaining = jobOffer.weeksRemaining - ONE;
    jobOffer = weeksRemaining > ZERO ? { ...jobOffer, weeksRemaining } : null;
  }
  const weeklyCost = state.obligations.reduce((total, item) => total + item.weeklyCost, ZERO);
  if (weeklyCost) next = { ...next, money: (next.money || ZERO) - weeklyCost };
  return withState(next, { ...state, jobOffer, obligations: [...state.obligations] });
}

function generateDaily(g, rng = Math.random) {
  if (!g?.life || typeof rng !== "function" || stateOf(g).pending) return g;
  for (const generate of Object.values(generators)) {
    const next = generate(g, rng);
    if (next !== g) return next;
  }
  return g;
}

export default {
  id: "surprises",
  locations: {},
  geo: {},
  activities,
  jobs: {},
  events: [],
  hooks: {
    hour: (g) => g,
    day: generateDaily,
    week: withWeeklyConsequences,
    callDone: (g) => g,
    shiftDone: (g) => g,
  },
  status(g) {
    const state = stateOf(g);
    const chips = [];
    if (state.pending) chips.push({ label: TITLES[state.pending.id], tone: "warn" });
    if (state.jobOffer) chips.push({ label: "Temporary job offer", tone: "good" });
    if (state.obligations.length) chips.push({ label: "Family care obligation", tone: "warn" });
    const latest = state.history.at(-ONE);
    if (latest) chips.push({ label: `Recent: ${TITLES[latest.id]} (${latest.outcome.replaceAll("_", " ")})`, tone: "good" });
    return chips;
  },
};
