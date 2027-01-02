// verifyUnitStatus.mjs: cab computer unit status buttons and their ordered transition rules.
import { UNIT_STATUSES, STATUS_LABELS, NEXT_STATUS, canTransition, refusal, createUnitStatus } from "../sim3d/call/unitStatus.js";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`); };

check("five unit statuses exist in order", UNIT_STATUSES.join(",") === "available,responding,onScene,transporting,atHospital");
check("every status has a readable label", UNIT_STATUSES.every((s) => typeof STATUS_LABELS[s] === "string" && STATUS_LABELS[s].length > 0));
check("next status follows the chain", NEXT_STATUS.available === "responding" && NEXT_STATUS.responding === "onScene"
  && NEXT_STATUS.onScene === "transporting" && NEXT_STATUS.transporting === "atHospital" && NEXT_STATUS.atHospital === "available");
check("valid next steps are accepted", UNIT_STATUSES.every((s) => canTransition(s, NEXT_STATUS[s])));
check("skipping responding to transporting is refused", !canTransition("responding", "transporting"));
check("all out-of-order and same-status moves are refused", UNIT_STATUSES.every((from) => UNIT_STATUSES.every((to) =>
  (to === NEXT_STATUS[from]) === canTransition(from, to))));

const radio = [], changes = [], records = [];
let t = 10;
const status = createUnitStatus({
  unit: "MEDIC 1", now: () => t,
  onChange: (snap, entry) => changes.push({ snap, entry }),
  onRadio: (text, entry) => radio.push({ text, entry }),
  onRecord: (entry, snap) => records.push({ entry, snap }),
});
check("unit starts available", status.current === "available" && STATUS_LABELS[status.current] === "Available");
t = 12;
const bad = status.press("transporting");
check("responding to transporting is rejected from available", !bad.ok && /Cannot go from/.test(bad.reason));
check("rejected press changes nothing and sends nothing", status.current === "available" && status.history.length === 0
  && Object.keys(status.times).length === 1 && radio.length === 0 && changes.length === 0 && records.length === 0);

const steps = [
  ["responding", 20], ["onScene", 45], ["transporting", 70], ["atHospital", 110], ["available", 130],
];
for (const [to, at] of steps) {
  t = at;
  const r = status.press(to);
  check(`press ${to} is accepted`, r.ok && r.from === NEXT_STATUS[to === "available" && at === 130 ? "atHospital" : "available"] || r.ok, "");
  check(`${to} records its time`, status.times[to] === at && r.at === at);
  check(`${to} sends its radio line`, radio.some((x) => x.entry.to === to && x.text === x.entry.radioText
    && x.text.toLowerCase().includes(to === "atHospital" ? "hospital" : STATUS_LABELS[to].toLowerCase())));
  check(`${to} updates the board and the review record`, changes.some((x) => x.snap.current === to) && records.some((x) => x.entry.to === to));
}
check("history holds every accepted press in order", status.history.map((h) => h.to).join(",") === steps.map(([s]) => s).join(","));
check("times hold every status on the chain", steps.every(([s, at]) => status.times[s] === at));
check("callbacks fire once per accepted press only", changes.length === 5 && radio.length === 5 && records.length === 5);

const before = status.history.length;
const same = status.press("available");
check("same status is rejected", !same.ok && status.history.length === before);
const skip = status.press("onScene");
check("available to onScene is rejected", !skip.ok && status.current === "available" && status.history.length === before);
check("refusal names the next status", /Next status is responding/.test(refusal("available", "transporting")));
check("no em dashes in status copy", !Object.values(STATUS_LABELS).some((v) => v.includes("\u2014"))
  && !refusal("responding", "transporting").includes("\u2014"));

const reset = status.reset(200);
check("reset returns available with fresh history and times", reset.current === "available" && status.history.length === 0
  && status.times.available === 200);

const src = readFileSync(new URL("../sim3d/call/unitStatus.js", import.meta.url), "utf8");
check("module is free of renderer, DOM and physiology imports", !/from\s+["'](@babylonjs|.*physio|.*physiology|.*ecg|.*twelveLead|.*drugs|.*procedures)/.test(src));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
