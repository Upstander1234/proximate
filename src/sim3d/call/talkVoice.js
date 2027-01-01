// talkVoice.js: the voices in a 3D call, and the player's model for what the script cannot answer.
import { interview } from "./interview.js";
import { modelChosen } from "../../dialogue/localEngine.js";
import { LIKELY_QUESTIONS } from "./likelyQuestions.js";
import { buildFactSheet } from "../../dialogue/conversation/factSheet.js";
import { converse, wantsModel } from "../../dialogue/conversation/converse.js";
import { loadBrowserModel } from "../../dialogue/conversation/providers.js";
import { spokenPart, voiceFor, FILLERS, STOCK } from "../../dialogue/voice/lines.js";
import { createSpeaker } from "../../dialogue/voice/speaker.js";
import { nightTalkManner } from "./nightDoor.js";
import { voiceMannerFor } from "./voiceQuality.js";
import { truthfulLine, contextFromSheet } from "../../dialogue/dialogueFactGuard.js";

/**
 * output, onLine, onSpeak: passed to the speaker (dialogue/voice/speaker.js): where the voices
 * play (the mixer's voice bus), each phrase as it starts with who says it (captions), and
 * speech starting and stopping (the mixer's dip).
 */
export function createTalkVoice({ scenario, runtime, config, distanceTo = () => 1, output, onLine, onSpeak, hour = 12 }) {
  const speaker = createSpeaker({ config, output, onPlay: onLine, onSpeak });
  const { S, staging, key, sex, age, pr } = scenario;
  const label = (who) => (who === "bystander" ? (staging.bystander?.label ?? "caller").replace(/^./, (c) => c.toUpperCase()) : "Patient");
  const profile = (who) => voiceFor(key, who, who === "bystander" ? "male" : sex);
  const recent = [];
  const toneManner = { patient: null, bystander: null };
  let filler = 0, ready = false, patientManner = null;

  const sheet = (toBystander) => buildFactSheet({ probes: S.probes, state: runtime.state, vitals: runtime.vitals, name: runtime.state.patientName,
    age, sex, complaint: staging.complaint, speaker: toBystander ? (staging.bystander?.label ?? "caller") : "patient", toBystander });

  function say(list, { toBystander = false } = {}) {
    const who = toBystander ? "bystander" : "patient";
    const d = distanceTo(who);
    const guardCtx = contextFromSheet(sheet(toBystander), { state: runtime.state, vitals: runtime.vitals, recent: recent.join(" ") });
    for (const h of list) {
      const rawText = spokenPart(h.say);
      if (!rawText) continue;
      // W073: a scripted line may not state a fact this call is not holding.
      const checked = truthfulLine(rawText, guardCtx);
      const text = checked.ok ? checked.text : "I'm not sure.";
      // [G] inverse distance from arm's length, never silent in the same room
      const tone = toneManner[who];
      const quality = toBystander ? {} : voiceMannerFor({ vitals: runtime.vitals, signs: runtime.pres?.signs, patient: runtime.patient });
      const manner = toBystander
        ? { ...nightTalkManner(hour), ...(tone ?? {}), ...(h.manner ?? {}) }
        : { ...sheet(false).manner, ...(patientManner ?? {}), ...(tone ?? {}), ...(h.manner ?? {}), ...quality };
      speaker.say(text, profile(who), { gain: Math.max(0.15, Math.min(1, 1.2 / Math.max(1, d))), manner, who: label(who) });
      recent.push(`${who === "patient" ? "You" : (staging.bystander?.label ?? "caller")}: ${text}`);
    }
  }

  /** A promise for a better answer than the scripted one, or null when the scripted one stands. */
  function improve(question, scripted, { toBystander = false } = {}) {
    const c = config.get();
    speaker.stop(); // a new question cuts off the last answer
    recent.push(`Clinician: ${question}`);
    if (!wantsModel(scripted, c)) return null;
    // A person says "um" while they think.
    const who = toBystander ? "bystander" : "patient";
    const quality = toBystander ? {} : voiceMannerFor({ vitals: runtime.vitals, signs: runtime.pres?.signs, patient: runtime.patient });
    const manner = toBystander ? { ...nightTalkManner(hour), ...(toneManner.bystander ?? {}) }
      : { ...sheet(false).manner, ...(patientManner ?? {}), ...(toneManner.patient ?? {}), ...quality };
    speaker.say(FILLERS[filler++ % FILLERS.length], profile(who), { manner, who: label(who) });
    return converse(question, scripted, { sheet: sheet(toBystander), config: c, recent }).then((r) => {
      // Scripted answers need their own "obs" lines; the model's chart entries are silent.
      api.lastSource = r.source; api.lastWhy = r.why ?? null;
      return r.heard;
    });
  }

  /** Once the scene is standing: render the likely answers and wake the chosen model. */
  function prefetch() {
    const c = config.get();
    if ((c.provider === "browser" && modelChosen()) || (c.provider === "cloud" && c.backupModel)) loadBrowserModel(c.browserModel).catch((e) => console.warn("model not loaded:", e.message));
    if (!c.voice || ready || !runtime.state.patientName) return;
    ready = true;
    for (const who of ["patient", "bystander"]) {
      if (who === "bystander" && !staging.bystander) continue;
      const lines = [...STOCK, ...FILLERS];
      for (const q of LIKELY_QUESTIONS) {
        // Asked of a copy, so nothing is marked as heard.
        for (const h of interview({ ...runtime.state }, { ...runtime.vitals, _cons: "awake" }, q, scenario, { toBystander: who === "bystander" })) lines.push(h.say);
      }
      for (const line of new Set(lines)) {
        const text = spokenPart(line) ?? (STOCK.includes(line) || FILLERS.includes(line) ? line : null);
        if (text) speaker.prefetch(text, profile(who));
      }
    }
  }

  /** How the patient talks for the rest of the call, from their answer to being asked (W233). */
  function setPatientManner(manner) { patientManner = manner ? { ...manner } : null; }
  /** How the patient or family talks for the rest of the conversation after calm or shouting (W072). */
  function setManner(who, manner) { toneManner[who === "bystander" ? "bystander" : "patient"] = manner ? { ...manner } : null; }
  const api = { say, improve, prefetch, setPatientManner, setManner, speaker, lastSource: null, lastWhy: null, pr,
    voiceQuality: () => voiceMannerFor({ vitals: runtime.vitals, signs: runtime.pres?.signs, patient: runtime.patient }),
    suspend: speaker.suspend, resume: speaker.resume, dispose: speaker.dispose };
  return api;
}
