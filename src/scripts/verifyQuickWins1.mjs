// verifyQuickWins1.mjs: quick wins batch 1, the parts that can be checked in Node.
//   W032 key times in the call review: rows from the call record beside the Northwood targets
//   W033 soft objectives: optional extras evaluated from state the call already has
//   W030 CPR readout: depth, rate, metronome, hands-off time, and the monitor/review wiring
//   node src/scripts/verifyQuickWins1.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { KEY_TIME_TARGETS } from "../protocols/northwood.js";
import { keyTimeRows, keyTimeText } from "../sim3d/call/keyTimes.js";
import { createCprFeedback, METRONOME_RATE, PARTNER_DEPTH_CM, PARTNER_RATE } from "../sim3d/call/cprFeedback.js";
import { evaluateSoftObjectives, softObjectiveLines, softStateFrom } from "../sim3d/call/softObjectives.js";
import { DEPTH_LO, DEPTH_HI } from "../call/cprScore.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// ---- W032: targets live in the Northwood protocol file ----------------------------------------
{
  const north = src("src/protocols/northwood.js");
  check("the protocol file exports the key time targets", /export const KEY_TIME_TARGETS = \{/.test(north));
  check("the twelve-lead target is the rule's own ten minutes",
    KEY_TIME_TARGETS.twelveLead === 600 && /id: "ecg12Cardiac"[^\n]*twelve-lead within ten minutes/.test(north));
  check("every key time has a positive target",
    ["firstBreath", "naloxone", "firstShock", "twelveLead", "sceneTime", "handsOff"].every((k) => Number.isFinite(KEY_TIME_TARGETS[k]) && KEY_TIME_TARGETS[k] > 0));

  const events = [
    { t: 40, kind: "bvm", volume: 0.6 },
    { t: 75, kind: "dose", id: "naloxone_in", amount: 4 },
    { t: 95, kind: "dose", id: "aedShock", energy: 150 },
    { t: 210, kind: "dose", id: "aedShock", energy: 150 },
    { t: 300, kind: "finding", what: "ecg12", text: "12-lead printed." },
  ];
  const rows = keyTimeRows({ events, arrivedAt: 20, leftAt: 740, handsOffS: 12.5 });
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  check("first breath row is the first breath at its time", by.firstBreath.time === 40 && by.firstBreath.met === true);
  check("naloxone row matches the naloxone dose", by.naloxone.time === 75 && by.naloxone.met === true);
  check("first shock row is the first shock, not the second", by.firstShock.time === 95 && by.firstShock.met === true);
  check("12-lead row is the printed 12-lead", by.twelveLead.time === 300 && by.twelveLead.met === true);
  check("scene time row is left minus arrived", by.sceneTime.time === 720 && by.sceneTime.met === false);
  check("hands-off row joins when CPR ran", by.handsOff.time === 12.5 && by.handsOff.met === true);
  check("every row carries name, time, target and met", rows.every((r) => r.name && "time" in r && r.target > 0 && typeof r.met === "boolean"));

  const empty = keyTimeRows({ events: [], arrivedAt: 10, leftAt: 100, handsOffS: null });
  const first = empty.find((r) => r.id === "firstBreath");
  check("a moment that did not happen has no time and is missed", first.time === null && first.met === false);
  check("the hands-off row is left out when CPR never ran", !empty.some((r) => r.id === "handsOff"));
  const text = keyTimeText(rows);
  check("the text shows each row: name, your time, target and result",
    /First breath\s+0:40\s+target 2:00\s+met/.test(text) && /Scene time\s+12:00\s+target 10:00\s+missed/.test(text) && /Hands off chest\s+0:13\s+target 1:00\s+met/.test(text));
  check("a moment that did not happen reads as not done", /Naloxone given\s+not done\s+target 5:00\s+missed/.test(keyTimeText(empty)), keyTimeText(empty).split("\n")[1]);
  check("no em dashes in the key time text", !text.includes("\u2014"));
  check("the review UI shows the key times section", /Key times\\n\$\{keyTimeText\(review\.keyTimes\)\}/.test(src("src/sim3d/call/transportUi.js")));
}

// ---- W030: CPR feedback, metronome and hands-off time -----------------------------------------
{
  const f = createCprFeedback();
  check("the metronome sits inside the 100 to 120 rate band", METRONOME_RATE >= 100 && METRONOME_RATE <= 120);
  check("the partner default depth sits inside the 5 to 6 cm target",
    PARTNER_DEPTH_CM >= DEPTH_LO && PARTNER_DEPTH_CM <= DEPTH_HI && PARTNER_RATE === METRONOME_RATE);
  check("nothing shows before pads and compressions", f.tick(0, { pads: false, compressing: true }).active === false);
  let r = f.tick(1, { pads: true, compressing: true, depthCm: 5.4, rateMin: 112 });
  check("pads on with compressions shows depth and rate", r.active === true && r.depthCm === 5.4 && r.rateMin === 112 && r.source === "you");
  check("no hands-off time while pushing", f.handsOffS === 0);
  f.tick(1.5, { pads: true, compressing: false, depthCm: 5.4, rateMin: 0 });
  f.tick(2.5, { pads: true, compressing: false });
  check("hands-off time grows while the pads are on and hands are off", Math.abs(f.handsOffS - 1.0) < 0.05, String(f.handsOffS));
  check("rate reads zero while hands are off", f.readout().rateMin === 0);
  f.tick(7.5, { pads: true, compressing: false });
  check("a long gap is capped at half a second per frame", f.handsOffS <= 2.0 + 1e-9, String(f.handsOffS));
  r = f.tick(8, { pads: true, compressing: true, partner: true });
  check("partner compressions read at the steady target", r.source === "partner" && r.depthCm === PARTNER_DEPTH_CM && r.rateMin === PARTNER_RATE);
  check("hands-off time holds while pushing again", Math.abs(f.handsOffS - 1.5) < 0.05, String(f.handsOffS));
  check("the metronome toggles on and off", f.toggleMetronome() === true && f.readout().metronome === true && f.toggleMetronome() === false);
  f.setMetronome(true);
  check("pads off hides the CPR readout", f.tick(9, { pads: false, compressing: false }).active === false);
  check("pads off keeps the hands-off total for the review", f.handsOffS > 1);

  const mon = src("src/sim3d/equipment/monitor.js");
  check("the monitor draws the CPR panel", /extra\.cpr\?\.active/.test(mon) && /label\("CPR"/.test(mon) && /Hands off \$\{/.test(mon) && /METRO ON/.test(mon));
  check("the monitor has the metronome click tone", /metronome\(on, t\)/.test(mon) && /tones\.metronome/.test(mon) && /METRONOME_RATE/.test(mon));
  const comp = src("src/sim3d/call/compressions.js");
  check("compressions expose the last depth and the current rate", /get depth\(\) \{ return release\.cm; \}/.test(comp) && /get rate\(\) \{ return compressionRate\(stamps, now\(\) \* 1000\); \}/.test(comp));
  const card = src("src/sim3d/call/cardiac.js");
  check("cardiac feeds the CPR feedback and offers the metronome key",
    /feedback\.tick\(t\(\), \{/.test(card) && /mon_metronome/.test(card) && /cpr: feedback\.readout\(\)/.test(card) && /get cpr\(\) \{ return feedback\.readout\(\); \}/.test(card));
  const ui = src("src/sim3d/call/transportUi.js");
  check("the hands-off time joins the review rows", /keyTimeRows\(\{ events, arrivedAt: onSceneAt\(\), leftAt, handsOffS: handsOffS\(\) \}\)/.test(ui));
}

// ---- W033: soft objectives --------------------------------------------------------------------
{
  const events = [{ t: 30, kind: "finding", what: "scene:medications", text: "A pharmacy bottle." }];
  const report = "He took pills. I brought his medicine bottles.";
  const st = softStateFrom({ events, report, doorsClosed: true, dependent: "pet" });
  check("found medication opens the medicine bottle extra", st.foundMeds === true && st.broughtMeds === true);
  check("no medication finding means no bottle extra", evaluateSoftObjectives(softStateFrom({ events: [] })).every((o) => o.id !== "meds"));
  check("a bottle not mentioned in the report is missed",
    evaluateSoftObjectives(softStateFrom({ events, report: "Unresponsive male." })).find((o) => o.id === "meds").met === false);
  check("shut doors meet the lock-up extra", evaluateSoftObjectives(st).find((o) => o.id === "lock").met === true);
  const open = evaluateSoftObjectives(softStateFrom({ events: [], doorsClosed: false }));
  check("an open door misses the lock-up extra", open.find((o) => o.id === "lock").met === false);
  const care = evaluateSoftObjectives(softStateFrom({ events: [], dependent: "pet" })).find((o) => o.id === "care");
  check("the pet extra applies and is missed until the bystander is asked", care && care.label === "Find someone to look after the pet" && care.met === false);
  const asked = evaluateSoftObjectives(softStateFrom({ events: [{ t: 20, kind: "reassure", who: "bystander" }], dependent: "pet" }));
  check("reassuring the bystander meets the care extra", asked.find((o) => o.id === "care").met === true);
  const child = evaluateSoftObjectives(softStateFrom({ dependent: "child" })).find((o) => o.id === "care");
  check("a child at the scene names the child", child && /the child$/.test(child.label));
  check("no dependent, no vehicle and no bottle means no soft objectives at all",
    evaluateSoftObjectives(softStateFrom({})).length === 0);
  const lines = softObjectiveLines(evaluateSoftObjectives(st));
  check("the review lines mark met and missed", /^Met: Bring the medicine bottles$/m.test(lines) && /^Missed: Find someone to look after the pet$/m.test(lines) && !lines.includes("\u2014"));
  const ui = src("src/sim3d/call/transportUi.js");
  check("the review UI shows the soft objectives section", /Soft objectives\\n\$\{softLines\}/.test(ui));
  check("the O.D. flat stages a pet for the care extra", /dependent: "pet"/.test(src("src/sim3d/call/scenario3d.js")));
}

// ---- call3d patch, workflow, runner and docs --------------------------------------------------
{
  const patchFile = join(ROOT, "handoff-quick-wins-1/hook-edits-call3d.patch");
  const flowFile = join(ROOT, ".github/workflows/apply-quick-wins-1-wiring.yml");
  const c3 = src("src/sim3d/game/call3d.js");
  check("a call3d patch and its workflow are shipped", existsSync(patchFile) && existsSync(flowFile));
  if (existsSync(patchFile)) {
    const p = readFileSync(patchFile, "utf8");
    const added = p.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).join("\n");
    check("the patch wires the key times, hands-off time and soft objectives into the review",
      /softStateFrom/.test(added) && /onSceneAt: \(\) => patientRt\?\.state\.onSceneAt/.test(added) && /handsOffS: \(\) => \(cardiac\?\.cpr\?\.seen/.test(added) && /dependent: staging\.dependent \?\? null/.test(added));
  }
  if (existsSync(flowFile)) {
    const f = readFileSync(flowFile, "utf8");
    check("the workflow applies the patch on fix/quick-wins-1 and commits it",
      /handoff-quick-wins-1\/hook-edits-call3d\.patch/.test(f) && /ref: fix\/quick-wins-1/.test(f) && /git apply/.test(f) && /git push/.test(f));
  }
  check("call3d has the patch applied", /import \{ softStateFrom \} from "\.\.\/call\/softObjectives\.js";/.test(c3)
    && /onSceneAt: \(\) => patientRt\?\.state\.onSceneAt \?\? call\?\.state\.arrivedAt \?\? null/.test(c3)
    && /handsOffS: \(\) => \(cardiac\?\.cpr\?\.seen \? cardiac\.cpr\.handsOffS : null\)/.test(c3)
    && /softState: \(\) => softStateFrom\(\{/.test(c3));
  const runner = src("tools/runNodeTests.mjs");
  check("the check script is registered in the node test runner", /"verifyQuickWins1"/.test(runner));
  const features = src("FEATURES.md");
  check("FEATURES.md has a line for each item", /\(W032\)/.test(features) && /\(W033\)/.test(features) && /\(W030\)/.test(features));
  const wish = src("WISHLIST.md");
  check("WISHLIST.md no longer lists the three items",
    !/CPR readout on the monitor/.test(wish) && !/Key times in the call review/.test(wish) && !/Optional extras on a call that the review notices/.test(wish));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
