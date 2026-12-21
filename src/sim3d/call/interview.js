// interview.js: asking the patient, or whoever is with them, a typed question. The history itself is
// the 2D game's own rule (call/history.js): the scenario's probe text, nothing made up here. This file
// only decides who can answer and whose mouth the words come out of.
import { answerHistory } from "../../call/history.js";

/**
 * @param {object} state  the call state (remembers what has been asked and heard)
 * @param {object} v      engine vitals: only whether the patient can talk is read
 * @param {object} sc     a loaded scenario (scenario3d.js)
 * @returns {{say:string, find?:string}[]} what is heard, in order
 */
export function interview(state, v, text, sc, { toBystander = false } = {}) {
  const { pr, Subj, Poss, S, staging } = sc;
  const who = staging.bystander.label;
  const awake = v._cons === "awake";
  const out = [];
  if (!toBystander && !awake) return [{ say: "Patient is unable to respond." }];
  // Where the scenario wrote the history as somebody else's account, it stays theirs.
  const collateral = !!staging.collateral;
  if (toBystander && awake && !collateral) {
    return [{ say: `${who.toUpperCase()}: "Ask ${pr.obj}, ${pr.subj}${pr.plural ? "'re" : "'s"} right here."` }];
  }
  const label = toBystander ? who.toUpperCase() : "PATIENT";
  const apply = (n, r) => {
    if (r.set) Object.assign(n, r.set);
    if (!r.say) return;
    const quoted = r.say.startsWith('"');
    out.push({ say: quoted ? `${label}: ${r.say}` : r.say, ...(r.kind === "pt" ? { find: r.find ?? r.say } : {}) });
  };
  // A companion answers name and age about the patient, not about themselves.
  let ask = text;
  if (toBystander) {
    const name = /\bname\b/i.test(text), age = /how old|\bage\b/i.test(text);
    if (name) out.push({ say: `${label}: "${Poss} name is ${state.patientName}."`, find: `Patient ID: ${state.patientName}` });
    if (age) out.push({ say: `${label}: "${Subj}${pr.plural ? "'re" : "'s"} ${sc.age}."`, find: `Age ${sc.age}.` });
    if (name || age) ask = text.split("?").filter((q) => !/\bname\b|how old|\bage\b/i.test(q)).join("?");
  }
  const handled = ask.trim() && answerHistory(state, v, ask, { probes: S.probes, age: sc.age, apply });
  // unmatched: nothing in the script covers it, so the player's own model may (talkVoice.js).
  if (!handled && !out.length) out.push({ say: toBystander ? `${label}: "I don't know what to tell you."` : `${label}: "Sorry, what do you mean?"`, unmatched: true });
  return out;
}
