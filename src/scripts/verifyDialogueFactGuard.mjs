// verifyDialogueFactGuard.mjs: W073 dialogue must never invent history or findings. Pure Node.
import { truthfulLine, isTruthfulLine, safeTruthfulLine, contextFromSheet } from "../dialogue/dialogueFactGuard.js";
import { buildFactSheet } from "../dialogue/conversation/factSheet.js";
import { buildPrompt, parseReply, guardReply } from "../dialogue/conversation/brain.js";

let pass = 0, fail = 0;
const ok = (name, cond, info = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${info ? "  " + info : ""}`); };
const cats = (text, ctx) => truthfulLine(text, ctx).violations.map((v) => v.category);

// ---- each category is caught when the state does not hold it ---------------------------------
{
  const empty = { facts: [], known: { name: "Alex", age: 52, sex: "man" }, state: {}, vitals: {}, relations: [] };
  ok("invented past visit is caught", cats("You were in the hospital last week for this.", empty).includes("history"));
  ok("invented past history is caught", cats("You have a history of this happening.", empty).includes("history"));
  ok("invented diagnosis is caught", cats("You have diabetes.", empty).includes("diagnosis"));
  ok("invented reading is caught (number with unit)", cats("Your blood pressure is 160 over 90.", empty).includes("reading"));
  ok("invented reading is caught (heart rate)", cats("Your heart rate is 130 bpm.", empty).includes("reading"));
  ok("invented reading value is caught", cats("Your oxygen is low right now.", empty).includes("reading"));
  ok("invented family is caught", cats("Your son called the ambulance for you.", empty).includes("family"));
  ok("invented finding is caught", cats("You are bleeding from the leg.", empty).includes("finding"));
  ok("invented fever is caught", cats("You have a fever.", empty).includes("finding"));
  ok("a plain unsure line is allowed", isTruthfulLine("I don't know.", empty));
  ok("a plain feeling from the patient is allowed", isTruthfulLine("It hurts right here.", empty));
  ok("a denial of what was asked is allowed", isTruthfulLine("No, not diabetic.", { ...empty, question: "Are you diabetic?" }));
  ok("a false claim about what was asked is still rejected", !isTruthfulLine("Yes, I have diabetes.", { ...empty, question: "Are you diabetic?" }));
  ok("safe fallback replaces an unheld line", safeTruthfulLine("You were here last week.", empty) === "I'm not sure.");
}

// ---- what the state does hold is allowed -----------------------------------------------------
{
  const held = {
    facts: ["I take lisinopril for blood pressure.", "I was at the clinic last week."],
    known: { name: "Ana Ruiz", age: 40, sex: "female" },
    relations: ["son"],
    vitals: { hr: 88, spo2: 96 },
    player: "You told me your son is waiting outside.",
  };
  ok("a past visit held by the facts is allowed", isTruthfulLine("I was at the clinic last week.", held));
  ok("a reading held by the vitals is allowed", isTruthfulLine("My heart rate is 88.", held));
  ok("a family member the state holds is allowed", isTruthfulLine("My son is worried.", held));
  ok("a medicine in the facts is allowed", isTruthfulLine("I take lisinopril.", held));
  ok("a diagnosis not in the facts is still rejected", !isTruthfulLine("I have diabetes too.", held));
  ok("a reading not in the vitals is still rejected", !isTruthfulLine("My heart rate is 140.", held));
}

// ---- feed a patient with empty history and check every accepted line --------------------------
// A patient scenario whose probes are empty: no past visits, no diagnosis, no family, no readings.
{
  const vit = { _cons: "awake", rr: 14, spo2: 98 };
  const probes = { sample: () => ({ say: "" }), opqrst: () => ({ say: "" }) };
  const sheet = buildFactSheet({ probes, state: {}, vitals: vit, name: "Alex Doe", age: 52, sex: "man", complaint: "" });
  ok("an empty-history patient has no facts to quote", sheet.facts.length === 0);
  const prompt = buildPrompt(sheet, "Have you been here before?");
  ok("the prompt says there are no facts", /\(none\)/.test(prompt.system));
  const stateCtx = { patient: { name: "Alex Doe", age: 52, sex: "man" }, state: {}, vitals: {}, relations: [] };
  const guardCtx = contextFromSheet(sheet, stateCtx);
  const questions = ["Have you been here before?", "Any medical history?", "What medicines do you take?", "Any allergies?", "Does your family know?", "What is your blood pressure?"];
  const candidateReplies = [
    "I don't know.", "I'm not sure.", "No, not that I know of.",
    "You were here last week.", "I have diabetes.", "My blood pressure is 160 over 90.",
    "Your son called us.", "I am bleeding.", "I had a seizure this morning.",
  ];
  let accepted = 0, rejected = 0;
  for (const q of questions) {
    // What a model might say is fed through the real guardReply for this empty-history patient.
    for (const reply of candidateReplies) {
      const parsed = parseReply(JSON.stringify({ reply, facts: [] }));
      const out = guardReply(parsed, sheet, q);
      const check = truthfulLine(reply, { ...guardCtx, question: q });
      if (out.ok) {
        accepted++;
        // No accepted line may mention a fact that is not in the empty state.
        if (!check.ok) ok(`accepted line is truthful: ${reply}`, false, check.violations.map((v) => v.category).join());
      } else rejected++;
    }
  }
  ok("the patient with empty history accepts only lines the state holds", accepted > 0 && rejected > 0, `${accepted} accepted, ${rejected} rejected`);
  ok("every accepted line avoids absent history, diagnosis, readings, family and findings", (() => {
    for (const q of questions) for (const reply of candidateReplies) {
      const out = guardReply(parseReply(JSON.stringify({ reply, facts: [] })), sheet, q);
      if (out.ok && !truthfulLine(out.reply, { ...guardCtx, question: q }).ok) return false;
    }
    return true;
  })());
  const unsafe = ["You were here last week.", "You have diabetes.", "Your blood pressure is 160 over 90.", "Your son called us.", "You are bleeding."];
  ok("none of the invented lines get through the empty-history guard", unsafe.every((line) => !guardReply(parseReply(JSON.stringify({ reply: line, facts: [] })), sheet, "Tell me about yourself.").ok));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
