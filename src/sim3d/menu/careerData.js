// careerData.js: plain data for the 3D Career and roster screen (sim3d/menu/CareerScreen.jsx).
// Pure functions, no Babylon and no React, so verifyCareerScreen.mjs can run it under Node with
// fake save metadata. It joins what the game already keeps:
//   - the saved stories on this device (frontDoor.js storySlots over saves.js listSaves and loadSave),
//   - the career ladder (campaign/career.js) over a save's life state,
//   - the job table, qualification and level names (campaign/life.js JOBS, CERT_NAME, LEVEL_NAME, levelN, PATHS),
//   - the AI partner roster (call/partnerRoster.js PARTNERS, partnerNotes, savedPartnerId).
import { storySlots } from "./frontDoor.js";
import { careerOverview, TRACKS } from "../../campaign/career.js";
import { JOBS, CERT_NAME, LEVEL_NAME, PATHS, levelN } from "../../campaign/life.js";
import { probationState } from "../../campaign/probation.js";
import { listSaves, loadSave } from "../../saves.js";
import { PARTNERS, partnerNotes, savedPartnerId } from "../../call/partnerRoster.js";

/** The job that best sums up a career: the best paid one held, career points as the tie-break. */
export function pickTopJob(jobs) {
  return [...jobs].sort((a, b) => (b.pay || 0) - (a.pay || 0) || b.points - a.points || a.name.localeCompare(b.name))[0] || null;
}

/**
 * What a job in JOBS still needs from this save, in the same words life.js's own job block uses
 * ("Needs EMT certification", "Needs reputation 10"). Each item carries whether it is met.
 */
export function jobNeeds(job, state) {
  const held = new Set(state?.life?.certs || []);
  const path = state?.life?.path || "university";
  const out = [];
  if (job.level) out.push({ key: "level", label: `Needs ${LEVEL_NAME[job.level]} certification`, met: levelN(state) >= job.level });
  if (job.cert) out.push({ key: "cert", label: `Needs a ${CERT_NAME[job.cert] || job.cert}`, met: held.has(job.cert) });
  if (job.paths) out.push({ key: "paths", label: `Only for ${job.paths.map((p) => (PATHS[p]?.short || p).toLowerCase())}s`, met: job.paths.includes(path) });
  if (job.minKnowledge) out.push({ key: "knowledge", label: `Needs knowledge ${job.minKnowledge}`, met: (state?.knowledge ?? 10) >= job.minKnowledge });
  if (job.minReputation) out.push({ key: "reputation", label: `Needs reputation ${job.minReputation}`, met: (state?.reputation ?? 0) >= job.minReputation });
  return out;
}

/** One line for the save list: day, the rank (or job) that sums up the career, calls run. */
export function slotSummary(model) {
  if (!model) return "No career yet";
  const calls = model.player.callsRun;
  return [`Day ${model.player.day}`, model.topJob ? (model.topJob.rank || model.topJob.name) : "No job",
    `${calls} ${calls === 1 ? "call" : "calls"}`].join(" | ");
}

/**
 * The whole screen model for one save:
 *   name      the save slot's name
 *   player    day, money, reputation, calls run, certification level and school or work path
 *   topJob    the job that best sums up the career (pickTopJob), for the list line
 *   jobs      one row per job held: rank, next rank, requirements with met flags, duties
 *   duties    every duty unlocked across jobs, once each
 *   certs     qualifications on record with readable names
 *   open      ladder jobs not held yet, with what joining still needs and whether it is met
 *   partners  the three AI partners with their notes and whether each is the saved pick
 *   tracks    every ladder job with its rank names in order
 */
export function careerScreenModel(state, opts = {}) {
  const ov = careerOverview(state, { jobs: JOBS, certNames: CERT_NAME });
  const pathId = state?.life?.path || "university";
  const path = PATHS[pathId] || null;
  const held = new Set(state?.life?.jobs || []);
  const saved = opts.savedPartnerId ?? savedPartnerId();

  const open = Object.values(TRACKS)
    .filter((t) => !held.has(t.jobId))
    .map((t) => {
      const job = JOBS[t.jobId] || {};
      const needs = jobNeeds(job, state);
      return {
        id: t.jobId,
        name: job.name || t.jobId,
        employer: job.employer || "",
        location: job.location || t.location,
        pay: job.pay ?? t.pay,
        hours: job.hours ?? t.hours,
        firstRank: t.ranks[0].title,
        topRank: t.ranks[t.ranks.length - 1].title,
        needs,
        joinable: needs.every((n) => n.met),
      };
    });

  const topJob = pickTopJob(ov.jobs);
  const model = {
    name: opts.name || "Zero-To-Hero",
    player: {
      day: ov.day,
      money: ov.money,
      reputation: ov.reputation,
      callsRun: ov.callsRun,
      level: ov.level,
      levelName: LEVEL_NAME[ov.levelN] || ov.level,
      pathId,
      pathName: path?.name || pathId,
      pathShort: path?.short || "",
    },
    topJob,
    jobs: ov.jobs.map((j) => ({ ...j, probation: j.track ? probationState(state, j.id) : null })),
    duties: ov.duties,
    certs: ov.certs,
    open,
    partners: PARTNERS.map((p) => ({ id: p.id, name: p.name, notes: partnerNotes(p), saved: p.id === saved })),
    tracks: Object.values(TRACKS).map((t) => ({
      jobId: t.jobId,
      name: JOBS[t.jobId]?.name || t.jobId,
      ranks: t.ranks.map((r) => r.title),
    })),
  };
  model.summary = slotSummary(model);
  return model;
}

/**
 * Every saved story on this device in the start menu's order, each with its state, its screen
 * model and a one-line summary. `metas` and `load` default to the real save store, so in the
 * browser careerSlots() with no arguments reads the saves on this device.
 */
export function careerSlots(metas, load, opts = {}) {
  const read = load || loadSave;
  const { lives, chapters, early } = storySlots(metas || listSaves(), read);
  const slots = lives.map((slot) => {
    const state = read(slot.id);
    const model = state ? careerScreenModel(state, { ...opts, name: slot.name }) : null;
    return { ...slot, state, model, summary: slotSummary(model), top: model?.topJob || null };
  });
  return { lives: slots, chapters, early };
}
