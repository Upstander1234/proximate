// verifyLoadProgress.mjs: the loading screens' numbers and labels (src/sim3d/ui/loadProgress.js).
//   node src/scripts/verifyLoadProgress.mjs
import { BAR_CEILING, DEFAULT_EXPECTED_MS, SLOW_AFTER_MS, loadFraction, loadPercent, loadStatus, LOAD_LABELS } from "../sim3d/ui/loadProgress.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const eq = (name, got, want) => check(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const near = (name, got, want, tol) => check(name, Math.abs(got - want) <= tol, `got ${got}, want ${want} +- ${tol}`);

// The bar starts empty, only moves, and never reaches 1 on its own.
eq("no time elapsed is an empty bar", loadFraction(0), 0);
eq("negative time is an empty bar", loadFraction(-500), 0);
eq("not a number is an empty bar", loadFraction("soon"), 0);
eq("NaN is an empty bar", loadFraction(NaN), 0);
check("the ceiling is under 100 percent", BAR_CEILING > 0.9 && BAR_CEILING < 1);
check("the bar moves forward with time", loadFraction(200) < loadFraction(1000) && loadFraction(1000) < loadFraction(4000));
check("the bar is always under the ceiling",
  [1, 100, 1000, 4000, 60000, 1e9].every((t) => loadFraction(t) > 0 && loadFraction(t) <= BAR_CEILING));
near("at the expected time the bar is about 60 percent", loadFraction(DEFAULT_EXPECTED_MS, DEFAULT_EXPECTED_MS), BAR_CEILING * (1 - Math.exp(-1)), 1e-9);
check("a very long wait approaches the ceiling from below", loadFraction(1e9) > 0.949 && loadFraction(1e9) <= BAR_CEILING);
eq("a bad expected time falls back to the default", loadFraction(4000, 0), loadFraction(4000, DEFAULT_EXPECTED_MS));
eq("a negative expected time falls back to the default", loadFraction(4000, -1), loadFraction(4000, DEFAULT_EXPECTED_MS));
eq("a NaN expected time falls back to the default", loadFraction(4000, NaN), loadFraction(4000, DEFAULT_EXPECTED_MS));

// Whole percents: never 100 before the loaded screen arrives.
eq("zero time is 0 percent", loadPercent(0), 0);
check("percents are whole numbers", [0, 125, 999, 4000, 60000].every((t) => Number.isInteger(loadPercent(t))));
check("a percent is never 100 on its own", loadPercent(1e9) <= 99 && loadPercent(600000) <= 99);
check("a percent is never negative", loadPercent(-1) === 0);
near("at the expected time the percent is about 60", loadPercent(DEFAULT_EXPECTED_MS, DEFAULT_EXPECTED_MS), 60, 1);

// The status line.
{
  const s = loadStatus("Loading the menu", 12345);
  eq("the label is kept as given", s.label, "Loading the menu");
  eq("seconds waited are whole seconds", s.seconds, 12);
  eq("the fraction matches loadFraction", s.fraction, loadFraction(12345));
  eq("the percent matches loadPercent", s.percent, loadPercent(12345));
  eq("not slow before the slow mark", s.slow, false);
  eq("no note before the slow mark", s.note, "");
}
{
  const s = loadStatus("Loading the menu", SLOW_AFTER_MS);
  eq("slow at the slow mark", s.slow, true);
  check("the slow note says it is still loading", s.note.startsWith("Still loading."), s.note);
  eq("the slow note has no em dash", s.note.includes("\u2014"), false);
}
{
  const s = loadStatus("Loading the menu", SLOW_AFTER_MS - 1);
  eq("one millisecond before the slow mark is not slow", s.slow, false);
}
{
  const s = loadStatus(null, "later");
  eq("a missing label becomes empty text", s.label, "");
  eq("bad elapsed time becomes zero", s.seconds, 0);
  eq("bad elapsed time is an empty bar", s.percent, 0);
}
eq("zero elapsed time says 0 seconds", loadStatus("x", 0).seconds, 0);
eq("999 ms is still 0 seconds", loadStatus("x", 999).seconds, 0);
eq("1000 ms is 1 second", loadStatus("x", 1000).seconds, 1);

// The labels: every stage named, no duplicates, plain punctuation.
const labels = Object.values(LOAD_LABELS);
const keys = Object.keys(LOAD_LABELS);
check("every label is a non-empty string", labels.length > 0 && labels.every((l) => typeof l === "string" && l.trim().length > 0));
check("labels are unique", new Set(labels).size === labels.length);
check("labels have no em dash", labels.every((l) => !l.includes("\u2014")));
check("labels have no double spaces", labels.every((l) => !/\s{2,}/.test(l)));
for (const k of ["menu", "app2d", "study", "dispatch", "meded", "shift", "coop", "story", "character", "scene", "scope", "storyPick"]) {
  check(`label "${k}" exists`, keys.includes(k));
}
check("the menu label names the menu", LOAD_LABELS.menu.toLowerCase().includes("menu"));
check("the scene label says the call is being built", LOAD_LABELS.scene.toLowerCase().includes("call"));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
