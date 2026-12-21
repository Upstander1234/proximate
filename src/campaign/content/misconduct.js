// Professional misconduct pack: off-duty shortcuts with accruing professional risk.
//
// Each act gives a small real benefit (time saved, rest, money) and a hidden
// risk: a per-call roll and a weekly-audit roll can catch the player. Being
// caught climbs a ladder -- warning, written reprimand, suspension,
// termination -- and the two most serious acts also trigger a conduct
// referral. Guilt accrues per act, decays weekly, and lowers midnight mood.
//
// State lives under g.life.misconduct and defaults safely on old saves. All
// hooks are pure and never mutate their input. No life.js binding is imported
// at module top level.

export const ACTS = {
  skipRigCheck: {
    name: "Skip the rig check",
    severity: 1,           // minor infraction; no anchor
    guiltGain: 2,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.08,   // chance a crewmate or supervisor notices, per use; no anchor
    detectPerWeek: 0.10,   // weekly-audit catch chance while still undetected; no anchor
    gain: "About twenty minutes saved on the rig check.", // no anchor
    text: "Skipped the rig check and left the station early.", // no anchor
  },
  shaveProtocol: {
    name: "Skip the shave protocol",
    severity: 1,           // minor infraction; no anchor
    guiltGain: 1,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.05,   // chance a supervisor notices sloppy turnout, per use; no anchor
    detectPerWeek: 0.08,   // weekly-audit catch chance while still undetected; no anchor
    gain: "A few extra minutes of sleep.", // no anchor
    text: "Skipped the morning shave and uniform check.", // no anchor
  },
  falsifyReport: {
    name: "Falsify a report",
    severity: 3,           // serious infraction; no anchor
    guiltGain: 5,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.12,   // chance a supervisor or QA review catches it, per use; no anchor
    detectPerWeek: 0.20,   // weekly-audit catch chance while still undetected; no anchor
    gain: "Less paperwork after a long shift.", // no anchor
    text: "Falsified a run report to finish early.", // no anchor
  },
  sleepOnShift: {
    name: "Sleep on shift",
    severity: 3,           // serious infraction; no anchor
    guiltGain: 5,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.10,   // chance a crewmate or supervisor finds you, per use; no anchor
    detectPerWeek: 0.15,   // weekly-audit catch chance while still undetected; no anchor
    gain: "Real rest during a quiet shift.", // no anchor
    text: "Slept on shift instead of watching the rig.", // no anchor
  },
  napInRig: {
    name: "Nap in the rig",
    severity: 2,           // moderate infraction; no anchor
    guiltGain: 3,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.07,   // chance a passerby sees you, per use; no anchor
    detectPerWeek: 0.12,   // weekly-audit catch chance while still undetected; no anchor
    gain: "A real nap that lowers fatigue.", // no anchor
    text: "Took a nap in the rig between calls.", // no anchor
  },
  pocketVial: {
    name: "Pocket a vial",
    severity: 5,           // career-ending infraction; no anchor
    guiltGain: 8,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.20,   // chance a drug-box audit notices a missing vial, per use; no anchor
    detectPerWeek: 0.40,   // weekly-audit catch chance while still undetected; no anchor
    gain: "Money from diverting a medication dose.", // no anchor
    text: "Pocketed a medication vial from the drug box.", // no anchor
  },
  takeSupplies: {
    name: "Take supplies home",
    severity: 3,           // serious infraction; no anchor
    guiltGain: 4,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.15,   // chance an inventory check notices, per use; no anchor
    detectPerWeek: 0.25,   // weekly-audit catch chance while still undetected; no anchor
    gain: "Small cash from taking station supplies.", // no anchor
    text: "Took medical supplies home.", // no anchor
  },
  sirenTraffic: {
    name: "Run the siren in traffic",
    severity: 4,           // serious infraction; no anchor
    guiltGain: 6,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.18,   // chance another driver or a deputy reports it, per use; no anchor
    detectPerWeek: 0.30,   // weekly-audit catch chance while still undetected; no anchor
    gain: "Time saved beating traffic on a personal errand.", // no anchor
    text: "Used the siren to get through traffic faster.", // no anchor
  },
  postConfidential: {
    name: "Post confidential details",
    severity: 4,           // serious infraction; no anchor
    guiltGain: 6,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.22,   // chance someone reports the post, per use; no anchor
    detectPerWeek: 0.35,   // weekly-audit catch chance while still undetected; no anchor
    gain: "Online attention for the post.", // no anchor
    text: "Posted confidential patient details online.", // no anchor
  },
  acceptGift: {
    name: "Accept a patient gift",
    severity: 2,           // moderate infraction; no anchor
    guiltGain: 3,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.10,   // chance a supervisor hears about it, per use; no anchor
    detectPerWeek: 0.15,   // weekly-audit catch chance while still undetected; no anchor
    gain: "A free gift from a grateful patient.", // no anchor
    text: "Accepted a gift from a patient's family.", // no anchor
  },
  driveAfterDrinking: {
    name: "Drive after drinking",
    severity: 5,           // career-ending infraction; no anchor
    guiltGain: 8,          // guilt added each time the act is used; no anchor
    detectPerCall: 0.30,   // chance of a traffic stop, per use; no anchor
    detectPerWeek: 0.50,   // weekly-audit catch chance while still undetected; no anchor
    gain: "The cab fare saved.", // no anchor
    text: "Drove home after drinking instead of paying for a ride.", // no anchor
  },
};

