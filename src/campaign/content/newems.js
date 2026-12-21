// New-to-EMS pack: NREMT, licensing, hiring, first ride-along fear, partners, the body, compassion fatigue,
// culture, career crossroads and the social cost. State lives under g.life.newems and defaults safely on old saves.
import { adjustCloseness } from "./phone.js";
import { say, put, addMoney, addMood, addMorale, addFatigue, clamp } from "./_util.js";

export const NREMT_FEE = 104;        // NREMT cognitive exam fee, about $104
export const MAX_ATTEMPTS = 6;       // NREMT allows six attempts before retraining
export const RETRY_WAIT_DAYS = 15;   // NREMT waits 15 days between attempts
export const REFRESHER_AFTER = 3;    // three failed attempts require a refresher course
export const REFRESHER_FEE = 150;    // no anchor
export const PSYCH_FEE = 150;        // state psychomotor exam fees vary; no anchor
export const LICENSE_DAYS = 224;     // two game years (YEAR_DAYS is 112)
const EARLY_STOP_LOW = 0.2, EARLY_STOP_HIGH = 0.8; // the adaptive test ends when the estimate is clearly above or below the standard
const COMP_RATE = 2 / 3;             // workers' compensation pays about two thirds of wages
const WEEK_PAY = 360;                // no anchor: a rough weekly wage, used only to size workers' comp
const FEAR_FREEZE = 7;               // fear at or above this can freeze you on a call; no anchor
const COMP_BURNOUT_AT = 8;           // compassion fatigue level that starts to cost burnout; no anchor

const REGIONS = [
  { id: "flooded", name: "Metro with too many EMTs", saturation: 0.85 },
  { id: "balanced", name: "Mid-sized county", saturation: 0.5 },
  { id: "starved", name: "Rural county begging for EMTs", saturation: 0.15 },
];
const GOALS = { nursing: 6, pa: 10, medic: 5, med: 14 }; // prerequisite units to finish; no anchor
const PARTNER_KINDS = ["angry", "loud", "wrong"];

const DEFAULT = {
  nremt: { attempts: 0, fails: 0, nextDay: 0, study: 0, cognitive: false, psychomotor: false, passed: false },
  license: { status: "none", expires: 0 },
  hiring: { region: null, hired: false, turnoverHigh: false, disclosed: null, discovered: false },
  fear: 5, firstDeath: false, peerSupportOpen: false,
  partner: { kind: null, standing: 50, resolved: false },
  physical: { gym: false, drill: 0, injuredUntil: 0 },
  compassion: 0, coins: 0, ricky: 0,
  career: { goal: null, progress: 0, applied: false },
  social: { shiftsThisWeek: 0, missed: 0 },
};
export const newemsOf = (g) => {
  const s = g.life?.newems || {};
  return { ...DEFAULT, ...s, nremt: { ...DEFAULT.nremt, ...s.nremt }, license: { ...DEFAULT.license, ...s.license }, hiring: { ...DEFAULT.hiring, ...s.hiring },
    partner: { ...DEFAULT.partner, ...s.partner }, physical: { ...DEFAULT.physical, ...s.physical }, career: { ...DEFAULT.career, ...s.career }, social: { ...DEFAULT.social, ...s.social } };
};
export const nremtState = (g) => newemsOf(g).nremt;
const set = (g, patch) => put(g, "newems", patch);
const sub = (g, key, patch) => set(g, { [key]: { ...newemsOf(g)[key], ...patch } });
const licensedOk = (g) => (g.life.day <= newemsOf(g).license.expires && newemsOf(g).license.status === "valid");

// Cognitive pass probability: ability from real knowledge plus study. Study scores overpredict: the practice number
// shown to the player is study * 1.25, but only `study` counts (item 1: practice tools overpredict).
export const abilityOf = (g) => (g.knowledge || 0) + 0.5 * Math.min(newemsOf(g).nremt.study, 40);
export const passProb = (g) => clamp((abilityOf(g) - 20) / 40, 0.02, 0.97);
export const practiceScore = (g) => Math.round(Math.min(newemsOf(g).nremt.study, 40) * 1.25 + 40);

const act = (o) => ({ at: ["home"], hours: 1, ...o });
const partnerAct = (id, name, desc, run) => act({ id, name, desc, hours: 1, block: (g) => (!newemsOf(g).partner.kind ? "No partner problem right now." : newemsOf(g).partner.resolved ? "Already dealt with." : null), run });

