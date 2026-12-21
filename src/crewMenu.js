// Crew drawer helpers (pure: no React, no App imports).
//
// The Crew tab is a roster; one person's drawer lists what that person can be
// ordered to do. These helpers split that person's orderable tasks into
// "available now" and "blocked by indication", filter them by a search string
// and a category, and track which drawer is open. They never decide WHICH
// tasks are orderable: that is App.jsx's orderableTasksFor(), shared with the
// voice-command path.

// Category order for the drawer's chips.
export const CREW_CATEGORIES = ["Assess", "Airway", "Resus", "Procedures", "Drugs", "Newborn", "Other"];

// Ids whose category cannot be read from a TASKS field. Anything not covered
// here or by a field falls back to "Other", so no task is ever dropped.
const ID_CATEGORY = {
  bvm: "Airway", mouthMask: "Airway", suction: "Airway", o2: "Airway", cpapTask: "Airway",
  airwayKit: "Airway", cspine: "Airway", fbaoClearBls: "Airway", fbaoMagillClear: "Airway",
  cpr: "Resus", lucas: "Resus", applyPads: "Resus", defibrillate: "Resus",
  pacingTask: "Resus", cardiovertTask: "Resus",
  needleDecompTask: "Procedures", chestSealTask: "Procedures", headElevateTask: "Procedures",
  warmBlanket: "Procedures", activeCoolingTask: "Procedures", passiveCoolingTask: "Procedures",
  leftTilt: "Procedures", fundalMassage: "Procedures",
};

export function taskCategory(task) {
  if (!task) return "Other";
  if (ID_CATEGORY[task.id]) return ID_CATEGORY[task.id];
  if (task.neoAction) return "Newborn";
  if (task.assessId || task.vitals || task.monitor || task.glucoseCheck || task.attachDevice) return "Assess";
  if (task.ivAttempt || task.tqAttempt) return "Procedures";
  if (task.dose) return "Drugs";
  return "Other";
}

// Categories present among `tasks`, in CREW_CATEGORIES order.
export function categoriesOf(tasks) {
  const have = new Set((tasks || []).map(taskCategory));
  return CREW_CATEGORIES.filter((k) => have.has(k));
}

// Split `tasks` into {available, blocked:[{task, reason}]}, keeping input
// order and never mutating the input. `reasonFor(task)` returns null/undefined
// when the task may be ordered now, otherwise the reason it is blocked.
// `query` matches the task label, case-insensitive; `category` matches
// taskCategory(). Tasks that fail either filter are in neither list.
export function groupCrewTasks(tasks, reasonFor, { query = "", category = "" } = {}) {
  const q = String(query || "").trim().toLowerCase();
  const available = [], blocked = [];
  for (const task of tasks || []) {
    if (q && !String(task.name || "").toLowerCase().includes(q)) continue;
    if (category && taskCategory(task) !== category) continue;
    const reason = reasonFor(task);
    if (reason == null) available.push(task);
    else blocked.push({ task, reason });
  }
  return { available, blocked };
}

// One drawer open at a time: tapping the open person closes it, tapping
// anyone else switches to them.
export function toggleOpen(openId, id) {
  return openId === id ? null : id;
}
