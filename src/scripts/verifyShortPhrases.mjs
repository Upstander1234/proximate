// verifyShortPhrases.mjs: short phrases between breaths when short of breath, longer as the
// patient improves. Uses the existing call state and voice rules; no physiology is imported.
// Run: node src/scripts/verifyShortPhrases.mjs
import { readFileSync } from "node:fs";
import {
  BREATHLESS_RR, BREATHLESS_SPO2, BREATHLESS_SEVERE_RR, BREATHLESS_SEVERE_SPO2,
  voiceQualities, voiceMannerFor, breathPhraseWords,
} from "../sim3d/call/voiceQuality.js";
import { chunks, spokenPart } from "../dialogue/voice/lines.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

const heavy = { vitals: { _cons: "awake", rr: BREATHLESS_SEVERE_RR, spo2: 92 }, signs: { cons: "awake" } };
const moderate = { vitals: { _cons: "awake", rr: BREATHLESS_RR, spo2: 92 }, signs: { cons: "awake" } };
const better = { vitals: { _cons: "awake", rr: 22, spo2: 96 }, signs: { cons: "awake" } };

ok("the short-phrase cut reuses the existing breathless rules",
  BREATHLESS_RR === 28 && BREATHLESS_SPO2 === 90 && BREATHLESS_SEVERE_RR > BREATHLESS_RR && BREATHLESS_SEVERE_SPO2 < BREATHLESS_SPO2);
ok("working very hard to breathe allows two words", breathPhraseWords(heavy) === 2);
ok("working hard to breathe allows three words", breathPhraseWords(moderate) === 3);
ok("breathing better removes the word cap", breathPhraseWords(better) === 0);
ok("only existing breathless state sets a phrase cap", breathPhraseWords({ vitals: { _cons: "awake", rr: 14, spo2: 98 } }) === 0
  && breathPhraseWords({ vitals: { _cons: "awake", spo2: BREATHLESS_SPO2 - 1 } }) > 0);
ok("the manner carries the cap for the speaker", voiceMannerFor(heavy).phraseWords === 2
  && voiceMannerFor(moderate).phraseWords === 3 && voiceMannerFor(better).phraseWords === 0
  && voiceMannerFor(heavy).breathless === true);
const line = "I took my pills, then I sat down and waited for you.";
ok("a full voice keeps the sentence whole", chunks(line).length === 1);
ok("a breathless voice uses two-word phrases when very short of breath",
  chunks(line, voiceMannerFor(heavy)).every((p) => p.replace(/[.,;!?]/g, "").split(/\s+/).filter(Boolean).length <= 2));
ok("a breathless voice uses three-word phrases when working hard",
  chunks(line, voiceMannerFor(moderate)).every((p) => p.replace(/[.,;!?]/g, "").split(/\s+/).filter(Boolean).length <= 3));
ok("as they improve the same answer gets longer", chunks(line, voiceMannerFor(better)).length < chunks(line, voiceMannerFor(moderate)).length
  && chunks(line, voiceMannerFor(moderate)).length < chunks(line, voiceMannerFor(heavy)).length);
ok("the words themselves are unchanged", chunks(line, { breathless: true, phraseWords: 2 }).join(" ") === line
  && spokenPart('PATIENT: "I feel short of breath."') === "I feel short of breath.");
ok("the speaker pauses between breathless phrases and reads the same manner", read("../dialogue/voice/speaker.js").includes("const gap = manner.breathless ? GAP_S")
  && read("../dialogue/voice/speaker.js").includes("chunks(text, manner)"));
ok("the call still feeds the existing readings to voiceMannerFor", read("../sim3d/call/talkVoice.js").includes("voiceMannerFor({ vitals: runtime.vitals, signs: runtime.pres?.signs, patient: runtime.patient })"));
ok("no physiology is imported and no reading is changed", !/physiolog|from\s+["'][^"']*physio/i.test(read("../sim3d/call/voiceQuality.js"))
  && !/\.(vitals|rr|spo2)\s*[.\[][^)]*=[^=]/.test(read("../sim3d/call/voiceQuality.js")));

console.log(`verifyShortPhrases: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
