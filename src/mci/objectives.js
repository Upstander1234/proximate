// objectives.js: what a mass casualty incident is working toward, and whether it got there.
// Each objective is one rule read from the shared incident state: met, open (still possible),
// missed, or not applicable. Thresholds are game settings [G], not clinical targets.
import { TAGS, isTag, rankOf, tagShort } from "./triage.js";
import { commandGaps, commandReady } from "./roles.js";
import { durationText } from "./format.js";

export const DEFAULT_TARGETS = {
  collectionS: 600, // [G] a casualty collection point set within 10 minutes of declaring the incident
  spreadFrom: 4,    // [G] from four casualties up, use two hospitals or more
  capacity: 4,      // [G] casualties one hospital takes before it is over capacity
};

const out = (id, text, status, detail) => ({ id, text, status, detail });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const countOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * The order casualties were loaded onto ambulances (aboardAt, then boundAt, then id) and every
 * pair loaded out of triage order: a lower-priority (or untagged) casualty before a higher one.
 */
export function priorityViolations(patients = []) {
  const loaded = patients
    .filter((c) => c.aboardAt != null || c.unit)
    .sort((a, b) => (a.aboardAt ?? Infinity) - (b.aboardAt ?? Infinity)
      || (a.boundAt ?? Infinity) - (b.boundAt ?? Infinity)
      || String(a.id).localeCompare(String(b.id)));
  const violations = [];
  // Loading a casualty nobody has tagged is out of order on its own.
  for (const c of loaded) if (!isTag(c.tag)) violations.push({ earlier: c.id, later: null, earlierTag: null, laterTag: null, untagged: true });
  for (let i = 0; i < loaded.length; i++) {
    for (let j = i + 1; j < loaded.length; j++) {
      if (!isTag(loaded[i].tag) || !isTag(loaded[j].tag)) continue;
      if (rankOf(loaded[i].tag) > rankOf(loaded[j].tag)) {
        violations.push({ earlier: loaded[i].id, later: loaded[j].id, earlierTag: loaded[i].tag, laterTag: loaded[j].tag, untagged: false });
      }
    }
  }
  return { loaded, violations };
}

/** One out-of-order load in words: "P1 was loaded before being tagged" or "minor1 (Minor) before imm1 (Immediate)". */
export function violationText(v) {
  if (v.untagged || !v.later) return `${v.earlier} was loaded before being tagged`;
  return `${v.earlier} (${tagShort(v.earlierTag)}) before ${v.later} (${tagShort(v.laterTag)})`;
}

const OBJ_TEXT = {
  collection: "Set a casualty collection point",
  triage: "Triage every casualty with a START tag",
  command: "Set up command with the triage, treatment and transport roles",
  priority: "Load the most urgent casualties first",
  spread: "Spread casualties across two hospitals or more",
  accounted: "Account for every casualty",
  family: "Resolve every missing person report",
};

