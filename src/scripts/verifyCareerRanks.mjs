// verifyCareerRanks.mjs: career ranks, promotion and the duties a rank unlocks
// (src/campaign/career.js and its content pack src/campaign/content/careers.js), run through the
// real life loop so a promotion or a duty that never reaches the game fails here.
//   node src/scripts/verifyCareerRanks.mjs
import { newLife, JOBS, ACTIVITIES, CERT_NAME, finishCallShift, doActivity, blockedReason } from "../campaign/life.js";
import { TRACKS, DUTIES, FTO_CERT, CERT_LABEL, rankOf, rankIndexOf, promotionStatus, promotionReady, promote,
  dutiesOf, hasDuty, jobsWithDuty, rankPayStep, careerOverview } from "../campaign/career.js";
import careers, { FTO_COURSE_COST, PRECEPT_PAY, PRECEPT_POINTS, CLASS_PAY } from "../campaign/content/careers.js";

let pass = 0, fail = 0;
const ok = (c, name, info = "") => { if (c) pass++; else { fail++; console.log(`FAIL ${name}${info ? "  " + info : ""}`); } };
const act = (id) => ACTIVITIES.find((a) => a.id === id);
// The newems pack rolls an unseeded back injury on every shift; pin the stream so money and log
// assertions here are about the career rules and nothing else.
const withRng = (v, fn) => { const orig = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = orig; } };
const quiet = (fn) => withRng(0.99, fn);
const life = (o = {}) => ({ ...newLife("community"), certs: ["firstaid", "emt"], ...o });
const base = (o = {}, l = {}) => ({ level: "emt", fatigue: 5, money: 500, reputation: 0, morale: 50,
  fitness: 10, knowledge: 14, confidence: 12, ambition: 10, life: { ...life(), jobs: ["ift"], ...l }, ...o });

// ---- the ladder data stays in step with life.js's own jobs --------------------------------
const ids = Object.keys(TRACKS);
ok(ids.length === 5 && ids.every((id) => JOBS[id]), "every career track is a real life.js job", ids.join());
ok(ids.every((id) => { const t = TRACKS[id]; const j = JOBS[id];
  return t.jobId === id && t.location === j.location && t.pay === j.pay && t.hours === j.hours; }),
  "each track copies its job's own location, pay and hours (verify fails if life.js moves them)");
for (const id of ids) {
  const ranks = TRACKS[id].ranks;
  ok(ranks[0].points === 0 && ranks.every((r, i) => i === 0 || r.points > ranks[i - 1].points), `${id}: point thresholds rise`);
  ok(ranks.every((r, i) => i === 0 || r.payStep >= ranks[i - 1].payStep), `${id}: pay steps never fall`);
  ok(ranks.every((r) => (r.duties || []).every((d) => DUTIES[d])), `${id}: every duty named exists`);
  ok(ranks[1].duties.length === 0 && ranks[2].duties.includes("instruct") && !ranks[2].duties.includes("precept"),
    `${id}: the senior rank unlocks teaching only`);
  ok(ranks.at(-1).duties.includes("precept") && ranks.at(-1).cert === FTO_CERT,
    `${id}: the top rank needs the FTO qualification and unlocks precepting`);
}

// ---- defaults, old saves and jobs without a ladder ------------------------------------------
const raw = base({ level: "layperson" }, { jobs: [] });
ok(rankIndexOf(raw, "ift") === 0 && rankOf(raw, "ift").title === "Probationary IFT EMT", "a save with no rank reads as the first rank");
const weird = base({}, { ranks: { ift: "not-a-rank" } });
ok(rankIndexOf(weird, "ift") === 0, "a stored rank that is not in the ladder falls back to the first");
ok(rankIndexOf(raw, "barista") === -1 && rankOf(raw, "barista") === null && promotionStatus(raw, "barista") === null,
  "a job without a ladder has no rank and no promotion");

// ---- promotion through the real shift loop ---------------------------------------------------
let g = base();
const st0 = promotionStatus(g, "ift");
ok(st0.index === 0 && st0.next.id === "emt" && !st0.eligible && st0.missing.length === 1 && /0 of 4/.test(st0.missing[0]),
  "first status: probationary, one requirement short", JSON.stringify(st0.missing));
ok(promote(g, "ift") === g, "promote() refuses while a requirement is missing");
g = quiet(() => finishCallShift(g, "ift"));
ok(g.life.career.ift === 2 && rankIndexOf(g, "ift") === 0 && !(g.life.ranks || {}).ift, "one shift: 2 career points, still probationary");
const repBefore = g.reputation;
g = quiet(() => finishCallShift(g, "ift"));
ok(g.life.career.ift === 4 && rankIndexOf(g, "ift") === 1 && g.life.ranks.ift === "emt", "two shifts promote to IFT EMT");
ok(g.life.log.some((l) => l.text === "Promoted: IFT EMT.") && g.reputation === repBefore + 2,
  "the promotion is logged and adds reputation", `${g.reputation} vs ${repBefore}`);
