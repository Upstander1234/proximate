// verifyFirstAidHandover.mjs: W382 first aid on scene before EMS arrives and the handover action.
// Pure Node checks for what a civilian starts from their own first-aid knowledge, the quality that
// knowledge allows, the handover of what they did and saw, and the existing call wiring.
// Run: node src/scripts/verifyFirstAidHandover.mjs
import { readFileSync } from "node:fs";
import {
  isTrained, techniqueFor, firstAidQuality, firstAidSaw, preArrivalAction,
  createPreArrivalFirstAid, FIRST_AID_LINES,
} from "../sim3d/call/civilianReactions.js";
import { truthfulLine } from "../dialogue/dialogueFactGuard.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name}${extra ? "  " + extra : ""}`); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

// ---- what a civilian starts, from their own knowledge -----------------------------------------
const arrest = { signs: { breathing: "none", awake: false }, arrest: true };
const trained = preArrivalAction({ ...arrest, role: "firstAid", firstAid: 0.7 });
const nurse = preArrivalAction({ ...arrest, role: "nurse", firstAid: null });
const layLow = preArrivalAction({ ...arrest, role: "layperson", firstAid: 0.2 });
ok("a trained civilian starts compressions before EMS arrives, a low-knowledge layperson calls for help",
  trained?.kind === "compress" && nurse?.kind === "compress" && layLow?.kind === "call" && layLow?.line.includes("don't know CPR"));
ok("a layperson with a first-aid number at the trained line starts compressions",
  preArrivalAction({ ...arrest, role: "layperson", firstAid: 0.6 })?.kind === "compress"
  && preArrivalAction({ ...arrest, role: "layperson", firstAid: 0.4 })?.kind === "call");
const bleed = preArrivalAction({ signs: { breathing: "normal", awake: true }, bleeding: true, role: "firstAid", firstAid: 0.7 });
const bleedLow = preArrivalAction({ signs: { breathing: "normal", awake: true }, bleeding: true, role: "layperson", firstAid: 0.25 });
ok("bleeding gets pressure with the quality their knowledge allows",
  bleed?.kind === "holdPressure" && bleed.quality.level === "good" && bleedLow?.kind === "holdPressure" && bleedLow.quality.level === "poor");
const unresponsive = preArrivalAction({ signs: { breathing: "normal", awake: false }, role: "firstAid", firstAid: 0.7 });
const unresponsiveLow = preArrivalAction({ signs: { breathing: "normal", awake: false }, role: "layperson", firstAid: 0.2 });
ok("an unresponsive breathing patient gets the recovery position from somebody who knows it",
  unresponsive?.kind === "recovery" && unresponsiveLow?.kind === "call");
const still = preArrivalAction({ signs: { breathing: "normal", awake: true }, role: "layperson", firstAid: 0.2 });
ok("an awake patient is kept still", still?.kind === "still" && still.quality.level === "poor");
ok("quality follows the first-aid number and role",
  firstAidQuality("nurse", "compress", null).level === "good"
  && firstAidQuality("layperson", "compress", 0.6).level === "good"
  && firstAidQuality("layperson", "compress", 0.45).level === "fair"
  && firstAidQuality("layperson", "compress", 0.1).level === "poor"
  && isTrained("layperson", 0.6) && !isTrained("layperson", 0.4));
ok("the existing reaction technique rules still hold", techniqueFor("layperson", "compress", null).depth === "shallow"
  && techniqueFor("firstAid", "compress", 0.7).depth === "good");

// ---- what they saw is only what they could see -------------------------------------------------
const sawArrest = firstAidSaw({ breathing: "none", awake: false, cyanosis: "severe" });
const sawBleed = firstAidSaw({ breathing: "normal", awake: true }, { bleeding: true });
const sawNothing = firstAidSaw({});
ok("the handover says what they saw, without history, diagnosis or readings",
  /not breathing/i.test(sawArrest) && /would not wake up/i.test(sawArrest) && /gray/i.test(sawArrest)
  && /awake/i.test(sawBleed) && /blood/i.test(sawBleed)
  && /could not tell/i.test(sawNothing)
  && !/\d|history|diabetes|overdose|mmhg|spo2/i.test([sawArrest, sawBleed, sawNothing].join(" ")));

// ---- the handover action: latched, once, and only what they did and saw -----------------------
const pre = createPreArrivalFirstAid({ role: "firstAid", firstAid: 0.7, now: () => 12 });
const started = pre.update({ breathing: "none", awake: false }, 12, { arrest: true });
ok("first aid starts once before arrival", started?.kind === "compress" && started.startedAt === 12 && pre.update({ breathing: "normal", awake: true }, 20) === null);
ok("there is no handover before arrival is reached by the call", pre.handover()?.kind === "handover" && pre.taken === false);
const h = pre.take(90);
ok("the handover is an action with what they did, what they saw and the quality",
  h?.kind === "handover" && h.action === "compress" && /pushed on their chest/i.test(h.whatTheyDid)
  && /not breathing/i.test(h.whatTheySaw) && /would not wake up/i.test(h.whatTheySaw) && h.quality?.level === "good"
  && h.line === `${h.whatTheyDid} ${h.whatTheySaw}` && noDash(h.line) && truthfulLine(h.line, {}).ok, h?.line);
ok("taking the handover happens once", pre.take(91) === null && pre.handover() === null && pre.taken === true);
ok("the handover text is plain and has no em dash", FIRST_AID_LINES.every((line) => noDash(line) && truthfulLine(line, {}).ok));

// ---- wired into the existing runtime and call ring --------------------------------------------
const patientRuntime = read("../sim3d/call/patientRuntime.js"), call3d = read("../sim3d/game/call3d.js");
const reactions = read("../sim3d/call/civilianReactions.js"), family = read("../sim3d/call/family.js");
ok("the runtime starts pre-arrival first aid from the caller's role and first-aid number",
  patientRuntime.includes("createPreArrivalFirstAid") && patientRuntime.includes("preFirstAid")
  && patientRuntime.includes("preArrival.update(signs, s.t") && patientRuntime.includes("s.onSceneAt == null")
  && patientRuntime.includes("arrest: signs.breathing === \"none\" || v.rr === 0") && patientRuntime.includes("seizing: !!pat.seizing"));
ok("the runtime exposes the handover action and keeps the helper doing it until they hand over",
  patientRuntime.includes("firstAidHandover: () =>") && patientRuntime.includes("takeFirstAidHandover:")
  && patientRuntime.includes("preAction") && patientRuntime.includes("fromPreArrival: true") && patientRuntime.includes("pres.firstAid"));
ok("the call ring offers the first-aid handover and records what was said",
  call3d.includes("firstAidHandover?.()") && call3d.includes("bystander_first_aid")
  && call3d.includes("Take the first-aid handover") && call3d.includes("takeFirstAidHandover(clock.simTime)")
  && call3d.includes("kind: \"firstAidHandover\"") && call3d.includes("whatTheyDid") && call3d.includes("whatTheySaw"));
ok("the rules extend civilianReactions rather than a parallel module",
  reactions.includes("export function preArrivalAction") && reactions.includes("export function createPreArrivalFirstAid")
  && !/preArrival/i.test(family));
ok("civilianReactions imports no physiology and the W073 fact guard still exists",
  !/from\s+["'][^"']*physiolog/i.test(reactions) && /export function truthfulLine/.test(read("../dialogue/dialogueFactGuard.js")));

console.log(`verifyFirstAidHandover: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
