// customCase.js: a call made at the station's call board. A built case is the 2D game's "build your
// own" (data/customScenario.js) carried as one string, so it goes anywhere a scenario key goes.
import { SCEN } from "../../data/scenarios.js";
import { CONDITION_LIST, CONDITION_META, buildCustomScenario, clampBurn } from "../../data/customScenario.js";
import { CONDITION_TAXONOMY, TAXONOMY } from "../../data/conditionTaxonomy.js";

const PREFIX = "custom:";
export const GENDERS = ["female", "male", "other"];
export { clampBurn };
export const clampAge = (a) => Math.round(Math.max(1, Math.min(105, Number(a) || 40)));

export function customKey({ conditions, age = 40, gender = "female", burn }) {
  const area = conditions.includes("thermalBurn") ? `|${clampBurn(burn)}` : "";
  return `${PREFIX}${conditions.join("+")}|${clampAge(age)}|${GENDERS.includes(gender) ? gender : "female"}${area}`;
}

/** The builder's choices out of a key, or null for a written case (or a key naming no condition). */
export function customParams(key) {
  if (typeof key !== "string" || !key.startsWith(PREFIX)) return null;
  const [list, age, gender, burn] = key.slice(PREFIX.length).split("|");
  const conditions = list.split("+").filter((k) => CONDITION_META[k]);
  if (!conditions.length) return null;
  return { conditions, age: clampAge(age), gender: GENDERS.includes(gender) ? gender : "female",
    ...(conditions.includes("thermalBurn") && { burn: clampBurn(burn) }) };
}

export function scenarioFor(key) {
  const p = customParams(key);
  return p ? buildCustomScenario(p) : SCEN[key];
}

/** The picker's groups, in the 2D builder's order: emergent then chronic, by category, by name. */
export function conditionGroups() {
  return ["emergent", "chronic"].flatMap((tier) => TAXONOMY[tier].map((category) => ({
    tier, category,
    keys: CONDITION_LIST.filter((k) => CONDITION_TAXONOMY[k]?.tier === tier && CONDITION_TAXONOMY[k]?.category === category)
      .sort((a, b) => CONDITION_META[a].name.localeCompare(CONDITION_META[b].name)),
  }))).filter((g) => g.keys.length);
}

/** A random written call: "any", "medical" or "trauma". None already run until all of them have. */
export function drawCase(kind, done = new Set(), rng = Math.random) {
  const all = Object.keys(SCEN).filter((k) => k !== "baseline" && (kind === "any" || SCEN[k].cat === kind));
  const fresh = all.filter((k) => !done.has(k));
  const pool = fresh.length ? fresh : all;
  return pool[Math.floor(rng() * pool.length)];
}
