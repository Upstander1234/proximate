// Kit screen, impression list, diagnosis input, region names and action labels.
// Renders the real components through Vite's SSR loader. Two-sided per item:
// the bad thing is gone AND the real function still works. Exits non-zero on failure.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log("FAIL:", msg); } };
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

const server = await createServer({ root: fileURLToPath(new URL("../..", import.meta.url)),
  server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error",
  optimizeDeps: { noDiscovery: true } });
try {
  const load = (p) => server.ssrLoadModule(p);
  const gear = await load("/src/gear.js");
  const kit = await load("/src/kitRules.js");
  const ui = await load("/src/components/KitPickers.jsx");
  const med = await load("/src/medicle.js");
  const { LIB, PROC_ACTS } = await load("/src/actions.js");
  const { SCEN } = await load("/src/data/scenarios.js");
  const html = (C, props) => renderToStaticMarkup(React.createElement(C, props));
  const app = read("../App.jsx");
  const { PI, POCKETS, RN, TASKS } = gear;

  // 1. Pocket mask note names the item only.
  ok(!/layperson|lets|ventilate/i.test(POCKETS.pocketMask.note), "pocket mask note still coaches");
  ok(POCKETS.pocketMask.note === "Barrier mask with a one-way valve.", "pocket mask note");
  ok(TASKS.some((t) => t.id === "mouthMask" && t.dose === "mouthMask"), "pocket mask task still exists");

  // 2. Impression list: every code, sorted, filtered, no hint.
  const codes = kit.impressionCodes();
  ok(codes.length === Object.keys(PI).length && codes.length > 20, "not every PI code offered");
  const names = codes.map((k) => PI[k].n);
  ok(names.every((n, i) => i === 0 || names[i - 1].localeCompare(n) <= 0), "not sorted by name");
  ok(names.every((n) => !n.includes("—")), "em dash in impression name");
  ok(kit.impressionCodes("anaphyl").join() === "ANPH", "filter does not narrow");
  ok(kit.impressionCodes("zzzz").length === 0, "filter matches nothing it should not");
  const imp = html(ui.ImpressionPicker, { disabled: false, onPick() {} });
  ok((imp.match(/<button/g) || []).length === codes.length, "picker does not render every code");
  ok(imp.includes("<input"), "no filter field");
  ok(Object.values(PI).every((p) => !p.hint || !imp.includes(p.hint)), "a hint is rendered");
  ok(imp.includes("BASE"), "BASE badge lost");
  ok(!imp.includes("disabled="), "enabled picker is disabled");
  ok(html(ui.ImpressionPicker, { disabled: true, onPick() {} }).includes('disabled=""'), "L0 lock lost");
  ok(app.includes("<ImpressionPicker disabled={L===0} onPick={pickImpression}/>"), "picker not wired");
  ok(!app.includes("SC.imps.map") && !app.includes("PI[k].hint"), "narrowed or hinted list remains");
  const scored = Object.values(SCEN).flatMap((s) => s.imps || []);
  ok(scored.every((k) => codes.includes(k)), "a scenario impression is missing from the list");
  const answers = [...read("../data/scenarios.js").matchAll(/s\.pi === "([A-Z]+)"/g)].map((m) => m[1]);
  ok(answers.length > 20 && answers.every((k) => codes.includes(k)), "a scored answer cannot be picked");

  // 3. Diagnosis: no suggestion list, typed answers still match.
  const dx = html(ui.DiagnosisInput, { value: "a", onChange() {}, onSubmit() {} });
  ok((dx.match(/<button/g) || []).length === 1, "suggestion buttons rendered");
  ok(Object.values(med.CONDITION_INFO).every((c) => !dx.includes(c.name)), "a condition name is offered");
  ok(dx.includes('placeholder="Your diagnosis"'), "placeholder");
  ok(!app.includes("mdMatches") && !app.includes("mdAllKeys"), "autocomplete code remains");
  ok(app.includes("<DiagnosisInput value={mdInput}") && app.includes("matchesCondition(text,k)"), "input not wired");
  for (const [k, c] of Object.entries(med.CONDITION_INFO)) {
    ok(med.matchesCondition(c.name, k), `full name rejected: ${k}`);
    ok(!c.name.includes("—") && c.hints.every((h) => !h.includes("—")), `em dash: ${k}`);
  }
  for (const [guess, k] of [["CHF", "chf"], ["asthma", "asthma"], ["appendicitis", "appendicitis"],
    ["heart attack", "ami"], ["MI", "ami"], ["takotsubo", "takotsubo"], ["heart failure", "chronicHeartFailure"],
    ["long QT syndrome", "acquiredLongQT"], ["pre-eclampsia", "preeclampsia"], ["polytrauma", "polytraumaMoto"],
    ["pneumothorax", "stabChestTension"]])
    ok(med.matchesCondition(guess, k), `common wording rejected: ${guess}`);
  ok(!med.matchesCondition("asthma", "chf") && !med.matchesCondition("a", "ami") && !med.matchesCondition("", "chf"),
    "matcher accepts wrong answers");

  // 4. Header.
  ok(!app.includes("CROSSING THE BAY") && app.includes(':"GEAR UP"}'), "kit header");
  ok(app.includes('onDuty(g)?"CALL OUT":"RIGHT HERE"'), "life-call headers lost");

  // 5. Pockets.
  const all = Object.keys(POCKETS);
  ok(kit.defaultPockets(5).length === all.length, "unlimited does not get everything");
  ok(kit.defaultPockets(0).includes("scope") && !kit.defaultPockets(0).includes("glucometer"), "L0 defaults wrong");
  ok(kit.defaultPockets(2).includes("glucometer"), "allowed item not default on");
  const fresh = kit.enterKit({ phase: "kit", pockets: [] }, 3);
  ok(fresh.pockets.length === all.length, "kit entry does not preselect");
  const save = { phase: "scene", pockets: ["tq"] };
  ok(kit.enterKit(save, 3) === save, "in-progress state loses its pockets");
  const off = kit.togglePocket(fresh.pockets, "scope");
  ok(!off.includes("scope") && kit.togglePocket(off, "scope").includes("scope"), "toggle");
  const pk = html(ui.PocketPicker, { pockets: ["scope"], L: 0, onToggle() {} });
  const btns = pk.split("<button").slice(1);
  const btn = (k) => btns.find((b) => b.includes(POCKETS[k].name + "</div>"));
  ok(btn("scope").includes('aria-pressed="true"') && btn("scope").includes("☑"), "selected state not marked");
  ok(btn("tq").includes('aria-pressed="false"') && btn("tq").includes("☐"), "unselected state not marked");
  ok(btn("glucometer").includes('disabled=""') && !btn("tq").includes("disabled="), "level lock");
  ok(pk.includes("ON YOUR UNIFORM (FREE)") && !pk.includes("—"), "heading");
  ok(app.includes("<PocketPicker pockets={g.pockets}"), "pockets not wired");
  // Every route into the kit screen goes through the default.
  ok(app.includes("s=enterKit(s,") && app.includes("return enterKit({...s,life,"), "enterKit not wired");
  const lines = app.split("\n");
  lines.forEach((l, i) => {
    if (!/phase:"kit",\.\.\./.test(l)) return;
    const near = lines.slice(Math.max(0, i - 12), i + 1).join("\n");
    ok(/withLoadoutRefresh\(|enterKit\(/.test(near), `kit entry without defaults at line ${i + 1}`);
  });

  // 6. Region naming.
  for (const f of ["../components/AnatomyFigure.jsx", "../components/MedicalMenu.jsx"])
    ok(!/"Torso"/.test(read(f)) && /"Chest"/.test(read(f)) && /torso/.test(read(f)), `region name in ${f}`);
  ok(RN.torso === "Chest", "RN.torso");

  // 7. Labels.
  const acts = [...LIB, ...PROC_ACTS];
  const bad = acts.filter((a) => [a.label, a.gerund].some((v) => typeof v === "string" && v.includes("—")));
  ok(bad.length === 0, "em dash labels: " + bad.map((a) => a.id).join(","));
  ok(!/(label|gerund):\s*"[^"]*—/.test(read("../actions.js")), "em dash label in actions.js source");
  for (const id of ["skin", "strokeScreen", "bpR", "bpL", "radR", "radL", "pedL", "pedR", "breathingCheck"])
    ok(acts.some((a) => a.id === id && a.label), `action id lost: ${id}`);
  for (const l of ["IV, right arm", "IO, sternal (manubrium)", "Arterial line, left radial"])
    ok(acts.some((a) => a.label === l), `label missing: ${l}`);
} finally {
  await server.close();
}
console.log(`verifyZth2Kit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
