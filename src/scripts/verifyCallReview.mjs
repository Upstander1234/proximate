// verifyCallReview.mjs: the call told back as sentences (src/sim3d/call/review.js) and the review
// screen's three styles (call/transportUi.js), over the small stand-in DOM the transport checks use.
//   node src/scripts/verifyCallReview.mjs
import { callMoments, callStory, durationText, readingsAt } from "../sim3d/call/review.js";
import { createTransport } from "../sim3d/call/transport.js";
import { createSettings } from "../sim3d/ui/settings.js";
import { pron } from "../pronouns.js";
import { SLICE_MAP } from "../sim3d/world/maps/sliceMap.js";

let pass = 0, fail = 0;
const check = (name, ok, extra = "") => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra !== "" ? `  ${extra}` : ""}`);
};
const pr = pron({ pronouns: "she" });

const events = [
  { t: 12, kind: "attach", id: "monitor_spo2" },
  { t: 20, kind: "finding", what: "pupils", text: "Her pupils are pinpoint." },
  { t: 40, kind: "attach", id: "bvm" },
  ...[42, 47, 52, 57, 62].map((t) => ({ t, kind: "bvm", volume: 0.5, by: "you" })),
  { t: 70, kind: "dose", id: "naloxone_in", amount: 4 },
  { t: 90, kind: "release", id: "roll" },
  { t: 200, kind: "somethingNew", id: "x_y" },
  { t: 210, kind: "finding", what: "vomit", text: "Vomited (opioid). Airway fluid 0.62." },
];
const moments = callMoments(events, { pr });
const text = moments.map((m) => m.text).join("\n");
check("moments run in order", moments.every((m, i) => !i || moments[i - 1].t <= m.t));
check("no record ids or engine numbers reach the player", !/_|attach|dose |finding|bvm|0\.62|—/.test(text), text);
check("a spell of bagging is one line with its rate", /You gave 5 breaths with the bag over 20 seconds, about 12 a minute\./.test(text));
check("an unknown or bookkeeping record says nothing", !/roll|x y|somethingNew/.test(text));
check("durations read as speech", durationText(61) === "1 minute 1 second" && durationText(120) === "2 minutes" && durationText(5) === "5 seconds");
const hist = [{ t: 10, key: "pr", value: 48 }, { t: 30, key: "spo2", value: 84 }, { t: 100, key: "pr", value: 60 }];
check("readings are what was known at the moment", readingsAt(hist, 50).join(", ") === "Pulse 48, Oxygen saturation 84%", readingsAt(hist, 50).join(", "));

const story = callStory({ events, pr, complaint: "unresponsive", said: "Adult female, given naloxone.",
  asked: [{ line: 'NURSE: "How much?"', answer: "4 milligrams" }], impression: "Opioid overdose",
  verdict: { truth: "Opioid overdose", correct: true } });
check("the story is prose with no clock and no score", !/\d:\d\d|of 100|grade|\(correct\)/i.test(story), story);
check("the story ends on what it was", story.endsWith("It turned out to be: Opioid overdose. You had called it Opioid overdose."));

// The review screen.
const el = (tag = "div") => { const o = { tag, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
  children: [], textContent: "", value: "", disabled: false, hidden: false, className: "",
  append(...k) { o.children.push(...k); }, appendChild(k) { o.children.push(k); },
  addEventListener() {}, remove() {}, focus() {}, setAttribute() {}, querySelector: () => null };
  return o; };
globalThis.document = { createElement: (tag) => el(tag), body: el(), head: el(), documentElement: el(), querySelector: () => null };
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
const { createTransportUi } = await import("../sim3d/call/transportUi.js");
const find = (node, ok) => ok(node) ? node : (node?.children ?? []).reduce((hit, k) => hit ?? find(k, ok), null);

const store = new Map();
const settings = createSettings({ storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, prefersReducedMotion: false });
check("the debrief is the default review", settings.get().callReview === "debrief");

const t = createTransport({ map: SLICE_MAP, log: [], now: () => 300 });
const mount = el();
const readings = { pr: { value: 48, at: 8 } };
let clock = 8;
const ui = createTransportUi({ transport: t, observed: () => readings, events, now: () => clock, mount, settings,
  patient: { age: 32, sex: "woman", pr, chiefComplaint: "unresponsive" },
  conclude: () => ({ truth: "Opioid overdose", correct: false, notes: [] }) });
ui.update(); // the pulse is first read
clock = 100; readings.pr = { value: 92, at: 100 }; ui.update();
t.loadPatient(110); t.depart(120);
t.update(1, 300, { x: t.hospital.bay.x, y: t.hospital.bay.y, vx: 0, vy: 0 });
clock = 300; ui.update();
const act = find(mount, (n) => n.tag === "button" && "transportAction" in n.dataset);
const entry = find(mount, (n) => n.tag === "textarea");
const body = find(mount, (n) => n.tag === "pre");
const by = (key) => find(mount, (n) => key in n.dataset);
const tab = (id) => find(mount, (n) => n.dataset.review === id);
entry.value = "32 year old female, unresponsive opioid overdose, HR 48, bagged and given 4 of naloxone."; act.onclick();
while (ui.screen === "bay") act.onclick();
check("the call ends on the review screen", ui.screen === "debrief", ui.screen);
check("the debrief opens with what it was", body.textContent.startsWith("What it was: Opioid overdose"), body.textContent.slice(0, 60));
check("and tells the call in sentences", /1:10  You gave 4 mg of naloxone up her nose\./.test(body.textContent) && !/naloxone_in/.test(body.textContent));

tab("replay").onclick();
check("choosing replay is remembered", settings.get().callReview === "replay" && ui.reviewStyle === "replay");
check("the replay starts at the first moment", /^0:12 /.test(body.textContent) && body.textContent.includes("Pulse 48") && !body.textContent.includes("Pulse 92"), body.textContent);
const scrub = by("replayScrub");
scrub.value = scrub.max; scrub.oninput();
check("and ends with the last reading on record", body.textContent.includes("Pulse 92"), body.textContent);
by("replayBack").onclick();
check("Back steps one moment", new RegExp(`Moment ${Number(scrub.max)} of`).test(body.textContent));

tab("story").onclick();
check("the story shows no score", !/of 100|\(correct\)|what mattered/.test(body.textContent) && /It turned out to be: Opioid overdose/.test(body.textContent), body.textContent.slice(-120));
tab("debrief").onclick();
check("switching back shows the record again", body.textContent.startsWith("What it was:"));
act.onclick();
check("Close still goes to the care report", ui.screen === "chart", ui.screen);
ui.dispose();

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