const pack = {
  id: "newems",
  locations: {},
  geo: {},

  activities: [
    // 1. NREMT
    act({ id: "newemsStudy", name: "Study with a practice app", hours: 3, effects: { knowledge: 1, mood: -1 }, desc: "Practice scores run higher than the real test.", run: (g) => set(g, { nremt: { ...newemsOf(g).nremt, study: newemsOf(g).nremt.study + 6 } }) }),
    act({ id: "newemsRefresher", name: "Take a refresher course", hours: 6, desc: "Required after three failed attempts.",
      block: (g) => { const n = newemsOf(g).nremt; return n.fails >= REFRESHER_AFTER ? ((g.money || 0) >= REFRESHER_FEE ? null : `Costs $${REFRESHER_FEE}.`) : "You do not need one."; },
      run: (g) => say(set(addMoney(g, -REFRESHER_FEE), { nremt: { ...newemsOf(g).nremt, fails: 0 } }), "You finish the refresher and may retake the exam.") }),
    act({ id: "newemsCognitive", name: "Sit the NREMT cognitive exam", hours: 3, desc: "A computer adaptive test. It stops when it has decided.",
      block: (g) => { const n = newemsOf(g).nremt; return n.cognitive ? "You already passed." : n.attempts >= MAX_ATTEMPTS ? "You are out of attempts." : n.fails >= REFRESHER_AFTER ? "You need a refresher first." : g.life.day < n.nextDay ? "You must wait before retaking." : (g.money || 0) < NREMT_FEE ? `The fee is $${NREMT_FEE}.` : null; },
      run: (g, rng) => {
        const n = newemsOf(g).nremt; const p = passProb(g);
        const early = p < EARLY_STOP_LOW || p > EARLY_STOP_HIGH;
        const pass = rng() < p;
        const out = addMoney(g, -NREMT_FEE);
        const next = { ...n, attempts: n.attempts + 1, cognitive: pass, fails: n.fails + (pass ? 0 : 1), nextDay: pass ? 0 : g.life.day + RETRY_WAIT_DAYS };
        if (pass) return say(set(out, { nremt: next }), `The test ends at ${early ? 70 : 120} questions. You passed.`);
        return say(addMood({ ...set(out, { nremt: next }), confidence: Math.max(0, (g.confidence || 0) - 3) }, -10), `The test ends at ${early ? 70 : 120} questions. Not this time.`);
      } }),
    act({ id: "newemsPsychomotor", name: "Take the state psychomotor skills exam", hours: 4, desc: "An examiner who is strict about the checklist.",
      block: (g) => { const n = newemsOf(g).nremt; return !n.cognitive ? "Pass the cognitive exam first." : n.psychomotor ? "You already passed." : (g.money || 0) < PSYCH_FEE ? `The fee is $${PSYCH_FEE}.` : null; },
      run: (g, rng) => {
        const p = clamp(0.55 + 0.01 * (g.confidence || 0), 0.3, 0.9); // strict examiner: capped below 0.9; no anchor
        const pass = rng() < p; const out = addMoney(g, -PSYCH_FEE);
        const n = newemsOf(out).nremt;
        if (!pass) return say(addMood({ ...out, confidence: Math.max(0, (g.confidence || 0) - 2) }, -8), "The examiner fails you on a missed step. You pay to retake.");
        // Both parts passed: the license is issued (item 2).
        return say(set(out, { nremt: { ...n, psychomotor: true, passed: true }, license: { status: "valid", expires: g.life.day + LICENSE_DAYS } }), "You pass. Your card arrives.");
      } }),
    // 2. Licensing
    act({ id: "newemsRenew", name: "Renew your EMT license", hours: 1, effects: { money: -75 }, // no anchor on the fee
      block: (g) => (newemsOf(g).license.status === "none" ? "You hold no license." : null),
      run: (g) => say(sub(g, "license", { status: "valid", expires: Math.max(g.life.day, newemsOf(g).license.expires) + LICENSE_DAYS }), "Your license is renewed.") }),
    act({ id: "newemsReciprocity", name: "Apply for reciprocity in another state", hours: 2, effects: { money: -120 }, // no anchor
      block: (g) => (!licensedOk(g) ? "You need a valid license first." : null),
      run: (g) => say(sub(g, "license", { expires: g.life.day + LICENSE_DAYS }), "The other state recognizes your license.") }),
    act({ id: "newemsProtocols", name: "Study the county protocol book", hours: 2, effects: { knowledge: 1 }, desc: "Local protocols differ from the textbook.", run: (g) => g }),
    // 3. Hiring
    act({ id: "newemsDisclose", name: "Apply and disclose your counseling history", hours: 2, desc: "Honesty lowers your odds a little and removes a later risk.",
      block: (g) => hireBlock(g), run: (g, rng) => apply(g, rng, true) }),
    act({ id: "newemsHide", name: "Apply and leave your counseling history off", hours: 2, desc: "Better odds now, a risk of being found out later.",
      block: (g) => hireBlock(g), run: (g, rng) => apply(g, rng, false) }),
    // 4. Fear, first death, support
    act({ id: "newemsExposure", name: "Spend a shift watching hard calls", hours: 4, effects: { mood: -2 }, desc: "Exposure lowers fear, and costs sleep.",
      block: (g) => (newemsOf(g).fear > 0 ? null : "You are no longer afraid."), run: (g) => addFatigue(set(g, { fear: Math.max(0, newemsOf(g).fear - 1) }), 5) }),
    act({ id: "newemsAvoid", name: "Avoid the calls you dread", hours: 2, effects: { mood: 3 }, desc: "Relief now. The fear grows.", run: (g) => set(g, { fear: Math.min(10, newemsOf(g).fear + 1) }) }),
    act({ id: "newemsPeer", name: "Talk to a peer supporter", hours: 1, desc: "After a first loss.",
      block: (g) => (newemsOf(g).peerSupportOpen ? null : "Nothing to process."), run: (g) => say(addMood(set(g, { peerSupportOpen: false, compassion: Math.max(0, newemsOf(g).compassion - 2) }), 8), "A peer listens without fixing it.") }),
    act({ id: "newemsTherapy", name: "See a therapist", hours: 2, effects: { money: -80 }, // no anchor
      desc: "Lowers compassion fatigue and burnout.", run: (g) => { const out = set(addMood(g, 6), { compassion: Math.max(0, newemsOf(g).compassion - 3) }); return { ...out, life: { ...out.life, burnout: Math.max(0, (g.life.burnout || 0) - 5) } }; } }),
    // 5. Partner dynamics
    partnerAct("newemsPartnerTalk", "Talk to your partner privately", "Costs nothing, works sometimes.", (g, rng) => { const ok = rng() < 0.5; return say(set(g, { partner: { ...newemsOf(g).partner, standing: clamp(newemsOf(g).partner.standing + (ok ? 10 : -5), 0, 100), resolved: ok } }), ok ? "It lands. Things improve." : "They shrug it off."); }),
    partnerAct("newemsPartnerSwap", "Ask for a new partner", "Fixes it, spends standing.", (g) => say(set(g, { partner: { ...newemsOf(g).partner, standing: clamp(newemsOf(g).partner.standing - 15, 0, 100), resolved: true } }), "Scheduling moves you. Word gets around.")),
    partnerAct("newemsPartnerEndure", "Endure it", "Quiet and draining.", (g) => addMorale(g, -5)),
    partnerAct("newemsPartnerReport", "Report a safety issue", "Only for something unsafe.", (g) => { const wrong = newemsOf(g).partner.kind === "wrong"; return say(set({ ...g, reputation: (g.reputation || 0) + (wrong ? 2 : -2) }, { partner: { ...newemsOf(g).partner, safetyReported: true, resolved: wrong } }), wrong ? "Your supervisor thanks you for flagging it." : "Nothing here was a safety issue. It reads as a complaint."); }),
    // 6. Physical
    act({ id: "newemsGym", name: "Start a lifting plan", hours: 2, effects: { fitness: 1, stamina: -3 }, desc: "Cuts injury odds.", run: (g) => sub(g, "physical", { gym: true }) }),
    act({ id: "newemsStairChair", name: "Practice stair chair technique", hours: 2, effects: { fitness: 0 }, desc: "Technique beats strength.", run: (g) => sub(g, "physical", { drill: Math.min(5, newemsOf(g).physical.drill + 1) }) }),
    act({ id: "newemsBoots", name: "Buy proper boots and a uniform", hours: 1, effects: { money: -120 }, run: (g) => g }), // no anchor
    // 7. Decompress after calls
    act({ id: "newemsDecompress", name: "Decompress after a rough run of calls", hours: 2, effects: { mood: 3 },
      block: (g) => (newemsOf(g).compassion > 0 ? null : "You feel fine."), run: (g) => set(g, { compassion: Math.max(0, newemsOf(g).compassion - 2) }) }),
    // 8. Culture
    act({ id: "newemsCoin", name: "Trade patches and challenge coins", hours: 1, effects: { mood: 2 }, desc: "Coins are social capital.",
      block: (g) => (newemsOf(g).coins > 0 ? null : "You have no coins."), run: (g) => set({ ...g, reputation: (g.reputation || 0) + 1 }, { coins: newemsOf(g).coins - 1 }) }),
    act({ id: "newemsOvertime", name: "Pick up overtime", hours: 6, effects: { money: 90, fatigue: 12 }, desc: "Pay is real and so is the exhaustion.", run: (g) => g }),
    act({ id: "newemsRickyOff", name: "Act like a hero at a bar", hours: 2, effects: { mood: 3 }, desc: "Pride versus Ricky Rescue.", run: (g) => set({ ...g, reputation: (g.reputation || 0) - 1 }, { ricky: newemsOf(g).ricky + 1 }) }),
    // 9. Career
    act({ id: "newemsPlan", name: "Plan what comes after EMT", hours: 1, desc: "Nursing, PA, paramedic school or medicine.",
      block: (g) => (newemsOf(g).career.goal ? "You have a plan." : null), run: (g, rng) => sub(g, "career", { goal: Object.keys(GOALS)[Math.floor(rng() * 4)] }) }),
    act({ id: "newemsPrereq", name: "Take a prerequisite class", hours: 3, effects: { knowledge: 1 }, desc: "Each class is time you do not rest.",
      block: (g) => (!newemsOf(g).career.goal ? "Make a plan first." : newemsOf(g).career.progress >= GOALS[newemsOf(g).career.goal] ? "Prerequisites done." : null),
      run: (g) => { const out = sub(g, "career", { progress: newemsOf(g).career.progress + 1 }); return { ...out, life: { ...out.life, burnout: clamp((g.life.burnout || 0) + 1, 0, 100) } }; } }),
    act({ id: "newemsApplyProgram", name: "Apply to the program", hours: 2,
      block: (g) => { const c = newemsOf(g).career; return !c.goal ? "Make a plan first." : c.applied ? "Applied." : c.progress < GOALS[c.goal] ? "Finish the prerequisites." : null; },
      run: (g) => say(sub(g, "career", { applied: true }), "Your application is in.") }),
  ],

  hooks: {
    day(g, rng) {
      let out = g; const s = newemsOf(g);
      // The license lapses at expiry (item 2).
      if (s.license.status === "valid" && g.life.day > s.license.expires) out = say(sub(out, "license", { status: "expired" }), "Your EMT license has expired.");
      // The region is drawn once (item 3).
      if (!s.hiring.region) out = sub(out, "hiring", { region: REGIONS[Math.floor(rng() * REGIONS.length)].id, turnoverHigh: rng() < 0.4 });
      // An injury leaves you sore until it heals.
      if (g.life.day < s.physical.injuredUntil) out = addFatigue(out, 3); // no anchor
      return out;
    },
    week(g, rng) {
      let out = g; const s = newemsOf(g);
      // Hidden counseling history may be discovered by the background check later (item 3).
      if (s.hiring.hired && s.hiring.disclosed === false && !s.hiring.discovered && rng() < 0.1) out = say({ ...sub(out, "hiring", { discovered: true }), reputation: (out.reputation || 0) - 6 }, "Your counseling history surfaces. HR is not happy you left it off.");
      // A high-turnover employer grinds you down (item 3).
      if (s.hiring.hired && s.hiring.turnoverHigh) out = { ...out, life: { ...out.life, burnout: clamp((out.life.burnout || 0) + 1, 0, 100) } };
      // Compassion fatigue past the line costs burnout (item 7).
      if (s.compassion >= COMP_BURNOUT_AT) out = { ...out, life: { ...out.life, burnout: clamp((out.life.burnout || 0) + 3, 0, 100) } };
      // Ricky Rescue behavior costs standing (item 8); a poor partner relationship wears on morale (item 5).
      if (s.ricky >= 3) out = { ...out, reputation: (out.reputation || 0) - 1 };
      if (s.partner.kind && s.partner.standing < 30) out = addMorale(out, -2);
      // Social cost: three or more shifts a week miss events; two misses strain friends (item 10).
      let social = { ...s.social };
      if (social.shiftsThisWeek >= 3) social.missed += 1;
      if (social.missed >= 2) { out = adjustCloseness(out, "friend", -1); out = adjustCloseness(out, "family", -1); social.missed = 0; out = say(out, "Friends and family complain you are never around."); }
      out = sub(out, "social", { ...social, shiftsThisWeek: 0 });
      return out;
    },
    // Injuries and the first shift (items 4, 6, 7).
    shiftDone(g, jobId, rng) {
      let out = sub(g, "social", { shiftsThisWeek: newemsOf(g).social.shiftsThisWeek + 1 });
      const s = newemsOf(out);
      // Working on an expired card is an offense (item 2).
      if (s.license.status === "expired") out = say({ ...addMood(out, -6), reputation: (out.reputation || 0) - 5 }, "You worked on an expired card. You are written up.");
      // A partner problem appears on the first shifts (item 5).
      if (!s.partner.kind && rng() < 0.3) out = set(out, { partner: { ...s.partner, kind: PARTNER_KINDS[Math.floor(rng() * 3)] } });
      // Injury odds: base 3 percent a shift (no anchor), halved by a gym plan, cut further by technique.
      const p = 0.03 * (s.physical.gym ? 0.5 : 1) * (1 - 0.1 * s.physical.drill);
      if (rng() < p) {
        out = say(out, "You hurt your back lifting. Workers' compensation covers part of your pay.");
        out = sub(addMoney(out, WEEK_PAY * COMP_RATE), "physical", { injuredUntil: g.life.day + 7 });
      }
      return out;
    },
    // After any call: fear can freeze, a first loss opens peer support, fatigue builds (items 4, 7).
    callDone(g, info, rng) {
      let out = g; const s = newemsOf(g);
      let compassion = s.compassion + (info.died ? 2 : 1);
      if (s.fear >= FEAR_FREEZE && rng() < 0.3) out = say({ ...out, confidence: Math.max(0, (out.confidence || 0) - 2) }, "You freeze for a few seconds on the call.");
      if (info.died && !s.firstDeath) out = say(addMood(set(out, { firstDeath: true, peerSupportOpen: true }), -15), "Your first loss. It does not feel like it should be a job.");
      if (!info.died && info.correct && s.fear > 0 && rng() < 0.15) out = set(out, { fear: s.fear - 1 }); // a good call is also exposure
      return set(out, { compassion: Math.min(10, compassion), coins: s.coins + (info.died ? 0 : rng() < 0.05 ? 1 : 0) });
    },
  },

  status(g) {
    const s = newemsOf(g);
    const chips = [];
    if (s.license.status === "expired") chips.push({ label: "License expired", tone: "bad" });
    if (s.compassion >= COMP_BURNOUT_AT) chips.push({ label: "Compassion fatigue", tone: "bad" });
    if (s.fear >= FEAR_FREEZE) chips.push({ label: "Afraid of calls", tone: "warn" });
    if (s.nremt.study > 0 && !s.nremt.cognitive) chips.push({ label: `Practice score ${practiceScore(g)}`, tone: "warn" });
    if (g.life.day < s.physical.injuredUntil) chips.push({ label: "Injured", tone: "bad" });
    return chips;
  },
};

function hireBlock(g) {
  const s = newemsOf(g);
  return !s.nremt.passed ? "You need to pass the NREMT first." : s.license.status !== "valid" ? "You need a valid license." : s.hiring.hired ? "You are hired." : null;
}
function apply(g, rng, disclose) {
  const s = newemsOf(g);
  const region = REGIONS.find((r) => r.id === s.hiring.region) || REGIONS[1];
  // Saturation lowers odds; disclosure costs ten points of odds (no anchor); the check can fail a prospect.
  const p = clamp(0.9 - 0.7 * region.saturation - (disclose ? 0.1 : 0), 0.05, 0.95);
  const hired = rng() < p;
  const out = sub(g, "hiring", { hired, disclosed: disclose });
  return say(hired ? addMorale(out, 5) : addMood(out, -4), hired ? `You are hired in the ${region.name}.` : `No offer in the ${region.name}.`);
}

export default pack;