// Ladder constants (all game-balance tuning; no anchor).
const SUSPEND_DAYS = 3; // days a suspended player is barred from shifts
const REPRIMAND_REP = 5; // reputation loss for a written reprimand
const TERMINATION_REP = 10; // reputation loss on termination
const CONFESSION_REP = 2; // reputation loss per act admitted when coming clean
const CONFESSION_GUILT_RELIEF = 10; // guilt removed by coming clean
const WEEKLY_GUILT_DECAY = 6; // guilt lost each week
const DAILY_GUILT_MOOD_DIVISOR = 12; // each 12 guilt costs one mood point at midnight
const MAX_DAILY_MOOD_DIP = 8; // cap so guilt alone cannot crater mood

const DEFAULT_MISCONDUCT = {
  acts: {},
  guilt: 0,
  standing: "clean",
  suspendedUntil: 0,
  referred: false,
};

function misconductOf(g) {
  const life = g.life || {};
  return life.misconduct || DEFAULT_MISCONDUCT;
}

function logLine(g, text) {
  const life = g.life || { day: 1, hour: 0, log: [] };
  return {
    ...g,
    life: { ...life, log: [...(life.log || []), { day: life.day ?? 1, hour: life.hour ?? 0, text }] },
  };
}

function runFor(id) {
  return (g, rng = Math.random) => {
    const act = ACTS[id];
    const life = g.life || { day: 1, hour: 0 };
    const m = misconductOf(g);
    const day = life.day ?? 1;
    const rec = (m.acts && m.acts[id]) || { count: 0, lastDay: 0, undetected: true };
    const nextRec = { count: rec.count + 1, lastDay: day, undetected: rec.undetected };

    // Record the act and accrue guilt.
    let next = {
      ...g,
      life: {
        ...life,
        misconduct: {
          ...m,
          acts: { ...(m.acts || {}), [id]: nextRec },
          guilt: Math.min(100, (m.guilt || 0) + act.guiltGain),
        },
      },
    };

    let said = act.text;
    // Per-call detection roll, using the passed rng.
    if (rec.undetected && typeof rng === "function" && rng() < act.detectPerCall) {
      nextRec.undetected = false;
      const out = escalate(next, id);
      next = out.g;
      said = out.text;
    }

    const fmis = next.life.misconduct;
    next = {
      ...next,
      life: {
        ...next.life,
        misconduct: { ...fmis, acts: { ...(fmis.acts || {}), [id]: nextRec } },
      },
    };
    return logLine(next, said);
  };
}

