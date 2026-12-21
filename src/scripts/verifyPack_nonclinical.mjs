import pack from "../campaign/content/nonclinical.js";

let passed = 0;
let failed = 0;
const check = (condition, name) => {
  if (condition) passed += 1;
  else failed += 1;
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}`);
};

const base = (overrides = {}) => ({
  level: "layperson",
  fatigue: 10,
  money: 250,
  reputation: 0,
  fitness: 10,
  knowledge: 12,
  confidence: 10,
  life: { day: 57, hour: 12, mood: 60, burnout: 0, jobs: [], log: [] },
  ...overrides,
});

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

const clone = (value) => structuredClone(value);
const deeplySame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const jobIds = Object.keys(pack.jobs);
const existingLocations = new Set([
  "home", "station", "library", "gym", "diner", "park", "arena", "dispatch", "hospital",
  "crosswind", "ems4", "lecture", "college", "rescue", "thrift", "mall", "coffee",
  "grocery", "bar", "dealership", "bikeshop",
]);

check(pack.id === "nonclinical", "pack id is nonclinical");
check(jobIds.length >= 15  /* callTaker lives in life.js JOBS */ && jobIds.every((id) => pack.jobs[id].ems === false),
  "each adjacent job is non-EMS work");
check(["rideshareDriver", "deliveryDriver"].every((id) => pack.jobs[id].selfScheduled &&
  pack.jobs[id].days.length === 0) &&
  ["rideshareBlock", "deliveryBlock"].every((id) => {
    const activity = pack.activities.find((entry) => entry.id === id);
    return activity && !activity.days && activity.from == null;
  }),
"gig driving has no fixed shifts and can be scheduled any time");
check(pack.activities.every((activity) =>
  activity.at.every((place) => pack.locations[place] || existingLocations.has(place))),
"every activity location exists");
check(Object.keys(pack.locations).every((place) => pack.geo[place]), "every new location has geo data");

const lowRiskSeed = (risk) => seedFor((rng) => rng() < risk);
const highRiskSeed = (risk) => seedFor((rng) => rng() >= risk);
for (const id of jobIds) {
  const risk = pack.jobs[id].risk;
  const safeSeed = id === "hospitalEvs"
    ? seedFor((rng) => rng() >= pack.jobs.hospitalEvs.exposureChance && rng() >= risk)
    : highRiskSeed(risk);
  const low = pack.hooks.shiftDone(base(), id, seeded(lowRiskSeed(risk)));
  const high = pack.hooks.shiftDone(base(), id, seeded(safeSeed));
  const badOutcome = (result) => result.life.log.some((entry) =>
    entry.text === pack.jobs[id].incidentText || entry.text === pack.jobs[id].exposureText);
  check(badOutcome(low) && !badOutcome(high),
    `${id} has a seeded bad outcome and a safe shift`);
}
const transportContacts = pack.events.filter((entry) =>
  ["nc_patientTransporter_nurse", "nc_nemtDriver_patient", "nc_eventStandby_crew"].includes(entry.id));
check(transportContacts.length === 3 && transportContacts.every((entry) =>
  entry.when(base({ life: { day: 57, hour: 12, mood: 60, jobs: [
    entry.id === "nc_patientTransporter_nurse" ? "patientTransporter" :
      entry.id === "nc_nemtDriver_patient" ? "nemtDriver" : "eventStandby",
  ], log: [] } }))),
"transport, nurse, and EMS standby contact events are available at work");

for (const id of jobIds) {
  const event = pack.events.find((entry) => entry.id === `nc_${id}`);
  const employed = base({ life: { day: 57, hour: 12, mood: 60, jobs: [id], log: [] } });
  const notEmployed = base();
  check(event?.when(employed) === true && event.when(notEmployed) === false,
    `${id} story event is gated to the job`);
}

const noLicense = base({ life: { day: 57, hour: 12, mood: 60, jobs: ["nemtDriver"], transport: { license: { suspendedUntil: 58 } }, log: [] } });
const validLicense = base({ life: { day: 57, hour: 12, mood: 60, jobs: ["nemtDriver"], transport: { license: { suspendedUntil: 56 } }, log: [] } });
check(pack.jobBlock(noLicense, "nemtDriver") !== null && pack.jobBlock(validLicense, "nemtDriver") === null,
  "medical transport driving requires a valid license");

const dispatchCourse = pack.activities.find((activity) => activity.id === "dispatchCourse");
const beforeCourse = base();
const courseResult = dispatchCourse.run(beforeCourse, seeded(10));
check(dispatchCourse.block(beforeCourse) === null && dispatchCourse.block(courseResult) !== null &&
  pack.jobBlock(courseResult, "dispatcherTrainee") === null &&
  pack.jobBlock(beforeCourse, "dispatcherTrainee") !== null &&
  !pack.jobs.dispatcherTrainee.calls,
"dispatch course unlocks the dispatcher path and cannot be repeated");

for (const [activityId, jobId] of [["pharmacyCourse", "pharmacyTech"], ["phlebotomyCourse", "phlebotomist"]]) {
  const activity = pack.activities.find((entry) => entry.id === activityId);
  const before = base();
  const after = activity.run(before, seeded(22));
  check(pack.jobBlock(before, jobId) !== null && pack.jobBlock(after, jobId) === null,
    `${activityId} unlocks its certified job`);
}

const securityCourse = pack.activities.find((activity) => activity.id === "deescalationWorkshop");
const beforeSecurityCourse = base();
const afterSecurityCourse = securityCourse.run(beforeSecurityCourse, seeded(23));
check(pack.jobBlock(beforeSecurityCourse, "hospitalSecurity") !== null &&
  pack.jobBlock(afterSecurityCourse, "hospitalSecurity") === null,
"de-escalation training unlocks hospital security");

for (const [activityId, jobId] of [["nemtTrip", "nemtDriver"], ["wheelchairTrip", "wheelchairVanDriver"]]) {
  const activity = pack.activities.find((entry) => entry.id === activityId);
  const notHired = base();
  const hired = base({ life: { day: 57, hour: 12, mood: 60, jobs: [jobId], log: [] } });
  check(activity.block(notHired) !== null && activity.block(hired) === null &&
    activity.run(hired, seeded(12)).money !== hired.money,
  `${jobId} trip pays only when hired`);
}

for (const [activityId, jobId] of [["rideshareBlock", "rideshareDriver"], ["deliveryBlock", "deliveryDriver"]]) {
  const activity = pack.activities.find((entry) => entry.id === activityId);
  const notHired = base();
  const hired = base({ life: { day: 57, hour: 12, mood: 60, jobs: [jobId], log: [] } });
  const stopped = { ...hired, life: { ...hired.life, nonclinical: { vehicleWear: 100 } } };
  const goodSeed = highRiskSeed(0.08);
  const badSeed = seedFor((rng) => {
    rng();
    return rng() < 0.08;
  });
  check(activity.block(notHired) !== null && activity.block(hired) === null &&
    activity.block(stopped) !== null &&
    activity.run(hired, seeded(goodSeed)).money > hired.money &&
    activity.run(hired, seeded(badSeed)).life.log[0].text !==
      "The rideshare block paid after fuel and wear." &&
      activity.run(hired, seeded(badSeed)).life.log[0].text !==
      "The delivery block paid after fuel and wear.",
  `${jobId} self-scheduled gig checks hiring, wear, pay, and bad outcomes`);
}

const summerGig = pack.activities.find((entry) => entry.id === "rideshareBlock");
const summer = base({ life: { day: 29, hour: 12, mood: 60, jobs: ["rideshareDriver"], log: [] } });
const winter = base({ life: { day: 85, hour: 12, mood: 60, jobs: ["rideshareDriver"], log: [] } });
check(summerGig.run(summer, seeded(20)).money > winterGigMoney(summerGig, winter),
  "gig earnings read seasonal conditions");

const quietEvsSeed = seedFor((rng) => {
  const exposed = rng();
  const strained = rng();
  const learning = rng();
  return exposed >= pack.jobs.hospitalEvs.exposureChance &&
    strained >= pack.jobs.hospitalEvs.risk && learning >= 0.15;
});
const learningEvsSeed = seedFor((rng) => {
  const exposed = rng();
  const strained = rng();
  const learning = rng();
  return exposed >= pack.jobs.hospitalEvs.exposureChance &&
    strained >= pack.jobs.hospitalEvs.risk && learning < 0.15;
});
const quietEvs = pack.hooks.shiftDone(base(), "hospitalEvs", seeded(quietEvsSeed));
const learningEvs = pack.hooks.shiftDone(base(), "hospitalEvs", seeded(learningEvsSeed));
check(learningEvs.knowledge > quietEvs.knowledge &&
  learningEvs.life.log.some((entry) => entry.text.includes("overhear")) &&
  !quietEvs.life.log.some((entry) => entry.text.includes("overhear")),
"EVS shift can teach through overheard clinical context");

const strainSeed = seedFor((rng) => {
  const exposure = rng();
  const strain = rng();
  return exposure >= pack.jobs.hospitalEvs.exposureChance && strain < pack.jobs.hospitalEvs.risk;
});
const injured = pack.hooks.shiftDone(base(), "hospitalEvs", seeded(strainSeed));
check((injured.life.nonclinical.missedShifts.hospitalEvs || 0) === 1 &&
  pack.jobBlock(injured, "hospitalEvs") !== null,
"EVS back strain records a missed shift and recovery");
const healed = { ...injured, life: { ...injured.life, day: injured.life.nonclinical.recoveryUntilDay + 1 } };
check(pack.jobBlock(healed, "hospitalEvs") === null, "EVS recovery eventually clears");

const twoBad = pack.hooks.shiftDone(
  pack.hooks.shiftDone(base(), "hospitalSecurity", seeded(lowRiskSeed(pack.jobs.hospitalSecurity.risk))),
  "hospitalSecurity",
  seeded(lowRiskSeed(pack.jobs.hospitalSecurity.risk)),
);
const cutHours = { ...base(), life: { ...base().life, nonclinical: { hoursCut: { hospitalSecurity: 1 } } } };
check(pack.status(twoBad).some((chip) => chip.label.includes("bad streak")) &&
  pack.status(cutHours).some((chip) => chip.label.includes("hours cut")),
"status chips expose bad streaks and reduced hours");

const service = pack.activities.find((activity) => activity.id === "vehicleService");
const wornVehicle = base({ life: { day: 57, hour: 12, mood: 60, jobs: ["nemtDriver"],
  nonclinical: { vehicleWear: 80 }, log: [] } });
check(service.block(base()) !== null && service.block(wornVehicle) === null &&
  service.run(wornVehicle, seeded(24)).life.nonclinical.vehicleWear < 80,
"transport workers can pay to service a worn vehicle");

const clerk = base({ life: { day: 57, hour: 12, mood: 60, jobs: ["ambulanceBilling"], log: [] } });
const documentationGained = pack.hooks.shiftDone(clerk, "ambulanceBilling", seeded(highRiskSeed(pack.jobs.ambulanceBilling.risk)));
check(documentationGained.life.nonclinical.documentation === 0.2 &&
  pack.status(documentationGained).some((chip) => chip.label.includes("Documentation")),
"billing work builds the documentation skill shown in status");

const wrongedPay = { ...base(), life: { ...base().life, jobs: ["hospitalSecurity"],
  nonclinical: { hoursCut: { hospitalSecurity: 1 } } } };
const payAfterCut = pack.hooks.shiftDone(wrongedPay, "hospitalSecurity",
  seeded(highRiskSeed(pack.jobs.hospitalSecurity.risk)));
check(payAfterCut.money === wrongedPay.money - pack.jobs.hospitalSecurity.pay,
"hours cuts reduce the next shift's pay");

const hiredTransporter = { ...base(), life: { ...base().life, jobs: ["patientTransporter"] } };
const workedTransporter = pack.runJob(hiredTransporter, "patientTransporter",
  seeded(highRiskSeed(pack.jobs.patientTransporter.risk)));
check(workedTransporter.money === hiredTransporter.money +
  pack.jobs.patientTransporter.pay * pack.jobs.patientTransporter.hours &&
  workedTransporter.fatigue > hiredTransporter.fatigue,
"direct pack job run applies work effects and wages");

const documentedCall = pack.hooks.callDone(base(), { correct: true }, seeded(31));
const poorCall = pack.hooks.callDone(base(), { correct: false }, seeded(31));
check(documentedCall.life.nonclinical.documentation > poorCall.life.nonclinical.documentation,
"correct EMS calls improve the documentation counter");

const workPack = (g, rng) => {
  const output = {};
  for (const [name, hook] of Object.entries(pack.hooks)) {
    const input = clone(g);
    const before = clone(input);
    if (name === "shiftDone") output[name] = hook(input, "hospitalEvs", rng);
    else if (name === "week") output[name] = hook(input, rng);
    else if (name === "callDone") output[name] = hook(input, { correct: true }, rng);
    else output[name] = hook(input, rng);
    check(output[name] !== input && deeplySame(input, before), `${name} hook is immutable`);
  }
  return output;
};
workPack(base(), seeded(4));

for (const [name, hook] of Object.entries(pack.hooks)) {
  const oldSave = base();
  delete oldSave.life.nonclinical;
  const before = clone(oldSave);
  let output;
  if (name === "shiftDone") output = hook(oldSave, "hospitalEvs", seeded(4));
  else if (name === "week") output = hook(oldSave, seeded(4));
  else if (name === "callDone") output = hook(oldSave, { correct: true }, seeded(4));
  else output = hook(oldSave, seeded(4));
  check(output !== oldSave && deeplySame(oldSave, before) && output.life.nonclinical,
    `${name} hook supports old saves without mutation`);
}

const playerStrings = [];
for (const place of Object.values(pack.locations)) playerStrings.push(place.name, place.blurb);
for (const jobInfo of Object.values(pack.jobs)) {
  playerStrings.push(jobInfo.name, jobInfo.employer, jobInfo.desc, jobInfo.incidentText, jobInfo.exposureText);
}
for (const activity of pack.activities) playerStrings.push(activity.name, activity.desc);
for (const event of pack.events) {
  playerStrings.push(event.title, ...event.lines.map((line) => line.text));
  for (const choice of event.choices) {
    playerStrings.push(choice.text, ...(choice.reply || []).map((line) => line.text));
  }
}
for (const id of jobIds) {
  const job = pack.jobs[id];
  const g = base({ life: { day: 57, hour: 12, mood: 60, jobs: [id], certs: job.cert ? [job.cert] : [],
    nonclinical: { certs: job.cert ? [job.cert] : [], dispatchUnlocked: true, deescalation: 1 }, log: [] } });
  playerStrings.push(pack.jobBlock(g, id) || "");
  const worked = pack.runJob(g, id, seeded(77));
  playerStrings.push(...worked.life.log.map((entry) => entry.text));
}
playerStrings.push(...pack.status({ life: { nonclinical: { hoursCut: { hospitalEvs: 1 },
  badStreak: { hospitalSecurity: 2 }, missedShifts: { hospitalEvs: 1 }, documentation: 1,
  dispatchUnlocked: true, vehicleWear: 80 } } }).map((chip) => chip.label));
for (const activity of pack.activities) {
  const g = base({ life: { day: 57, hour: 12, mood: 60, jobs: ["nemtDriver", "rideshareDriver"],
    nonclinical: { vehicleWear: 10 }, log: [] } });
  playerStrings.push(activity.block?.(g) || "");
  if (activity.run) playerStrings.push(...activity.run(g, seeded(78)).life.log.map((entry) => entry.text));
}
check(playerStrings.filter(Boolean).every((text) => !/[\u2013\u2014]/.test(text)),
  "player-facing text contains no em or en dashes");

function winterGigMoney(activity, g) {
  return activity.run(g, seeded(20)).money;
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
