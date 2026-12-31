// interview.js: asking the patient, or whoever is with them, a typed question. The history itself is
// the 2D game's own rule (call/history.js): the scenario's probe text, nothing made up here. This file
// only decides who can answer, whose mouth the words come out of, and whether the person with the
// patient is ready to say what they know yet.
import { answerHistory } from "../../call/history.js";
import { planAnswer } from "../../dialogue/questionIntents.js";

/**
 * @param {object} state  the call state (remembers what has been asked and heard)
 * @param {object} v      engine vitals: only whether the patient can talk is read
 * @param {object} sc     a loaded scenario (scenario3d.js)
 * @param {object} o      toBystander: who is being asked. reassured: 0-1, how settled the person
 *                        with the patient is (family.js): the mean across the fears that person
 *                        carries, so it only reaches 1 once every one of them has been answered.
 *                        That is what the withholding gate opens on.
 * @returns {{say:string, find?:string}[]} what is heard, in order
 */
export function interview(state, v, text, sc, { toBystander = false, reassured = 1 } = {}) {
  const { pr, Subj, Poss, S, staging } = sc;
  const awake = v._cons === "awake";
  const out = [];
  if (toBystander && !staging.bystander) return [{ say: "There is no one else here to ask.", unmatched: true }];
  const who = staging.bystander?.label ?? "caller";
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
  // WITHHOLDING. Checked BEFORE answerHistory runs, not filtered out of its answer afterward,
  // because history.js marks sentences as heard as it hands them over: dropping them on the way out
  // would mark them heard and the player could never get them back. Nothing is recorded either, so
  // the record cannot carry a fact that nobody said. Which paragraphs are held, and until when, is
  // the scenario's own staging (scenario3d.js); the words themselves are still only ever the
  // scenario's, once they come.
  const held = toBystander && reassured < 1 ? (staging.withhold ?? []) : [];
  if (held.length && ask.trim()) {
    const plan = planAnswer(ask, { sample: !!state.sampleAsked, opqrst: !!state.opqrstAsked });
    const blocked = plan.history.filter((h) => held.includes(h.vocab)).map((h) => h.vocab);
    if (blocked.length) {
      // Answer whatever part of the question was not held back, then deflect the rest.
      const rest = plan.history.filter((h) => !held.includes(h.vocab)).flatMap((h) => h.parts).join(" ");
      if (rest.trim()) answerHistory(state, v, rest, { probes: S.probes, age: sc.age, apply });
      out.push({ say: `${label}: "I don't... I don't know. I don't know anything about that."`, withheld: blocked.join(",") });
      return out;
    }
  }
  const handled = ask.trim() && answerHistory(state, v, ask, { probes: S.probes, age: sc.age, apply });
  // unmatched: nothing in the script covers it, so the player's own model may (talkVoice.js).
  if (!handled && !out.length) out.push({ say: toBystander ? `${label}: "I don't know what to tell you."` : `${label}: "Sorry, what do you mean?"`, unmatched: true });
  return out;
}