function blockFor() {
  return (g) => {
    const life = g.life || { day: 1 };
    const m = misconductOf(g);
    if ((life.jobs || []).length === 0) return "You need to hold a job first.";
    if (m.standing === "terminated") return "You were terminated and cannot take on work.";
    if (m.suspendedUntil > life.day) return `You are suspended until day ${m.suspendedUntil}.`;
    return null;
  };
}

function runComeClean(g) {
  const life = g.life || { day: 1, hour: 0 };
  const m = misconductOf(g);
  const undetected = Object.keys(m.acts || {}).filter((id) => (m.acts[id] || {}).undetected);
  let text = "You came clean to your supervisor. ";
  let next = g;
  if (undetected.length === 0) {
    text += "There was nothing to confess.";
  } else {
    const penalty = undetected.length * CONFESSION_REP;
    const guilt = Math.max(0, (m.guilt || 0) - CONFESSION_GUILT_RELIEF);
    const acts = { ...(m.acts || {}) };
    for (const id of undetected) {
      acts[id] = { ...(acts[id] || {}), undetected: false };
      text += `Admitted ${ACTS[id].name.toLowerCase()}. `;
    }
    text += `Penalty: reputation minus ${penalty}.`;
    next = {
      ...g,
      reputation: Math.max(-100, (g.reputation || 0) - penalty),
      life: { ...life, misconduct: { ...m, acts, guilt } },
    };
  }
  return logLine(next, text);
}

// Escalate one rung on the consequence ladder. Returns the new state and a
// player-facing line. Reputation is written on g.reputation directly (the
// activity-level reputation key is reserved for come_clean's confession
// penalty); nothing is written into effects.
function escalate(g, id) {
  const act = ACTS[id];
  const life = g.life || { day: 1, hour: 0 };
  const m = misconductOf(g);
  const day = life.day ?? 1;
  let standing = m.standing;
  let text = act.text;
  let reputation = g.reputation ?? 0;
  let suspendedUntil = m.suspendedUntil || 0;
  let jobs = [...(life.jobs || [])];
  let referred = m.referred || false;

  if (standing === "clean") {
    standing = "warning";
    text += " A supervisor noticed: warning issued.";
  } else if (standing === "warning") {
    standing = "reprimand";
    reputation = Math.max(-100, reputation - REPRIMAND_REP);
    text += " Caught again: written reprimand, reputation minus five.";
  } else if (standing === "reprimand") {
    standing = "suspended";
    suspendedUntil = day + SUSPEND_DAYS;
    text += " Caught again: suspended for three days.";
  } else if (standing === "suspended") {
    standing = "terminated";
    jobs = [];
    reputation = Math.max(-100, reputation - TERMINATION_REP);
    text += " Caught again: terminated from your job.";
  } else {
    text += " You are already terminated.";
  }

  if (id === "pocketVial" || id === "driveAfterDrinking") referred = true;

  const nmis = { ...m, standing, suspendedUntil, referred };
  return {
    g: { ...g, reputation, life: { ...life, jobs, misconduct: nmis } },
    text,
  };
}


function dayHook(g) {
  const life = g.life || { day: 1, hour: 0, mood: 60 };
  const m = misconductOf(g);
  const guilt = m.guilt || 0;
  let next = { ...g, life: { ...life, misconduct: { ...m } } };
  if (guilt <= 0) return next;
  const moodDip = Math.min(MAX_DAILY_MOOD_DIP, Math.floor(guilt / DAILY_GUILT_MOOD_DIVISOR));
  if (moodDip <= 0) return next;
  return { ...next, life: { ...next.life, mood: Math.max(0, (next.life.mood ?? 60) - moodDip) } };
}

function weekHook(g, rng = Math.random) {
  const life = g.life || { day: 1, hour: 0 };
  let m = misconductOf(g);
  let guilt = Math.max(0, (m.guilt || 0) - WEEKLY_GUILT_DECAY);
  let next = { ...g, life: { ...life, misconduct: { ...m, guilt } } };
  const fmis = next.life.misconduct;
  const acts = { ...(fmis.acts || {}) };
  let audited = false;
  for (const id of Object.keys(acts)) {
    const rec = acts[id];
    const act = ACTS[id];
    if (!rec || !rec.undetected || (rec.count || 0) <= 0 || !act) continue;
    if (typeof rng === "function" && rng() < act.detectPerWeek) {
      rec.undetected = false;
      const out = escalate(next, id);
      next = out.g;
      audited = true;
    }
    acts[id] = rec;
  }
  if (audited) {
    const ff = next.life.misconduct;
    next = { ...next, life: { ...next.life, misconduct: { ...ff, acts } } };
  }
  return next;
}

