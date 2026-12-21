// factSheet.js: everything a language model is allowed to know about the person it is voicing. It is
// the scenario's own probe text and nothing else: never the impression, the vitals or the dispatch
// notes, so a model cannot give away a diagnosis or invent one.
import { splitSentences } from "../questionIntents.js";

const bare = (say) => String(say || "").replace(/^\s*[A-Z][A-Z ]+:\s*/, "");

const NARRATION = /^(she|he|they|the patient|patient|pt)\b/i;

/** How this person is able to talk right now. Read from the engine, never written back. */
export function mannerOf(v = {}) {
  return {
    awake: v._cons === "awake" || v._cons == null,
    breathless: v._cons === "awake" && ((v.rr ?? 16) >= 28 || (v.spo2 ?? 99) < 90),
    drowsy: !!v._cons && v._cons !== "awake",
  };
}

/**
 * @param {object} p
 * @param {object} p.probes   the scenario's probes (sample, opqrst or history)
 * @param {object} p.state    call state; copied, so reading the probes changes nothing
 * @param {object} p.vitals   engine vitals
 */
export function buildFactSheet({ probes = {}, state = {}, vitals = {}, name, age, sex, complaint, speaker = "patient", toBystander = false }) {
  const facts = [];
  for (const [vocab, probe] of [["sample", probes.sample], ["opqrst", probes.opqrst || probes.history]]) {
    if (!probe) continue;
    let say;
    try { say = probe({ ...state }, vitals)?.say; } catch { continue; }
    splitSentences(bare(say)).parts.forEach((part, i) => {
      const text = part.replace(/["“”]/g, "").trim();
      // Narration about how the patient looks or speaks is not something they know to say.
      if (!toBystander && NARRATION.test(text)) return;
      if (text) facts.push({ id: `${vocab[0]}${i + 1}`, vocab, text });
    });
  }
  if (toBystander && complaint) facts.push({ id: "c1", vocab: "complaint", text: `What you saw: ${complaint}.` });
  return { facts, name: name ?? null, age: age ?? null, sex: sex ?? null, speaker, toBystander, manner: mannerOf(vitals) };
}
