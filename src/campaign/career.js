// career.js: the Zero-To-Hero EMS career ladder: ranks, promotion and the duties a rank unlocks.
// Pure data and functions (no React, no imports from life.js), so the life loop's content pack
// (content/careers.js), the 3D career screen (sim3d/menu/careerData.js) and the Node check
// (scripts/verifyCareerRanks.mjs) all read one copy of the rules.
//
// State lives in g.life.ranks as { [jobId]: rankId }. A save with no ranks, or with a rank that is
// no longer in the ladder, reads as the first rank, so old saves need no migration.
//
// Numbers (game pacing, marked [A] in the project's sense: a design estimate, not a published figure):
//   Career points come from campaign/life.js's own table: every finished shift at a job adds 2
//   (creditShift / settleShiftIfOver, capped at 60). The thresholds are therefore even counts of
//   shifts: 2, 6 and 12 shifts for the three steps of a paid 911 or IFT track, 2, 5 and 9 for the
//   volunteer tracks, which run shorter shifts. [A]
//   The pay step per rank (0, 0, 5 and 10 percent of the shift's wage) is [A].
//   Reputation floors on the paid tracks (5 and 10) are [A]; the same top rank also needs the
//   field training officer qualification, which the careers pack sells as a course once a senior
//   rank is held.

export const LEVEL_N = { layperson: 0, emr: 1, emt: 2, aemt: 3, paramedic: 4, unlimited: 5 };

/** The field training officer qualification a top rank requires. Stored in g.life.certs. */
export const FTO_CERT = "fto";
/** Readable names for qualifications this module knows about (other certs are named by life.js). */
export const CERT_LABEL = { [FTO_CERT]: "Field training officer qualification" };

/** Duties a rank can unlock. Each one has a consumer in content/careers.js. */
export const DUTIES = {
  instruct: { id: "instruct", name: "CPR instructor", desc: "Teach CPR and first aid classes at the Rec Center." },
  precept: { id: "precept", name: "Field training officer", desc: "Precept a new member on the truck." },
};

// location, pay and hours mirror the job's own entry in life.js's JOBS table. They are repeated
// here so this module and the pack stay free of a circular import; verifyCareerRanks.mjs checks
// them against JOBS so the two cannot drift.
export const TRACKS = {
  patrol: { jobId: "patrol", location: "station", pay: 12, hours: 8, ranks: [
    { id: "member", title: "PATROL Member", points: 0, payStep: 0, duties: [] },
    { id: "crew", title: "PATROL Crew", points: 4, payStep: 0, duties: [] },
    { id: "crewLeader", title: "PATROL Crew Leader", points: 10, payStep: 0.05, duties: ["instruct"] },
    { id: "dutyOfficer", title: "PATROL Duty Officer", points: 18, payStep: 0.1, cert: FTO_CERT, duties: ["instruct", "precept"] },
  ] },
  volunteerRescue: { jobId: "volunteerRescue", location: "rescue", pay: 0, hours: 8, ranks: [
    { id: "probationary", title: "Probationary Member", points: 0, payStep: 0, duties: [] },
    { id: "member", title: "Rescue Member", points: 4, payStep: 0, duties: [] },
    { id: "crewChief", title: "Crew Chief", points: 10, payStep: 0.05, duties: ["instruct"] },
    { id: "captain", title: "Rescue Captain", points: 18, payStep: 0.1, cert: FTO_CERT, duties: ["instruct", "precept"] },
  ] },
  ift: { jobId: "ift", location: "crosswind", pay: 19, hours: 10, ranks: [
    { id: "probationary", title: "Probationary IFT EMT", points: 0, payStep: 0, duties: [] },
    { id: "emt", title: "IFT EMT", points: 4, payStep: 0, duties: [] },
    { id: "senior", title: "Senior IFT EMT", points: 12, payStep: 0.05, reputation: 5, duties: ["instruct"] },
    { id: "fto", title: "IFT Field Training Officer", points: 24, payStep: 0.1, reputation: 10, cert: FTO_CERT, duties: ["instruct", "precept"] },
  ] },
  ems911: { jobId: "ems911", location: "ems4", pay: 23, hours: 12, ranks: [
    { id: "probationary", title: "Probationary EMT", points: 0, payStep: 0, duties: [] },
    { id: "emt", title: "911 EMT", points: 4, payStep: 0, duties: [] },
    { id: "senior", title: "Senior 911 EMT", points: 12, payStep: 0.05, reputation: 5, duties: ["instruct"] },
    { id: "fto", title: "Field Training Officer", points: 24, payStep: 0.1, reputation: 10, cert: FTO_CERT, duties: ["instruct", "precept"] },
  ] },
  medic911: { jobId: "medic911", location: "ems4", pay: 34, hours: 12, ranks: [
    { id: "probationary", title: "Probationary Paramedic", points: 0, payStep: 0, duties: [] },
    { id: "paramedic", title: "Paramedic", points: 4, payStep: 0, duties: [] },
    { id: "senior", title: "Senior Paramedic", points: 12, payStep: 0.05, reputation: 5, duties: ["instruct"] },
    { id: "fto", title: "Field Training Officer", points: 24, payStep: 0.1, reputation: 10, cert: FTO_CERT, duties: ["instruct", "precept"] },
  ] },
};

