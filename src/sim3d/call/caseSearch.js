// caseSearch.js: how Medical Education Mode's search matches a written case. Plain text in,
// plain true or false out, so the rule can be checked in Node without loading the scenario
// data (src/scripts/verifyCaseSearch.mjs).
//
// A query matches a case when every word typed is the start of a word in the case's search
// text: its title, id, body system, condition key and scenario key. Keys are split at their
// capital letters, so "rocuroniumOverdose" is found by "overdose" and "opioidOD" by "opioid".
// A few short forms match their full word in both directions (OD and overdose).

/** Lower-case words from text, with camelCase keys split: "opioidOD" -> ["opioid", "od"]. */
export function splitWords(text) {
  return String(text ?? "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Query word -> the other words that mean the same thing for a search. Both directions apply. */
export const ALIASES = {
  od: ["overdose"],
  overdose: ["od"],
};

/** Everything a case can be found by, as one lower-case text of words. */
export function caseSearchText({ key = "", title = "", id = "", condition = "", system = "", extra = "" } = {}) {
  const words = new Set(splitWords([key, title, id, condition, system, extra].filter(Boolean).join(" ")));
  for (const w of [...words]) for (const alias of ALIASES[w] ?? []) for (const a of splitWords(alias)) words.add(a);
  return [...words].join(" ");
}

/** True when every query word starts a word of the case's search text (or an alias of it). */
export function caseMatches(query, haystack) {
  const words = splitWords(query);
  if (!words.length) return true;
  const have = [...new Set(splitWords(haystack))];
  return words.every((word) => {
    const want = [word, ...(ALIASES[word] ?? []).flatMap(splitWords)];
    return want.some((w) => have.some((t) => t.startsWith(w)));
  });
}
