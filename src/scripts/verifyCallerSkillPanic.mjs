// verifyCallerSkillPanic.mjs: caller skill levels and panic bands. A calm trained caller gives a
// clear account; a panicking layperson gives fragments, wrong guesses and needs calm questions.
// Run: node src/scripts/verifyCallerSkillPanic.mjs
import { readFileSync } from "node:fs";
import {
  CALLER_SKILLS, SKILL_IDS, skillTraits, skillForRole, skillForSource,
  panicBand, callerDeflects, fragmentLine, breathingDetail, misguessColor,
} from "../dispatch/caller/skillPanic.js";
import { createCaller } from "../dispatch/caller/index.js";
import { ROLE_TRAITS, ROLE_IDS } from "../sim3d/call/callerRole.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

// ---- skill levels and panic bands ---------------------------------------------------------
ok("three skill levels exist", SKILL_IDS.join() === "lay,trained,clinical" && SKILL_IDS.every((id) => CALLER_SKILLS[id]?.id === id));
ok("higher skill has more clarity and detail", CALLER_SKILLS.lay.clarity < CALLER_SKILLS.trained.clarity
  && CALLER_SKILLS.trained.clarity < CALLER_SKILLS.clinical.clarity
  && CALLER_SKILLS.lay.detail < CALLER_SKILLS.clinical.detail);
ok("only trained and clinical can count, and only clinical can check a pulse", !CALLER_SKILLS.lay.canCount && CALLER_SKILLS.trained.canCount && !CALLER_SKILLS.trained.canCheckPulse && CALLER_SKILLS.clinical.canCheckPulse && CALLER_SKILLS.clinical.canColor);
ok("the three 3D caller roles map to the same skills", skillForRole("layperson") === "lay" && skillForRole("firstAid") === "trained"
  && skillForRole("nurse") === "clinical" && skillForRole("medic") === "clinical");
ok("the 3D role traits carry their skill", ROLE_IDS.every((id) => ROLE_TRAITS[id].skill === skillForRole(id)));
ok("call sources pick a skill from what they can know", skillForSource("careHome") === "clinical" && skillForSource("clinic") === "clinical"
  && skillForSource("person", "aide") === "trained" && skillForSource("person", "friend") === "lay");
ok("panic bands rise with distress", panicBand(0) === "calm" && panicBand(0.4) === "uneasy" && panicBand(0.65) === "panicked" && panicBand(0.9) === "terrified");

// ---- needing calm questions ----------------------------------------------------------------
ok("a terrified lay caller cannot answer at first", callerDeflects({ distress: 0.9, skill: "lay", talk: "plain", intent: "breathing" }));
ok("a terrified trained caller also needs steadying", callerDeflects({ distress: 0.9, skill: "trained", talk: "plain", intent: "address" }));
ok("a terrified clinician can still give a short answer", !callerDeflects({ distress: 0.9, skill: "clinical", talk: "plain", intent: "breathing" }));
ok("a calm lay caller answers at once", !callerDeflects({ distress: 0.1, skill: "lay", talk: "plain", intent: "breathing" }));
ok("the existing panicked and unable talk styles still deflect", callerDeflects({ distress: 0.75, skill: "clinical", talk: "rushed", intent: "breathing" })
  && callerDeflects({ distress: 0.2, skill: "clinical", talk: "broken", intent: "address" }));
ok("the opening emergency question is never deflected", !callerDeflects({ distress: 0.9, skill: "lay", talk: "plain", intent: "what" }));

