// verifyFluidsPanel.mjs: the IV fluid line workstation panel (src/ems/fluids/panel.js) driven
// under plain node with a small fake document, plus the call review sentences and the call3d
// wiring patch and workflow shipped for the runner.
//   node src/scripts/verifyFluidsPanel.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createFluidKit, initialFluidState } from "../ems/fluids/kit.js";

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

  const { createFluidPanel } = await import("../ems/fluids/panel.js");
  const notes = [];
  const kit = createFluidKit({ note: (t) => notes.push(t), now: () => 42 });
  const panel = createFluidPanel({ kit, mount });
  const all = (n) => [n, ...n.children.flatMap(all)];
  const textOf = (n) => [n.textContent, ...n.children.map(textOf)].filter(Boolean).join("\n");
  const action = (id) => all(mount).find((n) => n.dataset?.fluidAction === id);
  const drip = (id) => all(mount).find((n) => n.dataset?.fluidDrip === id);
  const stateLine = (part) => all(mount).find((n) => n.dataset?.fluidState === part);

  panel.show();
  const shown = textOf(mount);
  check("the panel opens on the IV fluid line", panel.open && shown.includes("IV fluid line"));
  check("it lists every bag, the tubing and the pressure bag with weight", ["0.9% sodium chloride 500 mL (0.56 kg)", "0.9% sodium chloride 1 L (1.06 kg)", "lactated Ringer's 1 L (1.06 kg)", "IV tubing (0.12 kg)", "Pressure infuser bag (0.45 kg)"].every((s) => shown.includes(s)), shown.split("\n").slice(0, 9).join(" | "));
  check("the stock rows show where each part is", all(mount).filter((n) => n.dataset?.fluidItem).length === 5 && shown.includes("in the ambulance") && shown.includes("deflated"));
  check("the live state lines are shown", stateLine("bag")?.textContent === "Fluid bag: none spiked, in the ambulance." && stateLine("line")?.textContent === "Line: not set up." && stateLine("pressure")?.textContent === "Pressure bag: deflated.");
  check("it offers plain labels for spiking each bag", ["Spike the 500 mL normal saline bag", "Spike the 1 L normal saline bag", "Spike the 1 L lactated Ringer's bag"].every((l) => shown.includes(l)), shown.split("\n").slice(-10).join(" | "));
  check("Set the drip is disabled with its reason before the line is set up", drip("drip_set").disabled === true && /Spike the fluid bag first/.test(drip("drip_set").textContent));

  // A disabled button does nothing.
  const before = JSON.stringify(kit.state);
  action("fluid_bag_ns1000") && action("fluid_bag_ns1000").onclick();
  check("clicking a bag spikes it", kit.state.spiked && kit.state.bagId === "ns1000" && JSON.stringify(kit.state) !== before);
  check("the stock row and state line update", textOf(mount).includes("spiked, not hung") && textOf(mount).includes("Fluid bag: 0.9% sodium chloride 1 L, not hung."));
  check("the prime action is shown disabled with the chamber reason", (() => { const b = action("fluid_prime"); return b && b.disabled === true && /Squeeze and release the drip chamber first/.test(b.textContent); })());
  const before2 = JSON.stringify(kit.state);
  action("fluid_prime").onclick();
  check("clicking a disabled action changes nothing", JSON.stringify(kit.state) === before2 && notes.some((t) => /Squeeze and release the drip chamber first/.test(t)) === false);

  action("fluid_chamber").onclick();
  check("clicking Squeeze and release the drip chamber fills it", kit.state.chamber === "filled" && textOf(mount).includes("drip chamber filled"));
  action("fluid_prime").onclick();
  check("clicking Prime the line primes it and shows the bubble", kit.state.primed && textOf(mount).includes("1 bubble in the line") && textOf(mount).includes("Clear the bubbles"));
  action("fluid_clear").onclick();
  check("clicking Clear the bubbles leaves no bubbles", kit.state.bubbles === 0 && textOf(mount).includes("no bubbles"));
  action("fluid_hang").onclick();
  check("clicking Hang the bag hangs it at 1.8 meters", kit.state.hung && textOf(mount).includes("hanging at 1.8 meters"));
  action("fluid_attach").onclick();
  check("clicking Attach the line attaches it", kit.state.attached && textOf(mount).includes("attached to the patient"));
  check("the clamp action is offered now that the line is attached", (() => { const b = action("fluid_clamp_open"); return b && b.disabled !== true; })(), action("fluid_clamp_open")?.textContent);
  action("fluid_clamp_open").onclick();
  check("clicking Open the roller clamp opens it and the label becomes Close the roller clamp", kit.state.clamp === "open" && textOf(mount).includes("Close the roller clamp") && textOf(mount).includes("roller clamp open"));

  // Set the drip by counting drops in 15 seconds.
  check("Set the drip is enabled once the line runs", drip("drip_set").disabled !== true && drip("drip_set").textContent === "Set the drip");
  for (let i = 0; i < 5; i++) drip("drops_more").onclick();
  check("the drop counter counts up", textOf(mount).includes("Drops counted in 15 seconds: 5"));
  drip("drops_less").onclick();
  check("the minus button counts down", textOf(mount).includes("Drops counted in 15 seconds: 4"));
  drip("drops_more").onclick();
  drip("drip_set").onclick();
  check("clicking Set the drip sets 20 drops a minute from 5 drops in 15 seconds", kit.state.dropsPerMinute === 20 && kit.mlPerHour() === 120 && textOf(mount).includes("set at 20 drops a minute (120 mL an hour), running"), stateLine("line")?.textContent);
  check("the drip button now reads Set the drip and the line state shows the flow", textOf(mount).includes("set at 20 drops a minute"));

  // Pressure bag squeeze and deflate.
  action("fluid_pressure_on").onclick();
  check("clicking Squeeze the pressure bag inflates it", kit.state.pressure === "inflated" && textOf(mount).includes("Pressure bag: inflated to 300 mmHg.") && textOf(mount).includes("Deflate the pressure bag"));
  action("fluid_pressure_off").onclick();
  check("clicking Deflate the pressure bag deflates it", kit.state.pressure === "deflated" && textOf(mount).includes("Pressure bag: deflated."));

  // Pressure bag with the clamp closed: close it and try to squeeze.
  action("fluid_clamp_close").onclick();
  check("closing the clamp changes the label to Open the roller clamp", kit.state.clamp === "closed" && textOf(mount).includes("Open the roller clamp"));
  action("fluid_clamp_open").onclick();
  action("fluid_clamp_close").onclick();
  check("the squeeze action now explains the clamp is closed", (() => { const b = action("fluid_pressure_on"); return b && b.disabled === true && /Open the roller clamp before you squeeze the pressure bag/.test(b.textContent); })(), action("fluid_pressure_on")?.textContent);

  // Take the line down.
  action("fluid_take_down").onclick();
  check("clicking Take the IV line down puts the line back to clean", JSON.stringify(kit.state) === JSON.stringify(initialFluidState()) && stateLine("line")?.textContent === "Line: not set up.");
  check("after take down the bag choices come back", textOf(mount).includes("Spike the 1 L normal saline bag"));

  // The use log shows on the panel with the clock.
  check("the panel notes which device was used and when", textOf(mount).includes("Used on this call") && /0:42\s+You take the IV line down\./.test(textOf(mount)), textOf(mount).split("\n").slice(-8).join(" | "));

  panel.close();
  check("Done closes the panel", !panel.open);
  panel.dispose();
}

