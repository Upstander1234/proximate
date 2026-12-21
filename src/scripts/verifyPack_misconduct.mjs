import misconduct, { ACTS } from "../campaign/content/misconduct.js";
import { LOCATIONS } from "../campaign/life.js";

let passed = 0;
let failed = 0;
function ok(condition, message) {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${message}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${message}`);
  }
}

const ACT_IDS = [
  "skipRigCheck",
  "shaveProtocol",
  "falsifyReport",
  "sleepOnShift",
  "napInRig",
  "pocketVial",
  "takeSupplies",
  "sirenTraffic",
  "postConfidential",
  "acceptGift",
  "driveAfterDrinking",
];

const VALID_EFFECT_KEYS = new Set([
  "money",
  "mood",
  "fatigue",
  "satiety",
  "burnout",
  "fitness",
  "knowledge",
  "confidence",
  "ambition",
]);

// ── Pack shape ──────────────────────────────────────────────────────────

ok(misconduct.id === "misconduct", "pack id is misconduct");

ACT_IDS.forEach((id) => {
  ok(Object.prototype.hasOwnProperty.call(ACTS, id), `ACTS has ${id}`);
  const act = ACTS[id];
  ok(typeof act.severity === "number", `${id} ACTS.severity is a number`);
  ok(typeof act.guiltGain === "number", `${id} ACTS.guiltGain is a number`);
  ok(typeof act.detectPerCall === "number", `${id} ACTS.detectPerCall is a number`);
  ok(typeof act.detectPerWeek === "number", `${id} ACTS.detectPerWeek is a number`);
  ok(typeof act.text === "string" && act.text.length > 0, `${id} ACTS.text is a player line`);
});

ok(Array.isArray(misconduct.activities) && misconduct.activities.length > 0, "activities array present");

ACT_IDS.forEach((id) => {
  ok(misconduct.activities.some((a) => a.id === id), `activity ${id} present`);
});
ok(misconduct.activities.some((a) => a.id === "come_clean"), "come_clean activity present");

// Every activity place exists (pack locations plus life.js locations).
const knownPlaces = new Set([
  ...Object.keys(LOCATIONS),
  ...Object.keys(misconduct.locations || {}),
]);
misconduct.activities.forEach((a) => {
  a.at.forEach((place) => ok(knownPlaces.has(place), `place ${place} (${a.id}) exists`));
  ok(typeof a.block === "function", `${a.id} block is a function`);
  ok(typeof a.run === "function", `${a.id} run is a function`);
});

// Effects only use keys applyEffects reads; reputation is activity-level, not in effects.
misconduct.activities.forEach((a) => {
  Object.keys(a.effects || {}).forEach((k) =>
    ok(VALID_EFFECT_KEYS.has(k), `${a.id} effect key ${k} is valid`),
  );
  ok(!("reputation" in (a.effects || {})), `${a.id} reputation is not inside effects`);
});

// ── Player text: no em or en dashes ─────────────────────────────────────

const dashRe = /[\u2013\u2014]/;
const playerText = [];
misconduct.activities.forEach((a) => {
  playerText.push(a.name, a.desc);
});
Object.values(ACTS).forEach((a) => {
  playerText.push(a.name, a.text, a.gain);
});
misconduct
  .status({ life: { misconduct: { standing: "terminated", guilt: 50 } } })
  .forEach((c) => playerText.push(c.label));
playerText.forEach((s, i) => ok(!dashRe.test(s), `no em/en dash in player text ${i}`));

// ── Helpers ─────────────────────────────────────────────────────────────

const base = () => ({
  money: 100,
  reputation: 20,
  life: { day: 10, hour: 11, jobs: ["patrol"], log: [] },
});

const roundTrip = (g) => JSON.parse(JSON.stringify(g));

// ── Old saves with no misconduct key ────────────────────────────────────

{
  const g = base();
  const before = JSON.stringify(g);
  const after = misconduct.hooks.day(g);
  ok(JSON.stringify(g) === before, "old save input not mutated by day hook");
  ok(after.life.misconduct.guilt === 0, "day hook defaults missing misconduct to zero guilt");
  ok(after.life.misconduct.standing === "clean", "day hook defaults missing misconduct to clean");
}

// ── An act is recorded ──────────────────────────────────────────────────

{
  const g = roundTrip(base());
  const before = JSON.stringify(g);
  const act = misconduct.activities.find((a) => a.id === "napInRig");
  const after = act.run(g, () => 0.999);
  ok(JSON.stringify(g) === before, "act run does not mutate its input");
  const rec = after.life.misconduct.acts.napInRig;
  ok(rec.count === 1, "act record count is 1");
  ok(rec.lastDay === 10, "act record lastDay is the current day");
  ok(rec.undetected === true, "act record undetected is true when not caught");
  ok(after.life.misconduct.guilt === 3, "guilt rises per act (napInRig guiltGain 3)");
}

// ── Detection fires at rng 0, not at rng 0.999 ──────────────────────────

{
  const g = roundTrip(base());
  const act = misconduct.activities.find((a) => a.id === "skipRigCheck");
  const caught = act.run(g, () => 0);
  ok(caught.life.misconduct.acts.skipRigCheck.undetected === false, "detection fires at rng 0");
  ok(caught.life.misconduct.standing === "warning", "first detection puts standing on warning");

  const g2 = roundTrip(base());
  const notCaught = act.run(g2, () => 0.999);
  ok(notCaught.life.misconduct.acts.skipRigCheck.undetected === true, "no detection at rng 0.999");
  ok(notCaught.life.misconduct.standing === "clean", "standing stays clean at rng 0.999");
}

// ── Every rung of the ladder changes state the engine reads ─────────────

{
  let g = roundTrip(base());
  const firstThree = ["skipRigCheck", "shaveProtocol", "falsifyReport"];
  firstThree.forEach((id) => {
    const act = misconduct.activities.find((a) => a.id === id);
    g = act.run(roundTrip(g), () => 0);
  });
  ok(g.life.misconduct.standing === "suspended", "third detection reaches suspension");
  ok(g.life.misconduct.suspendedUntil === 13, "suspendedUntil is day 13 (day 10 + 3)");
  ok(g.life.jobs.length === 1, "suspension does not remove the job");
  ok(g.reputation === 15, "written reprimand costs five reputation");

  const act4 = misconduct.activities.find((a) => a.id === "sleepOnShift");
  g = act4.run(roundTrip(g), () => 0);
  ok(g.life.misconduct.standing === "terminated", "fourth detection terminates");
  ok(g.life.jobs.length === 0, "termination removes the job from g.life.jobs");
  ok(g.reputation === 5, "termination costs another ten reputation");
}

// ── Suspended/terminated states are blocked ─────────────────────────────

{
  let g = roundTrip(base());
  ["skipRigCheck", "shaveProtocol", "falsifyReport"].forEach((id) => {
    const act = misconduct.activities.find((a) => a.id === id);
    g = act.run(roundTrip(g), () => 0);
  });
  misconduct.activities.forEach((a) => {
    if (a.id === "come_clean") return;
    const reason = a.block(g);
    ok(typeof reason === "string" && reason.length > 0, `${a.id} blocked while suspended`);
  });
}

// ── Coming clean beats being caught ─────────────────────────────────────

{
  const g = {
    money: 100,
    reputation: 30,
    life: {
      day: 20,
      hour: 10,
      jobs: ["patrol"],
      log: [],
      misconduct: {
        acts: {
          pocketVial: { count: 1, lastDay: 19, undetected: true },
          acceptGift: { count: 1, lastDay: 19, undetected: true },
        },
        guilt: 30,
        standing: "clean",
        suspendedUntil: 0,
        referred: false,
      },
    },
  };
  const comeClean = misconduct.activities.find((a) => a.id === "come_clean");
  const after = comeClean.run(roundTrip(g), () => 0.5);
  ok(after.life.misconduct.acts.pocketVial.undetected === false, "coming clean resolves pocketVial");
  ok(after.life.misconduct.acts.acceptGift.undetected === false, "coming clean resolves acceptGift");
  ok(after.life.misconduct.standing === "clean", "coming clean does not escalate the ladder");
  ok(after.reputation === 26, "confession costs two reputation per act (30 minus four)");
  ok(after.life.misconduct.guilt === 20, "guilt is relieved by confession (30 minus ten)");
  ok(after.reputation > g.reputation - 5, "coming clean beats the reputation loss of being caught");
}

// ── All activities block unless the player holds a job ──────────────────

{
  const noJob = { money: 100, reputation: 20, life: { day: 10, hour: 11, jobs: [], log: [] } };
  misconduct.activities.forEach((a) => {
    const reason = a.block(noJob);
    ok(typeof reason === "string" && reason.length > 0, `${a.id} blocked with no job`);
  });

  const employed = { money: 100, reputation: 20, life: { day: 10, hour: 11, jobs: ["patrol"], log: [] } };
  misconduct.activities.forEach((a) => {
    if (a.id === "come_clean") return;
    ok(a.block(employed) == null, `${a.id} not blocked when employed`);
  });
}

// ── Weekly audit hook ───────────────────────────────────────────────────

{
  const g = {
    money: 100,
    reputation: 20,
    life: {
      day: 14,
      hour: 0,
      jobs: ["patrol"],
      log: [],
      misconduct: {
        acts: { napInRig: { count: 3, lastDay: 10, undetected: true } },
        guilt: 10,
        standing: "clean",
        suspendedUntil: 0,
        referred: false,
      },
    },
  };
  const caught = misconduct.hooks.week(roundTrip(g), () => 0);
  ok(caught.life.misconduct.acts.napInRig.undetected === false, "weekly audit can detect an undetected act");
  ok(caught.life.misconduct.standing === "warning", "weekly detection escalates the ladder");
  ok(caught.life.misconduct.guilt === 4, "guilt decays weekly (10 minus six)");

  const notCaught = misconduct.hooks.week(roundTrip(g), () => 0.999);
  ok(notCaught.life.misconduct.acts.napInRig.undetected === true, "weekly audit does not detect at rng 0.999");
}

// ── Guilt feeds mood in the day hook ────────────────────────────────────

{
  const g = {
    money: 100,
    reputation: 20,
    life: {
      day: 10,
      hour: 23,
      jobs: ["patrol"],
      log: [],
      mood: 60,
      misconduct: { acts: {}, guilt: 60, standing: "clean", suspendedUntil: 0, referred: false },
    },
  };
  const after = misconduct.hooks.day(roundTrip(g));
  ok(after.life.mood === 55, "guilt of 60 lowers midnight mood (60 minus floor(60/12)=5)");
}

// ── JSON round-trip between steps (save survival) ───────────────────────

{
  const g = roundTrip(base());
  const act = misconduct.activities.find((a) => a.id === "skipRigCheck");
  const afterRun = act.run(g, () => 0);
  const saved = JSON.parse(JSON.stringify(afterRun));
  const again = act.run(saved, () => 0.999);
  ok(again.life.misconduct.acts.skipRigCheck.count === 2, "state survives a JSON round-trip");
  ok(again.life.misconduct.acts.skipRigCheck.undetected === false, "detection persists across the round-trip");
}

// ── Summary ─────────────────────────────────────────────────────────────

console.log(`${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
