// Arcs pack: six long story arcs (mentor, scholarship, stranger, eviction, enterprise, pledge).
// State lives under g.life.arcs and defaults safely on old saves. Each arc is dormant until its trigger fires in a
// day or week hook, then its activities unlock. Two shared tracks, `integrity` and `obligation`, are read by hooks.
import { say, put, addMoney, addMood, addMorale, addFatigue, clamp } from "./_util.js";
const RENT = 150; // mirrors life.js RENT; importing it here would be circular

const DEFAULT = {
  integrity: 0, obligation: 0,
  mentor: "dormant", scholarship: "dormant", stranger: "dormant", strangerTrue: false, strangerWeeks: 0,
  eviction: "dormant", arrears: 0, weeksLeft: 0, familyHelped: false,
  ent: { open: false, level: 0, partner: false, exhaustion: 0 },
  pledge: "dormant", notoriety: 0,
};
export const arcsOf = (g) => ({ ...DEFAULT, ...(g.life?.arcs || {}), ent: { ...DEFAULT.ent, ...(g.life?.arcs?.ent || {}) } });
const set = (g, patch) => put(g, "arcs", patch);
const arcAct = (id, name, arcKey, stage, o) => ({
  id, at: ["home"], name, hours: o.hours ?? 1, desc: o.desc,
  block: (g) => (arcsOf(g)[arcKey] === stage ? (o.extra?.(g) ?? null) : "Not available right now."),
  run: o.run,
});

// Arrears target and countdown for the eviction arc. $600 is about four weeks of RENT in life.js; 8 weeks: no anchor.
export const EVICTION_WEEKS = 8;
// Shortcut: a payday-style advance repays 1.3 times what was borrowed within the arc (no anchor on the rate).
const PAYDAY_RATE = 1.3;
// Enterprise: weekly revenue per level and the exhaustion that comes with it (no anchor).
const ENT_REVENUE = 60;
const ENT_START_COST = 300;
const ENT_GROW_COST = 400;
const ENT_MAX_LEVEL = 3;
// Integrity at or below this costs reputation every week: people notice (no anchor).
export const NOTICE_AT = -3;

