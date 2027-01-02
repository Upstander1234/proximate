// examCalls.js: career exams that run as real 3D calls. The field half of an
// exam is scored from how the call went (patient stability, care given, the
// impression, and the handoff), not from a random roll. Written answers are
// derived from the same call evidence and the player's knowledge.
import { rateCall, gradeOf } from "../sim3d/shift/shiftScore.js";
import { EXAM_FIELD_WEIGHT, EXAM_WRITTEN_QUESTIONS } from "./core.js";

export const EXAM_CALL_PHASES = {
  campaignCh2ExamPrep: {
    tier: "emr", label: "EMR field exam",
    pool: ["benignFaint", "minorSprain", "chronicBackPain"],
  },
  campaignCh4ExamPrep: {
    tier: "emt", label: "EMT field exam",
    pool: ["fall", "testicularTorsion", "respArrest", "minorSprain"],
  },
  campaignCh5Exam: {
    tier: "entrance", label: "entrance exam",
    pool: ["fall", "respArrest", "openPneumothorax", "heatStroke"],
  },
  campaignCh6Exam: {
    tier: "aemt", label: "AEMT field exam",
    pool: ["openPneumothorax", "hemothorax", "hyperkalemiaMissedDialysis", "symptomaticBradycardia"],
  },
  campaignCh8EntranceExam: {
    tier: "paramedic", label: "paramedic entrance exam",
    pool: ["openPneumothorax", "crush", "respArrest", "fall"],
  },
  campaignCh8FinalExam: {
    tier: "paramedic", label: "paramedic field exam",
    pool: ["respArrest", "openPneumothorax", "hemothorax", "crush", "motorcycle", "deliriumFluctuating"],
  },
};

// Keep "stool" out if it is not a real scenario in this build. The exam pool
// is filtered by the caller against PLAYABLE before it is used.
export function examCallPhase(phase) {
  return EXAM_CALL_PHASES[phase] || null;
}

export function examCallAttempts(state, phase) {
  if (phase === "campaignCh2ExamPrep") return state?.emrExamAttempts || 0;
  if (phase === "campaignCh4ExamPrep") return state?.ch4ExamAttempts || 0;
  if (phase === "campaignCh5Exam") return state?.ch5ExamTrack === "fire" ? state?.ch5ExamAttemptsFire || 0 : state?.ch5ExamAttempts911 || 0;
  if (phase === "campaignCh6Exam") return state?.ch6ExamAttempts || 0;
  if (phase === "campaignCh8EntranceExam") return state?.paramedicApplicationAttempts || 0;
  if (phase === "campaignCh8FinalExam") return state?.paramedicFinalExamAttempts || 0;
  return 0;
}

/** Pick a scenario for this exam attempt. Only scenarios in the playable set are returned. */
export function examCallScen(phase, attempts = 0, playable = null) {
  const def = examCallPhase(phase);
  if (!def) return null;
  const pool = playable ? def.pool.filter((k) => playable.includes(k)) : def.pool;
  if (!pool.length) return null;
  return pool[Math.abs(Math.trunc(attempts)) % pool.length];
}

/** The field score, 0 to 100, from what actually happened on the call. */
export function examFieldFromCall(result, tier = "emt") {
  if (!result) return 0;
  const r = result.vitals ? rateCall(result) : null;
  const raw = Number.isFinite(result.overall) ? result.overall
    : Number.isFinite(result.score) ? result.score
      : r ? r.overall : 0;
  let score = Math.max(0, Math.min(100, raw));
  if (result.died) score = Math.min(score, 35);
  if (result.correct === false) score = Math.max(0, score - 12);
  if (result.impression === false) score = Math.max(0, score - 8);
  if ((result.findings ?? 0) < 2) score = Math.max(0, score - 6);
  const weight = EXAM_FIELD_WEIGHT[tier] ?? 0.7;
  // Tiers with a heavier written weight leave a little less room for a pure field score.
  if (weight < 0.6) score = Math.min(100, score + 2);
  return Math.round(score);
}

/** A deterministic written section based on the call evidence and knowledge. */
export function examWrittenFromCall(result, tier = "emt", knowledge = 10) {
  const total = EXAM_WRITTEN_QUESTIONS[tier] ?? 5;
  const base = 0.55 + ((Number.isFinite(knowledge) ? knowledge : 10) - 10) * 0.02;
  const call = result ? (result.correct ? 0.18 : -0.08) + (result.impression ? 0.06 : 0)
    + Math.min(0.1, (result.findings ?? 0) * 0.03) + (result.died ? -0.12 : 0) : 0;
  const p = Math.max(0.1, Math.min(0.98, base + call));
  const correct = Math.max(0, Math.min(total, Math.round(p * total)));
  return { correct, total, pct: Math.round((correct / total) * 100), grade: gradeOf((correct / total) * 100) };
}

/** A no-3D fallback result from the player's own study level, never a random roll. */
export function examFallbackResult(knowledge = 10, confidence = 10) {
  const k = Number.isFinite(knowledge) ? knowledge : 10;
  const c = Number.isFinite(confidence) ? confidence : 10;
  const overall = Math.max(35, Math.min(96, Math.round(56 + (c - 10) * 1.1 + (k - 10) * 1.5)));
  return { overall, correct: overall >= 70, impression: overall >= 60, findings: overall >= 65 ? 3 : 1,
    died: overall < 45, vitals: null };
}

export function examCallResultPatch(phase, state, result) {
  const def = examCallPhase(phase);
  const tier = def?.tier === "entrance" ? "entrance" : def?.tier || "emt";
  const field = examFieldFromCall(result, tier === "entrance" ? "emt" : tier);
  const written = examWrittenFromCall(result, tier, state?.knowledge ?? 10);
  const weight = def?.tier === "entrance" ? 0.5 : (EXAM_FIELD_WEIGHT[tier] ?? 0.7);
  const combined = Math.round(field * weight + written.pct * (1 - weight));
  return { field, written, combined };
}
