// lifeWorld.js: Zero-To-Hero's rules, run from the 3D city. Everything the
// campaign decides (time, needs, money, jobs, courses, shifts, story events) is
// still decided by campaign/life.js and campaign/storyEvents.js; this file only
// connects them to where the player's body is:
//
//   - The clock runs on wall time (sim time equals wall time, as in a call) and is
//     handed to advance() in small steps. An activity moves the clock by its own
//     hours, as in 2D.
//   - Walking into a place's building (or up to its door) is arriving there: the
//     2D travel() charged the time of a walk, and in 3D the walk itself took it.
//   - Bus, bike and car are fast travel: the 2D travel() with that mode, then the
//     player stands at the destination's door.
//   - The interaction ring at a place lists what the 2D hub listed there, each
//     entry greyed with the campaign's own reason when it cannot be done.
//
// No Babylon and no DOM: src/scripts/verifyLife3d.mjs runs it in Node.
import {
  LOCATIONS, ACTIVITIES, JOBS, COURSES, OPENING_DAY, blockedReason, doActivity, advance, canVisit, applyJob,
  applyBlock, quitJob, startableShift, startPagedShift, workShift, nextPage, settleShiftIfOver,
  finishLifeCall, courseBlock, enrollCourse, courseSessionNow, attendCourse, classNow, attendClass, travel,
  travelBlock, newLife, PATHS, refuseImpairedShift,
} from "../../campaign/life.js";
import { CH1_CALL_POOL, CH1_CALLS_PER_SHIFT, seedCh1Queue } from "../../campaign/chapter1.js";
import { modesFor, depart, arrive } from "../../campaign/transport.js";
import { activityShown } from "../../campaign/gates.js";
import { bac, crashing, hungover, intoxicated } from "../../campaign/conduct.js";
import { packStatus } from "../../campaign/life.js";
import { dueInterrupt, eventById, waitingHere } from "../../campaign/storyEvents.js";
import { lecturesFor } from "../../education/lectures.js";
import { STARTING_MONEY } from "../../campaign/core.js";
import { PLAYABLE } from "../call/scenario3d.js";
import { uniqueShiftSeeds } from "../call/callVariety.js";
import { encodeCase } from "../../scenarios/variation.js";
import { qaReview } from "../shift/shiftScore.js";
import { probationState, probationSummaryLines, signOffProbation } from "../../campaign/probation.js";
import { isLongActivity, startActivitySession } from "../../campaign/activitySession.js";
import { meetShiftRelationships, setJobHoursLookup } from "../../campaign/relationships3d.js";

// The clock is handed to advance() in steps this long. advance() copies the life
// state every call, so once a frame is wasteful; three game minutes keeps the
// meters moving smoothly at any speed. [G]
export const CLOCK_STEP_H = 0.05;

/** A fresh Zero-To-Hero save, the same shape the 2D game starts from (App.jsx). */
export function newLifeGame({ path = "university", first = "", last = "", pronouns = "" } = {}) {
  const P = PATHS[path] ?? PATHS.university;
  return { phase: "life", lifePath: path, level: "layperson", life: newLife(path), money: STARTING_MONEY + (P.startMoney ?? 0),
    fitness: 10, confidence: 10, knowledge: 10, ambition: 10, fatigue: 0, reputation: 0, debt: 0,
    playerFirst: first, playerLast: last, pronouns };
}

/**
 * The life clock. tick(g, seconds) returns g with the clock moved on by
 * seconds * scale of game time; time is banked until a whole CLOCK_STEP_H has
 * passed. scale 1 is wall time.
 */
export function createLifeClock({ scale = 1 } = {}) {
  let bank = 0;
  return {
    get scale() { return scale; }, set scale(v) { scale = Math.max(0, v); },
    get banked() { return bank; },
    tick(g, seconds) {
      if (!g?.life || seconds <= 0) return g;
      bank += (seconds * scale) / 3600;
      if (bank < CLOCK_STEP_H) return g;
      const h = bank; bank = 0;
      // On shift the hours count as work: the shift's own rules settle pay at its end.
      return settleShiftIfOver(advance(g, h));
    },
    reset() { bank = 0; },
  };
}

