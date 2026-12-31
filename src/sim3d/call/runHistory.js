// runHistory.js: saved summaries of finished calls, kept locally in the browser so the call review
// can set the current run and an earlier run of the same case side by side (W386). Pure data and
// storage helpers, no server and no DOM. Existing player saves and settings have their own keys.
export const RUN_HISTORY_KEY = "proximate.callRuns.v1";
export const MAX_RUNS = 40;

const defaultStorage = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export const runStorage = defaultStorage;

/** A plain, serializable summary of one finished run: grade, key times and main steps. */
export function runSummary({ scen = "", title = "", at = 0, grade = null, overall = null, keyTimes = [], moments = [] } = {}) {
  return {
    scen, title, at,
    grade: grade ?? null,
    overall: overall ?? null,
    keyTimes: (keyTimes ?? []).map((r) => ({
      id: r.id, name: r.name, time: r.time ?? null, target: r.target ?? null, met: !!r.met,
    })),
    steps: (moments ?? [])
      .filter((m) => m && String(m.text ?? "").trim())
      .slice(0, 80)
      .map((m) => ({ t: Math.max(0, Math.round(m.t ?? 0)), text: String(m.text) })),
  };
}

/** Every valid saved run, oldest first. Anything unreadable is treated as no runs. */
export function loadRuns(storage = defaultStorage()) {
  if (!storage?.getItem) return [];
  try {
    const parsed = JSON.parse(storage.getItem(RUN_HISTORY_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((r) => r && typeof r === "object" && typeof r.scen === "string");
  } catch { return []; }
}

/** Append a run summary to the local history, keeping only the newest MAX_RUNS entries. */
export function saveRun(storage, run) {
  if (!storage?.setItem || !run) return false;
  const runs = [...loadRuns(storage), run].slice(-MAX_RUNS);
  try { storage.setItem(RUN_HISTORY_KEY, JSON.stringify(runs)); return true; } catch { return false; }
}

/** The latest saved run for this case, or null. Call before saving the current run. */
export function latestRun(storage, scen, { exclude = null } = {}) {
  const runs = loadRuns(storage).filter((r) => r.scen === scen && r !== exclude
    && !(exclude && r.at === exclude.at && (r.steps?.length ?? 0) === (exclude.steps?.length ?? 0)));
  return runs.length ? runs[runs.length - 1] : null;
}

const sameTime = (a, b) => (a == null ? b == null : b != null && Math.round(a) === Math.round(b));

/** Align the two step lists on their text, keeping changed times together and order intact. */
function diffSteps(current = [], earlier = []) {
  const n = earlier.length, m = current.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = earlier[i].text === current[j].text
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const rows = [];
  let i = 0, j = 0;
  const push = (earlierStep, currentStep, status) => rows.push({ earlier: earlierStep, current: currentStep, status });
  while (i < n || j < m) {
    if (i < n && j < m && earlier[i].text === current[j].text) {
      push(earlier[i], current[j], sameTime(earlier[i].t, current[j].t) ? "same" : "different");
      i++; j++;
    } else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) {
      push(null, current[j], "onlyCurrent"); j++;
    } else {
      push(earlier[i], null, "onlyEarlier"); i++;
    }
  }
  return rows;
}

/**
 * Current against an earlier run of the same case: grade row, aligned key-time rows and an
 * ordered main-step diff. Every row carries status "same", "different", "onlyCurrent" or
 * "onlyEarlier" so the screen can highlight what changed.
 */
export function compareRuns(current, earlier) {
  if (!earlier) {
    const keyTimes = (current?.keyTimes ?? []).map((row) => ({ id: row.id, name: row.name, target: row.target,
      current: row, earlier: null, status: "onlyCurrent" }));
    const steps = (current?.steps ?? []).map((s) => ({ earlier: null, current: s, status: "onlyCurrent" }));
    return { hasEarlier: false, current, earlier: null,
      grade: { current: current?.grade ?? null, earlier: null, changed: false },
      keyTimes, steps, differences: 0 };
  }
  const grade = {
    current: current?.grade ?? null, earlier: earlier.grade ?? null,
    currentOverall: current?.overall ?? null, earlierOverall: earlier.overall ?? null,
    changed: (current?.grade ?? null) !== (earlier.grade ?? null),
  };
  const earlierRows = new Map((earlier.keyTimes ?? []).map((r) => [r.id, r]));
  const seen = new Set();
  const keyTimes = [];
  for (const row of current?.keyTimes ?? []) {
    seen.add(row.id);
    const old = earlierRows.get(row.id) ?? null;
    const status = !old ? "onlyCurrent"
      : sameTime(old.time, row.time) && !!old.met === !!row.met ? "same" : "different";
    keyTimes.push({ id: row.id, name: row.name, target: row.target, current: row, earlier: old, status });
  }
  for (const row of earlier.keyTimes ?? []) {
    if (seen.has(row.id)) continue;
    keyTimes.push({ id: row.id, name: row.name, target: row.target, current: null, earlier: row, status: "onlyEarlier" });
  }
  const steps = diffSteps(current?.steps ?? [], earlier.steps ?? []);
  const differences = (grade.changed ? 1 : 0)
    + keyTimes.filter((r) => r.status !== "same").length
    + steps.filter((r) => r.status !== "same").length;
  return { hasEarlier: true, current, earlier, grade, keyTimes, steps, differences };
}
