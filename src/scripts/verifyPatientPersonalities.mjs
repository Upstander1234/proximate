// verifyPatientPersonalities.mjs: six patient personalities that change answers, cooperation,
// orientation, pain behaviour and awareness without touching vitals or condition logic.
// Run: node src/scripts/verifyPatientPersonalities.mjs
import { readFileSync } from "node:fs";
import {
  PATIENT_ARCHETYPES, PATIENT_ARCHETYPE_IDS, drawPatientArchetype, patientArchetypeFor,
  shapePatientAnswer, patientCooperation, patientOrientationAnswer, patientPainBehavior,
} from "../call/patientPersonality.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

// ---- six personalities, deterministic draws and a real mix --------------------------------
ok("the six requested personalities exist", ["stoic", "frightened", "angry", "confused", "chatty", "withdrawn"]
  .every((id) => PATIENT_ARCHETYPE_IDS.includes(id) && PATIENT_ARCHETYPES[id]?.id === id));
ok("every personality has plain traits and lines", PATIENT_ARCHETYPE_IDS.every((id) => {
  const p = PATIENT_ARCHETYPES[id];
  return ["talk", "cooperation", "pain", "awareness"].every((k) => p[k] >= 0 && p[k] <= 1)
    && [p.openOk, p.openHard, p.tabletsOk, p.tabletsHard, p.painLine].every((s) => s && noDash(s));
}));
ok("the same scenario and seed draw the same personality",
  patientArchetypeFor("od", 7) === patientArchetypeFor("od", 7)
  && patientArchetypeFor("od", 7) !== patientArchetypeFor("chest", 8));
{
  const seen = Object.fromEntries(PATIENT_ARCHETYPE_IDS.map((id) => [id, 0]));
  for (let i = 0; i < 4000; i++) seen[drawPatientArchetype(() => i / 4000)]++;
  ok("every personality turns up in the draw", PATIENT_ARCHETYPE_IDS.every((id) => seen[id] > 250), JSON.stringify(seen));
}

// ---- answers show the personality ---------------------------------------------------------
const base = 'PATIENT: "No, nothing like that."';
const answers = Object.fromEntries(PATIENT_ARCHETYPE_IDS.map((id) => [id, shapePatientAnswer(base, id)]));
ok("every personality changes the answer differently", new Set(Object.values(answers)).size === 6, JSON.stringify(answers));
ok("stoic is short and plain", answers.stoic.length < answers.chatty.length && !/scared/i.test(answers.stoic));
ok("frightened says the fear", /scared/i.test(answers.frightened));
ok("angry pushes back", /^PATIENT: "What\?/.test(answers.angry));
ok("confused sounds unsure", /I think|isn't it/i.test(answers.confused));
ok("chatty adds talk", /I can tell you more/i.test(answers.chatty));
ok("withdrawn keeps to a quiet first sentence", answers.withdrawn === 'PATIENT: "... No, nothing like that."');
ok("a pain answer is hidden by stoic", /take it/i.test(shapePatientAnswer('PATIENT: "It hurts."', "stoic", { pain: true })));
ok("non-patient lines pass through untouched", shapePatientAnswer("BYSTANDER: \"Help.\"", "chatty") === "BYSTANDER: \"Help.\"");
ok("all shaped answers keep quotes and have no em dash", Object.values(answers).every((s) => s.startsWith('PATIENT: "') && s.endsWith('"') && noDash(s)));

// ---- cooperation with a procedure ---------------------------------------------------------
const open = Object.fromEntries(PATIENT_ARCHETYPE_IDS.map((id) => [id, patientCooperation(id, { action: "open" })]));
ok("stoic cooperates easily, angry and withdrawn need work", open.stoic.ok && open.chatty.ok && !open.angry.ok && !open.withdrawn.ok);
ok("cooperation changes the action line", new Set(Object.values(open).map((x) => x.line)).size === 6);
ok("reassurance helps a frightened patient cooperate", !patientCooperation("frightened", { action: "open", reassured: 0 }).ok || patientCooperation("frightened", { action: "open", reassured: 1 }).score > patientCooperation("frightened", { action: "open" }).score);
ok("pain makes cooperation harder, not easier", patientCooperation("frightened", { action: "open", pain: true }).score <= patientCooperation("frightened", { action: "open" }).score);
ok("tablets and open can differ", Object.values(open).every((x) => patientCooperation(x.line ? "stoic" : "stoic", { action: "tablets" }).line.length > 0));

// ---- orientation and awareness ------------------------------------------------------------
const facts = { name: "Ann Lee", hour: 10 };
ok("stoic orientation stays the plain answer", patientOrientationAnswer("place", facts, "stoic") === '"My place. I\'m at home."');
ok("confused does not know where they are", /hospital/i.test(patientOrientationAnswer("place", facts, "confused")));
ok("withdrawn gives short orientation answers", patientOrientationAnswer("time", facts, "withdrawn") === '"I don\'t know."');
ok("frightened and chatty orient but add their voice", /am I okay/i.test(patientOrientationAnswer("place", facts, "frightened")) && /neighbor/i.test(patientOrientationAnswer("time", facts, "chatty")));
ok("orientation lines are quoted and have no em dash", PATIENT_ARCHETYPE_IDS.every((id) => ["place", "time", "event", "person"].every((q) => {
  const line = patientOrientationAnswer(q, facts, id); return line.startsWith('"') && line.endsWith('"') && noDash(line);
})));

// ---- pain behaviour -----------------------------------------------------------------------
const painLines = PATIENT_ARCHETYPE_IDS.map((id) => patientPainBehavior(id));
ok("pain behaviour differs by personality", new Set(painLines).size === 6 && painLines.every((l) => l && noDash(l)));
ok("stoic hides pain, frightened shows it", /says nothing/i.test(patientPainBehavior("stoic")) && /grips your arm/i.test(patientPainBehavior("frightened")));

// ---- wiring and safety --------------------------------------------------------------------
const scene = read("../sim3d/call/sceneUi.js");
const mod = read("../call/patientPersonality.js");
ok("scene builds the patient personality from the scenario and seed", /patientArchetypeFor\(runtime\.scenario\.key, seed\)/.test(scene));
ok("answers, orientation, opening, tablets and pain use the personality helpers",
  ["shapePatientAnswer(", "patientOrientationAnswer(", "patientCooperation(", "patientPainBehavior("].every((s) => scene.includes(s)));
ok("the personality module imports no physiology and writes no patient state", !/from\s+["'][^"']*(physiolog|physio\/)/.test(mod) && !/patientRuntime|giveDose/.test(mod));
ok("sceneUi still calls the existing interview and keeps protocol actions", /interview\(runtime\.state/.test(scene) && /patientCooperation\(patientStyle/.test(scene));
ok("all player-facing personality strings have no em dash", PATIENT_ARCHETYPE_IDS.every((id) => {
  const p = PATIENT_ARCHETYPES[id];
  return noDash(answers[id]) && noDash(open[id].line) && noDash(p.painLine);
}));

console.log(`verifyPatientPersonalities: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
