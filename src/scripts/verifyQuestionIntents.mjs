import { quickIntent, quickAnswer } from "../dialogue/questionIntents.js";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
for (const [q, want] of [["What's your name?", "name"], ["Who are you?", "name"], ["How old are you?", "age"], ["Can I take a look?", "consent"],
  ["Is it okay if I touch your ankle?", "consent"], ["Any nausea?", "nausea"], ["Do you feel like you're going to throw up?", "nausea"],
  ["Where does it hurt?", null], ["Any allergies?", null], ["What medications do you take?", null]]) ok(quickIntent(q) === want, `${q} -> ${quickIntent(q)}`);
ok(quickAnswer("name", { name: "Ana" }) === "\"It's Ana.\"", "says the name");
ok(quickAnswer("age", {}) === null, "invents no age");
ok(quickAnswer("nausea", { history: "I threw up and felt sick" }) === null, "scripted nausea wins");
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