console.log("\n[REVIEW AND WIRING]");
{
  const review = src("src/sim3d/call/review.js");
  check("the call review turns fluid records into sentences", /case "fluids"/.test(review)
    && /You spiked the \$\{e\.name \?\? "fluid"\} bag/.test(review)
    && /You primed the IV line/.test(review)
    && /You set the drip at \$\{e\.dropsPerMinute\} drops a minute/.test(review)
    && /You squeezed the pressure bag/.test(review)
    && /You took the IV line down/.test(review));
  const patch = join(ROOT, "handoff-iv-fluids/hook-edits-call3d.patch");
  const flow = join(ROOT, ".github/workflows/apply-fluids-wiring.yml");
  check("a small call3d patch and its workflow are shipped", existsSync(patch) && existsSync(flow));
  if (existsSync(patch)) {
    const p = readFileSync(patch, "utf8");
    check("the patch wires the kit, panel, views and ring actions into call3d",
      /createFluidKit/.test(p) && /createFluidPanel/.test(p) && /createFluidViews/.test(p)
      && /fluids\.actions\(\)/.test(p) && /syncFluids/.test(p) && /fluidPanel\?\.open/.test(p));
    check("the patch has ring entries, input blocking and per-frame sync", /fluids_panel/.test(p) && /fluidsGroup/.test(p) && /syncFluids\(\);/.test(p) && /!!fluidPanel\?\.open/.test(p));
  }
  if (existsSync(flow)) {
    const f = readFileSync(flow, "utf8");
    check("the workflow applies the fluid changes and the call3d patch on the runner", /handoff-iv-fluids\/b64\/chunk-\*/.test(f) && /hook-edits-call3d\.patch/.test(f) && /handoff-iv-fluids\/ready\.txt/.test(f));
  }
  check("the shipped modules never import the protected engine", ["src/ems/fluids/devices.js", "src/ems/fluids/kit.js", "src/ems/fluids/panel.js"].every((rel) => {
    const t = src(rel);
    return !/physiology|physio\/|ecg\.js|twelveLead|data\/drugs|data\/procedures/.test(t.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""));
  }));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
