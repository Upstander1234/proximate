// verifyCallSources.mjs: W309 call sources for dispatch. Pure Node checks for the pendant, alarm
// company, care home nurse and clinic receptionist: different voices, what each can know, address
// and access details, and how the existing caller and generator are wired to them.
// Run: node src/scripts/verifyCallSources.mjs
import { readFileSync } from "node:fs";
import { CALL_SOURCES, sourceForCall, sourceDetails, sourceOpening, sourceWhat, sourceDoubt, sourceRelation, SOURCE_LINES }
  from "../dispatch/caller/sources.js";
import { words } from "../dispatch/caller/phrases.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

const truth = {
  kind: "fall", sex: "female", age: 82, name: "Rosa Diaz", conscious: false, breathing: "normal", bleeding: "none",
  history: ["high blood pressure"], meds: ["amlodipine"], allergy: "none",
  place: { address: "12 Oak Street", name: "Brook House", type: "house" }, clue: "",
};
const c = words(truth, "staff", "this woman");
const operator = { name: "Dana Reed" };

// ---- four sources, four voices, each with address and access details ---------------------------
const sources = ["pendant", "alarm", "careHome", "clinic"];
const seenOpenings = new Set();
for (const id of sources) {
  const cfg = CALL_SOURCES[id];
  ok(`${id} is a call source with its own label`, !!cfg && cfg.id === id && !!cfg.label && cfg.label !== CALL_SOURCES.person.label);
  const details = sourceDetails(id, truth, "verify:source:seed");
  ok(`${id} comes with address and access details`, details && details.address === truth.place.address
    && !!details.access?.kind && !!details.access?.text && /door|key safe|lobby|bell/i.test(details.access.text), JSON.stringify(details));
  const opening = sourceOpening(id, truth, c, operator, details);
  ok(`${id} opening gives the address and access`, opening.includes(truth.place.address) && (opening.includes(details.access.text) || opening.includes(details.access.code)), opening);
  ok(`${id} opening has no em dash or invented readings`, noDash(opening) && !/\d+\s*(mmhg|mg|bpm|%)/i.test(opening) && !/SpO2|blood pressure/i.test(opening));
  seenOpenings.add(opening);
}
ok("the four source openings all sound different", seenOpenings.size === sources.length, [...seenOpenings].join(" | "));
ok("a pendant activation is a recorded message with a keyholder",
  /recorded message/i.test(sourceOpening("pendant", truth, c, operator, sourceDetails("pendant", truth, "s")))
  && /keyholder/i.test(sourceOpening("pendant", truth, c, operator, sourceDetails("pendant", truth, "s"))));
ok("an alarm company reads its script and holds the key safe code",
  sourceDetails("alarm", truth, "s")?.access?.kind === "key safe"
  && /alarm company/i.test(sourceOpening("alarm", truth, c, operator, sourceDetails("alarm", truth, "s")))
  && sourceOpening("alarm", truth, c, operator, sourceDetails("alarm", truth, "s")).includes(sourceDetails("alarm", truth, "s").access.code)
  && sourceWhat("alarm", truth, c).includes("script"));
ok("a care home nurse knows the resident, a clinic receptionist is calling for a patient waiting",
  /nurse/i.test(sourceOpening("careHome", truth, c, operator, sourceDetails("careHome", truth, "s")))
  && /waiting in the room/i.test(sourceOpening("clinic", truth, c, operator, sourceDetails("clinic", truth, "s"))));
ok("care home and clinic access are locked lobby or night bell",
  ["careHome", "clinic"].every((id) => {
    const kinds = new Set(Array.from({ length: 20 }, (_, i) => sourceDetails(id, truth, `seed:${i}`)?.access?.kind));
    return [...kinds].every((k) => k === "locked lobby" || k === "night bell") && kinds.size >= 1;
  }));

// ---- what each source can know and what it is unsure about -------------------------------------
const know = (id, intent) => CALL_SOURCES[id].knows.includes(intent);
const unsure = (id, intent) => CALL_SOURCES[id].unsure.includes(intent);
ok("pendant knows its record and is unsure about live signs",
  know("pendant", "address") && know("pendant", "patientName") && know("pendant", "history") && know("pendant", "access")
  && unsure("pendant", "conscious") && unsure("pendant", "breathing") && unsure("pendant", "bleeding") && CALL_SOURCES.pendant.noVoice);
