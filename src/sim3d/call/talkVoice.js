// talkVoice.js: the voices in a 3D call, and the player's model for what the script cannot answer.
import { interview } from "./interview.js";
import { modelChosen } from "../../dialogue/localEngine.js";
import { LIKELY_QUESTIONS } from "./likelyQuestions.js";
import { buildFactSheet } from "../../dialogue/conversation/factSheet.js";
import { converse, wantsModel } from "../../dialogue/conversation/converse.js";
import { loadBrowserModel } from "../../dialogue/conversation/providers.js";
import { spokenPart, voiceFor, FILLERS, STOCK } from "../../dialogue/voice/lines.js";
import { createSpeaker } from "../../dialogue/voice/speaker.js";

export function createTalkVoice({ scenario, runtime, config, distanceTo = () => 1 }) {
  const speaker = createSpeaker({ config });
  const { S, staging, key, sex, age, pr } = scenario;
  const profile = (who) => voiceFor(key, who, who === "bystander" ? "male" : sex);
  const recent = [];
  let filler = 0, ready = false;

  const sheet = (toBystander) => buildFactSheet({ probes: S.probes, state: runtime.state, vitals: runtime.vitals, name: runtime.state.patientName,
    age, sex, complaint: staging.complaint, speaker: toBystander ? staging.bystander.label : "patient", toBystander });

  function say(list, { toBystander = false } = {}) {
    const who = toBystander ? "bystander" : "patient";
    const d = distanceTo(who);
    for (const h of list) {
      const text = spokenPart(h.say);
      if (!text) continue;
      // [G] inverse distance from arm's length, never silent in the same room
      speaker.say(text, profile(who), { gain: Math.max(0.15, Math.min(1, 1.2 / Math.max(1, d))), manner: toBystander ? {} : sheet(false).manner });
      recent.push(`${who === "patient" ? "You" : staging.bystander.label}: ${text}`);
    }
  }

  /** A promise for a better answer than the scripted one, or null when the scripted one stands. */
  function improve(question, scripted, { toBystander = false } = {}) {
    const c = config.get();
    speaker.stop(); // a new question cuts off the last answer
    recent.push(`Clinician: ${question}`);
    if (!wantsModel(scripted, c)) return null;
    // A person says "um" while they think.
    speaker.say(FILLERS[filler++ % FILLERS.length], profile(toBystander ? "bystander" : "patient"), {});
    return converse(question, scripted, { sheet: sheet(toBystander), config: c, recent }).then((r) => {
      // Scripted answers need their own "obs" lines; the model's chart entries are silent.
      api.lastSource = r.source; api.lastWhy = r.why ?? null;
      return r.heard;
    });
  }

  /** Once the scene is standing: render the likely answers and wake the chosen model. */
  function prefetch() {
    const c = config.get();
    if (c.provider === "browser" && modelChosen()) loadBrowserModel(c.browserModel).catch((e) => console.warn("model not loaded:", e.message));
    if (!c.voice || ready || !runtime.state.patientName) return;
    ready = true;
    for (const who of ["patient", "bystander"]) {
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

  const api = { say, improve, prefetch, speaker, lastSource: null, lastWhy: null, pr, suspend: speaker.suspend, resume: speaker.resume, dispose: speaker.dispose };
  return api;
}