/**
 * Arrive at a place on foot. Returns { g, refused } where refused is the
 * campaign's reason the player may not go in (staff only, banned, closed to
 * them), or null. A refused arrival leaves the location where it was.
 */
export function enterPlace(g, placeId) {
  if (!LOCATIONS[placeId] || g.life.location === placeId) return { g, refused: null };
  const why = canVisit(g, placeId);
  if (why) return { g, refused: why };
  let n = depart(g);
  n = arrive(n, placeId, "walk");
  return { g: { ...n, life: { ...n.life, location: placeId } }, refused: null };
}

const fmt = (h) => { const hh = Math.floor(h) % 24, mm = Math.round((h % 1) * 60); return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${hh < 12 ? "AM" : "PM"}`; };
// Screens the 3D game does not have yet. Their activities stay on the ring, greyed,
// so the player can see what is missing rather than not knowing it exists.
const SCREEN = { shop: "the clothes shop", panel: "that screen" };
const PACK_LABEL = (p) => (p ? p.replace(/^./, (c) => c.toUpperCase()) : "Here");

/**
 * Entries for one place, as plain descriptors: { id, label, reason, act(g) -> g }.
 * reason is why it cannot run now (null when it can). Groups: activities by
 * content pack, the jobs based here, the courses taught here, and the shift,
 * class or course session due here now.
 * screens: the caller can show story screens (sim3d/story), so an entry may carry `screen`
 * (a LifeHub panel, or "hub") to open after act().
 */
export function placeEntries(g, placeId, { screens = false } = {}) {
  const here = { ...g, life: { ...g.life, location: placeId } };
  const out = [];
  // Due now: a shift you can start, a class or a course session.
  const jobId = startableShift(here.life);
  // Chapter 1's shift, and anyone waiting to talk, play on the story screens.
  if (jobId) out.push(screens && patrolJob(jobId) && !here.ch1Done
    ? { id: "shift_now", group: "Now", label: `Start your ${JOBS[jobId].name} shift`, reason: null, screen: "hub", act: (s) => s }
    : shiftEntry(here, jobId));
  if (screens && (waitingHere(here).length || (placeId === "station" && here.life.storyPending))) {
    out.push({ id: "story_waiting", group: "Now", label: "Someone wants to talk", reason: null, screen: "hub", act: (s) => s });
  }
  if (classNow(here.life)) out.push({ id: "class_now", group: "Now", label: `Go to ${PATHS[here.life.path].classes.name.toLowerCase()}`, reason: null, act: attendClass });
  if (courseSessionNow(here.life)) {
    const id = here.life.course.id;
    const lesson = screens && (id === "firstaid" || lecturesFor(id, here.life.course.attended + 1).length > 0);
    out.push({ id: "course_now", group: "Now", label: `Sit in on today's ${COURSES[id].name} session`, reason: null,
      ...(lesson ? { screen: "hub", act: (s) => s } : { act: (s) => attendCourse(s) }) });
  }
  // Activities, the same list and rules as the 2D hub (LifeHub.jsx placeActs).
  for (const a of ACTIVITIES) {
    if (!a.at.includes(placeId) || !activityShown(a, here) || a.board || a.course || (a.dress && !screens)) continue;
    const screen = a.shop ? `shop:${a.shop}` : a.panel ? a.panel : a.dress ? "dress" : null;
    const why = screen && !screens ? `Opens ${a.shop ? SCREEN.shop : SCREEN.panel}, which is not in 3D yet` : blockedReason(a, here);
    out.push({ id: `act_${a.id}`, group: PACK_LABEL(a.pack), label: a.name, desc: a.desc, reason: why,
      act: (s) => (isLongActivity(a) && !s.life.activitySession ? startActivitySession(s, a) : doActivity(s, a.id)),
      ...(screen && screens ? { screen } : {}) });
  }
  // Work: the jobs based here. Asking at the door replaces the 2D job board.
  for (const [id, job] of Object.entries(JOBS)) {
    if (job.location !== placeId) continue;
    const mine = here.life.jobs.includes(id);
    out.push(mine
      ? { id: `quit_${id}`, group: "Work", label: `Quit ${job.name}`, reason: null, act: (s) => quitJob(s, id) }
      : { id: `apply_${id}`, group: "Work", label: `Ask about work: ${job.name}`, desc: job.desc, reason: applyBlock(here, id), act: (s) => applyJob(s, id) });
  }
  // Courses taught here (the 2D course board).
  for (const [id, c] of Object.entries(COURSES)) {
    if (c.location !== placeId) continue;
    out.push({ id: `enroll_${id}`, group: "Courses", label: `Sign up: ${c.name} ($${c.cost})`, desc: c.desc, reason: courseBlock(here, id),
      act: (s) => enrollCourse(meetShiftRelationships(s, { courseId: id }), id) });
  }
  return out;
}

