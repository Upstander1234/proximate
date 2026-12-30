// verifyCaseSearch.mjs: Medical Education Mode's case search (src/sim3d/call/caseSearch.js),
// both the pure rules and the real case list in src/data/scenarios.js (content data; its only
// import is src/nitroCause.js, so no protected engine path is reached).
//   node src/scripts/verifyCaseSearch.mjs
import { SCEN } from "../data/scenarios.js";
import { splitWords, caseSearchText, caseMatches, ALIASES } from "../sim3d/call/caseSearch.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };
const eq = (name, got, want) => check(name, got === want, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// Word splitting: camelCase keys and ids both become words.
eq("camelCase key splits at the capital", splitWords("rocuroniumOverdose").join(" "), "rocuronium overdose");
eq("a word followed by a capital run splits", splitWords("opioidOD").join(" "), "opioid od");
eq("an id keeps its number", splitWords("TOX-001").join(" "), "tox 001");
eq("punctuation is dropped", splitWords("Male, 20s. Unresponsive, shallow breathing.").join(" "), "male 20s unresponsive shallow breathing");
eq("empty input has no words", splitWords("").length + splitWords(null).length + splitWords(undefined).length, 0);
eq("the OD alias is two-way", `${ALIASES.od.includes("overdose")}/${ALIASES.overdose.includes("od")}`, "true/true");

// The search text includes every field a player may type.
const text = caseSearchText({ key: "rocuroniumOverdose", title: "Male, 34. Given the wrong injection, not breathing, wide awake.",
  id: "TOX-001", condition: "opioidOD", system: "Toxicology" });
for (const word of ["rocuronium", "overdose", "male", "34", "tox", "001", "opioid", "od", "toxicology"]) {
  check(`search text contains "${word}"`, splitWords(text).includes(word));
}
check("empty query matches", caseMatches("", text) && caseMatches("   ", text));
check("query is case-insensitive", caseMatches("OVERDOSE", text));
check("a prefix of a word matches", caseMatches("over", text) && caseMatches("rocur", text));
check("every query word is required", caseMatches("rocuronium overdose", text));
check("an unrelated word in the query rejects the case", !caseMatches("overdose seizure", text));
check("a word that starts no word of the case rejects it", !caseMatches("pupils", text));
check("nonsense rejects the case", !caseMatches("zzzzzz", text));
check("a condition key is found by its name", caseMatches("opioid", text));
check("OD is found by overdose and overdose by OD", caseMatches("overdose", text) && caseMatches("od", text));
check("an id is found with or without its dash", caseMatches("tox-001", text) && caseMatches("tox 001", text));
check("a similar case does not match the wrong word", !caseMatches("diltiazem", text));

// The real case list: the bug was that "overdose" gave a blank list because no title says it.
const CASES = Object.keys(SCEN).filter((k) => k !== "baseline");
const textOf = (k) => caseSearchText({ key: k, title: SCEN[k].title, id: SCEN[k].id, condition: SCEN[k].condition });
const hits = (q) => CASES.filter((k) => caseMatches(q, textOf(k)));
eq("the case list has the 187 written cases", CASES.length, 187);
eq("no case title says the word overdose (the old search was blank)", CASES.filter((k) => /\boverdose\b/i.test(SCEN[k].title)).length, 0);
const odHits = hits("overdose");
check("searching overdose finds cases", odHits.length >= 9, `found ${odHits.length}`);
for (const k of ["rocuroniumOverdose", "diltiazemOverdose", "metoprololOverdose", "atropineOverdose", "lidocaineOverdose",
  "tricyclicOverdose", "amiodaroneOverdose", "norepinephrineOverdose", "ironOverdose"]) {
  check(`overdose finds ${k}`, odHits.includes(k));
}
check("overdose also finds the first opioid overdose (by its condition key and OD alias)", odHits.includes("od"), odHits.join(","));
check("the baseline test patient is not a case", !odHits.includes("baseline"));
check("an empty query returns every case", hits("").length === CASES.length);
check("searching opioid finds the opioid overdose", hits("opioid").includes("od"));
check("searching an id finds that case", hits("OD-003").includes("od") && hits("od-003").includes("od"));
check("searching a symptom finds the opioid call", hits("pinpoint pupils").includes("od"));
check("searching chest pain finds cases", hits("chest pain").length > 0);
check("two words narrow the search", hits("iron overdose").includes("ironOverdose") && hits("iron overdose").length < odHits.length);
check("a nonsense query finds nothing", hits("zzzzzz").length === 0);
check("results are stable across calls", hits("overdose").join(",") === odHits.join(","));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
