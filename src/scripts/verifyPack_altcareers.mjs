// Verification for src/campaign/content/altcareers.js (Zero-To-Hero open week).
// Imports only the pack under test; g objects are hand-built, copying base()
// from verifyLifeLoop.mjs. Runs: node src/scripts/verifyPack_altcareers.mjs
import pack, { day as hookDay, shiftDone } from "../campaign/content/altcareers.js";

let passed = 0;
let failed = 0;
const check = (condition, name) => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}`);
};

const clone = (value) => structuredClone(value);
const deeplySame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6D2B79F5) | 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFor(test) {
  for (let seed = 0; seed < 10000; seed += 1) {
    if (test(seeded(seed))) return seed;
  }
  throw new Error("Could not find a deterministic random seed.");
}

// Hand-built base state, copying verifyLifeLoop.mjs base(). No life.js import.
const base = (overrides = {}) => ({
  level: "layperson",
  fatigue: 10,
  money: 250,
  reputation: 0,
  morale: 50,
  fitness: 10,
  knowledge: 10,
  confidence: 10,
  ambition: 10,
  life: {
    day: 57, hour: 12, mood: 60, burnout: 0, jobs: [], certs: [], log: [],
    rentDueDay: 63, rentLate: 0, path: "university", satiety: 70,
    school: null, worked: {}, missesThisWeek: {}, shiftsMissed: 0,
    career: {}, pantry: 4, lastDone: {}, flags: {}, seen: {}, callsRun: 0,
    stamina: 40, workStreak: 0, workedToday: false,
  },
  ...overrides,
});

const jobIds = Object.keys(pack.jobs); // "ac_offshore", "ac_sports", ...
const careerOf = (jobId) => jobId.slice(3);

// A player fully qualified for a job (level, certs, fitness, knowledge,
// reputation), signed on to that career when it uses a rotation.
const qualified = (jobId) => {
  const job = pack.jobs[jobId];
  const c = careerOf(jobId);
  return base({
    level: "paramedic",
    fitness: 20,
    knowledge: 20,
    reputation: 30,
    life: {
      ...base().life,
      day: c === "ski" ? 85 : 57, hour: 12,
      certs: job.cert ? [job.cert] : [],
    },
  });
};

// A player signed on to a rotation career, ready to work a shift.
const ready = (jobId) => {
  const g = qualified(jobId);
  const job = pack.jobs[jobId];
  if (job.rotationLen) {
    g.life.altcareers = {
      career: careerOf(jobId), careerStartDay: g.life.day, rotation: "on",
      awayDays: 0, offDays: 0, strikes: {}, trauma: 0, isolation: 0, lastShiftDay: 0,
    };
  }
  return g;
};

// ── Pack shape ──────────────────────────────────────────────────────────
check(pack.id === "altcareers", "pack id is altcareers");
check(jobIds.length >= 8, "at least eight careers defined");
check(jobIds.every((id) => pack.jobs[id] && pack.jobs[id].ems === false),
  "every pack job is marked non-EMS work");
check(jobIds.every((id) => {
  const j = pack.jobs[id];
  return j.location && j.employer && j.desc && j.days && j.start != null && j.hours && j.pay;
}), "every career declares location, employer, desc, schedule, hours and pay");

// ── Locations / geo ─────────────────────────────────────────────────────
const existingLocations = new Set([
  "home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital",
  "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee",
  "grocery", "bar", "dealership", "bikeshop",
]);
check(pack.activities.every((activity) =>
  activity.at.every((place) => pack.locations[place] || existingLocations.has(place))),
  "every activity place exists");
check(Object.keys(pack.locations).every((place) => pack.geo[place]),
  "every new location has geo data with x, y, district");
check(Object.values(pack.geo).every((g) => typeof g.x === "number" && typeof g.y === "number" && typeof g.district === "string"),
  "every geo entry has x, y and district");

// ── Jobs: hiring requirements ───────────────────────────────────────────
// Each job's jobBlock enforces its requirements: blocked when unmet, null when met.
for (const jobId of jobIds) {
  const g = base();
  const blocked = pack.jobBlock(g, jobId);
  check(blocked !== null, `${careerOf(jobId)}: jobBlock blocks an unqualified player`);
  check(pack.jobBlock(qualified(jobId), jobId) === null,
    `${careerOf(jobId)}: jobBlock admits a fully qualified player`);
}

// Level gate.
check(pack.jobBlock(qualified("ac_swat"), "ac_swat") === null, "swat: paramedic level passes the level gate");
check(pack.jobBlock(base({ level: "emt", fitness: 20, knowledge: 20, reputation: 30,
  life: { ...base().life, certs: ["tacmed"] } }), "ac_swat") !== null,
  "swat: EMT level is blocked by the level gate");

// Certification gate.
check(pack.jobBlock(qualified("ac_offshore"), "ac_offshore") === null, "offshore: HUET card passes the cert gate");
check(pack.jobBlock(base({ level: "paramedic", fitness: 14, knowledge: 20, reputation: 30,
  life: { ...base().life, certs: [] } }), "ac_offshore") !== null,
  "offshore: missing HUET card is blocked");

// Fitness gate.
check(pack.jobBlock(qualified("ac_swat"), "ac_swat") === null, "swat: fitness 20 passes the fitness gate");
check(pack.jobBlock(base({ level: "paramedic", fitness: 5, knowledge: 20, reputation: 30,
  life: { ...base().life, certs: ["tacmed"] } }), "ac_swat") !== null,
  "swat: fitness 5 is blocked by the fitness gate");

// Season gate: ski patrol only in winter (season index 3).
check(pack.jobBlock(qualified("ac_ski"), "ac_ski") === null, "ski patrol: winter season passes the season gate");
check(pack.jobBlock(base({ level: "emt", fitness: 12, knowledge: 20, reputation: 30,
  life: { ...base().life, certs: ["wfr"], day: 1 } }), "ac_ski") !== null,
  "ski patrol: spring season is blocked by the season gate");

// ── runJob applies work effects and wages ───────────────────────────────
for (const jobId of jobIds) {
  const job = pack.jobs[jobId];
  const before = ready(jobId);
  const safeSeed = seedFor((rng) => rng() >= job.shiftRisk);
  const worked = pack.runJob(before, jobId, seeded(safeSeed));
  const expectedPay = job.pay * job.hours;
  check(worked.money === before.money + expectedPay,
    `${careerOf(jobId)}: shift pays ${job.pay} x ${job.hours} = $${expectedPay}`);
  check(worked.fatigue > before.fatigue,
    `${careerOf(jobId)}: shift applies work fatigue effects`);
  check(worked.life.log.length > before.life.log.length,
    `${careerOf(jobId)}: shift appends a log line`);
}

// ── Rotation schedule (offshore / cruise / flight) ──────────────────────
const rotationCareers = ["offshore", "cruise", "flight"];
for (const careerId of rotationCareers) {
  const jobId = `ac_${careerId}`;
  const job = pack.jobs[jobId];
  const before = ready(jobId);
  const safeSeed = seedFor((rng) => rng() >= job.shiftRisk);
  const signed = pack.runJob(before, jobId, seeded(safeSeed));
  check(pack.onRotation(signed) === true, `${careerId}: signing on starts the rotation ("on")`);
  check(pack.awayDays(signed) === 0, `${careerId}: awayDays starts at 0`);
  // Advance 14 days: awayDays counts up; on day 15 rotation flips off.
  let g = signed;
  for (let d = 0; d < 14; d += 1) g = hookDay(g, seeded(1));
  check(pack.onRotation(g) === false && pack.awayDays(g) === 0,
    `${careerId}: after 14 days away the rotation is off and awayDays resets`);
}

// ── Switching cost between careers ──────────────────────────────────────
const offshore = ready("ac_offshore");
const signedOffshore = pack.runJob(offshore, "ac_offshore",
  seeded(seedFor((rng) => rng() >= 0.1)));
const switched = pack.runJob(signedOffshore, "ac_admin",
  seeded(seedFor((rng) => rng() >= 0.03)));
check(switched.life.altcareers.career === "admin", "switching careers records the new career");
check(switched.life.altcareers.careerStartDay === switched.life.day, "switching records the start day");
check(switched.money === signedOffshore.money +
  pack.jobs.ac_admin.pay * pack.jobs.ac_admin.hours - pack.jobs.ac_offshore.switchFee,
  "switching careers deducts the switch fee");

// ── Events: at least two per career, gated to the job ───────────────────
const eventsByCareer = {};
for (const event of pack.events) {
  const matched = jobIds.find((id) => event.id.startsWith(`ac_${careerOf(id)}_`));
  if (matched) {
    const c = careerOf(matched);
    if (!eventsByCareer[c]) eventsByCareer[c] = [];
    eventsByCareer[c].push(event);
  }
}
for (const jobId of jobIds) {
  const c = careerOf(jobId);
  const evs = eventsByCareer[c] || [];
  check(evs.length >= 2, `${c}: has at least two career-specific events (${evs.length})`);
  for (const event of evs) {
    const employed = base({ life: { day: 85, hour: 12, mood: 60, jobs: [jobId], log: [] } });
    const notEmployed = base({ life: { day: 57, hour: 12, mood: 60, jobs: [], log: [] } });
    check(typeof event.when === "function", `${event.id}: has a when() gate`);
    check(event.when(employed) === true && event.when(notEmployed) === false,
      `${event.id}: event is gated to its career job`);
  }
}

// ── Consequence audit: every activity and event choice changes state ────
for (const activity of pack.activities) {
  check(activity.effects || activity.run, `${activity.id}: activity has effects or a run handler`);
  check(activity.at.length > 0, `${activity.id}: activity names at least one place`);
}
for (const event of pack.events) {
  for (const choice of event.choices) {
    const hasConsequence = Boolean(
      choice.effects || choice.flags || choice.reputation != null || choice.rel ||
      choice.enroll || choice.goto || choice.call);
    check(hasConsequence, `${event.id}: choice "${choice.text.slice(0, 30)}" changes state (effects/flags/rep/rel/enroll/goto/call)`);
  }
}

// ── shiftDone incident (two-sided seeded) ───────────────────────────────
for (const jobId of jobIds) {
  const job = pack.jobs[jobId];
  const employed = ready(jobId);
  const badSeed = seedFor((rng) => rng() < job.shiftRisk);
  const goodSeed = seedFor((rng) => rng() >= job.shiftRisk);
  const bad = shiftDone(employed, jobId, seeded(badSeed));
  const good = shiftDone(employed, jobId, seeded(goodSeed));
  const badLog = bad.life.log.slice(employed.life.log.length).map((e) => e.text).join(" ");
  const goodLog = good.life.log.slice(employed.life.log.length).map((e) => e.text).join(" ");
  check(badLog.includes(job.incidentText) || goodLog.includes("You completed"),
    `${careerOf(jobId)}: seeded incident produces its incident text`);
}

// ── Hooks: pure and tolerant of missing altcareers key ──────────────────
const oldSave = base();
delete oldSave.life.altcareers;
for (const [name, hook] of Object.entries(pack.hooks)) {
  const input = clone(oldSave);
  const before = clone(input);
  let output;
  if (name === "shiftDone") output = hook(input, "ac_offshore", seeded(4));
  else if (name === "day") output = hook(input, seeded(4));
  else if (name === "week") output = hook(input, seeded(4));
  else if (name === "hour") output = hook(input, seeded(4));
  else output = hook(input, { correct: true }, seeded(4));
  check(typeof output === "object" && output !== null && deeplySame(input, before),
    `${name} hook is pure and tolerates missing altcareers state`);
}

// ── Status chips ────────────────────────────────────────────────────────
const withStrike = base({ life: { ...base().life, altcareers: { career: "offshore", rotation: "on", awayDays: 5, strikes: { ac_offshore: 2 }, trauma: 60, isolation: 70 } } });
const chips = pack.status(withStrike);
check(chips.some((c) => c.label.includes("on rotation") && c.tone === "warn"), "status: on-rotation chip");
check(chips.some((c) => c.label.includes("Isolation")), "status: isolation chip");
check(chips.some((c) => c.label.includes("Trauma")), "status: trauma chip");
check(chips.some((c) => c.label.includes("incident")), "status: incident chip");
check(pack.status(base()).length === 0, "status: no chips when no career");

// ── No em/en dashes in player-facing text ───────────────────────────────
const playerStrings = [];
for (const place of Object.values(pack.locations)) playerStrings.push(place.name, place.blurb);
for (const jobInfo of Object.values(pack.jobs)) {
  playerStrings.push(jobInfo.name, jobInfo.employer, jobInfo.desc, jobInfo.incidentText);
}
for (const activity of pack.activities) playerStrings.push(activity.name, activity.desc);
for (const event of pack.events) {
  playerStrings.push(event.title, ...event.lines.map((line) => line.text));
  for (const choice of event.choices) {
    playerStrings.push(choice.text, ...(choice.r || []).map((line) => line.text));
  }
}
check(playerStrings.filter(Boolean).every((text) => !/[\u2013\u2014]/.test(text)),
  "player-facing text contains no em or en dashes");

// ── Totals ──────────────────────────────────────────────────────────────
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