// PATROL's calls are Chapter 1's: its own pool, drawn by its own rule (seedCh1Queue), with
// the frequent flyer in one slot now and then. In 2D the shift also runs Chapter 1's story
// (station, roster, the talk afterwards); in 3D it is a paged shift like the others, and the
// story stays in 2D.
const patrolJob = (jobId) => JOBS[jobId]?.calls === "ch1";
const callPool = (jobId) => (patrolJob(jobId) ? CH1_CALL_POOL : Array.isArray(JOBS[jobId]?.calls) ? JOBS[jobId].calls : []);

/** The 3D-playable scenarios a job's calls can be drawn from. */
export const playableCalls = (jobId) => callPool(jobId).filter((s) => PLAYABLE.includes(s));

/**
 * How the 3D call runs for a pending call: the scenario, and for PATROL the foot unit
 * (game/call3d.js `unit=patrol`: on foot, first-aid backpack, county EMS takes over) at a campus
 * address (call/patrolSites.js). The address comes from the page's own time, which the save keeps,
 * so a call reopened after a reload is where it was.
 */
export const callParams = (pending, extra = {}) => ({ scen: pending.scen,
  ...(pending.case ? { case: pending.case } : {}),
  ...(patrolJob(pending.jobId) ? { unit: "patrol", site: Math.floor((pending.t ?? 0) * 997) } : {}),
  ...(pending.jobId ? { jobId: pending.jobId } : {}), ...extra });

function shiftEntry(g, jobId) {
  const job = JOBS[jobId];
  const label = `Start your ${job.name} shift`;
  if (!job.calls) return { id: "shift_now", group: "Now", label, reason: null, act: (s) => workShift(s, jobId) };
  const calls = playableCalls(jobId);
  if (!calls.length) return { id: "shift_now", group: "Now", label, reason: "None of this job's calls can be played in 3D yet", act: (s) => s };
  return { id: "shift_now", group: "Now", label, reason: null, act: (s, rng) => startShift3d(s, jobId, rng) };
}

/**
 * Start a paged shift whose calls can all be played in 3D: the campaign's own
 * startPagedShift, with each page's scenario drawn from the job's own list where
 * the 3D game has it. Page times and count are the campaign's.
 */
export function startShift3d(g, jobId, rng = Math.random) {
  let n = patrolJob(jobId) ? startPatrolShift(g, jobId, rng) : startPagedShift(g, jobId, rng);
  if (!n.life.onShift) return n;
  n = meetShiftRelationships(n, { jobId });
  const pool = playableCalls(jobId);
  const drawn = n.life.onShift.pages.map((p) => (PLAYABLE.includes(p.scen) ? p : { ...p, scen: pool[Math.floor(rng() * pool.length)] }));
  // One seeded recipe per page, chosen so no two calls on this shift repeat the same parts.
  const base = ((n.life.day || 1) * 131 + jobId.length * 17 + 7) % 32768;
  const picks = uniqueShiftSeeds(drawn.map((p) => p.scen), base);
  const pages = drawn.map((p, i) => ({ ...p, seed: picks[i].seed, recipe: picks[i].recipe, case: encodeCase(p.scen, picks[i].seed) }));
  return { ...n, life: { ...n.life, onShift: { ...n.life.onShift, pages } } };
}

/**
 * PATROL as a paged shift: startPagedShift's rules (the shift must be startable, an impaired
 * volunteer is sent home, pages spread over the hours), with Chapter 1's queue for the calls.
 */
