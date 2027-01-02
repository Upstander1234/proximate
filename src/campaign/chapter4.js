// campaign/chapter4.js — Chapter 4: EMT School: "It Gets Real" (§1.6.5,
// §1.6.12, Ch.4 script), minus literal names — see core.js's name-generation
// note. instructor reuses the SAME identity chapter2.js's own slot already
// declares (one recurring person across all three classroom chapters) — not
// redeclared here. rivalClassmate has no relId (flavor-only, per §1.9's own
// "not relationship-tracked" note) but still gets a real drawn name via its
// own standalone slot key.
export const CH4_CAST = {
  classmateEmt: { relId: "classmate_emt", role: "EMT classmate", gender: "female" },
  instructor: { relId: "instructor", role: "EMT instructor", gender: "female" },
  rivalClassmate: { slotId: "ch4RivalClassmate" },
};
export const CH4_NAME_SLOTS = {
  classmate_emt: { gender: "female" },
  ch4RivalClassmate: { gender: "male" },
};

// §1.6.12 Financial Strain — the Funding-Cut Incident. Trigger chances by
// chapter, checked only if it hasn't already fired anywhere.
export const FUNDING_CUT_CHANCE = { ch2: 0.25, ch3: 0.35, ch4: 0.45 };

// Each chapter's own version of the funding-cut incident: its own cost, letter
// and consequences, so the same mechanic reads correctly before EMT school.
export const FUNDING_CUT_CASES = {
  ch2: {
    chapter: 2, title: "A LETTER FROM THE EMR PROGRAM", amount: 180,
    intro: "The EMR program restructured its course fee waiver, and the textbook and skills-kit charge is suddenly yours. It is $180 you did not plan for.",
    partTime: "You pick up a campus job. Shelving returns and dining hall shifts, whatever pays. The EMR course keeps its place.",
    dropOut: "You withdraw from the EMR course and keep working full time. The EMS track waits, and you can come back to it.",
    balanceFail: "You slept through a shift and missed a quiz in the same week. Something has to give. Same choice, for real this time.",
    failPartTime: "Something had to give, so you keep the steady job and let the course slow down. It is the safer call.",
    failDropOut: "You walk away from the course. It stings, but you can finally sleep, and the EMS track is still yours.",
    balanced: "Somehow it all fits: classes, shifts, and the job. You sleep for eleven hours straight and count it as a win.",
  },
  ch3: {
    chapter: 3, title: "A LETTER FROM THE ACADEMY", amount: 360,
    intro: "The academy fee changed after you committed to a path, and $360 of equipment and course costs is now yours to cover.",
    patrolIntro: "The PATROL academy fee changed after you chose the patrol path, and $360 of equipment and course costs is now yours to cover.",
    fireIntro: "The volunteer fire academy fee changed after you chose the fire path, and $360 of equipment and course costs is now yours to cover.",
    partTime: "You pick up every extra shift you can. The academy keeps its place, and you get very good at sleeping on buses.",
    dropOut: "You step away from the academy and work full time. The path is still open when you are ready to come back.",
    balanceFail: "You slept through a shift and missed a practical in the same week. Something has to give. Same choice, for real this time.",
    failPartTime: "Something had to give, so you keep the steady job and let the academy slow down. It is the safer call.",
    failDropOut: "You walk away from the academy. It stings, but you can finally sleep, and the EMS track is still yours.",
    balanced: "Somehow it all fits: classes, shifts, and the job. You sleep for eleven hours straight and count it as a win.",
  },
  ch4: {
    chapter: 4, title: "A LETTER FROM FINANCIAL AID", amount: 1300,
    intro: "Your financial aid was restructured, and the grant you were counting on is gone. EMT tuition is suddenly a real problem.",
    partTime: "You pick up a campus job. Dining hall shifts, shelving returns, whatever pays. It is slower going, but tuition is covered.",
    dropOut: "You withdraw from your degree and go full time at work. The EMS track stays. Plenty of working medics got there this way.",
    balanceFail: "You slept through a shift and missed a quiz in the same week. Something has to give. Same choice, for real this time.",
    failPartTime: "Something had to give, so you keep the steady job and let the rest slow down. It is the safer call.",
    failDropOut: "You walk away from the degree. It stings, but you can finally sleep, and EMS is still yours.",
    balanced: "Somehow it all fits: classes, shifts, and the job. You sleep for eleven hours straight and count it as a win.",
  },
};

export function fundingCutCase(chapter = "ch4", path = null) {
  const cut = FUNDING_CUT_CASES[chapter] || FUNDING_CUT_CASES.ch4;
  if (chapter === "ch3") {
    const intro = path === "fire" ? cut.fireIntro : path === "patrol" ? cut.patrolIntro : cut.intro;
    return { ...cut, intro };
  }
  return { ...cut };
}

export function balanceBothSuccessChance(ambition, fitness, confidence, fatigue) {
  const raw = 40 + ((ambition ?? 10) - 10) * 2 + ((fitness ?? 10) - 10) * 1
    + ((confidence ?? 10) - 10) * 0.5 - (fatigue ?? 0) * 0.3;
  return Math.max(5, Math.min(90, raw));
}
