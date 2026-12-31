// verifyTestimonyPanel.mjs: the "What people said" workstation panel (src/incident/testimony/panel.js)
// driven under plain node with a small fake document, plus the call review sentence and the call3d
// wiring patch shipped for the runner.
//   node src/scripts/verifyTestimonyPanel.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createTestimony } from "../incident/testimony/story.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// Minimal fake DOM for panel.js and look.js.
const el = (tag) => {
  const o = {
    tag, className: "", dataset: {}, style: {}, children: [], parent: null, textContent: "", disabled: false, type: "", onclick: null,
    append(...k) { o.children.push(...k); },
    replaceChildren(...k) { o.children = [...k]; },
    remove() { o.parent = null; },
    addEventListener() {}, setAttribute() {}, focus() {},
    classList: { add() {}, remove() {}, toggle() {} },
  };
  return o;
};
const mount = el("div");
globalThis.document = { createElement: (tag) => el(tag), body: el("body"), head: el("head"), documentElement: el("html"),
  querySelector: () => null, pointerLockElement: null, exitPointerLock() {} };
globalThis.addEventListener = () => {};

const { createTestimonyPanel } = await import("../incident/testimony/panel.js");

const KNOWS = {
  crash: { text: "I heard a crash in the kitchen." },
  floor: { text: "I found him on the floor." },
  down: { text: "He was down about 5 minutes.", values: ["He was down about 5 minutes.", "He was down about 10 minutes."] },
  called: { text: "I called 911." },
  room: { text: "I was in the living room." },
};
const all = (n) => [n, ...n.children.flatMap(all)];
const textOf = (n) => [n.textContent, ...n.children.map(textOf)].filter(Boolean).join("\n");

{
  const notes = [], records = [];
  const testimony = createTestimony({ record: (k, x) => records.push({ k, ...x }), note: (t) => notes.push(t), now: () => 10, rng: () => 0 });
  // One person for each comparison kind, so the panel shows every row.
  const add = (id, label, role, details) => {
    testimony.addPerson({ id, label, role, knows: KNOWS });
    testimony.tell(id, { at: 15, step: "dispatch", details });
  };
  add("wife", "the wife", "family", ["crash", "floor", "down", "called"]);
  add("friend", "the friend", "bystander", ["crash", "floor", "down"]);
  add("neighbor", "the neighbor", "bystander", ["crash", "floor", "down"]);
  add("son", "the son", "family", ["crash", "floor", "down"]);
  testimony.askAgain("wife", { at: 125, step: "scene", variation: "swap" });
  testimony.askAgain("friend", { at: 125, step: "scene", variation: "add" });
  testimony.askAgain("neighbor", { at: 125, step: "scene", variation: "number" });
  testimony.askAgain("son", { at: 125, step: "scene", variation: "drop" });

  let stepNow = "transporting";
  const seen = { roommate: true, driver: true };
  const panel = createTestimonyPanel({
    testimony, mount, step: () => stepNow,
    present: (id) => !!seen[id],
  });
  const button = (id) => all(mount).find((n) => n.dataset?.testimonyAsk === id);
  const diffs = () => all(mount).map((n) => n.dataset?.testimonyDiff).filter(Boolean);

  panel.show();
  const shown = textOf(mount);
  check("the panel opens on what people said", panel.open && shown.includes("What people said"));
  check("it names who told what and when", shown.includes("the wife (family)") && shown.includes("First telling, 0:15 by the wife") && shown.includes("Second telling, 2:05 by the wife"));
  check("it lists each detail the person told", shown.includes("- I heard a crash in the kitchen.") && shown.includes("- I called 911."));
  check("it shows every difference kind between tellings", ["same", "new", "changed", "dropped", "order"].every((k) => diffs().includes(k)), diffs().join(","));
  check("the difference rows read in plain words", shown.includes("Same:") && shown.includes("New: \"I called 911.\"") && shown.includes("Changed: \"He was down about 5 minutes.\" to \"He was down about 10 minutes.\"") && shown.includes("Left out:") && shown.includes("are swapped"));
  check("it shows the plain summary and the recorded note", all(mount).some((n) => n.dataset?.testimonySummary != null && /Summary: Second telling by the/.test(n.textContent)) && all(mount).some((n) => n.dataset?.testimonyNote != null && /Recorded note: The story changed/.test(n.textContent)));
  check("a person who is not there has a disabled ask button with a plain reason", (() => { const b = button("wife"); return b && b.disabled === true && /The wife is not here\./.test(b.textContent); })());

  // A person who is there can be asked again from the panel.
  testimony.addPerson({ id: "driver", label: "the driver", role: "bystander", knows: KNOWS });
  testimony.tell("driver", { at: 20, step: "dispatch", details: ["crash", "floor", "down"] });
  stepNow = "scene";
  panel.refresh();
  const ask = button("driver");
  check("a person who is there gets an enabled ask button with a plain label", ask && ask.disabled !== true && ask.textContent === "Ask the driver to tell it again");
  ask.onclick();
  check("clicking asks them again and records a second telling", testimony.tellingsFor("driver").length === 2);
  check("the second telling and its differences appear in the panel", textOf(mount).includes("Second telling, 0:10 by the driver") && diffs().includes("order"));
  check("after asking, the button is disabled with the already-asked reason", (() => { const b = button("driver"); return b && b.disabled === true && /already asked the driver for their story in this step/.test(b.textContent); })());
  const before = testimony.tellingsFor("driver").length;
  button("driver").onclick();
  check("clicking the disabled ask button changes nothing", testimony.tellingsFor("driver").length === before);

  // A person who leaves before the click gets a plain refusal and no new telling.
  testimony.addPerson({ id: "roommate", label: "the roommate", role: "bystander", knows: KNOWS });
  testimony.tell("roommate", { at: 25, step: "dispatch", details: ["crash", "floor", "down"] });
  panel.refresh();
  check("the roommate starts present", button("roommate").disabled !== true);
  seen.roommate = false;
  const n = testimony.tellingsFor("roommate").length;
  button("roommate").onclick();
  check("a person who is not there is refused with a plain message", all(mount).some((x) => x.dataset?.testimonyMessage != null && x.textContent === "The roommate is not here."), all(mount).find((x) => x.dataset?.testimonyMessage != null)?.textContent);
  check("the refusal did not add a telling", testimony.tellingsFor("roommate").length === n);

  // A new step makes the ask button available again.
  stepNow = "transporting";
  panel.refresh();
  check("a new step offers the ask button again", button("driver").disabled !== true);

  panel.close();
  check("Done closes the panel", !panel.open);
  panel.dispose();
}

