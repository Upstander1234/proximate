// verifyTestimony.mjs: witness and caller retelling rules (src/incident/testimony/story.js).
// Covers the first telling, every comparison case (same, new, changed, dropped, order), every
// retelling variation, plain refusals when the person is not there or was already asked in this
// step, the plain recorded note, and the docs and wiring text for W237.
//   node src/scripts/verifyTestimony.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  CHANGE_KINDS, VARIATIONS, compareTellings, retellDetails, summaryText, summaryLines,
  trustNote, callerStory, createTestimony, clockText,
} from "../incident/testimony/story.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

const KNOWS = {
  crash: { text: "I heard a crash in the kitchen." },
  floor: { text: "I found him on the floor." },
  down: { text: "He was down about 5 minutes.", values: ["He was down about 5 minutes.", "He was down about 10 minutes."] },
  called: { text: "I called 911." },
  room: { text: "I was in the living room." },
};
const make = () => {
  const records = [], notes = [];
  const t = createTestimony({
    record: (kind, extra) => records.push({ kind, ...extra }),
    note: (x) => notes.push(x),
    now: () => 10,
  });
  t.addPerson({ id: "wife", label: "the wife", role: "family", knows: KNOWS });
  return { t, records, notes };
};

console.log("\n[FIRST TELLING]");
{
  const { t, records, notes } = make();
  const r = t.tell("wife", { at: 15, step: "dispatch", details: ["crash", "floor", "down", "called"] });
  check("the first telling is recorded", r.ok && t.state.tellings.length === 1 && r.telling.personId === "wife");
  check("it records who told it and when", r.telling.personLabel === "the wife" && r.telling.at === 15 && r.telling.step === "dispatch");
  check("it keeps each detail", r.telling.details.map((d) => d.key).join(",") === "crash,floor,down,called");
  check("the first telling is filed on the call record", records.some((e) => e.kind === "testimony" && e.action === "first" && e.who === "the wife"));
  check("the first telling does not log a refusal", notes.length === 0);
  check("a second first telling is refused with a plain message", !t.tell("wife", { details: ["crash"] }).ok && /already told their story/.test(t.tell("wife", { details: ["crash"] }).why));
  check("an unknown person is refused", !t.tell("nobody", { details: ["crash"] }).ok && /No one by that name/.test(t.tell("nobody", { details: ["crash"] }).why));
  check("a detail the person could not know is refused", (() => { const { t: k } = make(); const x = k.tell("wife", { details: ["crash", "secret"] }); return !x.ok && /not something the wife could know/.test(x.why) && k.state.tellings.length === 0; })());
  check("a value outside what the person could say is refused", (() => { const { t: k } = make(); const x = k.tell("wife", { details: [{ key: "down", text: "He was down for an hour." }] }); return !x.ok && /not something the wife could know/.test(x.why); })());
  check("an empty account is refused", (() => { const { t: k } = make(); return !k.tell("wife", { details: [] }).ok; })());
  check("the clock reads plainly", clockText(15) === "0:15" && clockText(125) === "2:05");
}

