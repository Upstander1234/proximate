// verifyKnownPatient.mjs: a call to someone the player knows from class, work or their street (W363).
//   node src/scripts/verifyKnownPatient.mjs
import { readFileSync } from "node:fs";
import { knownPatientFor, KNOWN_RELATIONS } from "../sim3d/call/knownPatient.js";

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${ok ? "" : "  " + info}`); };
const noDash = (s) => !/[\u2013\u2014]/.test(String(s ?? ""));

const call = { key: "od", age: 45, sex: "male", bystander: { label: "friend" }, name: "Alex Doe" };
const a = knownPatientFor(call), b = knownPatientFor(call);
check("the same call data always gives the same known-person answer", JSON.stringify(a) === JSON.stringify(b) && a && a.id === "classmate");
check("not every call is someone the player knows", knownPatientFor({ ...call, key: "respArrest" }) === null);
const seen = new Map();
for (let i = 0; i < 60; i++) {
  const r = knownPatientFor({ key: `case-${i}`, age: 30 + (i % 40), sex: i % 2 ? "female" : "male", bystander: { label: i % 3 ? "friend" : "neighbor" }, name: "Sam Lee" });
  if (r) seen.set(r.id, (seen.get(r.id) ?? 0) + 1);
}
check("all three relations come from existing call data", KNOWN_RELATIONS.every((id) => (seen.get(id) ?? 0) > 0) && seen.size === 3, JSON.stringify([...seen]));
check("both awkwardness and relief happen", (() => {
  const tones = new Set();
  for (let i = 0; i < 90; i++) { const r = knownPatientFor({ key: `tone-${i}`, age: 20, sex: "female", bystander: { label: "friend" } }); if (r) tones.add(r.tone); }
  return tones.has("awkward") && tones.has("relief");
})());
check("the relation is plain and names class, work or the street", a.card === "You know them from class." && /class/.test(a.review)
  && knownPatientFor({ ...call, key: "firstDegreeAVBlock" })?.card === "You know them from work."
  && /street/.test(knownPatientFor({ ...call, key: "deepVeinThrombosis" })?.card ?? ""));
check("the patient recognises the player in plain words", /Wait, I know you/.test(a.greet) && /glad it's you|This is awkward/.test(a.follow) && noDash(a.greet) && noDash(a.follow));
check("the review line names the patient and the relation", /You knew Alex Doe from class\./.test(a.review) && noDash(a.review) && noDash(a.seen) && noDash(a.followNarr));
check("the known patient stays the same existing patient", a.id !== "new-patient" && a.label === "classmate" && a.from === "class");

// The patient card is real DOM: the relation is printed beside the patient's own details.
const el = (tag = "div") => {
  const o = { tag, style: {}, dataset: {}, children: [], textContent: "", hidden: false, className: "",
    append(...k) { o.children.push(...k); }, replaceChildren() { o.children = []; }, remove() { o.removed = true; }, setAttribute() {} };
  return o;
};
const doc = { head: el("head"), body: el("body"), createElement: (tag) => el(tag), getElementById: () => null };
const { createPatientCard } = await import("../sim3d/ui/patientCard.js");
const card = createPatientCard({ doc });
card.update({ show: true, name: "Alex Doe", age: 45, sex: "man", relation: a.card });
const cardNode = doc.body.children[0];
check("the patient card shows the patient and the known relation", !cardNode.hidden && cardNode.children.length === 3
  && /Alex Doe, 45, man/.test(cardNode.children[1].textContent) && /You know them from class\./.test(cardNode.children[2].textContent));
card.update({ show: true, name: "Alex Doe", age: 45, sex: "man", relation: "" });
check("a stranger card has no relation line", cardNode.children.length === 2);
card.update({ show: false, name: "Alex Doe" });
check("the patient card hides when there is no call", cardNode.hidden === true);
card.dispose();

const callSrc = readFileSync(new URL("../sim3d/game/call3d.js", import.meta.url), "utf8");
const reviewSrc = readFileSync(new URL("../sim3d/call/review.js", import.meta.url), "utf8");
const panelSrc = readFileSync(new URL("../sim3d/shift/shiftPanel.js", import.meta.url), "utf8");
check("the call picks the known relation from its own scenario data", /knownPatientFor\(\{ key: sc\.key, age: sc\.age, sex: sc\.sex, bystander: sc\.staging\?\.bystander, name: sc\.name \}\)/.test(callSrc));
check("the patient recognises the player on scene and the call records it", /sceneUi\.record\("known"/.test(callSrc)
  && /knownPerson\.greet/.test(callSrc) && /knownPerson\.follow/.test(callSrc)
  && /patientRt\.state\.onSceneAt != null/.test(callSrc));
check("the relation is on the patient card and in the call result", /patientCard\?\.update\(\{ show: !!call && call\.state\.phase !== "available"/.test(callSrc)
  && /relation: knownPerson\?\.card \?\? ""/.test(callSrc) && /known: knownPerson \? \{ relation: knownPerson\.id/.test(callSrc));
check("the call review prints the known line", /case "known": return e\.text \?\? ""/.test(reviewSrc) && /result\.known\?\.line/.test(panelSrc));

console.log(`verifyKnownPatient: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