ok("alarm knows the account and access and is unsure about the patient",
  know("alarm", "address") && know("alarm", "patientName") && know("alarm", "access")
  && !know("alarm", "breathing") && !know("alarm", "age") && !know("alarm", "history") && CALL_SOURCES.alarm.noVoice);
ok("care home nurse knows the resident's record and is unsure about drugs",
  know("careHome", "patientName") && know("careHome", "age") && know("careHome", "history") && know("careHome", "meds")
  && know("careHome", "allergies") && know("careHome", "conscious") && unsure("careHome", "drugs") && !CALL_SOURCES.careHome.noVoice);
ok("clinic receptionist knows the waiting patient and is unsure about the clinical record",
  know("clinic", "patientName") && know("clinic", "age") && know("clinic", "access") && know("clinic", "conscious")
  && !know("clinic", "history") && !know("clinic", "meds") && !know("clinic", "allergies") && !CALL_SOURCES.clinic.noVoice);
for (const id of sources) {
  ok(`${id} has a plain line for what it is unsure about`, sourceDoubt(id, "history").length > 10 && noDash(sourceDoubt(id, "history")) && truthfulLine(sourceDoubt(id, "history"), {}).ok, sourceDoubt(id, "history"));
  ok(`${id} has a source line for itself`, sourceRelation(id).length > 10 && noDash(sourceRelation(id)));
}
ok("pendant and alarm cannot carry out instructions over the phone",
  CALL_SOURCES.pendant.noVoice && CALL_SOURCES.alarm.noVoice && !CALL_SOURCES.careHome.noVoice && !CALL_SOURCES.clinic.noVoice);
ok("source text passes the W073 fact guard and has no em dash",
  SOURCE_LINES.every((line) => truthfulLine(line, {}).ok && noDash(line))
  && sources.every((id) => noDash(sourceWhat(id, truth, c)) && noDash(sourceDoubt(id))));
ok("sources.js reads no physiology", !/from\s+["'][^"']*physiolog/i.test(read("../dispatch/caller/sources.js")));

// ---- where a source comes from: care homes and clinics always, some home calls -----------------
ok("care home calls come from the care home nurse", sourceForCall({ place: "careHome", scen: "fall", seed: "a" }) === "careHome");
ok("clinic calls come from the clinic receptionist", sourceForCall({ place: "clinic", scen: "fall", seed: "a" }) === "clinic");
ok("street and prank calls stay with an ordinary caller",
  sourceForCall({ place: "street", scen: "fall", seed: "a" }) === "person"
  && sourceForCall({ place: "home", scen: "prankCall", seed: "a" }) === "person");
const draws = Array.from({ length: 60 }, (_, i) => sourceForCall({ place: "home", scen: "fall", relation: "self", seed: `home:${i}` }));
ok("home calls draw pendant and alarm sources as well as people",
  draws.includes("pendant") && draws.includes("alarm") && draws.includes("person"));
ok("the same call draws the same source twice", sourceForCall({ place: "home", scen: "fall", seed: "same" }) === sourceForCall({ place: "home", scen: "fall", seed: "same" }));

// ---- wiring in the existing dispatch caller, profile and situation -----------------------------
const caller = read("../dispatch/caller/caller.js"), situation = read("../dispatch/generate/situation.js");
const profile = read("../dispatch/caller/profile.js"), index = read("../dispatch/caller/index.js");
ok("the caller engine uses a source's opening, knowledge and uncertainty",
  ["CALL_SOURCES", "sourceDetails", "sourceOpening", "sourceWhat", "sourceDoubt", "sourceRelation", "source.knows", "source.noVoice", "sourceAnswer", "access: sourceInfo.access.kind"].every((s) => caller.includes(s)));
ok("the caller engine reports address and access on the opening line",
  caller.includes("location: { text: place.address, id: place.id, exact: true }") && /access:\s*sourceInfo\.access\.kind/.test(caller) && caller.includes("Medical ${source.id === \"pendant\" ? \"alert pendant\" : \"alarm\"} activation."));
ok("the situation chooses a source and keeps its own relation and operator name",
  situation.includes("sourceForCall") && situation.includes("callerRelation") && situation.includes("...(source !== \"person\" ? { source } : {})"));
ok("the profile reads the source and its own knowledge share",
  profile.includes("CALL_SOURCES") && profile.includes("source = CALL_SOURCES[over.source]") && profile.includes("source === \"clinic\" ? \"friend\" : \"family\""));
ok("attachCaller passes the source from the situation into the caller profile",
  index.includes("if (s.caller?.source) profile.source = s.caller.source"));

console.log(`verifyCallSources: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