/** Reputation added when a promotion lands. [A] */
export const PROMOTION_REPUTATION = 2;

export const trackOf = (jobId) => (Object.hasOwn(TRACKS, jobId) ? TRACKS[jobId] : null);
export const isTrackJob = (jobId) => Object.hasOwn(TRACKS, jobId);

/** Index into the job's ladder for the rank held; 0 for a save with no rank or an unknown one. */
export function rankIndexOf(g, jobId) {
  const track = trackOf(jobId);
  if (!track) return -1;
  const id = g?.life?.ranks?.[jobId];
  const i = track.ranks.findIndex((r) => r.id === id);
  return i < 0 ? 0 : i;
}

/** The rank held at a job, or null when the job has no ladder. */
export function rankOf(g, jobId) {
  const track = trackOf(jobId);
  return track ? track.ranks[rankIndexOf(g, jobId)] : null;
}

export const careerPoints = (g, jobId) => g?.life?.career?.[jobId] ?? 0;
export const hasCert = (g, cert) => (g?.life?.certs || []).includes(cert);
export const levelNOf = (g) => LEVEL_N[g?.level] ?? 0;

/** Duty ids a rank unlocks. */
export const dutiesForRank = (jobId, index) => trackOf(jobId)?.ranks?.[index]?.duties ?? [];

/** Duties unlocked by the rank held at a job you currently work. */
export function dutiesOf(g, jobId) {
  if (!(g?.life?.jobs || []).includes(jobId)) return [];
  return dutiesForRank(jobId, rankIndexOf(g, jobId)).map((id) => DUTIES[id]).filter(Boolean);
}

/** Jobs you hold whose current rank unlocks this duty. */
export function jobsWithDuty(g, dutyId) {
  return (g?.life?.jobs || []).filter((jobId) => isTrackJob(jobId) && dutiesForRank(jobId, rankIndexOf(g, jobId)).includes(dutyId));
}

/** Whether any job you hold unlocks this duty right now. */
export const hasDuty = (g, dutyId) => jobsWithDuty(g, dutyId).length > 0;

/** Pay step for the rank held at a job (0 when there is none). */
export const rankPayStep = (g, jobId) => rankOf(g, jobId)?.payStep ?? 0;