const hooks = {
  hour: (g) => g,
  day: dayHook,
  week: weekHook,
  callDone: (g) => g,
  shiftDone: (g) => g,
};

function status(g) {
  const m = misconductOf(g);
  const chips = [];
  if (m.standing === "suspended") chips.push({ label: "Suspended from duty", tone: "bad" });
  else if (m.standing === "terminated") chips.push({ label: "Terminated", tone: "bad" });
  else if (m.standing === "reprimand") chips.push({ label: "Written reprimand", tone: "bad" });
  else if (m.standing === "warning") chips.push({ label: "Warning", tone: "warn" });
  if ((m.guilt || 0) > 40) chips.push({ label: "Guilt weighing on you", tone: "warn" });
  return chips;
}

const makeActivity = (id, at, hours, effects, desc) => {
  const act = ACTS[id];
  return {
    id,
    at,
    name: act.name,
    hours,
    effects,
    desc,
    block: blockFor(),
    run: runFor(id),
  };
};

const activities = [
  makeActivity("skipRigCheck", ["station"], 1, { mood: 2, fatigue: -2 }, "Skip the rig check and leave early. Saves time, but a missed fault could hurt a patient."),
  makeActivity("shaveProtocol", ["station"], 1, { fatigue: -3, mood: 1 }, "Skip the shave and uniform standard. A few extra minutes of sleep, but you look sloppy."),
  makeActivity("falsifyReport", ["station", "dispatch"], 1, { confidence: 2 }, "Falsify a run report to finish early. Less paperwork, real integrity risk."),
  makeActivity("sleepOnShift", ["station", "ems4", "rescue"], 1, { fatigue: -10, mood: 3 }, "Sleep on shift. Real rest, but a crewmate or supervisor may find you."),
  makeActivity("napInRig", ["station", "ems4"], 1, { fatigue: -6, mood: 2 }, "Nap in the rig between calls. Quiet rest with some risk of being seen."),
  makeActivity("pocketVial", ["hospital", "ems4"], 1, { money: 20 }, "Pocket a medication vial. Quick money, career-ending if caught."),
  makeActivity("takeSupplies", ["hospital", "station"], 1, { money: 10 }, "Take supplies home. Small cash, and it is petty theft."),
  makeActivity("sirenTraffic", ["ems4", "station"], 1, { mood: 3, fatigue: -2 }, "Run the siren to beat traffic on a personal errand. Time saved, and it is dangerous."),
  makeActivity("postConfidential", ["home"], 1, { confidence: 2 }, "Post confidential patient details online. Attention now, a breach later."),
  makeActivity("acceptGift", ["hospital", "station"], 1, { mood: 5 }, "Accept a gift from a patient's family. A kind gesture, or the start of favoritism."),
  makeActivity("driveAfterDrinking", ["bar"], 1, { money: 8 }, "Drive home after drinking instead of paying for a ride. Fare saved, lives at risk."),
  {
    id: "come_clean",
    at: ["adminOffice"],
    name: "Come clean to your supervisor",
    hours: 1,
    effects: { mood: -2 },
    desc: "Admit recorded misconduct to your supervisor. A smaller penalty than being caught.",
    block: blockFor(),
    run: runComeClean,
  },
];

export default {
  id: "misconduct",
  locations: {
    adminOffice: { name: "Student Conduct Office", hours: [8, 17], blurb: "The supervisor's office and personnel files.", access: null },
  },
  geo: { adminOffice: { x: 0.8, y: 0.3, district: "campus" } },
  activities,
  jobs: {},
  events: [],
  hooks,
  status,
  panels: {},
};