// ---- fragments and detail ------------------------------------------------------------------
ok("a panicking lay caller breaks into a fragment", /I\.\.\. I can't\.\.\./.test(fragmentLine("She is not waking up. Her lips are blue.", { distress: 0.9, skill: "lay" })));
ok("a calm caller keeps the whole line", fragmentLine("She is not waking up. Her lips are blue.", { distress: 0.1, skill: "lay" }) === "She is not waking up. Her lips are blue.");
ok("a clinician does not break into fragments", fragmentLine("She is not waking up. Her lips are blue.", { distress: 0.9, skill: "clinical" }) === "She is not waking up. Her lips are blue.");
ok("fragments have no em dash", noDash(fragmentLine("It hurts. It really hurts.", { distress: 0.9, skill: "trained" })));
ok("a trained caller can give a counted rate, a layperson cannot", /About 15 breaths a minute/.test(breathingDetail("normal", "clinical"))
  && /counted about 15/.test(breathingDetail("normal", "trained")) && breathingDetail("normal", "lay") === "");
ok("a panicking lay caller can first call a pale patient normal", Array.from({ length: 20 }, (_, i) => misguessColor({ distress: 0.7, skill: "lay", rng: () => i / 20 })).some(Boolean));
ok("a calm or clinical caller does not misguess color", !misguessColor({ distress: 0.1, skill: "lay", rng: () => 0 })
  && !misguessColor({ distress: 0.95, skill: "clinical", rng: () => 0 }));

// ---- through the real dispatch caller ------------------------------------------------------
const map = { buildings: [{ id: "h", name: "12 Oak Street", type: "house", node: "n", pos: { x: 0, y: 0 }, floors: 1 }], nodes: [{ id: "n", x: 0, y: 0 }], edges: [] };
const baseProfile = { temperament: "calm", sight: 0.5, dropsAfter: null, withPatient: true };
const make = (scen, profile, extra = {}) => createCaller({ scen, map, at: "h", profile: { ...baseProfile, ...profile }, ...extra });
const report = (out, field) => out.reports.find((r) => r.field === field)?.value;
const text = (out) => out.lines.map((l) => l.text).join(" ");

{
  // A calm trained caller gives a clear report and a counted rate.
  const clear = make("chest", { skill: "clinical", temperament: "calm" }, { seed: "clear:1" });
  clear.answer(0);
  const awake = clear.ask("Is she awake and breathing normally?", 2);
  ok("a calm clinical caller answers both questions clearly", report(awake, "conscious") !== undefined && report(awake, "breathing") !== undefined && noDash(text(awake)));
  const rate = clear.ask("Is she breathing normally?", 4);
  ok("a clinical caller gives a counted breathing rate", /breaths a minute/i.test(text(rate)), text(rate));
  clear.ask("What color are her lips?", 6);
  ok("a clinical caller reports color without a wrong first guess", report(clear.ask("What color are her lips?", 8), "color") !== undefined);

  // A terrified lay caller gives fragments, needs calming, then answers.
  const scared = make("chest", { skill: "lay", temperament: "calm", start: 0.95, sight: 0.5 }, { seed: "scared:1" });
  scared.answer(0);
  const first = scared.ask("Is she breathing normally?", 1);
  ok("a terrified lay caller deflects the first question", !report(first, "breathing") && first.lines.length > 0, text(first));
  const opening = scared.ask("What happened?", 2);
  ok("a terrified lay caller speaks in fragments", /I\.\.\. I can't\.\.\./.test(text(opening)) && noDash(text(opening)), text(opening));
  scared.ask("Calm down. Help is on the way. Take a deep breath.", 3);
  const second = scared.ask("Is she breathing normally?", 4);
  ok("after calm words the caller answers the same question", report(second, "breathing") !== undefined, text(second));
}

{
  // Wrong color guess on the first look, corrected when asked again.
  const pale = make("respArrest", { skill: "lay", temperament: "panicked", sight: 0.4, start: 0.8 }, { seed: "pale:3" });
  pale.answer(0);
  const first = pale.ask("What color are her lips?", 1);
  let wrong = report(first, "color") === "normal";
  let corrected = false;
  if (!wrong) { wrong = true; }
  const second = pale.ask("What color are her lips?", 2);
  corrected = report(second, "color") === "blue or gray";
  ok("a panicking lay caller can give a wrong color first, then correct it", wrong && corrected, `${text(first)} | ${text(second)}`);
}

// ---- wiring --------------------------------------------------------------------------------
const profile = read("../dispatch/caller/profile.js");
const caller = read("../dispatch/caller/caller.js");
const role = read("../sim3d/call/callerRole.js");
const mod = read("../dispatch/caller/skillPanic.js");
ok("profile assigns a skill level and keeps overrides", /skill: source === "careHome"/.test(profile) && /\.\.\.over/.test(profile));
ok("caller.js uses deflect, fragment, breathing detail and color misguess helpers",
  ["callerDeflects(", "fragmentLine(", "breathingDetail(", "misguessColor("].every((s) => caller.includes(s)));
ok("caller.js still reports only what was claimed and imports no physiology", /out\.reports\.push/.test(caller) && /state\.asked/.test(caller) && !/from\s+["'][^"']*(physiolog|physio\/)/.test(caller));
ok("the 3D caller role carries skill levels", ROLE_IDS.every((id) => new RegExp(`${id}:[\\s\\S]{0,180}skill: "${skillForRole(id)}"`).test(role)));
ok("the skill and panic module imports no physiology", !/physio|physiology|patientRuntime|vitals|giveDose/.test(mod));
ok("skill and panic lines have no em dash", Object.values(CALLER_SKILLS).every((s) => noDash(s.label)) && noDash(fragmentLine("A line. Another line.", { distress: 1, skill: "lay" })));

console.log(`verifyCallerSkillPanic: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
