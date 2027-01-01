// verifyVoiceQuality.mjs: voices that sound breathless, slurred, hoarse, faint or weak from what
// the call already knows. The words stay the words and no condition is inferred. Pure Node checks
// plus source checks for the speaker and call wiring. No physiology is imported.
// Run: node src/scripts/verifyVoiceQuality.mjs
import { readFileSync } from "node:fs";
import {
  BREATHLESS_RR, BREATHLESS_SPO2, WEAK_SBP, AIRWAY_FLUID, VOICE_QUALITIES,
  voiceQualities, voiceMannerFor, voiceQualityNote,
} from "../sim3d/call/voiceQuality.js";
import { chunks, spokenPart } from "../dialogue/voice/lines.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

// ---- flags come from existing call state --------------------------------------------------------
const quiet = voiceQualities({ vitals: { _cons: "awake", rr: 14, spo2: 98, sbp: 120 }, signs: { cons: "awake" } });
ok("a calm person has no voice quality", Object.keys(quiet).length === 0 && voiceQualityNote({}) === "");
ok("fast breathing or low oxygen makes the voice breathless",
  voiceQualities({ vitals: { _cons: "awake", rr: BREATHLESS_RR } }).breathless
  && voiceQualities({ vitals: { _cons: "awake", spo2: BREATHLESS_SPO2 - 1 } }).breathless
  && !voiceQualities({ vitals: { _cons: "awake", spo2: BREATHLESS_SPO2 } }).breathless);
ok("a confused state makes the voice slurred",
  voiceQualities({ vitals: { _cons: "confused" } }).slurred
  && voiceQualities({ signs: { cons: "confused" } }).slurred && !voiceQualities({ vitals: { _cons: "awake" } }).slurred);
ok("a drowsy state makes the voice faint",
  voiceQualities({ vitals: { _cons: "drowsy" } }).faint && !voiceQualities({ vitals: { _cons: "awake" } }).faint);
ok("visible airway fluid or gurgling makes the voice hoarse",
  voiceQualities({ patient: { airwayFluid: AIRWAY_FLUID } }).hoarse
  && voiceQualities({ signs: { noise: "gurgle" } }).hoarse && !voiceQualities({ patient: { airwayFluid: 0 } }).hoarse);
ok("a low systolic pressure makes the voice weak",
  voiceQualities({ vitals: { sbp: WEAK_SBP - 1 } }).weak && voiceQualities({ vitals: { sys: WEAK_SBP - 1 } }).weak
  && !voiceQualities({ vitals: { sbp: WEAK_SBP } }).weak);
ok("all five qualities are named for checks", VOICE_QUALITIES.join(",") === "breathless,slurred,hoarse,faint,weak");
ok("a note says the quality and never a reading or diagnosis",
  voiceQualityNote({ vitals: { _cons: "confused", rr: 30 } }).includes("slurred")
  && !/\d|mmhg|spo2|bp|diagnos/i.test(voiceQualityNote({ vitals: { _cons: "confused", rr: 30 } })));

// ---- manner changes delivery only ---------------------------------------------------------------
const mSlur = voiceMannerFor({ vitals: { _cons: "confused" } });
const mFaint = voiceMannerFor({ vitals: { _cons: "drowsy" } });
const mWeak = voiceMannerFor({ vitals: { sbp: 84 } });
const mBreath = voiceMannerFor({ vitals: { _cons: "awake", rr: 30 } });
const mHoarse = voiceMannerFor({ patient: { airwayFluid: 0.6 } });
ok("each quality sets its own delivery",
  mSlur.slurred && mSlur.rate < 1 && mFaint.faint && mFaint.rate < 1
  && mWeak.weak && mWeak.volume < 1 && mBreath.breathless && mBreath.rate < 1
  && mHoarse.hoarse && mHoarse.rate < 1);
ok("the manner lists the active qualities for checks", mSlur.qualities.includes("slurred"));
const line = 'PATIENT: "I feel short of breath."';
const said = spokenPart(line);
ok("the words are unchanged by the voice quality", said === "I feel short of breath."
  && truthfulLine(said, {}).ok);

// ---- phrase breaks and speaker shaping ----------------------------------------------------------
const sentence = "I took my pills, then I sat down. It got worse.";
ok("an ordinary voice keeps whole sentences", chunks(sentence).length === 2);
ok("breathless, slurred, faint and weak voices break at commas",
  ["breathless", "slurred", "faint", "weak"].every((k) => chunks(sentence, { [k]: true }).length === 3));
const speaker = read("../dialogue/voice/speaker.js"), lines = read("../dialogue/voice/lines.js");
ok("the speaker applies a lowpass filter for hoarse, slurred or faint speech",
  speaker.includes("createBiquadFilter") && speaker.includes('tone.type = "lowpass"')
  && speaker.includes("manner.hoarse || manner.slurred || manner.faint"));
ok("the speaker lowers gain and rate and leaves gaps from the manner",
  speaker.includes("const air = manner.faint ? 0.5") && speaker.includes("gain * air")
  && speaker.includes("manner.rate") && speaker.includes("const gap = manner.breathless ? GAP_S")
  && speaker.includes("manner.slurred || manner.faint || manner.weak"));
ok("line chunking accepts the new flags without changing ordinary calls", /export function chunks\(text, \{ breathless = false, slurred = false, faint = false, weak = false, phraseWords = 0 \}/.test(lines));

// ---- wired to existing call state, fact guard, no physiology ------------------------------------
const talk = read("../sim3d/call/talkVoice.js"), module = read("../sim3d/call/voiceQuality.js");
ok("the voice reads only existing call state and applies to the patient only",
  talk.includes("voiceMannerFor({ vitals: runtime.vitals, signs: runtime.pres?.signs, patient: runtime.patient })")
  && talk.includes("toBystander ? {} : voiceMannerFor") && talk.includes("voiceQuality: () => voiceMannerFor"));
ok("the voice quality is merged after other patient manner so the call state wins",
  talk.indexOf("...(tone ?? {}), ...(h.manner ?? {}), ...quality") > talk.indexOf("...(tone ?? {})")
  && talk.indexOf("...(toneManner.patient ?? {}), ...quality") > 0);
ok("the voice quality module imports no physiology and writes no patient state",
  !/physiolog|from\s+["'][^"']*physio/i.test(module) && !/\.(vitals|findings|patient)\s*[.\[][^)]*=[^=]/.test(module));
ok("the fact guard still checks every spoken line", talk.includes("truthfulLine(rawText, guardCtx)"));
const features = read("../../FEATURES.md"), wishlist = read("../../WISHLIST.md");
ok("FEATURES.md records voice quality and WISHLIST.md drops its line",
  features.includes("verifyVoiceQuality") && !wishlist.includes("Voices that sound breathless, slurred, hoarse or faint."));
ok("the player-facing lines checked here have no dash", noDash(said) && noDash(voiceQualityNote({ vitals: { _cons: "confused" } })));

console.log(`verifyVoiceQuality: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
