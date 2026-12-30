// learningPoints.js: the teaching half of the end-of-call review.
//
// The shift score (sim3d/shift/shiftScore.js) says how the call went. This says what to take from
// it. It reads the same call result and its scenario objectives (scenarios/objectives.js), and
// turns every objective that was missed or failed into the learning point written beside that
// objective. Failed objectives come first, then missed ones, core before optional. A call that
// met everything says so instead of inventing a point.
//
// Across a shift, the same learning point raised by more than one call is the one to work on.
//
// Pure: no DOM, no engine, no protected imports, so node can check it and the review panels in
// either game can draw it.

import { evaluateObjectives, objectiveLines } from "../scenarios/objectives.js";

export const MAX_POINTS = 4;

/** Learning points for one evaluated call, most important first: [{ id, kind, status, title, text }]. */
export function learningPoints(ev, { limit = MAX_POINTS } = {}) {
  const rank = (o) => (o.status === "failed" ? 0 : 1);
  const unmet = [...ev.core, ...ev.optional]
    .filter((o) => o.status === "failed" || o.status === "missed")
    .sort((a, b) => rank(a) - rank(b));
  const seen = new Set(), out = [];
  for (const o of unmet) {
    if (seen.has(o.learning)) continue;
    seen.add(o.learning);
    out.push({ id: o.id, kind: o.kind, status: o.status, title: o.title, text: o.learning });
    if (out.length >= limit) break;
  }
  return out;
}

/** What the call got right: the titles of its met objectives, optional ones first. */
export function strengths(ev) {
  return [...ev.optional, ...ev.core].filter((o) => o.status === "met").map((o) => o.title);
}

/** One finished call's full review: { objectives, passed, learning, strengths }. */
export function reviewCall(result) {
  const objectives = evaluateObjectives(result?.scen, result ?? {});
  return { objectives, passed: objectives.passed, learning: learningPoints(objectives), strengths: strengths(objectives) };
}

/** Plain lines for the between-call panel: objectives, then learning points. */
export function reviewLines(result, { maxLearning = MAX_POINTS } = {}) {
  const review = reviewCall(result);
  const lines = [...objectiveLines(review.objectives), "", "Learning points:"];
  if (review.learning.length) lines.push(...review.learning.slice(0, maxLearning).map((l) => `- ${l.text}`));
  else lines.push("- Every objective was met on this call. Keep the same standard on the next one.");
  return lines;
}

/** The learning points a whole shift raised, the most frequent first: [{ text, count }]. */
export function shiftLearningPoints(results, { limit = 3 } = {}) {
  const counts = new Map();
  for (const r of results ?? []) {
    for (const l of learningPoints(evaluateObjectives(r?.scen, r ?? {}), { limit: Infinity })) {
      const cur = counts.get(l.text) ?? { text: l.text, count: 0 };
      cur.count += 1;
      counts.set(l.text, cur);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

/** Lines for the end-of-shift panel: the recurring learning points, or an all-clear line. */
export function shiftLearningLines(results, opts) {
  const list = results ?? [];
  if (!list.length) return [];
  const points = shiftLearningPoints(list, opts);
  const lines = ["", "Learning points from this shift:"];
  if (!points.length) return [...lines, "- Every objective was met this shift."];
  const n = list.length;
  return [...lines, ...points.map((p) => `- ${p.text}${p.count > 1 ? ` (${p.count} of ${n} calls)` : ""}`)];
}