console.log("\n[REVIEW AND WIRING]");
{
  const review = src("src/sim3d/call/review.js");
  check("the call review turns testimony records into sentences", /case "testimony"/.test(review)
    && /You heard the first account from \$\{e\.who\}/.test(review)
    && /You asked \$\{e\.who\} to tell it again/.test(review)
    && /e\.summary/.test(review) && /e\.note/.test(review));
  const patch = join(ROOT, "handoff-testimony/hook-edits-call3d.patch");
  const flow = join(ROOT, ".github/workflows/apply-testimony-wiring.yml");
  check("a small call3d patch and its workflow are shipped", existsSync(patch) && existsSync(flow));
  if (existsSync(patch)) {
    const p = readFileSync(patch, "utf8");
    check("the patch wires the ledger, the panel and the self ring into call3d",
      /createTestimony/.test(p) && /createTestimonyPanel/.test(p) && /testimony_panel/.test(p) && /\.show\(\)/.test(p));
    check("the patch adds the person ring action, sync, input blocking and dispose",
      /testimony_retell/.test(p) && /askAgain\("caller"/.test(p) && /syncTestimony\(\);/.test(p)
      && /!!testimonyPanel\?\.open/.test(p) && /testimonyPanel\?\.dispose\(\)/.test(p));
    check("the patch records the retelling on the call and in the after-call result", /sceneUi\.record\(kind, extra\)/.test(p) && /testimony: testimony\?\.report\(\)/.test(p));
  }
  if (existsSync(flow)) {
    const f = readFileSync(flow, "utf8");
    check("the workflow applies the testimony patch on the branch and commits it", /handoff-testimony\/hook-edits-call3d\.patch/.test(f) && /ref: feat\/w237-testimony/.test(f) && /git apply/.test(f) && /git push/.test(f));
  }
  check("the shipped testimony modules never import the protected engine", ["src/incident/testimony/story.js", "src/incident/testimony/panel.js"].every((rel) => {
    const t = src(rel).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    return !/physiology|physio\/|ecg\.js|twelveLead|data\/drugs|data\/procedures/.test(t);
  }));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