function startPatrolShift(g, jobId, rng) {
  if (startableShift(g.life) !== jobId) return g;
  if (intoxicated(g)) return refuseImpairedShift(g, jobId);
  const job = JOBS[jobId], start = g.life.day * 24 + job.start, end = start + job.hours;
  const slotLen = (job.hours - 1) / CH1_CALLS_PER_SHIFT;
  const pages = seedCh1Queue(g).map((scen, i) => ({ scen, t: start + i * slotLen + 0.25 + rng() * (slotLen * 0.6), fired: false, done: false }));
  const l = g.life;
  const life = { ...l, worked: { ...l.worked, [jobId]: l.day }, workedToday: true, onShift: { jobId, end, pages },
    log: [...(l.log || []), { day: l.day, hour: l.hour, text: `Shift started: ${job.name}.` }] };
  return { ...g, life };
}

/**
 * The page due now, if any: on shift, the next page's time has come. Returns g
 * with life.pendingCall set (the campaign's waitForCall without the waiting: in
 * 3D the waiting was real).
 */
export function firePage(g) {
  const shift = g.life.onShift;
  if (!shift || g.life.pendingCall) return g;
  const page = nextPage(g.life), now = g.life.day * 24 + g.life.hour;
  if (!page || page.t > now) return g;
  const pages = shift.pages.map((p) => (p === page ? { ...p, fired: true } : p));
  return { ...g, life: { ...g.life, onShift: { ...shift, pages },
    pendingCall: { scen: page.scen, ...(page.case ? { case: page.case } : {}), ...(page.seed != null ? { seed: page.seed } : {}),
      source: "shift", jobId: shift.jobId, t: page.t, loc: g.life.location } } };
}

/** Close a call run in 3D: callHours from the call's own clock, outcome when known. */
export function closeCall(g, { callHours, correct = null, died = false, result = null } = {}) {
  const pending = g.life?.pendingCall;
  let n = g;
  // Probation sign-offs: only work done correctly with a partner or supervisor watching counts.
  if (result?.probation?.jobId) {
    const signed = signOffProbation(n, result.probation.jobId, result.probation.done || [], { witness: !!result.probation.witness });
    if (signed.newly.length) {
      n = signed.g;
      result.probation.signed = signed.newly;
    }
  }
  // A shift's call result is kept until the shift ends, for its QA review (shift/shiftScore.js qaReview).
  if (result && pending?.source === "shift") {
    const log = n.life.shiftLog3d?.jobId === pending.jobId ? n.life.shiftLog3d : { jobId: pending.jobId, day: n.life.day, calls: [] };
    n = { ...n, life: { ...n.life, shiftLog3d: { ...log, calls: [...log.calls, keepOf(result)] } } };
  }
  if (result && Number.isFinite(result.partnerMorale)) {
    n = { ...n, life: { ...n.life, partnerMorale: Math.max(0, Math.min(100, Math.round(result.partnerMorale))) } };
  }
  n = finishLifeCall(n, { callHours, correct: result ? result.correct : correct, died: result ? result.died : died });
  return reviewIfShiftOver(n);
}

// What a save keeps of a call for the review: the true vitals that the rating reads, not the whole engine state.
const keepOf = (r) => ({ ...r, vitals: Object.fromEntries(["hr", "sbp", "spo2", "rr", "rhythm"].map((k) => [k, r.vitals?.[k]])) });

/**
 * Once a shift with 3D calls is over, its QA review: g.life.qaReview3d { day, jobId, reviewer, paragraphs,
 * seen } replaces the call log. A real review, written as a note from a person, with no score.
 */
export function reviewIfShiftOver(g) {
  const log = g.life?.shiftLog3d;
  if (!log?.calls?.length || g.life.onShift) return g;
  const job = JOBS[log.jobId] ?? {};
  const { reviewer, paragraphs } = qaReview(log.calls, { id: log.jobId, name: job.name, uniform: job.uniform });
  return { ...g, life: { ...g.life, shiftLog3d: null, qaReview3d: { day: log.day, jobId: log.jobId, reviewer, paragraphs, seen: false } } };
}

