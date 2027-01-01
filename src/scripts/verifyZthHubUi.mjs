// Hub and phone logic regressions from the 2026-12-14 Zero-To-Hero click-test.
import { ACTIVITIES, OPENING_DAY, displayDay, bedtime, blockedReason, newLife, packStatus } from "../campaign/life.js";
import { readFileSync } from "node:fs";
import { installedApps } from "../campaign/phoneApps.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
ok(displayDay(OPENING_DAY) === 1 && displayDay(OPENING_DAY + 13) === 14, "days count from 1");
ok([20, 23.7, 0, 4.9].every(bedtime) && ![5, 7, 13.3, 19.9].some(bedtime), "bedtime is the night");
const sleep = ACTIVITIES.find((a) => a.id === "sleep");
const at = (hour) => blockedReason(sleep, { money: 0, life: { ...newLife(), location: "home", hour } });
ok(at(23) === null, "can sleep at night");
ok(/nap/.test(at(13) || ""), "daytime offers a nap instead");
const labels = packStatus({ money: 100, level: "none", relationships: {}, life: newLife() }).map((c) => c.label);
for (const noise of [/residents/, /businesses open/, /^Week /, /Life satisfaction/, /(Honesty|Ambition|Loyalty|Altruism) 50/]) {
  ok(!labels.some((l) => noise.test(l)), `noise chip ${noise}`);
}
// A new phone has nothing for the home grid, so the screen has to say where apps come from.
const gridFor = (apps) => installedApps({ life: { digital: { apps } } }).filter((a) => !["phone", "messages", "settings", "store", "camera", "notes"].includes(a.id));
ok(gridFor([]).length === 0 && gridFor([{ id: "bank" }]).length === 1, "home grid empty only before a download");
ok(/gridApps\.length === 0 && <div[^\n]*App Store/.test(readFileSync(new URL("../campaign/PhoneUI.jsx", import.meta.url), "utf8")), "empty home grid points at the App Store");
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
