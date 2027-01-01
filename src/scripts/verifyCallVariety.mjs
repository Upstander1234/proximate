// verifyCallVariety.mjs: calls are built at dispatch from seeded parts and no two on a shift
// repeat. Pure data plus source checks; no protected physiology is imported or read.
import { readFileSync } from "node:fs";
import { buildCallRecipe, uniqueShiftSeeds, applyCallRecipe, storyShapes, seededPick,
  CALL_VARIETY_PARTS, CASE_SHAPES } from "../sim3d/call/callVariety.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

const a = buildCallRecipe("od", 42), b = buildCallRecipe("od", 42);
check("the same case and seed build the same recipe", JSON.stringify(a) === JSON.stringify(b));
check("the recipe has every dispatch part", !!a.place?.id && !!a.place?.label && a.patients?.count >= 1
  && a.patients.names.length === a.patients.count && a.bystander && Array.isArray(a.bystander.knows) && Array.isArray(a.bystander.does)
  && !!a.timeOfDay?.id && !!a.weather?.id && !!a.story?.id);
check("patients can be one or more", new Set(Array.from({ length: 200 }, (_, s) => buildCallRecipe("od", s).patients.count)).size === 2);
check("bystanders vary what they know and do", new Set(Array.from({ length: 80 }, (_, s) => buildCallRecipe("od", s).bystander.knows.join("|"))).size > 4
  && new Set(Array.from({ length: 80 }, (_, s) => buildCallRecipe("od", s).bystander.does.join("|"))).size > 4);
check("place, time and weather vary across seeds", new Set(Array.from({ length: 120 }, (_, s) => buildCallRecipe("od", s).place.id)).size >= 5
  && new Set(Array.from({ length: 120 }, (_, s) => buildCallRecipe("od", s).timeOfDay.id)).size >= 4
  && new Set(Array.from({ length: 120 }, (_, s) => buildCallRecipe("od", s).weather.id)).size >= 5);
check("a case code gives many different calls", new Set(Array.from({ length: 160 }, (_, s) => buildCallRecipe("od", s).key)).size > 100);
check("every case has several story shapes", ["od", "fbao", "chestPain", "respArrest", "seizure", "unknownCase"].every((k) => storyShapes(k).length >= 3));
check("story shape is picked per case code", new Set(Array.from({ length: 80 }, (_, s) => buildCallRecipe("fbao", s).story.id)).size === storyShapes("fbao").length
  && Array.isArray(CASE_SHAPES.od));
check("the shift seeds never repeat a recipe", (() => {
  const scen = ["od", "fbao", "chestPain", "od", "fbao", "chestPain", "benignFaint", "seizure", "od", "fbao", "chestPain", "astma"];
  const picks = uniqueShiftSeeds(scen, 19);
  return picks.length === scen.length && new Set(picks.map((p) => p.recipe.key)).size === scen.length;
})());
check("a shift recipe key is stable and seeded", uniqueShiftSeeds(["od", "fbao"], 7)[0].recipe.key === uniqueShiftSeeds(["od", "fbao"], 7)[0].recipe.key);
const staging = { bystander: { label: "friend", room: "hall" }, complaint: "x" };
const staged = applyCallRecipe(staging, a);
check("applying the recipe copies staging and adds only scene parts", staged !== staging && staging.variety === undefined
  && !!staged.variety.place.id && !!staged.variety.weather.id && Array.isArray(staged.bystander.knows) && staged.complaint === "x");
check("no Math.random in the variety module", !/Math\.random/.test(read("../sim3d/call/callVariety.js")));
check("no protected physiology in the variety module", !/from\s+["'][^"']*(physio\/|physiology|ecg\.js|twelveLead|data\/drugs|data\/procedures)/.test(read("../sim3d/call/callVariety.js")));
const scenario = read("../sim3d/call/scenario3d.js"), life = read("../sim3d/life/lifeWorld.js");
check("scenario3d builds and attaches the dispatch recipe", /buildCallRecipe/.test(scenario) && /applyCallRecipe/.test(scenario) && /variety: recipe/.test(scenario));
check("lifeWorld gives each shift page a unique seeded recipe and passes its case code", /uniqueShiftSeeds/.test(life)
  && /case: encodeCase\(p\.scen, picks\[i\]\.seed\)/.test(life) && /pending\.case \? \{ case: pending\.case \}/.test(life));
check("parts cover place, patients, bystander, time, weather and story", !!CALL_VARIETY_PARTS.PLACE_TYPES && !!CALL_VARIETY_PARTS.TIMES
  && !!CALL_VARIETY_PARTS.WEATHERS && !!CALL_VARIETY_PARTS.KNOWS && !!CALL_VARIETY_PARTS.DOES && typeof seededPick(1) === "function");

console.log(`verifyCallVariety: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
