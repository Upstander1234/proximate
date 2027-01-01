// lines.js: what part of a line is said aloud, in which voice, and the name its recording is filed
// under. Shared by the game and tools/renderVoices.mjs, so a recording made ahead of time is found.
import { neuralVoiceProfileFor } from "../neuralTts.js";

const SPOKEN = /^(?:[A-Z][A-Z ]*:\s*)?"([\s\S]*)"\s*$/;

/** The words said out loud, or null for narration ("Patient is unable to respond."). */
export function spokenPart(say) {
  const m = SPOKEN.exec(String(say || "").trim());
  return m ? m[1].trim() : null;
}

/** Sentence by sentence; a breathless, slurred, faint or weak voice also breaks at commas. A
 * breathless voice with phraseWords also breaks long phrases at that many words. */
export function chunks(text, { breathless = false, slurred = false, faint = false, weak = false, phraseWords = 0 } = {}) {
  const short = breathless || slurred || faint || weak;
  const parts = String(text).split(short ? /(?<=[.!?,;])\s+/ : /(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  if (!breathless || !(phraseWords > 0)) return parts;
  const out = [];
  for (const part of parts) {
    const words = part.split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += phraseWords) out.push(words.slice(i, i + phraseWords).join(" "));
  }
  return out;
}

/** One person, one voice, the same every time the scenario is played. */
export const voiceFor = (scenario, role, sex) => neuralVoiceProfileFor(`${scenario}:${role}`, sex);

export function lineKey({ voice, speed }, text) {
  const s = `${voice}|${speed}|${text}`;
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ s.charCodeAt(s.length - 1 - i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

// Said while a model is still thinking, so the pause sounds like a person's.
export const FILLERS = ["Um...", "Uh, let me think.", "Hmm."];
export const STOCK = ["I don't know what to tell you.", "Sorry, what do you mean?", "I'm not sure."];