function requirementItems(g, jobId, next) {
  const items = [];
  const points = careerPoints(g, jobId);
  items.push({ key: "points", label: `Career points at this job: ${points} of ${next.points}`, met: points >= next.points });
  if (next.reputation != null) {
    const rep = g?.reputation ?? 0;
    items.push({ key: "reputation", label: `Reputation: ${rep} of ${next.reputation}`, met: rep >= next.reputation });
  }
  if (next.cert) items.push({ key: "cert", label: CERT_LABEL[next.cert] || next.cert, met: hasCert(g, next.cert) });
  return items;
}

/**
 * Where you stand at a job: the rank held, the next rank and what it still needs.
 * Returns null for a job with no ladder. `eligible` is true only when you hold the job and nothing
 * is missing.
 */
export function promotionStatus(g, jobId) {
  const track = trackOf(jobId);
  if (!track) return null;
  const employed = (g?.life?.jobs || []).includes(jobId);
  const index = rankIndexOf(g, jobId);
  const rank = track.ranks[index];
  const next = track.ranks[index + 1] ?? null;
  if (!next) return { jobId, employed, index, top: true, rank, next: null, eligible: false, items: [], missing: [] };
  const items = requirementItems(g, jobId, next);
  const missing = items.filter((i) => !i.met).map((i) => i.label);
  return { jobId, employed, index, top: false, rank, next, eligible: employed && missing.length === 0, items, missing };
}

/** Jobs where the next rank can be taken right now (the pack's status chip and the shift hook read this). */
export function promotionReady(g) {
  return (g?.life?.jobs || []).filter((jobId) => isTrackJob(jobId) && promotionStatus(g, jobId)?.eligible);
}

/**
 * Promote to the next rank when the requirements are met. Returns the same g unchanged otherwise,
 * so callers can pass the result straight through. Adds reputation and writes one log line.
 */
export function promote(g, jobId) {
  const st = promotionStatus(g, jobId);
  if (!st || !st.eligible) return g;
  const life = g.life;
  const ranks = { ...(life.ranks || {}), [jobId]: st.next.id };
  const text = `Promoted: ${st.next.title}.`;
  return {
    ...g,
    reputation: Math.min(100, (g.reputation ?? 0) + PROMOTION_REPUTATION),
    life: { ...life, ranks, log: [...(life.log || []), { day: life.day, hour: life.hour, text }] },
  };
}

/**
 * Everything the career screen shows about one save, as plain data. `jobs` and `certNames` are the
 * life.js tables (JOBS, CERT_NAME), passed in so this module stays standalone; without them the
 * job id and cert id stand in for the names.
 */
export function careerOverview(g, { jobs = null, certNames = null } = {}) {
  const life = g?.life || {};
  const list = (life.jobs || []).map((jobId) => {
    const job = jobs?.[jobId] || null;
    const st = promotionStatus(g, jobId);
    return {
      id: jobId,
      name: job?.name || jobId,
      employer: job?.employer || "",
      pay: job?.pay ?? trackOf(jobId)?.pay ?? 0,
      location: job?.location || trackOf(jobId)?.location || null,
      track: !!st,
      rank: st?.rank?.title ?? null,
      next: st?.next?.title ?? null,
      top: !!st?.top,
      eligible: !!st?.eligible,
      points: careerPoints(g, jobId),
      nextPoints: st?.next?.points ?? null,
      items: st?.items ?? [],
      missing: st?.missing ?? [],
      duties: dutiesOf(g, jobId).map((d) => ({ ...d })),
    };
  });
  const duties = [];
  for (const jobId of life.jobs || []) {
    for (const d of dutiesOf(g, jobId)) if (!duties.some((x) => x.id === d.id)) duties.push({ ...d, jobId });
  }
  return {
    day: life.day ?? 1,
    path: life.path || null,
    money: g?.money ?? 0,
    reputation: g?.reputation ?? 0,
    callsRun: life.callsRun ?? 0,
    level: g?.level || "layperson",
    levelN: levelNOf(g),
    certs: (life.certs || []).map((id) => ({ id, name: certNames?.[id] || CERT_LABEL[id] || id })),
    jobs: list,
    duties,
  };
}