const pack = {
  id: "arcs",
  locations: {},
  geo: {},

  activities: [
    // 1. Mentor's legacy
    arcAct("arcMentorDefend", "Stand up for your mentor", "mentor", "open", { hours: 2, desc: "Defend their name in public.", run: (g) => say(set(addMorale({ ...g, reputation: (g.reputation || 0) - 2 }, -2), { mentor: "resolved", integrity: arcsOf(g).integrity + 1 }), "You defend your mentor. Some crews go quiet around you.") }),
    arcAct("arcMentorExpose", "Tell the review board what you saw", "mentor", "open", { hours: 2, desc: "Honest, and costly.", run: (g) => say(set({ ...g, reputation: (g.reputation || 0) + 3 }, { mentor: "resolved", integrity: arcsOf(g).integrity + 2 }), "You tell the board the truth. The station respects it, and some people never forgive it.") }),
    arcAct("arcMentorInherit", "Take over their old training role", "mentor", "open", { hours: 2, desc: "Inherit the reputation, good and bad.", run: (g, rng) => say(set({ ...g, reputation: (g.reputation || 0) + (rng() < 0.5 ? 4 : -4) }, { mentor: "resolved", integrity: arcsOf(g).integrity - 1 }), "You take the mentor's old role. The name comes with you.") }),
    // 2. Scholarship with strings
    arcAct("arcSchTake", "Accept the scholarship as offered", "scholarship", "offer", { desc: "Money now, a favor owed later.", run: (g) => say(set(addMoney(g, 4000), { scholarship: "taken", obligation: arcsOf(g).obligation + 2 }), "You accept. The benefactor expects something in return.") }),
    arcAct("arcSchBargain", "Bargain for better terms", "scholarship", "offer", { desc: "Half the time it works.", run: (g, rng) => (rng() < 0.5 ? say(set(addMoney(g, 2500), { scholarship: "taken", obligation: arcsOf(g).obligation + 1 }), "They meet you halfway.") : say(set(g, { scholarship: "resolved" }), "The offer is withdrawn.")) }),
    arcAct("arcSchRefuse", "Refuse the scholarship", "scholarship", "offer", { desc: "Keep your independence.", run: (g) => say(set(g, { scholarship: "resolved", integrity: arcsOf(g).integrity + 1 }), "You turn it down. It is lonelier and cleaner.") }),
    arcAct("arcSchRepay", "Do the benefactor's favor", "scholarship", "taken", { hours: 4, desc: "Pay down what you owe in time.", run: (g) => { const a = arcsOf(g); const left = Math.max(0, a.obligation - 1); return say(set(addFatigue(g, 6), { obligation: left, scholarship: left === 0 ? "resolved" : "taken" }), "You put in the hours for the benefactor."); } }),
    // 3. A stranger's claim
    arcAct("arcStrInvestigate", "Look into the claim", "stranger", "claim", { hours: 3, desc: "Records, a phone call, a small fee.", extra: (g) => ((g.money || 0) >= 50 ? null : "You need about $50."), run: (g) => { const a = arcsOf(g); return say(set(addMoney(g, -50), { stranger: a.strangerTrue ? "verified" : "resolved" }), a.strangerTrue ? "The claim checks out." : "The records say it is false. The claim goes away."); } }),
    arcAct("arcStrConfront", "Confront them", "stranger", "claim", { hours: 2, desc: "Meet and demand proof.", run: (g, rng) => say(set(g, { stranger: rng() < 0.5 ? "verified" : "resolved", strangerWeeks: 0 }), "It gets heated and then it gets clear.") }),
    arcAct("arcStrIgnore", "Ignore it", "stranger", "claim", { hours: 0.5, desc: "Hope it goes away. Others may ask.", run: (g) => say(set(g, { stranger: "ignored" }), "You put the letter in a drawer.") }),
    arcAct("arcStrSettle", "Settle what you owe", "stranger", "verified", { hours: 1, desc: "A true claim has a price.", extra: (g) => ((g.money || 0) >= 300 ? null : "You need $300."), run: (g) => say(set(addMoney(g, -300), { stranger: "resolved", integrity: arcsOf(g).integrity + 1 }), "You settle it. Someone breathes easier.") }),
    // 4. Eviction countdown
    arcAct("arcEvSide", "Pick up a side job", "eviction", "open", { hours: 6, desc: "Cash, and a tired body.", run: (g) => say(set(addFatigue(addMoney(g, 120), 10), {}), "You work a side job.") }),
    arcAct("arcEvFamily", "Ask family for help", "eviction", "open", { hours: 1, desc: "One time only.", extra: (g) => (arcsOf(g).familyHelped ? "They already helped once." : null), run: (g) => say(set(addMood(addMoney(g, 200), -4), { familyHelped: true }), "Family sends money. It stings to ask.") }),
    arcAct("arcEvPayday", "Take a payday advance", "eviction", "open", { hours: 1, desc: "Fast cash at a high rate.", run: (g) => say(set({ ...addMoney(g, 400), debt: (g.debt || 0) + Math.round(400 * PAYDAY_RATE) }, { integrity: arcsOf(g).integrity - 1 }), "You sign for the advance. The fees are in the fine print.") }),
    arcAct("arcEvPay", "Pay toward the arrears", "eviction", "open", { hours: 0.5, desc: "Every dollar counts.", extra: (g) => ((g.money || 0) >= 50 ? null : "You need at least $50."), run: (g) => { const owed = g.life.rentOwed || arcsOf(g).arrears; const pay = (g.money || 0) >= owed ? owed : Math.floor((g.money || 0) / 50) * 50; const left = owed - pay; const paid = addMoney(g, -pay); return say(set({ ...paid, life: { ...paid.life, rentOwed: left, rentLate: left === 0 ? 0 : paid.life.rentLate } }, { arrears: left, eviction: left === 0 ? "resolved" : "open" }), left === 0 ? "The arrears are cleared. The notice is withdrawn." : `You pay $${pay}. $${left} remains.`); } }),
    // 5. Enterprise
    { id: "arcEntStart", at: ["home"], name: "Start a small side business", hours: 3, desc: "A cart, a class or a cleaning crew.",
      block: (g) => (arcsOf(g).ent.open ? "Already running." : (g.money || 0) < ENT_START_COST ? `Needs $${ENT_START_COST}.` : null),
      run: (g) => say(set(addMoney(g, -ENT_START_COST), { ent: { ...arcsOf(g).ent, open: true, level: 1 } }), "You open for business.") },
    { id: "arcEntGrow", at: ["home"], name: "Expand the business", hours: 3, desc: "More capacity, more hours.",
      block: (g) => { const e = arcsOf(g).ent; return !e.open ? "No business yet." : e.level >= ENT_MAX_LEVEL ? "At capacity." : (g.money || 0) < ENT_GROW_COST ? `Needs $${ENT_GROW_COST}.` : null; },
      run: (g) => say(set(addMoney(g, -ENT_GROW_COST), { ent: { ...arcsOf(g).ent, level: arcsOf(g).ent.level + 1 } }), "You expand.") },
    { id: "arcEntPartner", at: ["home"], name: "Take on a business partner", hours: 2, desc: "More revenue, shared risk.",
      block: (g) => { const e = arcsOf(g).ent; return !e.open ? "No business yet." : e.partner ? "You have a partner." : null; },
      run: (g) => say(set(g, { ent: { ...arcsOf(g).ent, partner: true } }), "You shake on a partnership.") },
    { id: "arcEntRest", at: ["home"], name: "Take a week off the business", hours: 4, desc: "Avoid burnout.",
      block: (g) => (arcsOf(g).ent.exhaustion > 0 ? null : "You are not worn down."),
      run: (g) => say(set(g, { ent: { ...arcsOf(g).ent, exhaustion: Math.max(0, arcsOf(g).ent.exhaustion - 2) } }), "You step back for a few days.") },
    // 6. Pledge
    arcAct("arcPledgeJoin", "Take the pledge", "pledge", "invite", { hours: 2, desc: "A rite, a secret, a group.", run: (g) => say(set(addMood(g, 5), { pledge: "member", notoriety: 1 }), "You are in. There is a secret now.") }),
    arcAct("arcPledgeDecline", "Decline the invitation", "pledge", "invite", { hours: 0.5, desc: "Stay out.", run: (g) => say(set(g, { pledge: "resolved" }), "You say no politely.") }),
    arcAct("arcPledgeKeep", "Attend a rite", "pledge", "member", { hours: 3, desc: "Belonging has a price in notoriety.", run: (g) => say(set(addMood(g, 4), { notoriety: arcsOf(g).notoriety + 1 }), "You keep the secret and attend.") }),
    arcAct("arcPledgeReport", "Report what you know", "pledge", "member", { hours: 2, desc: "Do the right thing, lose friends.", run: (g) => say(set(addMood({ ...g, reputation: (g.reputation || 0) + 2 }, -6), { pledge: "resolved", notoriety: 0, integrity: arcsOf(g).integrity + 2 }), "You report it. The group never forgives you.") }),
    arcAct("arcPledgeBreak", "Quietly drop out", "pledge", "member", { hours: 1, desc: "Leave without telling anyone.", run: (g) => say(set(g, { pledge: "resolved", integrity: arcsOf(g).integrity - 1 }), "You stop going. The secret stays secret.") }),
  ],

  hooks: {
    // Triggers (no anchor on the odds): each dormant arc has a small daily chance after its earliest day.
    day(g, rng) {
      const a = arcsOf(g);
      const d = g.life.day;
      const patch = {};
      if (a.mentor === "dormant" && d >= 30 && rng() < 0.03) patch.mentor = "open";
      if (a.scholarship === "dormant" && d >= 20 && rng() < 0.03) patch.scholarship = "offer";
      if (a.stranger === "dormant" && d >= 40 && rng() < 0.03) { patch.stranger = "claim"; patch.strangerTrue = rng() < 0.5; }
      // Eviction reads finance: late rent opens the arc (item 4).
      // life.rentOwed is the one record of unpaid rent; the arc only mirrors it.
      const owed = g.life.rentOwed ?? (g.life.rentLate || 0) * RENT;
      if (a.eviction !== "open" && owed > 0) { patch.eviction = "open"; patch.arrears = owed; patch.weeksLeft = EVICTION_WEEKS; }
      else if (a.eviction === "open" && g.life.rentOwed === 0) { patch.eviction = "resolved"; patch.arrears = 0; }
      else if (a.eviction === "open" && g.life.rentOwed > 0) patch.arrears = g.life.rentOwed;
      if (a.pledge === "dormant" && g.life.path === "university" && d >= 25 && rng() < 0.03) patch.pledge = "invite";
      return Object.keys(patch).length ? set(g, patch) : g;
    },
    week(g, rng) {
      const a = arcsOf(g);
      let out = g;
      const patch = {};
      // Scholarship obligation nags until repaid.
      if (a.scholarship === "taken") out = addMorale(out, -a.obligation);
      // A stranger ignored for three weeks becomes known to others.
      if (a.stranger === "ignored") {
        patch.strangerWeeks = a.strangerWeeks + 1;
        if (patch.strangerWeeks === 3) { out = say({ ...out, reputation: (out.reputation || 0) - 3 }, "Word gets around about the letter you ignored."); patch.stranger = "resolved"; }
      }
      // Eviction clock.
      if (a.eviction === "open") {
        patch.weeksLeft = a.weeksLeft - 1;
        if (patch.weeksLeft <= 0) { const owed = out.life.rentOwed ?? a.arrears;
          out = say(addMood({ ...out, debt: (out.debt || 0) + owed, life: { ...out.life, rentOwed: 0, rentLate: 0 } }, -20), "The eviction goes through. What you owed is now a debt."); patch.eviction = "resolved"; patch.arrears = 0; }
      }
      // Enterprise: revenue by level (x1.5 with a partner, who can also skim), exhaustion grows with level.
      if (a.ent.open) {
        const rev = Math.round(ENT_REVENUE * a.ent.level * (a.ent.partner ? 1.5 : 1));
        out = addMoney(out, rev);
        if (a.ent.partner && rng() < 0.15) out = say(addMoney(out, -150), "Your partner skims from the till.");
        const exhaustion = a.ent.exhaustion + a.ent.level;
        patch.ent = { ...a.ent, exhaustion };
        if (exhaustion >= 6) out = say({ ...out, life: { ...out.life, burnout: clamp((out.life.burnout || 0) + 5, 0, 100) } }, "The business is wearing you down.");
      }
      // Notoriety: each point risks a reputation hit.
      if (a.pledge === "member" && rng() < 0.1 * a.notoriety) out = say({ ...out, reputation: (out.reputation || 0) - 2 }, "Rumors about the group reach your station.");
      // Low integrity costs reputation: people notice.
      if (a.integrity <= NOTICE_AT) out = { ...out, reputation: (out.reputation || 0) - 1 };
      return Object.keys(patch).length ? set(out, patch) : out;
    },
  },

  status(g) {
    const a = arcsOf(g);
    const chips = [];
    if (a.eviction === "open") chips.push({ label: `Eviction in ${a.weeksLeft}w, owe $${g.life.rentOwed || a.arrears}`, tone: "bad" });
    if (a.scholarship === "taken") chips.push({ label: `Obligation ${a.obligation}`, tone: "warn" });
    if (a.ent.open) chips.push({ label: `Business L${a.ent.level}`, tone: a.ent.exhaustion >= 6 ? "bad" : "good" });
    if (a.integrity <= NOTICE_AT) chips.push({ label: "Reputation for shortcuts", tone: "bad" });
    return chips;
  },
};

export default pack;