ok(promotionStatus(g, "ift").rank.title === "IFT EMT" && promotionStatus(g, "ift").next.id === "senior", "the status now reads the new rank");
ok(!promotionReady(g).includes("ift"), "no promotion is pending once it has landed");

// ---- senior rank: reputation floor, pay step, instruct duty ---------------------------------
let senior = base({ reputation: 10 }, { location: "crosswind", ranks: { ift: "senior" }, career: { ift: 12 } });
const beforeMoney = senior.money;
senior = quiet(() => finishCallShift(senior, "ift"));
// 10 h at $19 = $190, plus the 5 percent senior step = $9.50, rounded to $10.
ok(Math.round(senior.money - beforeMoney) === 200, "the senior step pays the base wage plus 5 percent", `${senior.money - beforeMoney}`);
ok(senior.life.log.some((l) => l.text === "Rank step pay: +$10."), "and the step raise is named in the log");
ok(rankPayStep(senior, "ift") === 0.05 && rankPayStep(base(), "ift") === 0 && rankPayStep(base(), "barista") === 0, "pay step follows the rank held");
const brokeRep = base({ reputation: 0 }, { ranks: { ift: "senior" }, career: { ift: 30 } });
ok(!promotionStatus(brokeRep, "ift").eligible && promotionStatus(brokeRep, "ift").missing.some((m) => /Reputation: 0 of 10/.test(m)),
  "a senior with no reputation cannot take the FTO rank");

// ---- duties and their activities --------------------------------------------------------------
const emt = base({}, { location: "gym", ranks: { ift: "emt" } });
ok(!hasDuty(emt, "instruct") && dutiesOf(emt, "ift").length === 0, "a regular EMT holds no duties");
ok(blockedReason(act("careerInstruct"), emt) === "Needs a senior EMS rank", "and cannot teach yet");
const seniorAtGym = base({}, { location: "gym", hour: 10, satiety: 80, ranks: { ift: "senior" }, career: { ift: 12 } });
ok(hasDuty(seniorAtGym, "instruct") && jobsWithDuty(seniorAtGym, "instruct").includes("ift") && dutiesOf(seniorAtGym, "ift").some((d) => d.id === "instruct"),
  "a senior EMT is a CPR instructor");
ok(blockedReason(act("careerInstruct"), seniorAtGym) === null, "the class opens at the Rec Center");
const repClass = seniorAtGym.reputation, moneyClass = seniorAtGym.money;
let taught = quiet(() => doActivity(seniorAtGym, "careerInstruct", () => 0.5));
ok(taught.reputation === repClass + 1 && Math.round(taught.money - moneyClass) === CLASS_PAY, "teaching a class pays and adds reputation",
  `${taught.money - moneyClass}, ${taught.reputation - repClass}`);
ok(taught.life.log.some((l) => /taught a CPR class/.test(l.text)), "and writes its log line");
const offDuty = base({}, { location: "gym", ranks: { ift: "senior" }, career: { ift: 12 } });
offDuty.life.jobs = [];
ok(!hasDuty(offDuty, "instruct") && blockedReason(act("careerInstruct"), offDuty) === "Needs a senior EMS rank", "a rank only counts while you hold the job");

// Precept: senior cannot, FTO at their own station can, FTO at another station cannot.
let pre = base({ reputation: 5 }, { location: "crosswind", hour: 9, satiety: 80, ranks: { ift: "senior" }, career: { ift: 12 } });
ok(blockedReason(act("careerPrecept"), pre) === "Needs a field training officer rank", "a senior EMT cannot precept before the FTO qualification");
pre = { ...pre, life: { ...pre.life, ranks: { ift: "fto" }, certs: [...pre.life.certs, FTO_CERT] } };
ok(hasDuty(pre, "precept") && blockedReason(act("careerPrecept"), pre) === null, "an FTO at their own station can precept");
const repPre = pre.reputation, moneyPre = pre.money;
const precepted = quiet(() => doActivity(pre, "careerPrecept", () => 0.5));
ok(precepted.life.career.ift === 12 + PRECEPT_POINTS && precepted.reputation === repPre + 1 && Math.round(precepted.money - moneyPre) === PRECEPT_PAY,
  "precepting pays a stipend, adds a career point step and reputation",
  `career ${precepted.life.career.ift}, money ${precepted.money - moneyPre}, rep ${precepted.reputation - repPre}`);
ok(precepted.life.log.some((l) => /precepted a new member/.test(l.text)), "and writes its log line");
const otherStation = { ...pre, life: { ...pre.life, location: "station" } };
ok(blockedReason(act("careerPrecept"), otherStation) === "Not at your station", "an FTO at another station cannot precept");
ok(blockedReason(act("careerPrecept"), base({}, { location: "crosswind" })) === "Needs a field training officer rank", "and neither can anyone without the rank");

