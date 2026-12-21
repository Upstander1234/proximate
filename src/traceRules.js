// Crew order trace rules: pure functions, no React. App.jsx stamps and displays
// through these; src/scripts/verifyZth2Trace.mjs exercises them.
import { applyPron } from "./pronouns.js";

const noDash = (s) => String(s).replace(/\s*—\s*/g, ", ");

/** The one line a crew member says when a task completes. */
export function completionLine(crewName, task, pr) {
  const said = task.report ? applyPron(task.report, pr) : `"${task.name}, done."`;
  return `${crewName.toUpperCase()}: ${noDash(said)}`;
}

// Body region each crew task acts on. Attach tasks take the device's own region
// and assessments the exam action's. Drugs by needle or mouth have no region.
export const TASK_REGION = {
  cpr: "torso", lucas: "torso", bvm: "head", mouthMask: "head", suction: "head", o2: "head",
  cpapTask: "head", albuterolNeb: "head", nebEpiTask: "head", ipratropiumNeb: "head", nitrousTask: "head",
  cspine: "head", headElevateTask: "head", fbaoClearBls: "torso", fbaoMagillClear: "head",
  vitals: "armR", glucoseCheck: "armR", monitor: "torso", leads: "torso",
  defibrillate: "torso", pacingTask: "torso", cardiovertTask: "torso", needleDecompTask: "torso",
  chestSealTask: "torso", warmBlanket: "torso", activeCoolingTask: "torso", passiveCoolingTask: "torso",
  leftTilt: "abdo", fundalMassage: "abdo",
};

// Information and logistics work, and the newborn's own care: a log line only.
const NO_DONE = new Set(["fetch", "prep", "airwayKit", "report", "crowd"]);

const examOf = (task, lib) => (task.assessId ? (lib || []).find((a) => a.id === task.assessId) : null);

/** The g.done key a completed task stamps, matching the player's own action where one exists. */
export function taskDoneKey(task, { limb, lib } = {}) {
  if (NO_DONE.has(task.id) || task.neoAction) return null;
  if (task.tqAttempt) return limb ? `tq@${limb}` : null;
  if (task.ivAttempt) return limb ? `iv@${limb}` : null;
  if (task.glucoseCheck) return "gluc";
  if (task.assessId) { const a = examOf(task, lib); return a ? a.doneKey || a.id : null; }
  if (task.doneKey || task.dose) return task.doneKey || task.dose;
  return task.attachDevice ? `attach_${task.attachDevice}` : task.id;
}

export function taskRegion(task, { limb, lib, devices } = {}) {
  if (task.tqAttempt || task.ivAttempt) return limb || null;
  if (task.assessId) return examOf(task, lib)?.region || "head";
  return TASK_REGION[task.id] || (task.attachDevice ? devices?.[task.attachDevice]?.region : null) || null;
}

/** done with this task's entry added; unchanged for tasks that leave none. */
export function stampTask(done, task, at, ctx = {}) {
  const key = taskDoneKey(task, ctx);
  if (!key) return done || {};
  const label = task.tqAttempt ? "Tourniquet" : task.ivAttempt ? "IV access" : noDash(task.name);
  return { ...(done || {}), [key]: { at, label, region: taskRegion(task, ctx) } };
}

/** Entry for a continuous hold, written at assignment and tied to the hand doing it. */
export function startHold(done, task, crewId, at) {
  if (!(task.dur > 9000)) return done || {};
  const next = stampTask(done, task, at);
  const key = taskDoneKey(task);
  return { ...next, [key]: { ...next[key], hold: crewId, taskId: task.id } };
}

/** Drop hold entries whose hand is no longer on that task, however it was released. */
export function dropReleasedHolds(done, cBusy) {
  const stale = Object.keys(done || {}).filter((k) => done[k].hold && cBusy?.[done[k].hold]?.taskId !== done[k].taskId);
  if (!stale.length) return done || {};
  const next = { ...done };
  stale.forEach((k) => delete next[k]);
  return next;
}

/** done as it should be shown: the player's action still running is not done yet. */
export function visibleDone(done, busy, cBusy) {
  const held = dropReleasedHolds(done, cBusy);
  const key = busy?.doneKey;
  if (!key || !held[key]) return held;
  const next = { ...held };
  if (busy.prevDone) next[key] = busy.prevDone; else delete next[key];
  return next;
}

/** DONE rows for one region: its own actions, plus crew work recorded there. */
export function doneRowsFor(done, regionActions, region, regionName) {
  const rows = [], seen = new Set();
  const add = (key, label) => {
    if (seen.has(key) || !done[key]) return;
    seen.add(key);
    rows.push({ key, at: done[key].at, label: key.startsWith("expose@") ? `Exposed: ${regionName}` : label });
  };
  regionActions.forEach((a) => add(a.doneKey || a.id, a.label));
  Object.keys(done).forEach((k) => { if (done[k].region === region && done[k].label) add(k, done[k].label); });
  return rows.sort((a, b) => a.at - b.at);
}

/** Overview lines: the last four, leaving out refusals that exposure has since answered. */
export function overviewEntries(entries, exposed) {
  return entries.filter((e) => !(e.staleWhenExposed && exposed?.[e.staleWhenExposed])).slice(-4);
}

/** Write what each attached device reads right now into the measured record.
 *  A device with no reading (no cuff cycle, no pulse signal) writes nothing. */
export function recordDeviceReadings(vitals, deviceMap, v, at, DEVICES) {
  const next = { ...vitals };
  Object.keys(deviceMap || {}).forEach((id) => {
    const read = DEVICES[id]?.reads?.(v);
    if (read) Object.entries(read).forEach(([k, value]) => { next[k] = { value, at }; });
  });
  return next;
}

/** A station unit already on scene does not arrive (or get logged) a second time. */
export function isRepeatArrival(arrivedUnits, unit) {
  return (arrivedUnits || []).includes(unit.name);
}

/** Whether a scrolling log is at its newest entry, so new lines should keep it there. */
export function isNearBottom(el, slack = 40) {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= slack;
}
