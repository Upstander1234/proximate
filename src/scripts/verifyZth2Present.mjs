// Zero-To-Hero presentation regressions: hub chrome under a story scene, and the
// outdoor collapse firing during a storm or snow.
import { readFileSync } from "node:fs";
import { eventById } from "../campaign/storyEvents.js";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };

// The helper is imported dynamically so a tree without it still reports every other check.
const hubChromeVisible = await import("../campaign/hubLayout.js").then((m) => m.hubChromeVisible, () => null);
ok(!!hubChromeVisible, "campaign/hubLayout.js exports hubChromeVisible");
if (hubChromeVisible) {
  ok(hubChromeVisible(null) === true && hubChromeVisible(undefined) === true, "chrome visible with no scene");
  ok(hubChromeVisible({ id: "park_cpr_bystander" }) === false, "chrome hidden under a real event scene");
  ok(hubChromeVisible({ id: "no_such_event" }) === true, "chrome visible for an unknown event id");
}

// Source wiring: collect every `{hubChromeVisible(...) && ...}` JSX expression by brace matching.
const src = readFileSync(new URL("../campaign/LifeHub.jsx", import.meta.url), "utf8");
const gates = [];
for (const m of src.matchAll(/\{hubChromeVisible\((?:scene|shown)\) &&/g)) {
  let depth = 0, i = m.index;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) break;
  }
  gates.push(src.slice(m.index, i + 1));
}
const gated = (marker) => { ok(src.includes(marker), `marker present: ${marker}`); return gates.some((b) => b.includes(marker)); };
ok(gated("{here.name}"), "place panel is gated");
ok(gated("waiting.map("), "place panel story buttons are gated");
ok(gated("cats.map("), "category tabs are gated");
ok(gated("acts.map("), "activity grid is gated");
for (const keep of ['data-testid="hub-bar"', "<StoryScene g={g}", "<FirstAidCheck g={g}", "life.pendingCall &&"]) {
  ok(!gated(keep), `not gated: ${keep}`);
}

// The pickup-game collapse is outdoors.
const ev = eventById("park_cpr_bystander");
const g = (weather, { weatherDay = 20, day = 20, certs = ["firstaid"] } = {}) =>
  ({ life: { day, certs, economy: { weather, weatherDay } } });
for (const w of ["clear", "rain"]) ok(!!ev.when(g(w)), `collapse can fire in ${w}`);
for (const w of ["storm", "snow"]) ok(!ev.when(g(w)), `collapse cannot fire in ${w}`);
ok(!!ev.when(g("storm", { weatherDay: 19 })), "a stale storm does not block it");
ok(!ev.when(g("clear", { certs: [] })), "needs the First Aid card");
ok(!ev.when(g("clear", { day: 10, weatherDay: 10 })), "not before day 11");

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
