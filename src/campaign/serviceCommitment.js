// serviceCommitment.js: the service commitment that comes with an employer's
// tuition assistance. The player sees the months served, the share of tuition
// earned so far, and what leaving early would cost. Working for the employer
// serves the commitment; leaving early converts the unserved share to debt.
import { serviceCommitmentPayback } from "./core.js";
import { CH5_EMPLOYERS } from "./chapter5.js";

export function serviceCommitmentStatus(g) {
  const c = g?.serviceCommitment;
  if (!c) return null;
  const total = Math.max(1, c.totalMonths ?? 1);
  const remaining = Math.max(0, Math.min(total, c.monthsRemaining ?? 0));
  const served = total - remaining;
  const covered = Math.max(0, c.tuitionCovered ?? 0);
  const earned = Math.max(0, covered - serviceCommitmentPayback(remaining, total, covered));
  const payback = serviceCommitmentPayback(remaining, total, covered);
  const employer = CH5_EMPLOYERS[c.employer]?.name || c.employer || "your employer";
  const working = (g?.jobs || []).includes(c.employer);
  const done = remaining <= 0;
  const line = done
    ? `Service commitment complete: ${served} of ${total} months served with ${employer}. Full tuition assistance of $${Math.round(covered)} earned.`
    : `Service commitment: ${served} of ${total} months served with ${employer}. $${Math.round(earned)} of $${Math.round(covered)} earned so far. Leaving now would add $${Math.round(payback)} to your debt.${working ? "" : " You are not currently working for that employer."}`;
  return { employerId: c.employer, employer, totalMonths: total, monthsRemaining: remaining, monthsServed: served,
    tuitionCovered: covered, earned, payback, working, done, line };
}

/** Advance one month of service. Does not mutate the input. */
export function serveCommitmentMonth(g, months = 1) {
  const c = g?.serviceCommitment;
  if (!c || !(months > 0)) return g;
  const remaining = Math.max(0, (c.monthsRemaining ?? 0) - months);
  const next = { ...c, monthsRemaining: remaining };
  return { ...g, serviceCommitment: remaining > 0 ? next : { ...next, completedAt: g?.life?.day ?? g?.t ?? 0 } };
}

/**
 * Settle the commitment when a shift ends.
 * If the player still works for the sponsor, one month is served.
 * If not, the unserved share becomes debt and the commitment closes.
 */
export function settleServiceCommitment(g) {
  const c = g?.serviceCommitment;
  if (!c) return { state: g, line: null, changed: false };
  const jobs = g.jobs || [];
  const working = jobs.includes(c.employer);
  if (!working) {
    const payback = Math.round(serviceCommitmentPayback(c.monthsRemaining ?? 0, c.totalMonths ?? 1, c.tuitionCovered ?? 0));
    const employer = CH5_EMPLOYERS[c.employer]?.name || c.employer || "the employer";
    const state = { ...g, debt: (g.debt || 0) + payback, serviceCommitment: null,
      serviceCommitmentClosed: { employer: c.employer, reason: "left_early", payback, at: g?.t ?? 0 } };
    const line = payback > 0
      ? `You left ${employer} before the service commitment was done. $${payback} of unserved tuition assistance moved to your debt.`
      : `Your service commitment with ${employer} is closed.`;
    return { state, line, changed: true };
  }
  if ((c.monthsRemaining ?? 0) <= 0) {
    return { state: g, line: serviceCommitmentStatus(g)?.line || null, changed: false };
  }
  const state = serveCommitmentMonth(g, 1);
  const status = serviceCommitmentStatus(state);
  return { state, line: status?.line || null, changed: true };
}

/** How many months of service the player has earned toward the commitment. */
export function commitmentEarnedShare(g) {
  const s = serviceCommitmentStatus(g);
  if (!s || !s.tuitionCovered) return 0;
  return Math.round((s.earned / s.tuitionCovered) * 100);
}
