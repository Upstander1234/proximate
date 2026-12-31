// verifyExtricationPanel.mjs: the extrication workstation panel (src/ems/extrication/panel.js)
// driven under plain node with a small fake document, plus the call review sentence and the
// call3d wiring patch shipped for the runner.
//   node src/scripts/verifyExtricationPanel.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createExtricationKit } from "../ems/extrication/kit.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const src = (rel) => readFileSync(join(ROOT, rel), "utf8");

let pass = 0, fail = 0;
const check = (n, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${info ? "  " + info : ""}`); };

// Minimal fake DOM for panel.js and look.js.
{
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

  const { createExtricationPanel } = await import("../ems/extrication/panel.js");
  const notes = [];
  const kit = createExtricationKit({ note: (t) => notes.push(t), now: () => 42 });
  kit.setPeople(2);
  kit.pickUp("scoop", { people: 2 }); kit.setDown("scoop");
  kit.pickUp("vacuum"); kit.setDown("vacuum");
  kit.pickUp("headBlocks"); kit.setDown("headBlocks");
  kit.pickUp("ked"); kit.setDown("ked");
  kit.pickUp("straps"); kit.setDown("straps");
  kit.pickUp("board"); kit.setDown("board");

  const panel = createExtricationPanel({ kit, mount });
  const all = (n) => [n, ...n.children.flatMap(all)];
  const textOf = (n) => [n.textContent, ...n.children.map(textOf)].filter(Boolean).join("\n");
  const button = (id) => all(mount).find((n) => n.dataset?.extAction === id);

  panel.show();
  const shown = textOf(mount);
  check("the panel opens on the equipment list", panel.open && shown.includes("Extrication equipment"));
  check("it lists every device with its weight and state", ["Scoop stretcher (9 kg)", "Long backboard (8 kg)", "Head blocks (1.5 kg)", "Patient straps (2.5 kg)", "Vacuum mattress (12 kg)", "KED vest (7 kg)"].every((s) => shown.includes(s)), shown.split("\n").slice(0, 12).join(" | "));
  check("it shows the device state lines", shown.includes("Vacuum mattress: set down, soft, valve open.") && shown.includes("KED: set down."));
  check("it offers plain action labels with current state", shown.includes("Apply head blocks") && shown.includes("Apply the vacuum mattress") && shown.includes("Apply the KED") && shown.includes("Split the scoop stretcher"));
  check("head blocks are disabled with a reason before a board or scoop", (() => { const b = button("ext_head_apply"); return b && b.disabled === true && /long backboard or a scoop/.test(b.textContent); })());

  // Clicking a disabled button does nothing.
  const before = JSON.stringify(kit.state);
  button("ext_head_apply").onclick();
  check("a disabled button changes nothing", JSON.stringify(kit.state) === before);

  // Split the scoop, slide it under, latch it, then see the labels move on.
  button("ext_scoop_split").onclick();
  check("clicking Split the scoop stretcher splits it", kit.state.scoop.split === true && textOf(mount).includes("Slide the scoop under the patient"));
  button("ext_scoop_slide").onclick();
  check("clicking Slide the scoop puts it under the patient", kit.state.scoop.under === true && kitsOnBoard(kit));
  button("ext_scoop_latch").onclick();
  check("clicking Latch the scoop latches it", kit.state.scoop.latched === true && textOf(mount).includes("Unlatch the scoop stretcher"));
  check("the panel now shows the strap actions for the scoop", textOf(mount).includes("Apply the chest strap to the scoop"));
  button("ext_strap_scoop_chest").onclick();
  check("clicking a strap button fits that strap", kit.strapCount("scoop") === 1 && textOf(mount).includes("Remove straps from the scoop"));
  button("ext_straps_scoop_remove").onclick();
  check("clicking Remove straps takes them all off", kit.strapCount("scoop") === 0);

  // Take the scoop off, then vacuum draw and open.
  button("ext_scoop_unlatch").onclick();
  button("ext_scoop_remove").onclick();
  check("the scoop comes off and frees the patient", kit.patientFree() && !kit.onPatient("scoop"));
  button("ext_vacuum_apply").onclick();
  check("the vacuum applies and the label changes to Draw the vacuum", kit.state.vacuum.applied && textOf(mount).includes("Draw the vacuum"));
  button("ext_vacuum_draw").onclick();
  check("clicking Draw the vacuum makes it rigid", kit.state.vacuum.rigid && textOf(mount).includes("Open the vacuum valve"));
  button("ext_vacuum_open").onclick();
  check("clicking Open the vacuum valve makes it soft", !kit.state.vacuum.rigid && kit.state.vacuum.valve === "open");
  button("ext_vacuum_remove").onclick();
  check("removing the vacuum frees the patient", kit.patientFree());

  // KED applied sitting up: collar then straps then removal.
  kit.setPatientPosition("sitting");
  panel.refresh();
  button("ext_ked_apply").onclick();
  check("the KED applies sitting up", kit.state.ked.applied);
  button("ext_ked_collar").onclick();
  check("the collar goes on from the panel", kit.state.ked.collar && textOf(mount).includes("Take the collar off the KED"));
  button("ext_ked_chest").onclick();
  button("ext_ked_straps_remove").onclick();
  button("ext_ked_collar").onclick();
  button("ext_ked_remove").onclick();
  check("the KED comes off and the patient is free again", kit.patientFree() && !kit.state.ked.applied);

  // The use log shows on the panel with the clock.
  check("the panel notes which device was used and when", textOf(mount).includes("Used on this call") && /0:42\s+You take the KED off the patient/.test(textOf(mount)), textOf(mount).split("\n").slice(-8).join(" | "));

  panel.close();
  check("Done closes the panel", !panel.open);
  panel.dispose();
}

function kitsOnBoard(kit) { return kit.onPatient("scoop") && !kit.patientFree(); }

console.log("\n[REVIEW AND WIRING]");
{
  const review = src("src/sim3d/call/review.js");
  check("the call review turns extrication records into sentences", /case "extrication"/.test(review) && /You applied \$\{dev\} to \$\{obj\}/.test(review) && /You removed \$\{dev\} from \$\{obj\}/.test(review) && /drew the air out of the vacuum mattress/.test(review));
  const patch = join(ROOT, "handoff-extrication/hook-edits-call3d.patch");
  const flow = join(ROOT, ".github/workflows/apply-extrication-wiring.yml");
  check("a small call3d patch and its workflow are shipped", existsSync(patch) && existsSync(flow));
  if (existsSync(patch)) {
    const p = readFileSync(patch, "utf8");
    check("the patch wires the kit, panel, views and ring actions into call3d",
      /createExtricationKit/.test(p) && /createExtricationPanel/.test(p) && /createExtricationViews/.test(p) && /extrication\.actions\(\)/.test(p));
  }
  check("the shipped modules never import the protected engine", ["src/ems/extrication/devices.js", "src/ems/extrication/kit.js", "src/ems/extrication/panel.js"].every((rel) => {
    const t = src(rel);
    return !/physiology|physio\/|ecg\.js|twelveLead|data\/drugs|data\/procedures/.test(t.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""));
  }));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