console.log("\n[COMPARISON CASES]");
{
  const first = ["crash", "floor", "down", "called"].map((k) => ({ key: k, text: KNOWS[k].text }));
  const same = compareTellings(first, first);
  check("every supported comparison case is listed", CHANGE_KINDS.join(",") === "same,new,changed,dropped,order" && VARIATIONS.join(",") === "swap,add,number,drop");
  check("same details are marked the same", same.same.length === 4 && same.new.length === 0 && same.changed.length === 0 && same.dropped.length === 0 && same.order.length === 0 && !same.changedAny);

  const added = compareTellings(first, [...first, { key: "room", text: KNOWS.room.text }]);
  check("a new detail is marked new", added.new.length === 1 && added.new[0].key === "room" && added.same.length === 4 && added.changedAny);

  const changed = compareTellings(first, first.map((d) => d.key === "down" ? { key: "down", text: "He was down about 10 minutes." } : d));
  check("a changed number is marked changed with both texts", changed.changed.length === 1 && changed.changed[0].key === "down" && /5 minutes/.test(changed.changed[0].from) && /10 minutes/.test(changed.changed[0].to) && changed.same.length === 3);

  const dropped = compareTellings(first, first.filter((d) => d.key !== "called"));
  check("a dropped detail is marked left out", dropped.dropped.length === 1 && dropped.dropped[0].key === "called" && dropped.same.length === 3 && dropped.dropped[0].text === "I called 911.");

  const swapped = compareTellings(first, [first[1], first[0], first[2], first[3]]);
  check("swapped events are marked in the order list", swapped.order.length === 1 && swapped.order[0].keys.join(",") === "crash,floor" && swapped.same.length === 4, JSON.stringify(swapped.order));
  check("swapping events still counts as a change", swapped.changedAny);

  const combined = compareTellings(first, [
    { key: "floor", text: KNOWS.floor.text },
    { key: "crash", text: KNOWS.crash.text },
    { key: "down", text: "He was down about 10 minutes." },
    { key: "room", text: KNOWS.room.text },
  ]);
  check("a telling can be same, new, changed, dropped and swapped at once",
    combined.same.length === 2 && combined.new.length === 1 && combined.changed.length === 1
    && combined.dropped.length === 1 && combined.order.length === 1);
  const lines = summaryLines(combined);
  check("the summary has a plain row for every difference kind", lines.some((l) => l.startsWith("Same:")) && lines.some((l) => l.startsWith("New:")) && lines.some((l) => l.startsWith("Changed:")) && lines.some((l) => l.startsWith("Left out:")) && lines.some((l) => l.startsWith("Order:")));
  const text = summaryText(combined, { personLabel: "the wife", at: 125, ordinal: 2 });
  check("the plain summary names who, when and what changed", /^Second telling by the wife at 2:05\./.test(text) && /New: "I was in the living room\."/.test(text) && /Changed: "He was down about 5 minutes\." to "He was down about 10 minutes\."/.test(text) && /Left out: "I called 911\."/.test(text) && /Order:/.test(text), text);
  const sameText = summaryText(same, { personLabel: "the wife", at: 125, ordinal: 2 });
  check("an unchanged telling reads plainly with only the same row", /^Second telling by the wife at 2:05\. Same:/.test(sameText) && !/New:|Changed:|Left out:|Order:/.test(sameText), sameText);
  check("a changed story gets a plain recorded note", /check the patient's condition for yourself/.test(trustNote(combined)) && /matched the first/.test(trustNote(same)));
}

console.log("\n[SECOND TELLING AND RETOLD DETAILS]");
{
  const { t, records, notes } = make();
  t.tell("wife", { at: 15, step: "dispatch", details: ["crash", "floor", "down", "called"] });
  const r = t.askAgain("wife", { at: 125, step: "scene", present: true, variation: "swap" });
  check("asking again records a second telling with time and who", r.ok && t.state.tellings.length === 2 && r.telling.personLabel === "the wife" && r.telling.at === 125 && r.telling.step === "scene");
  check("the retelling reports the variation it used", r.variation === "swap" && r.telling.retell === "swap");
  check("the comparison is stored with the telling", r.comparison.to === r.telling.id && r.comparison.from === t.state.tellings[0].id && r.comparison.order.length === 1);
  check("the summary is on the record with the changes", records.some((e) => e.kind === "testimony" && e.action === "retell" && e.changedAny && e.summary === r.summary && e.note === r.trustNote));
  check("the call log gets the summary and the plain note", notes.includes(r.summary) && notes.includes(r.trustNote));
  check("asking again in the same step is refused", (() => { const x = t.askAgain("wife", { at: 130, step: "scene", present: true }); return !x.ok && /already asked the wife for their story in this step/.test(x.why) && t.state.tellings.length === 2; })());
  check("the refusal is written to the log", notes.some((n) => /already asked the wife/.test(n)));
  check("asking again in a new step is allowed", (() => { const x = t.askAgain("wife", { at: 140, step: "transporting", present: true, variation: "number" }); return x.ok && x.comparison.changed.some((c) => c.key === "down"); })());
  check("asking someone who is not there is refused with a plain message", (() => { const x = t.askAgain("wife", { at: 150, step: "loading", present: false }); return !x.ok && x.why === "The wife is not here." && t.state.tellings.length === 3; })());
  check("asking an unknown person is refused", !t.askAgain("nobody", { step: "loading" }).ok);
  check("asking before any first telling is refused", (() => { const { t: k } = make(); const x = k.askAgain("wife", { step: "scene" }); return !x.ok && /has not told their story yet/.test(x.why); })());
  const report = t.report();
  check("the report for the after-call summary counts tellings and changed ones", report.tellings === 3 && report.changed >= 1 && report.summaries.length === 2);
}

console.log("\n[EVERY RETOLD VARIATION]");
{
  const prev = ["crash", "floor", "down", "called"].map((k) => ({ key: k, text: KNOWS[k].text }));
  const person = { label: "the wife", knows: KNOWS };
  for (const variation of VARIATIONS) {
    const r = retellDetails(person, prev, { variation, rng: () => 0 });
    const c = compareTellings(prev, r.details);
    if (variation === "swap") check("swap changes only the order", r.ok && r.variation === "swap" && c.order.length === 1 && !c.new.length && !c.changed.length && !c.dropped.length);
    if (variation === "add") check("add adds only a detail the person already knew", r.ok && r.variation === "add" && c.new.length === 1 && KNOWS[c.new[0].key] && !c.changed.length && !c.dropped.length);
    if (variation === "number") check("number changes only to another value that person could say", r.ok && r.variation === "number" && c.changed.length === 1 && KNOWS.down.values.includes(c.changed[0].to));
    if (variation === "drop") check("drop leaves out one detail and keeps the rest", r.ok && r.variation === "drop" && c.dropped.length === 1 && r.details.length === prev.length - 1);
  }
  check("a retelling cannot add a detail the person does not know", (() => {
    const p = { label: "the wife", knows: { crash: KNOWS.crash } };
    const r = retellDetails(p, [{ key: "crash", text: KNOWS.crash.text }], { variation: "add" });
    return !r.ok && /nothing the wife can change in that way/.test(r.why);
  })());
  check("auto retelling picks a variation with the supplied rng", (() => { const r = retellDetails(person, prev, { rng: () => 0 }); return r.ok && r.variation === "swap"; })());
  check("a changed second telling stays inside what the person could know", (() => {
    const { t } = make();
    t.tell("wife", { details: ["crash", "floor", "down", "called"] });
    const r = t.askAgain("wife", { step: "scene", at: 20, variation: "add" });
    return r.ok && r.comparison.new.every((d) => r.telling.details.some((x) => x.key === d.key && x.text === KNOWS[d.key].text));
  })());
}

console.log("\n[CALLER STORY FROM DISPATCH]");
{
  const story = callerStory({ label: "wife", role: "family", dispatch: ["45F. Chest pressure and difficulty breathing.", "Conscious, speaking. Husband called."] });
  check("the caller story has the scenario's own dispatch lines", story.person.id === "caller" && story.person.label === "the wife" && story.first.slice(0, 2).join(",") === "dispatch_0,dispatch_1");
  check("it keeps the dispatch text exactly", story.person.knows.dispatch_0.text === "45F. Chest pressure and difficulty breathing." && story.person.knows.dispatch_1.text === "Conscious, speaking. Husband called.");
  check("the only extra details are who called and when", Object.keys(story.person.knows).join(",") === "dispatch_0,dispatch_1,caller,call_time");
  const t = createTestimony({ now: () => 0 });
  t.addPerson(story.person);
  check("the caller story records a first telling", t.tell("caller", { at: 15, details: story.first }).ok);
  const r = t.askAgain("caller", { at: 90, step: "scene", variation: "number", present: true });
  check("the caller can tell it again with a changed number", r.ok && r.comparison.changed.some((c) => c.key === "call_time" && /10 minutes/.test(c.to)));
}

console.log("\n[DOCS AND PROTECTED PATHS]");
{
  const storyText = src("src/incident/testimony/story.js").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const panelText = src("src/incident/testimony/panel.js").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  check("the testimony modules never import the protected engine", !/physiology|physio\/|ecg\.js|twelveLead|data\/drugs|data\/procedures/.test(storyText + panelText));
  check("the modules do not open or write patient vitals", !/\.vitals|giveDose|activePatient|runtime\./.test(storyText + panelText));
  const features = src("FEATURES.md");
  check("FEATURES.md has a plain bullet for the second telling", /second telling/i.test(features) && /not played in a browser/i.test(features.slice(Math.max(0, features.search(/second telling/i) - 1200), features.search(/second telling/i) + 1200)));
  check("the W237 line is gone from WISHLIST.md", !/A story that changes on the second telling\./.test(src("WISHLIST.md")));
  const runner = src("tools/runNodeTests.mjs");
  check("the node runner lists both testimony scripts", /"verifyTestimony"/.test(runner) && /"verifyTestimonyPanel"/.test(runner));
  check("the call review turns testimony records into sentences", /case "testimony"/.test(src("src/sim3d/call/review.js")) && /You asked \$\{e\.who\} to tell it again/.test(src("src/sim3d/call/review.js")));
  check("the call3d wiring patch and its workflow are shipped", existsSync(join(ROOT, "handoff-testimony/hook-edits-call3d.patch")) && existsSync(join(ROOT, ".github/workflows/apply-testimony-wiring.yml")));
  if (existsSync(join(ROOT, "handoff-testimony/hook-edits-call3d.patch"))) {
    const p = src("handoff-testimony/hook-edits-call3d.patch");
    check("the patch wires the ledger, the panel, the self ring and the person ring into call3d", /createTestimony/.test(p) && /createTestimonyPanel/.test(p) && /callerStory/.test(p) && /testimony_panel/.test(p) && /testimony_retell/.test(p) && /syncTestimony/.test(p) && /askAgain\("caller"/.test(p));
    check("the patch notes testimony in the call record and the after-call result", /sceneUi\.record\(kind, extra\)/.test(p) && /testimony: testimony\?\.report\(\)/.test(p));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