/** The review waiting to be read, as a story scene for the story panel (life/lifeHud.js), or null. */
export function dueReview(g) {
  const r = g.life?.qaReview3d;
  if (!r || r.seen) return null;
  const lines = [{ text: `A note from ${r.reviewer}, about your shift.` },
    ...r.paragraphs.map((text) => ({ who: "reviewer", name: r.reviewer[0].toUpperCase() + r.reviewer.slice(1), text }))];
  const stub = g.life?.payStub;
  if (stub && (!r.jobId || stub.jobId === r.jobId) && (stub.day == null || stub.day === r.day)) {
    lines.push({ text: `Pay stub: ${stub.name || "Shift"}, day ${stub.day}.` });
    lines.push({ text: `Regular: ${stub.regularHours} hours at $${Number(stub.regularRate).toFixed(2)}, $${Number(stub.regularPay).toFixed(2)}.` });
    if (stub.overtimeHours > 0) {
      lines.push({ text: `Overtime: ${stub.overtimeHours} hours at $${Number(stub.overtimeRate).toFixed(2)}, $${Number(stub.overtimePay).toFixed(2)}.` });
    }
    lines.push({ text: `Total pay: $${Number(stub.total).toFixed(2)}.` });
  }
  for (const text of probationSummaryLines(probationState(g, r.jobId))) lines.push({ text });
  return { id: "qaReview3d", title: "Shift review", lines };
}

/** g with the review marked read. */
export const reviewRead = (g) => (g.life?.qaReview3d ? { ...g, life: { ...g.life, qaReview3d: { ...g.life.qaReview3d, seen: true } } } : g);

/** Fast-travel choices to a place: bus, bike and car, with the campaign's time, cost and reason. */
export function tripChoices(g, placeId) {
  if (!LOCATIONS[placeId]) return [];
  return modesFor(g, placeId).filter((m) => m.mode !== "walk").map((m) => ({
    mode: m.mode, hours: m.hours, cost: m.cost,
    reason: travelBlock(g, placeId, { mode: m.mode }),
  }));
}

/** Take a trip: the 2D travel() with that mode. The caller moves the body to the door. */
export function takeTrip(g, placeId, mode, rng = Math.random) {
  return travel(g, placeId, { mode }, rng);
}

/** The story event that plays now, if any (LifeHub.jsx: dueInterrupt, or the opening arrival). */
export function dueStory(g) {
  const l = g.life;
  if (l.day === OPENING_DAY && l.location === "home" && !l.seen?.arrival) return eventById("arrival");
  return dueInterrupt(g);
}

/** One line for the HUD: the next shift, class or course session, if any. */
export function nextUp(g) {
  const l = g.life;
  if (l.onShift) {
    const p = nextPage(l), job = JOBS[l.onShift.jobId];
    return `On shift: ${job.name}${p ? "" : " (quiet)"}`;
  }
  const s = l.jobs.map((id) => ({ id, job: JOBS[id] })).find(({ id, job }) => job.days.includes((l.day - 1) % 7) && l.worked[id] !== l.day && l.hour <= job.start + 1);
  return s ? `${s.job.name} at ${fmt(s.job.start)}, ${LOCATIONS[s.job.location].name}` : null;
}

/** The hub's status chips (LifeHub.jsx), the same rules. */
export function statusChips(g) {
  const l = g.life, now = l.day * 24 + l.hour, b = bac(g);
  const high = (l.conduct?.uses || []).some((u) => u.sub === "cannabis" && now >= u.t && now < u.t + 6);
  return [
    ...(b >= 0.08 ? [{ label: "Drunk", tone: "bad" }] : b >= 0.03 ? [{ label: "Buzzed", tone: "warn" }] : []),
    ...(high ? [{ label: "High", tone: "warn" }] : []),
    ...(crashing(g) ? [{ label: "Crashing", tone: "bad" }] : []),
    ...(hungover(g) ? [{ label: "Hungover", tone: "warn" }] : []),
    ...packStatus(g),
  ];
}

// The minimum a save needs to be played in 3D. Older 2D saves already have it.
export const isLifeSave = (g) => !!g?.life?.location && LOCATIONS[g.life.location] != null;

// Story-event ids the 3D game cannot play yet (they need a minigame the scene does
// not have); their choices still resolve, with no hands-on result, as Skip does in 2D.
export const handsOnChoice = (ev, i) => !!ev?.choices?.[i]?.minigame;

setJobHoursLookup((jobId) => JOBS[jobId]?.hours);

export { ACTIVITIES, LOCATIONS, JOBS };