/** Evaluate every objective. plan is the incident's MCI plan (incident domain "mci"), or null. */
export function evaluateObjectives({ now = 0, patients = [], plan = null, hospitals = [], targets = {} } = {}) {
  const T = { ...DEFAULT_TARGETS, ...targets };
  const declaredAt = plan?.declaredAt ?? 0;
  const demobilized = plan?.demobilizedAt != null;
  const elapsed = now - declaredAt;
  const out$ = [];
  const add = (id, status, detail) => out$.push(out(id, OBJ_TEXT[id], status, detail));

  // 1. A casualty collection point, set early enough to matter.
  const collection = plan?.areas?.collection ?? null;
  if (collection) add("collection", "met", `Set ${durationText(collection.at - declaredAt)} after declaring.`);
  else if (demobilized) add("collection", "missed", "Never set.");
  else if (elapsed > T.collectionS) add("collection", "missed", `Not set within ${durationText(T.collectionS)} of declaring.`);
  else add("collection", "open", "Not set yet.");

  // 2. Every casualty tagged with a START category.
  const untagged = patients.filter((c) => !isTag(c.tag)).length;
  if (!patients.length) add("triage", demobilized ? "missed" : "open", demobilized ? "No casualties were tracked." : "No casualties added yet.");
  else if (!untagged) add("triage", "met", `All ${countOf(patients.length, "casualty", "casualties")} tagged.`);
  else if (demobilized) add("triage", "missed", `${untagged} of ${patients.length} not tagged.`);
  else add("triage", "open", `${untagged} of ${patients.length} not tagged yet.`);

  // 3. Command: an incident commander (or two agencies in unified command) and the medical roles.
  const gaps = commandGaps(plan);
  if (commandReady(plan)) add("command", "met", plan.command === "unified" ? `Unified command with ${plan.agencies.length} agencies.` : "Single command with the medical roles filled.");
  else if (demobilized) add("command", "missed", `Missing: ${gaps.join(", ")}.`);
  else add("command", "open", `Missing: ${gaps.join(", ")}.`);

  // 4. The sickest go first: no casualty loaded ahead of a higher-priority one.
  const { loaded, violations } = priorityViolations(patients);
  if (violations.length) {
    add("priority", "missed", `${plural(violations.length, "load")} out of order: ${violationText(violations[0])}.`);
  } else if (loaded.length) add("priority", "met", `${countOf(loaded.length, "casualty", "casualties")} loaded in triage order.`);
  else add("priority", demobilized ? "na" : "open", demobilized ? "No casualties were transported." : "Nobody loaded yet.");

  // 5. Hospital spread: from spreadFrom casualties up, two hospitals or more.
  const receiving = new Set(patients.filter((c) => c.hospital).map((c) => c.hospital));
  const openHospitals = new Set(hospitals.filter((h) => h.kind !== "psychiatric" && !h.designations?.psychiatric).map((h) => h.id));
  const pending = patients.filter((c) => !c.delivered && !c.hospital && isTag(c.tag) && TAGS[c.tag].transportable).length;
  if (patients.length < T.spreadFrom) add("spread", "na", `Fewer than ${T.spreadFrom} casualties: one hospital is enough.`);
  else if (openHospitals.size < 2) add("spread", "na", "Fewer than two hospitals are available.");
  else if (receiving.size >= 2) add("spread", "met", `${receiving.size} hospitals receiving casualties.`);
  else if (demobilized || !pending) add("spread", "missed", receiving.size ? "All transported casualties went to one hospital." : "No casualty was sent to a hospital.");
  else add("spread", "open", `${receiving.size} hospital receiving so far; ${pending} still to be assigned.`);

  // 6. Every casualty accounted for: delivered, or tagged expectant and left on scene.
  const accounted = patients.filter((c) => c.delivered || (c.tag === "expectant" && !c.unit)).length;
  const expectant = patients.filter((c) => c.tag === "expectant" && !c.unit).length;
  const delivered = patients.filter((c) => c.delivered).length;
  if (patients.length && accounted === patients.length) add("accounted", "met", `All ${patients.length} accounted for: ${delivered} delivered, ${expectant} expectant.`);
  else if (demobilized) add("accounted", "missed", `${patients.length - accounted} of ${patients.length} not accounted for.`);
  else if (!patients.length) add("accounted", "open", "No casualties added yet.");
  else add("accounted", "open", `${accounted} of ${patients.length} accounted for.`);

  // 7. Family reunification: every missing person report resolved (found safe or reunited).
  const missing = Object.values(plan?.missing ?? {});
  const stillMissing = missing.filter((m) => m.status === "missing").length;
  const reunified = missing.filter((m) => m.status === "reunified").length;
  if (!missing.length) add("family", "na", "No missing person reports.");
  else if (!stillMissing) add("family", "met", `${plural(missing.length, "report")} resolved: ${reunified} reunified, ${missing.length - reunified} found safe.`);
  else if (demobilized) add("family", "missed", `${stillMissing} of ${missing.length} missing person reports unresolved.`);
  else add("family", "open", `${stillMissing} of ${missing.length} missing person reports open.`);

  return out$;
}