// ---- the FTO course ----------------------------------------------------------------------------
const junior = base({}, { location: "college", hour: 9, satiety: 80, ranks: { ift: "emt" } });
ok(blockedReason(act("careerFtoCourse"), junior) === "Needs a senior EMS rank first", "the FTO course needs a senior rank");
const courseOk = base({}, { location: "college", hour: 9, satiety: 80, ranks: { ift: "senior" }, career: { ift: 12 } });
ok(blockedReason(act("careerFtoCourse"), courseOk) === null, "a senior EMT can sign up for it at the college");
const moneyCourse = courseOk.money;
let course = quiet(() => doActivity(courseOk, "careerFtoCourse", () => 0.5));
ok(course.life.certs.includes(FTO_CERT) && Math.round(moneyCourse - course.money) === FTO_COURSE_COST,
  "the course costs its fee and puts the qualification on the record", `${moneyCourse - course.money}`);
ok(course.life.log.some((l) => /field training officer course/.test(l.text)), "and logs that it is done");
const rested = { ...course, fatigue: 0, life: { ...course.life, satiety: 90, hour: 9 } };
ok(blockedReason(act("careerFtoCourse"), rested) === "You already hold the field training officer qualification", "the course cannot be taken twice");
const tooPoor = { ...courseOk, money: FTO_COURSE_COST - 1 };
ok(blockedReason(act("careerFtoCourse"), tooPoor) === "Can't afford it", "and not without the fee");
const notThere = { ...courseOk, life: { ...courseOk.life, location: "home" } };
ok(blockedReason(act("careerFtoCourse"), notThere) !== null, "nor from home");

// ---- top rank: the qualification plus a good record, then no more -------------------------------
let top = base({ reputation: 10 }, { location: "crosswind", ranks: { ift: "senior" }, career: { ift: 22 }, certs: ["firstaid", "emt", FTO_CERT] });
top = quiet(() => finishCallShift(top, "ift"));
ok(rankIndexOf(top, "ift") === 3 && top.life.ranks.ift === "fto" && promotionStatus(top, "ift").top,
  "the FTO qualification, 24 points and reputation 10 promote to Field Training Officer");
ok(promotionStatus(top, "ift").eligible === false && promote(top, "ift") === top, "the top rank cannot be promoted past");
const topAgain = quiet(() => finishCallShift(top, "ift"));
ok(rankIndexOf(topAgain, "ift") === 3 && !promotionReady(topAgain).includes("ift"), "further shifts do not promote again");
ok(topAgain.life.log.filter((l) => /^Promoted:/.test(l.text)).length === top.life.log.filter((l) => /^Promoted:/.test(l.text)).length,
  "and do not log a second promotion");

// ---- the promotion-ready chip and the career overview -------------------------------------------
const ready = base({ reputation: 5 }, { ranks: { ift: "emt" }, career: { ift: 12 } });
ok(promotionReady(ready).includes("ift") && careers.status(ready).some((c) => c.label === "Promotion ready: Senior IFT EMT" && c.tone === "good"),
  "the pack shows a promotion-ready chip when the next rank is open", JSON.stringify(careers.status(ready)));
ok(careers.status(base()).length === 0, "and no chip before it is earned");
ok(jobsWithDuty(top, "precept").join() === "ift" && dutiesOf(top, "ift").map((d) => d.id).join() === "instruct,precept", "a top rank holds both duties");
const ov = careerOverview(top, { jobs: JOBS, certNames: CERT_NAME });
const row = ov.jobs.find((j) => j.id === "ift");
ok(row && row.name === "IFT EMT" && row.employer === "Crosswind Medical Transport" && row.rank === "IFT Field Training Officer" && row.top && row.track,
  "the overview names the job, employer and rank", JSON.stringify(row && { name: row.name, rank: row.rank }));
ok(row.duties.map((d) => d.id).sort().join() === "instruct,precept" && ov.duties.length === 2, "and lists the duties unlocked");
ok(ov.certs.some((c) => c.id === FTO_CERT && c.name === CERT_LABEL[FTO_CERT]) && ov.certs.some((c) => c.id === "emt" && c.name === CERT_NAME.emt),
  "qualifications read with their names, from CERT_NAME or the career module's own label");
const plain = careerOverview(base({}, { jobs: ["barista"] }), { jobs: JOBS, certNames: CERT_NAME });
ok(plain.jobs[0].track === false && plain.jobs[0].rank === null && plain.jobs[0].name === "Barista" && plain.duties.length === 0,
  "a non-EMS job lists in the overview without a ladder");

// ---- every new activity is registered, reachable at a real place, and free of em dashes ---------
for (const id of ["careerFtoCourse", "careerPrecept", "careerInstruct"]) {
  const a = act(id);
  ok(!!a && a.at.every((place) => typeof place === "string" && place.length > 0), `${id} is registered with places it can start from`);
}
const texts = ["careerFtoCourse", "careerPrecept", "careerInstruct"].flatMap((id) => { const a = act(id); return [a.name, a.desc || "", a.run ? "" : ""]; });
const said = [...texts,
  "Promoted: IFT EMT.", "Rank step pay: +$10.", "You finished the field training officer course. The qualification is on your record.",
  "You precepted a new member on the truck and signed off their skills.", "You taught a CPR class at the Rec Center.",
  ...Object.values(DUTIES).flatMap((d) => [d.name, d.desc]), ...Object.values(CERT_LABEL)];
ok(said.every((t) => !t.includes("\u2014")), "no em dashes in the career pack's player-facing text");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
