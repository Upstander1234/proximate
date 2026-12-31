// keyTimes.js: the key moments of a call beside their targets from the Northwood protocol file.
// Pure: no DOM, no renderer, no physiology. Each row is { id, name, time, target, met }:
// time is seconds on the call's own clock, or null when the moment did not happen; target is
// seconds from the protocol file; met is true (at or under target) or false (over target or not
// done). The hands-off row (W030) only appears when CPR was under way with the pads on.
import { KEY_TIME_TARGETS } from "../../protocols/northwood.js";
import { clockText } from "./review.js";

const firstAt = (events, pred) => {
  let best = null;
  for (const e of events ?? []) {
    if (!pred(e)) continue;
    const t = e.t ?? 0;
    if (best == null || t < best) best = t;
  }
  return best;
};

const SHOCK_IDS = new Set(["aedShock", "defib", "cardiovert"]);

export const KEY_TIME_ROWS = [
  { id: "firstBreath", name: "First breath", at: (events) => firstAt(events, (e) => e.kind === "bvm") },
  { id: "naloxone", name: "Naloxone given", at: (events) => firstAt(events, (e) => e.kind === "dose" && /naloxone/i.test(e.id ?? "")) },
  { id: "firstShock", name: "First shock", at: (events) => firstAt(events, (e) => (e.kind === "dose" && SHOCK_IDS.has(e.id)) || (e.kind === "procedure" && e.id === "shock")) },
  { id: "twelveLead", name: "12-lead taken", at: (events) => firstAt(events, (e) => e.kind === "finding" && e.what === "ecg12") },
  { id: "sceneTime", name: "Scene time", at: (events, o) => (o.arrivedAt != null && o.leftAt != null ? Math.max(0, o.leftAt - o.arrivedAt) : null) },
  { id: "handsOff", name: "Hands off chest", at: (events, o) => (o.handsOffS == null ? null : Math.max(0, o.handsOffS)), optional: true },
];

/**
 * One row per key time that has a target in the protocol file. `arrivedAt` and `leftAt` are on
 * the call's clock (scene time is leftAt - arrivedAt). `handsOffS` is the CPR readout's total
 * hands-off seconds, or null when compressions never ran with the pads on.
 */
export function keyTimeRows({ events = [], arrivedAt = null, leftAt = null, handsOffS = null, targets = KEY_TIME_TARGETS } = {}) {
  const o = { arrivedAt, leftAt, handsOffS };
  const rows = [];
  for (const r of KEY_TIME_ROWS) {
    const target = targets[r.id];
    if (target == null) continue;
    const time = r.at(events, o);
    if (time == null && r.optional) continue;
    rows.push({ id: r.id, name: r.name, time, target, met: time != null && time <= target });
  }
  return rows;
}

/** The rows as plain text: name, your time, target, and whether you met it. */
export function keyTimeText(rows = []) {
  if (!rows.length) return "No key times on this call.";
  const head = `${"Name".padEnd(16)} ${"Your time".padEnd(9)} ${"Target".padEnd(13)} Result`;
  const lines = rows.map((r) => {
    const your = r.time == null ? "not done" : clockText(r.time);
    return `${r.name.padEnd(16)} ${your.padEnd(9)} ${`target ${clockText(r.target)}`.padEnd(13)} ${r.met ? "met" : "missed"}`;
  });
  return [head, ...lines].join("\n");
}
